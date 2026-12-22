import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// A store the client builds at import time reads the screen width through
// matchMedia, which jsdom does not provide
vi.hoisted(() => {
    window.matchMedia = ((query: string) =>
        ({
            matches: false,
            media: query,
            addEventListener: () => {},
            removeEventListener: () => {},
            addListener: () => {},
            removeListener: () => {},
            onchange: null,
            dispatchEvent: () => false,
        }) as unknown as MediaQueryList) as typeof window.matchMedia;
});

// The constructor starts an auth client against IndexedDB; keep it inert
vi.mock("@icp-sdk/auth/client", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    AuthClient: { create: () => new Promise(() => {}) },
}));

// Each client's offline send queue, in the order the clients were made
const queues = vi.hoisted(() => [] as { start(): void; stop(): void }[]);
vi.mock("./utils/offlineSendQueue", async (importOriginal) => {
    const actual = await importOriginal<typeof import("./utils/offlineSendQueue")>();
    class RecordedQueue extends actual.OfflineSendQueue {
        constructor(deps: ConstructorParameters<typeof actual.OfflineSendQueue>[0]) {
            super(deps);
            queues.push(this);
        }
    }
    return { ...actual, OfflineSendQueue: RecordedQueue };
});

import {
    CommonResponses,
    CommunityMap,
    MessageContextMap,
    ROLE_MEMBER,
    anonymousUser,
    type ChannelIdentifier,
    type ChannelSummary,
    type CommunityIdentifier,
    type CommunitySummary,
    type RulesAcceptanceResolver,
    type SendMessageResponse,
    type StoredFailedMessage,
    type User,
    type WorkerRequest,
} from "@shared";
import type { OpenChatConfig } from "./config";
import { OpenChat } from "./openchat";
import { currentUserStore, localUpdates, routeStore, serverCommunitiesStore } from "./state";
import { ChatDetailsState } from "./state/chat/serverDetails";
import { currentChatVisit, startChatVisit } from "./state/selectedChat";
import { captureRulesAcceptanceStore } from "./stores/rules";
import { mostRecentStore } from "./stores/throttling";
import { WorkerAgent } from "./workerAgent";

// A message sent without a connection is queued, kept on the device, and sent once the app is
// back online, after a reload too. It goes with what the user sent it with: whom it mentions and
// the rules they accepted for it, which the message itself doesn't hold (#10811).

class FakeWorker {
    onmessage: ((ev: MessageEvent) => void) | undefined;
    postMessage() {}
    addEventListener() {}
}

const config = {
    mobileLayout: "v1",
    websiteVersion: "test",
    logger: { error: vi.fn(), debug: vi.fn(), warn: vi.fn(), log: vi.fn() },
    proposalBotCanister: "aaaaa-aa",
    queueOfflineSends: true,
} as unknown as OpenChatConfig;

const here: CommunityIdentifier = { kind: "community", communityId: "aaaaa-aa" };
const chatId: ChannelIdentifier = { kind: "channel", communityId: here.communityId, channelId: 1 };
const context = { chatId };
const bob: User = { userId: "bob", username: "bob", displayName: undefined };

// The channel, whose rules (version 1) the user has accepted or not
function community(chatRulesAccepted: boolean): CommunitySummary {
    return {
        kind: "community",
        id: here,
        channels: [
            {
                kind: "channel",
                id: chatId,
                name: "c",
                description: "",
                public: true,
                minVisibleEventIndex: 0,
                minVisibleMessageIndex: 0,
                latestEventIndex: 0,
                latestMessageIndex: undefined,
                latestMessage: undefined,
                membership: {
                    role: ROLE_MEMBER,
                    archived: false,
                    lapsed: false,
                    rulesAccepted: chatRulesAccepted,
                    latestThreads: [],
                    mentions: [],
                },
                gateConfig: { gate: { kind: "no_gate" }, expiry: undefined },
                permissions: {},
                level: "channel",
                lastUpdated: 0n,
                memberCount: 2,
                frozen: false,
                historyVisible: true,
            } as unknown as ChannelSummary,
        ],
        membership: {
            role: ROLE_MEMBER,
            archived: false,
            pinned: [],
            index: 0,
            rulesAccepted: true,
        },
        userGroups: new Map(),
        lastUpdated: 0n,
    } as unknown as CommunitySummary;
}

type SendRequest = Extract<WorkerRequest, { kind: "sendMessage" }>;
type RecordRequest = Extract<WorkerRequest, { kind: "recordFailedMessage" }>;

describe("a message queued offline, sent after a reload", () => {
    // the sends that reached the worker
    let sent: SendRequest[];
    // how the worker answers each send in turn; once they run out, it doesn't answer
    let answers: SendMessageResponse[];
    // the failed messages written to the device
    let recorded: RecordRequest[];
    let online: boolean;

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        vi.spyOn(console, "debug").mockImplementation(() => {});
        vi.spyOn(console, "error").mockImplementation(() => {});
        online = true;
        vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        sent = [];
        answers = [];
        recorded = [];
        queues.length = 0;
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation(((req: WorkerRequest) => {
            if (req.kind !== "sendMessage") return { subscribe: () => {} };
            sent.push(req);
            const answer = answers.shift();
            return {
                subscribe: ({ onResult }: { onResult: (r: unknown) => void }) => {
                    if (answer !== undefined) {
                        // once it shows in the chat, as over the network
                        void vi
                            .waitFor(() =>
                                expect(
                                    localUpdates.isUnconfirmed(
                                        req.messageContext,
                                        req.event.event.messageId,
                                    ),
                                ).toBe(true),
                            )
                            .then(() => onResult([answer, req.event.event]));
                    }
                },
            };
        }) as never);
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
            if (req.kind === "recordFailedMessage") recorded.push(req);
            return req.kind === "recordFailedMessage" || req.kind === "deleteFailedMessage"
                ? Promise.resolve()
                : new Promise(() => {});
        }) as never);
    });

    afterEach(() => {
        for (const q of queues) q.stop();
        setOnline(true);
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        currentUserStore.set(anonymousUser());
        captureRulesAcceptanceStore.set(undefined);
        mostRecentStore.set([]);
        localUpdates.clearAll();
        localUpdates.draftMessages.delete(context);
        currentChatVisit()?.setDetails(undefined);
        serverCommunitiesStore.set(new CommunityMap());
        startChatVisit(undefined);
    });

    function setOnline(value: boolean) {
        online = value;
        window.dispatchEvent(new Event(value ? "online" : "offline"));
    }

    // The channel selected, its rules (version 1) loaded
    function setup(chatRulesAccepted: boolean) {
        const communities = new CommunityMap<CommunitySummary>();
        communities.set(here, community(chatRulesAccepted));
        serverCommunitiesStore.set(communities);
        routeStore.set({
            kind: "selected_channel_route",
            scope: { kind: "community", id: here },
            communityId: here,
            chatId,
            open: false,
        });
        startChatVisit(chatId);
        currentChatVisit()?.setDetails(
            new ChatDetailsState(
                chatId,
                1n,
                new Map(),
                new Set(),
                new Set(),
                new Set(),
                new Map(),
                new Map(),
                new Map(),
                { text: "v1", enabled: true, version: 1 },
            ),
        );
    }

    function rulesPrompt(): RulesAcceptanceResolver | undefined {
        let resolver: RulesAcceptanceResolver | undefined;
        captureRulesAcceptanceStore.subscribe((r) => (resolver = r))();
        return resolver;
    }

    function queuedIds(): bigint[] {
        return localUpdates.allQueuedMessages().map((q) => q.event.event.messageId);
    }

    // The page reloads: what was in memory is gone, and a new client starts from what the device
    // kept of the queued message (as the agent writes and loads it, see chatsDb.spec.ts), then
    // comes online. Returns the send that goes.
    async function reloadAndComeOnline(messageId: bigint): Promise<SendRequest> {
        const kept = recorded.findLast((r) => r.event.event.messageId === messageId)!;
        const stored: Record<string, StoredFailedMessage> = {
            [messageId.toString()]: { ...kept.event, queued: kept.queued },
        };
        for (const q of queues) q.stop();
        localUpdates.clearAll();

        new OpenChat(config);
        const fromDevice = new MessageContextMap<Record<string, StoredFailedMessage>>();
        fromDevice.set(context, stored);
        localUpdates.initialiseFailedMessages(fromDevice, true);
        expect(queuedIds()).toEqual([messageId]);

        setOnline(true);
        answers.push({
            kind: "success",
            timestamp: BigInt(Date.now()),
            messageIndex: 1,
            eventIndex: 1,
        });
        const before = sent.length;
        queues[queues.length - 1].start();
        await vi.waitFor(() => expect(sent.length).toBe(before + 1));
        return sent[before];
    }

    test("invariant 1 (#10811): it carries the mentions it was queued with", async () => {
        setup(true);
        const client = new OpenChat(config);
        setOnline(false);
        answers.push(CommonResponses.offline());
        await client.sendMessage(context, "hello", false, undefined, [bob], "prompt");
        await vi.waitFor(() => expect(queuedIds()).toHaveLength(1));
        const [id] = queuedIds();

        const resent = await reloadAndComeOnline(id);

        expect(resent.event.event.messageId).toBe(id);
        expect(resent.mentioned).toEqual([bob]);
    });

    test("invariant 2 (#10811): in a chat with rules, it's sent with the rules version accepted when it was queued", async () => {
        setup(false);
        const client = new OpenChat(config);
        setOnline(false);
        answers.push(CommonResponses.offline());
        void client.sendMessage(context, "hello", false, undefined, [], "prompt");
        await vi.waitFor(() => expect(rulesPrompt()).toBeDefined());
        rulesPrompt()?.resolve(true);
        await vi.waitFor(() => expect(queuedIds()).toHaveLength(1));
        const [id] = queuedIds();

        const resent = await reloadAndComeOnline(id);

        expect(resent.event.event.messageId).toBe(id);
        expect(resent.acceptedRules?.chat).toBe(1);
        // not asked again
        expect(rulesPrompt()).toBeUndefined();
    });
});
