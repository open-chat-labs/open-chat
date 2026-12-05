import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

vi.hoisted(() => {
    // An app store build: restrictedContent.ts reads the flag as the client loads
    vi.stubEnv("OC_APP_STORE", "true");
    // A store the client builds at import time reads the screen width through
    // matchMedia, which jsdom does not provide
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
    ChatMap,
    ModerationFlags,
    Stream,
    subscribe,
    type CommunityIdentifier,
    type CommunitySummary,
    type GroupChatIdentifier,
    type GroupChatSummary,
    type WorkerRequest,
} from "@shared";
import type { OpenChatConfig } from "./config";
import { OpenChat } from "./openchat";
import {
    chatsInitialisedStore,
    chatSummariesStore,
    communitiesStore,
    routeStore,
    serverGroupChatsStore,
} from "./state";
import { WorkerAgent } from "./workerAgent";

// A link to a restricted (Adult or Offensive) group or community in an app store build: the client
// turns it away with `restrictedContent`, which every tree shows as "Content not available", and
// loads nothing of it.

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

// a valid principal, as a hand-typed community id is checked for one
const communityId: CommunityIdentifier = {
    kind: "community",
    communityId: "rrkah-fqaaa-aaaaa-aaaaq-cai",
};
const groupId: GroupChatIdentifier = { kind: "group_chat", groupId: "ryjl3-tyaaa-aaaaa-aaaba-cai" };

function restrictedCommunity(): CommunitySummary {
    return {
        kind: "community",
        id: communityId,
        moderationFlags: ModerationFlags.Adult,
        channels: [],
        membership: { index: 0 },
    } as unknown as CommunitySummary;
}

function restrictedGroup(): GroupChatSummary {
    return {
        kind: "group_chat",
        id: groupId,
        moderationFlags: ModerationFlags.Offensive,
        frozen: false,
    } as unknown as GroupChatSummary;
}

describe("a store build's link to restricted content", () => {
    let client: OpenChat;
    let turnedAway: number;
    let unsubscribe: () => void;

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        vi.spyOn(console, "debug").mockImplementation(() => {});
        vi.spyOn(console, "log").mockImplementation(() => {});
        chatsInitialisedStore.set(true);
        client = new OpenChat(config());
        turnedAway = 0;
        unsubscribe = subscribe("restrictedContent", () => turnedAway++);

        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation(
            (() => new Stream(() => {})) as never,
        );
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
            switch (req.kind) {
                case "getCommunitySummary":
                    return Promise.resolve(restrictedCommunity());
                case "getPublicGroupSummary":
                    return Promise.resolve({ kind: "success", group: restrictedGroup() });
                default:
                    return new Promise(() => {});
            }
        }) as never);
    });

    afterEach(() => {
        unsubscribe();
        client.pauseEventLoop();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        serverGroupChatsStore.set(new ChatMap<GroupChatSummary>());
        chatsInitialisedStore.set(false);
    });

    /** #10846 invariant 2: opening a restricted community by link shows "Content not available" */
    test("to a community is turned away, and the community isn't previewed", async () => {
        expect(await client.setSelectedCommunity(communityId)).toBe(false);

        expect(turnedAway).toBe(1);
        expect(communitiesStore.value.get(communityId)).toBeUndefined();
    });

    /** #10846 invariant 2: opening a restricted group by link shows "Content not available" */
    test("to a group is turned away, and the group isn't previewed", async () => {
        await client.setSelectedChat(groupId);

        expect(turnedAway).toBe(1);
        expect(chatSummariesStore.value.get(groupId)).toBeUndefined();
    });

    /** #10846 invariant 2: a restricted group the user is in is turned away too */
    test("to a group the user is in is turned away", async () => {
        routeStore.set({
            kind: "global_chat_selected_route",
            scope: { kind: "chats" },
            chatId: groupId,
            chatType: "group_chat",
            open: false,
        });
        serverGroupChatsStore.set(ChatMap.fromList([restrictedGroup()]));
        // the user's own group, so it's the member check that turns it away, not the preview's
        expect(chatSummariesStore.value.get(groupId)).toBeDefined();
        vi.mocked(WorkerAgent.prototype.send).mockImplementation(((req: WorkerRequest) =>
            req.kind === "getPublicGroupSummary"
                ? Promise.reject(new Error("a member's group isn't previewed"))
                : new Promise(() => {})) as never);

        await client.setSelectedChat(groupId);

        expect(turnedAway).toBe(1);
    });
});
