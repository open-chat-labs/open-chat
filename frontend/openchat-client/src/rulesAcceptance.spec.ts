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

import {
    applyRulesAgreedChange,
    CommunityMap,
    ErrorCode,
    ROLE_MEMBER,
    Stream,
    anonymousUser,
    type ChannelIdentifier,
    type ChannelSummary,
    type ChatEvent,
    type CommunityDetailsResponse,
    type CommunityIdentifier,
    type CommunitySummary,
    type EnhancedReplyContext,
    type EventsResponse,
    type GroupChatDetailsResponse,
    type Message,
    type RulesAcceptanceResolver,
    type SendMessageResponse,
    type VersionedRules,
    type WorkerRequest,
    withRulesAgreed,
} from "@shared";
import type { OpenChatConfig } from "./config";
import { OpenChat } from "./openchat";
import {
    currentUserStore,
    localUpdates,
    routeStore,
    selectedServerChatStore,
    selectedServerCommunityStore,
    serverCommunitiesStore,
    selectedChatIdStore,
} from "./state";
import { ChatDetailsState } from "./state/chat/serverDetails";
import { CommunityDetailsState } from "./state/community/server";
import { captureRulesAcceptanceStore } from "./stores/rules";
import { rulesAgreedOnJoiningStore } from "./stores/rulesAgreedOnJoining";
import { currentChatVisit, startChatVisit } from "./state/selectedChat";
import { mostRecentStore } from "./stores/throttling";
import { rulesAcceptedInSessionStore } from "./stores/rulesAcceptedInSession";
import { noRulesAccepted } from "./utils/rulesAccepted";
import { WorkerAgent } from "./workerAgent";

// What the user agreed to as they joined, as the client holds it once read from the cache
function recordRulesAgreedOnJoining(
    chatKey: string,
    chatText: string,
    communityId: string | undefined,
    communityText: string | undefined,
) {
    rulesAgreedOnJoiningStore.set(
        withRulesAgreed(
            rulesAgreedOnJoiningStore.value,
            { key: chatKey, text: chatText },
            communityId !== undefined && communityText !== undefined
                ? { id: communityId, text: communityText }
                : undefined,
            Date.now(),
        ),
    );
}

// Sending a message to a chat or community whose rules the user hasn't accepted first asks them
// to accept those rules. Forwarding a message sends it as soon as the chat it's forwarded to
// opens, before that chat's details (which hold its rules) have loaded, so it waits for them.

class FakeWorker {
    onmessage: ((ev: MessageEvent) => void) | undefined;
    postMessage() {}
    addEventListener() {}
}

function config(): OpenChatConfig {
    return {
        mobileLayout: "v1",
        websiteVersion: "test",
        logger: { error: vi.fn(), debug: vi.fn(), warn: vi.fn(), log: vi.fn() },
        proposalBotCanister: "aaaaa-aa",
    } as unknown as OpenChatConfig;
}

const rules = (text: string): VersionedRules => ({ text, enabled: true, version: 1 });
const noRules: VersionedRules = { text: "", enabled: false, version: 0 };

const here: CommunityIdentifier = { kind: "community", communityId: "aaaaa-aa" };
const elsewhere: CommunityIdentifier = { kind: "community", communityId: "bbbbb-bb" };
const channel = (community: CommunityIdentifier, channelId: number): ChannelIdentifier => ({
    kind: "channel",
    communityId: community.communityId,
    channelId,
});
const from = channel(here, 1);
const sameCommunity = channel(here, 2);
const otherCommunity = channel(elsewhere, 3);

function community(id: CommunityIdentifier, channels: ChannelIdentifier[], rulesAccepted: boolean) {
    return {
        kind: "community",
        id,
        channels: channels.map(
            (c) =>
                ({
                    kind: "channel",
                    id: c,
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
                        rulesAccepted: false,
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
                }) as unknown as ChannelSummary,
        ),
        membership: { role: ROLE_MEMBER, archived: false, pinned: [], index: 0, rulesAccepted },
        lastUpdated: 0n,
    } as unknown as CommunitySummary;
}

function chatDetails(id: ChannelIdentifier, chatRules: VersionedRules, timestamp = 0n) {
    return new ChatDetailsState(
        id,
        timestamp,
        new Map(),
        new Set(),
        new Set(),
        new Set(),
        new Map(),
        new Map(),
        new Map(),
        chatRules,
    );
}

function communityDetails(id: CommunityIdentifier, communityRules: VersionedRules, timestamp = 0n) {
    return new CommunityDetailsState(
        id,
        timestamp,
        new Map(),
        new Map(),
        new Set(),
        new Set(),
        new Set(),
        new Set(),
        new Map(),
        communityRules,
    );
}

// The prompt to accept the rules, if one is showing
function rulesPrompt(): RulesAcceptanceResolver | undefined {
    let resolver: RulesAcceptanceResolver | undefined;
    captureRulesAcceptanceStore.subscribe((r) => (resolver = r))();
    return resolver;
}

function select(id: ChannelIdentifier) {
    const communityId: CommunityIdentifier = { kind: "community", communityId: id.communityId };
    routeStore.set({
        kind: "selected_channel_route",
        scope: { kind: "community", id: communityId },
        communityId,
        chatId: id,
        open: false,
    });
}

describe("accepting the rules before sending a message", () => {
    let client: OpenChat;
    let sent: WorkerRequest[];
    // The rules the worker loads for the channel forwarded to, and for its community
    let channelRules: VersionedRules;
    let communityRules: VersionedRules;
    // What the worker answers a send with, or "hold" for a send still on its way
    let sendResponse: SendMessageResponse | "hold";

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        vi.spyOn(console, "debug").mockImplementation(() => {});
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        sent = [];
        channelRules = noRules;
        communityRules = noRules;
        sendResponse = { kind: "failure" };
        // the sends of the tests before don't throttle these
        mostRecentStore.set([]);
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation(((req: WorkerRequest) => {
            if (req.kind !== "sendMessage") {
                // The events of the chat being opened
                const events = {
                    events: [],
                    expiredEventRanges: [],
                    latestEventIndex: 0,
                } as unknown as EventsResponse<ChatEvent>;
                return new Stream((resolve) => setTimeout(() => resolve(events, true), 0));
            }
            sent.push(req);
            const response = sendResponse;
            return {
                subscribe: ({ onResult }: { onResult: (r: unknown) => void }) => {
                    if (response === "hold") return;
                    queueMicrotask(() => onResult([response, req.event.event]));
                },
            };
        }) as never);
        // The details arrive later, as they would from the network, the community's last as
        // those of a large community might
        const reply = <T>(value: T, ms = 0) =>
            new Promise<T>((r) => setTimeout(() => r(value), ms));
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
            switch (req.kind) {
                case "getGroupDetails":
                    return reply({
                        members: [],
                        blockedUsers: new Set(),
                        invitedUsers: new Set(),
                        pinnedMessages: new Map(),
                        rules: channelRules,
                        timestamp: 1n,
                        bots: [],
                        webhooks: [],
                    } satisfies GroupChatDetailsResponse);
                case "getCommunityDetails":
                    return reply(
                        {
                            kind: "success",
                            members: [],
                            blockedUsers: new Set(),
                            invitedUsers: new Set(),
                            rules: communityRules,
                            lastUpdated: 1n,
                            userGroups: new Map(),
                            referrals: new Set(),
                            bots: [],
                        } satisfies CommunityDetailsResponse,
                        20,
                    );
                case "getUsers":
                    return Promise.resolve({ users: [], deletedUserIds: new Set() });
                case "updateRulesAgreedOnJoining":
                    return Promise.resolve(rulesAgreedOnJoiningStore.value);
                default:
                    return new Promise(() => {});
            }
        }) as never);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        currentUserStore.set(anonymousUser());
        captureRulesAcceptanceStore.set(undefined);
        rulesAgreedOnJoiningStore.set({ chats: new Map(), communities: new Map() });
        rulesAcceptedInSessionStore.set(noRulesAccepted());
        currentChatVisit()?.setDetails(undefined);
        selectedServerCommunityStore.set(undefined);
        serverCommunitiesStore.set(new CommunityMap());
        // a new visit to whatever is selected, which starts with no events
        startChatVisit(selectedChatIdStore.value);
        localUpdates.draftMessages.delete({ chatId: otherCommunity });
        // rules marked as still to accept by a refused send
        localUpdates.clearAll();
    });

    function setup(communityRulesAccepted: boolean, otherCommunityRulesAccepted = true) {
        const communities = new CommunityMap<CommunitySummary>();
        communities.set(here, community(here, [from, sameCommunity], communityRulesAccepted));
        communities.set(
            elsewhere,
            community(elsewhere, [otherCommunity], otherCommunityRulesAccepted),
        );
        serverCommunitiesStore.set(communities);
        client = new OpenChat(config());

        // The channel the message is forwarded from has rules, which the user has accepted
        select(from);
        currentChatVisit()?.setDetails(chatDetails(from, rules("the rules of the channel")));
        selectedServerCommunityStore.set(communityDetails(here, rules("the rules here")));
    }

    function forwardTo(id: ChannelIdentifier) {
        select(id);
        return client.sendMessageWithContent(
            { chatId: id },
            { kind: "text_content", text: "hello" },
            false,
            [],
            true,
        );
    }

    // Forwards the message as the app does: the route changes to the channel, which selects its
    // community and then the channel, and the message is sent as soon as the channel opens
    async function forwardToAnotherCommunity() {
        select(otherCommunity);
        await client.setSelectedCommunity(elsewhere);
        await client.setSelectedChat(otherCommunity);
        return client.sendMessageWithContent(
            { chatId: otherCommunity },
            { kind: "text_content", text: "hello" },
            false,
            [],
            true,
        );
    }

    function rulesShown(): string {
        return client.combineRulesText(
            selectedServerChatStore.value?.rules,
            selectedServerCommunityStore.value?.rules,
        );
    }

    test("the rules of the chat forwarded from aren't asked to be accepted", async () => {
        setup(true);

        await forwardTo(otherCommunity);

        expect(rulesPrompt()).toBeUndefined();
        expect(sent.map((r) => r.kind)).toEqual(["sendMessage"]);
    });

    test("the community's rules are asked to be accepted before the chat's details load", async () => {
        setup(false);
        // Nothing loads the chat's details here, as when loading them failed, or for a message
        // sent from the composer before they've loaded

        const outcome = forwardTo(sameCommunity);
        await vi.waitFor(() => expect(rulesPrompt()).toBeDefined());
        expect(
            client.combineRulesText(
                selectedServerChatStore.value?.rules,
                selectedServerCommunityStore.value?.rules,
            ),
        ).toBe("the rules here");
        rulesPrompt()?.resolve(false);

        expect((await outcome).kind).toBe("failure");
        expect(sent).toEqual([]);
    });

    test("forwarding to a channel asks for its rules to be accepted before sending", async () => {
        setup(true);
        channelRules = rules("the rules of the channel forwarded to");

        const outcome = forwardToAnotherCommunity();
        await vi.waitFor(() => expect(rulesPrompt()).toBeDefined());
        expect(sent).toEqual([]);
        expect(rulesShown()).toBe("the rules of the channel forwarded to");
        rulesPrompt()?.resolve(true);
        await outcome;

        expect(sent).toHaveLength(1);
        expect(sent[0]).toMatchObject({
            kind: "sendMessage",
            acceptedRules: { chat: 1, community: undefined },
        });
    });

    test("forwarding to a channel asks for its community's rules to be accepted before sending", async () => {
        setup(true, false);
        communityRules = rules("the rules there");

        const outcome = forwardToAnotherCommunity();
        await vi.waitFor(() => expect(rulesPrompt()).toBeDefined());
        expect(sent).toEqual([]);
        expect(rulesShown()).toBe("the rules there");
        rulesPrompt()?.resolve(true);
        await outcome;

        expect(sent).toHaveLength(1);
        expect(sent[0]).toMatchObject({
            kind: "sendMessage",
            acceptedRules: { chat: undefined, community: 1 },
        });
    });

    test("rules agreed to on joining are accepted by the first send without asking", async () => {
        setup(true, false);
        channelRules = rules("the rules of the channel joined");
        communityRules = rules("the rules there");
        recordRulesAgreedOnJoining(
            "bbbbb-bb_3",
            "the rules of the channel joined",
            elsewhere.communityId,
            "the rules there",
        );

        await forwardToAnotherCommunity();

        expect(rulesPrompt()).toBeUndefined();
        expect(sent).toHaveLength(1);
        expect(sent[0]).toMatchObject({
            kind: "sendMessage",
            acceptedRules: { chat: 1, community: 1 },
        });
    });

    test("rules changed since they were agreed to on joining are asked about", async () => {
        setup(true);
        channelRules = rules("the rules of the channel, changed");
        recordRulesAgreedOnJoining(
            "bbbbb-bb_3",
            "the rules of the channel joined",
            undefined,
            undefined,
        );

        const outcome = forwardToAnotherCommunity();
        await vi.waitFor(() => expect(rulesPrompt()).toBeDefined());
        expect(sent).toEqual([]);
        rulesPrompt()?.resolve(false);

        expect((await outcome).kind).toBe("failure");
    });

    // The worker answers a leave when the test says, and changes the cached agreements as the
    // agent does
    function answerLeaves() {
        const send = vi.mocked(WorkerAgent.prototype.send);
        const inner = send.getMockImplementation();
        let answer: (resp: { kind: "success" | "failure" }) => void = () => {};
        send.mockImplementation(((req: WorkerRequest) => {
            switch (req.kind) {
                case "leaveGroup":
                    return new Promise((resolve) => (answer = resolve));
                case "updateRulesAgreedOnJoining":
                    return Promise.resolve(
                        applyRulesAgreedChange(
                            rulesAgreedOnJoiningStore.value,
                            req.change,
                            req.now,
                        ),
                    );
                default:
                    return inner?.(req);
            }
        }) as never);
        return { send, answer: (kind: "success" | "failure") => answer({ kind }) };
    }

    test("leaving forgets the rules agreed to on joining, once the leave goes through", async () => {
        setup(true);
        recordRulesAgreedOnJoining(
            "left-group",
            "the rules of the group joined",
            undefined,
            undefined,
        );
        recordRulesAgreedOnJoining("kept-group", "the rules of another", undefined, undefined);
        const { send, answer } = answerLeaves();

        const left = client.leaveGroup({ kind: "group_chat", groupId: "left-group" });
        expect(rulesAgreedOnJoiningStore.value.chats.has("left-group")).toBe(true);
        answer("success");
        await left;

        await vi.waitFor(() =>
            expect([...rulesAgreedOnJoiningStore.value.chats.keys()]).toEqual(["kept-group"]),
        );
        expect(send).toHaveBeenCalledWith(
            expect.objectContaining({
                kind: "updateRulesAgreedOnJoining",
                change: { kind: "forget", chatKey: "left-group", communityId: undefined },
            }),
        );
    });

    test("a leave that fails keeps the rules agreed to on joining", async () => {
        setup(true);
        recordRulesAgreedOnJoining(
            "stay-group",
            "the rules of the group joined",
            undefined,
            undefined,
        );
        const { send, answer } = answerLeaves();

        const left = client.leaveGroup({ kind: "group_chat", groupId: "stay-group" });
        answer("failure");
        expect(await left).toBe("failure");

        expect(rulesAgreedOnJoiningStore.value.chats.has("stay-group")).toBe(true);
        expect(send).not.toHaveBeenCalledWith(
            expect.objectContaining({ kind: "updateRulesAgreedOnJoining" }),
        );
    });

    // Another send to the channel forwarded to
    function sendAgain() {
        return client.sendMessageWithContent(
            { chatId: otherCommunity },
            { kind: "text_content", text: "and again" },
            false,
            [],
            true,
        );
    }

    // Accepts the channel's rules for a first send, which the worker answers with `sendResponse`
    // (never, held: the first send is left on its way)
    async function acceptAndSend() {
        setup(true);
        channelRules = rules("the rules of the channel forwarded to");
        void forwardToAnotherCommunity();
        await vi.waitFor(() => expect(rulesPrompt()).toBeDefined());
        rulesPrompt()?.resolve(true);
        await vi.waitFor(() => expect(sent).toHaveLength(1));
    }

    test("a send while the one that accepted the rules is on its way isn't asked again (#10899)", async () => {
        sendResponse = "hold";
        await acceptAndSend();

        // the chat's membership doesn't say they're accepted until the first send is answered
        void sendAgain();
        await vi.waitFor(() => expect(sent).toHaveLength(2));

        expect(rulesPrompt()).toBeUndefined();
        // it carries them too, in case it arrives first
        expect(sent[1]).toMatchObject({
            kind: "sendMessage",
            acceptedRules: { chat: 1, community: undefined },
        });
    });

    test("rules accepted for a send that failed for another reason aren't asked again", async () => {
        await acceptAndSend();

        void sendAgain();
        await vi.waitFor(() => expect(sent).toHaveLength(2));

        expect(rulesPrompt()).toBeUndefined();
        expect(sent[1]).toMatchObject({ acceptedRules: { chat: 1, community: undefined } });
    });

    test("a newer version of the rules than the one accepted is asked about", async () => {
        sendResponse = "hold";
        await acceptAndSend();
        currentChatVisit()?.setDetails(
            chatDetails(otherCommunity, { text: "changed", enabled: true, version: 2 }),
        );

        const second = sendAgain();
        await vi.waitFor(() => expect(rulesPrompt()).toBeDefined());
        expect(sent).toHaveLength(1);
        rulesPrompt()?.resolve(false);

        expect((await second).kind).toBe("failure");
    });

    const sendSucceeded: SendMessageResponse = {
        kind: "success",
        timestamp: 1n,
        messageIndex: 1,
        eventIndex: 1,
        expiresAt: undefined,
    };

    const refused: SendMessageResponse = {
        kind: "error",
        code: ErrorCode.ChatRulesNotAccepted,
        message: undefined,
    };

    test("rules a send was refused for are asked about again", async () => {
        sendResponse = refused;
        await acceptAndSend();

        const second = sendAgain();
        await vi.waitFor(() => expect(rulesPrompt()).toBeDefined());
        expect(sent).toHaveLength(1);
        rulesPrompt()?.resolve(false);

        expect((await second).kind).toBe("failure");
    });

    test("a send refused for the rules while carrying none forgets the version accepted before", async () => {
        sendResponse = "hold";
        // version 1 accepted
        await acceptAndSend();
        // the first send went, and the membership says they're accepted
        syncChannel(true, 1n);
        // the rules have changed to version 2, which the client hasn't seen: the next send, which
        // carries none, is refused
        sendResponse = refused;
        await sendAgain();
        expect(sent[1]).toMatchObject({ kind: "sendMessage", acceptedRules: undefined });

        const third = sendAgain();
        await vi.waitFor(() => expect(rulesPrompt()).toBeDefined());
        expect(sent).toHaveLength(2);
        rulesPrompt()?.resolve(false);

        expect((await third).kind).toBe("failure");
    });

    // The channel's summary as the sync brings it, as of `lastUpdated`
    function syncChannel(rulesAccepted: boolean, lastUpdated: bigint) {
        serverCommunitiesStore.update((m) => {
            const synced = community(elsewhere, [otherCommunity], true);
            const [c] = synced.channels;
            synced.channels = [
                { ...c, lastUpdated, membership: { ...c.membership, rulesAccepted } },
            ];
            m.set(elsewhere, synced);
            return m;
        });
    }

    // Version 1 accepted by a send that went, then the details bring version 2, as of 5
    async function acceptedThenChanged() {
        sendResponse = sendSucceeded;
        await acceptAndSend();
        // its outcome is handled
        await new Promise((r) => setTimeout(r, 0));
        currentChatVisit()?.setDetails(
            chatDetails(otherCommunity, { text: "changed", enabled: true, version: 2 }, 5n),
        );
    }

    test.each([
        { title: "the sync says they need accepting", rulesAccepted: false, lastUpdated: 5n },
        {
            title: "the membership is from before the new rules",
            rulesAccepted: true,
            lastUpdated: 4n,
        },
    ])(
        "newer rules than the ones a send accepted are asked for before sending: $title (#10900)",
        async ({ rulesAccepted, lastUpdated }) => {
            await acceptedThenChanged();
            syncChannel(rulesAccepted, lastUpdated);

            const second = sendAgain();
            await vi.waitFor(() => expect(rulesPrompt()).toBeDefined());
            expect(sent).toHaveLength(1);
            rulesPrompt()?.resolve(false);

            expect((await second).kind).toBe("failure");
        },
    );

    test("newer rules accepted on another device aren't asked for once the chat has synced (#10954)", async () => {
        await acceptedThenChanged();
        syncChannel(true, 5n);

        void sendAgain();
        await vi.waitFor(() => expect(sent).toHaveLength(2));

        expect(rulesPrompt()).toBeUndefined();
        expect(sent[1]).toMatchObject({ kind: "sendMessage", acceptedRules: undefined });
    });

    test("a community's newer rules accepted on another device aren't asked for once it has synced (#10954)", async () => {
        setup(true);
        await forwardToAnotherCommunity();
        rulesAcceptedInSessionStore.set({
            chats: new Map(),
            communities: new Map([[elsewhere.communityId, 1]]),
        });
        selectedServerCommunityStore.set(
            communityDetails(elsewhere, { text: "changed", enabled: true, version: 2 }, 5n),
        );
        serverCommunitiesStore.update((m) =>
            m.set(elsewhere, {
                ...community(elsewhere, [otherCommunity], true),
                lastUpdated: 5n,
            }),
        );

        void sendAgain();
        await vi.waitFor(() => expect(sent).toHaveLength(2));

        expect(rulesPrompt()).toBeUndefined();
        expect(sent[1]).toMatchObject({ kind: "sendMessage", acceptedRules: undefined });
    });

    test("a community's rules accepted by a send and its channel's agreed to on joining aren't asked for", async () => {
        setup(true, false);
        channelRules = rules("the rules of the channel joined");
        communityRules = rules("the rules there");
        rulesAcceptedInSessionStore.set({
            chats: new Map(),
            communities: new Map([[elsewhere.communityId, 1]]),
        });
        recordRulesAgreedOnJoining(
            "bbbbb-bb_3",
            "the rules of the channel joined",
            undefined,
            undefined,
        );

        void forwardToAnotherCommunity();
        await vi.waitFor(() => expect(sent).toHaveLength(1));

        expect(rulesPrompt()).toBeUndefined();
        expect(sent[0]).toMatchObject({
            kind: "sendMessage",
            acceptedRules: { chat: 1, community: 1 },
        });
    });

    test("a community's rules just accepted by a send aren't asked for on joining its channels", async () => {
        setup(false);
        rulesAcceptedInSessionStore.set({
            chats: new Map(),
            communities: new Map([[here.communityId, 1]]),
        });
        const [target] = community(here, [channel(here, 9)], false).channels;
        const send = vi.mocked(WorkerAgent.prototype.send);
        const inner = send.getMockImplementation();
        send.mockImplementation(((req: WorkerRequest) =>
            req.kind === "getRulesBeforeJoining"
                ? Promise.resolve({
                      kind: "success",
                      text: req.id.kind === "community" ? "the rules here" : undefined,
                  })
                : inner?.(req)) as never);

        expect(await client.rulesToAcceptBeforeJoining(target)).toBeUndefined();

        // changed since
        selectedServerCommunityStore.set(
            communityDetails(here, { text: "changed", enabled: true, version: 2 }),
        );
        expect((await client.rulesToAcceptBeforeJoining(target))?.community).toBeDefined();
    });

    test("leaving and joining again asks for the rules again", async () => {
        sendResponse = "hold";
        await acceptAndSend();
        const { answer } = answerLeaves();

        const left = client.leaveGroup(otherCommunity);
        answer("success");
        expect(await left).toBe("success");
        // joined again: the channel shows again, its membership not having accepted the rules
        localUpdates.chats.update((m) => {
            m.clear();
            return m;
        });

        const again = sendAgain();
        await vi.waitFor(() => expect(rulesPrompt()).toBeDefined());
        expect(sent).toHaveLength(1);
        rulesPrompt()?.resolve(false);

        expect((await again).kind).toBe("failure");
    });

    test("forwarding to a channel with no rules sends it without asking", async () => {
        setup(true);

        await forwardToAnotherCommunity();

        expect(rulesPrompt()).toBeUndefined();
        expect(sent).toHaveLength(1);
        expect(sent[0]).toMatchObject({ kind: "sendMessage", acceptedRules: undefined });
    });

    test("forwarding isn't asked to accept the rules of a chat opened while it waits", async () => {
        setup(true);
        channelRules = rules("the rules of the channel forwarded to");
        select(otherCommunity);
        await client.setSelectedCommunity(elsewhere);
        await client.setSelectedChat(otherCommunity);
        client.forwardMessage({ chatId: otherCommunity }, {
            content: { kind: "text_content", text: "hello" },
            blockLevelMarkdown: false,
            ogPreviews: [],
        } as unknown as Message);

        // The user goes back before the details of the channel forwarded to have loaded
        select(from);
        currentChatVisit()?.setDetails(chatDetails(from, rules("the rules of the channel")));
        await vi.waitFor(() => expect(sent).toHaveLength(1));

        expect(rulesPrompt()).toBeUndefined();
        expect(sent[0]).toMatchObject({ kind: "sendMessage", acceptedRules: undefined });
    });

    test("forwarding leaves the draft of the chat forwarded to alone", async () => {
        setup(true);
        const draft = { chatId: otherCommunity };

        const outcome = forwardToAnotherCommunity();
        // What the user types into the chat forwarded to while the message waits to be sent
        localUpdates.draftMessages.setTextContent(draft, "and another thing");
        localUpdates.draftMessages.setReplyingTo(draft, {
            sourceContext: draft,
        } as unknown as EnhancedReplyContext);
        await outcome;
        // The message is added to the chat, and its draft cleared, after a timeout
        await new Promise((r) => setTimeout(r, 0));

        expect(sent).toHaveLength(1);
        expect(sent[0]).toMatchObject({
            kind: "sendMessage",
            event: { event: { repliesTo: undefined } },
        });
        expect(localUpdates.draftMessages.value.get(draft)?.textContent).toBe("and another thing");
    });
});
