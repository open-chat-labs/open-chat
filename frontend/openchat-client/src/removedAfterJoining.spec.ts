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
    anonymousUser,
    ChatMap,
    CommonResponses,
    CommunityMap,
    ErrorCode,
    ROLE_MEMBER,
    ROLE_NONE,
    Stream,
    subscribe,
    type ChannelSummary,
    type CommunitySummary,
    type GroupChatSummary,
    type UpdatesResult,
    type WorkerRequest,
} from "@shared";
import { OpenChat } from "./openchat";
import { localUpdates } from "./state/localUpdates";
import {
    chatSummariesStore,
    communitiesStore,
    currentUserStore,
    routeStore,
    serverCommunitiesStore,
    serverGroupChatsStore,
} from "./state";
import type { OpenChatConfig } from "./config";
import { WorkerAgent } from "./workerAgent";

const chatId = { kind: "group_chat" as const, groupId: "rdmx6-jaaaa-aaaaa-aaadq-cai" };
const communityId = { kind: "community" as const, communityId: "dgegb-daaaa-aaaar-arlhq-cai" };
const channelId = {
    kind: "channel" as const,
    communityId: communityId.communityId,
    channelId: 1,
};

class FakeWorker {
    onmessage: ((ev: MessageEvent) => void) | undefined;
    postMessage() {}
    addEventListener() {}
}

type Role = typeof ROLE_MEMBER | typeof ROLE_NONE;

function summary(role: Role) {
    return {
        name: "g",
        public: false,
        membership: { role, joined: 5n, archived: false, lapsed: false },
        gateConfig: { gate: { kind: "no_gate" } },
        localUserIndex: "lui",
        lastUpdated: 1n,
        latestEventIndex: 1,
        minVisibleEventIndex: 0,
        minVisibleMessageIndex: 0,
        isInvited: false,
    };
}

const group = (role: Role) =>
    ({
        ...summary(role),
        kind: "group_chat",
        id: chatId,
        level: "group",
    }) as unknown as GroupChatSummary;

const community = (role: Role) =>
    ({
        ...summary(role),
        kind: "community",
        id: communityId,
        level: "community",
        userGroups: new Map(),
        channels: [
            { ...summary(role), kind: "channel", id: channelId, level: "channel" },
        ] as unknown as ChannelSummary[],
    }) as unknown as CommunitySummary;

// #11308: the worker's cache had no row for the chat when the user was removed from it
describe("a removal from a chat the user has only just joined", () => {
    let client: OpenChat;
    let worker: FakeWorker;
    let version: number;
    let updates: Partial<UpdatesResult>;
    // what the chat itself answers when it's asked whether the user has gone
    let gone: boolean;
    let asked: number;
    let preview: unknown;
    let invalidated: number;
    let unsubscribe: () => void;

    const settle = () => vi.advanceTimersByTimeAsync(10);

    // the worker announces that its cache has changed, and the client pulls what did
    async function chatsUpdate(u: Partial<UpdatesResult>) {
        updates = u;
        const event = { subkind: "sync_head", userId: "me", version: ++version };
        worker.onmessage?.({ data: { kind: "worker_event", event } } as MessageEvent);
        await settle();
    }

    beforeEach(async () => {
        vi.useFakeTimers();
        vi.spyOn(console, "debug").mockImplementation(() => {});
        worker = new FakeWorker();
        vi.stubGlobal(
            "Worker",
            vi.fn(function () {
                return worker;
            }),
        );
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        localUpdates.clearAll();
        version = 0;
        gone = false;
        asked = 0;
        preview = { kind: "success", group: group(ROLE_NONE) };
        invalidated = 0;
        unsubscribe = subscribe("selectedChatInvalid", () => invalidated++);
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation(((req: WorkerRequest) => {
            if (req.kind !== "getUpdates") return new Stream(() => {});
            // seeds the sync cursor; the fold stops at once at a suspension change
            const seed = { userId: "me", version, updates: { suspensionChanged: false } };
            return new Stream((resolve) => setTimeout(() => resolve(seed as never, true), 0));
        }) as never);
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
            switch (req.kind) {
                case "joinGroup":
                    // joining a channel joins its community
                    return Promise.resolve(
                        req.chatId.kind === "channel"
                            ? {
                                  kind: "success_joined_community",
                                  community: community(ROLE_MEMBER),
                              }
                            : { kind: "success", group: group(ROLE_MEMBER) },
                    );
                case "joinCommunity":
                    return Promise.resolve({ kind: "success", community: community(ROLE_MEMBER) });
                case "confirmRemoved":
                    asked++;
                    return Promise.resolve(gone);
                case "getCommunitySummary":
                    return Promise.resolve(preview);
                case "getPublicGroupSummary":
                    return Promise.resolve(preview);
                case "getUsers":
                    return Promise.resolve({ users: [], deletedUserIds: new Set() });
                case "syncSince":
                    return Promise.resolve({
                        userId: "me",
                        version,
                        updates: {
                            directChatsAddedUpdated: [],
                            directChatsRemoved: [],
                            groupsAddedUpdated: [],
                            groupsRemoved: [],
                            communitiesAddedUpdated: [],
                            communitiesRemoved: [],
                            updatedEvents: new Map(),
                            newAchievements: [],
                            ...updates,
                        },
                    });
                default:
                    return new Promise(() => {});
            }
        }) as never);

        client = new OpenChat({
            mobileLayout: "v1",
            websiteVersion: "test",
            logger: { error: vi.fn(), debug: vi.fn(), warn: vi.fn(), log: vi.fn() },
            proposalBotCanister: "aaaaa-aa",
        } as unknown as OpenChatConfig);
        client.resumeEventLoop();
        await settle();
        client.pauseEventLoop();
    });

    afterEach(() => {
        unsubscribe();
        vi.clearAllTimers();
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        localUpdates.clearAll();
        currentUserStore.set(anonymousUser());
        serverGroupChatsStore.set(new ChatMap<GroupChatSummary>());
        serverCommunitiesStore.set(new CommunityMap<CommunitySummary>());
        routeStore.set({ kind: "home_route", scope: { kind: "chats" } });
    });

    async function openGroup() {
        routeStore.set({
            kind: "global_chat_selected_route",
            scope: { kind: "chats" },
            chatType: "group_chat",
            chatId,
            open: false,
        });
        // not awaited: it waits for the chat's details, which never come here
        void client.setSelectedChat(chatId);
        await settle();
    }

    // invariant 1
    test("a group just joined goes, and is closed, once the group says so too", async () => {
        await openGroup();
        expect(await client.joinGroup(group(ROLE_NONE))).toEqual({ kind: "success" });

        gone = true;
        await chatsUpdate({ groupsRemoved: [chatId.groupId] });

        expect(chatSummariesStore.value.has(chatId)).toBe(false);
        expect(invalidated).toBe(1);
    });

    // invariant 1
    test("a community just joined goes, and its open channel is closed", async () => {
        localUpdates.addCommunityPreview(community(ROLE_NONE));
        routeStore.set({
            kind: "selected_channel_route",
            scope: { kind: "community", id: communityId },
            communityId,
            chatId: channelId,
            open: false,
        });
        void client.setSelectedChat(channelId);
        expect(await client.joinCommunity(community(ROLE_NONE))).toEqual({ kind: "success" });
        expect(chatSummariesStore.value.has(channelId)).toBe(true);

        gone = true;
        await chatsUpdate({ communitiesRemoved: [communityId.communityId] });

        expect(communitiesStore.value.has(communityId)).toBe(false);
        expect(chatSummariesStore.value.has(channelId)).toBe(false);
        expect(invalidated).toBe(1);
    });

    // invariant 1
    test("a chat whose replica is behind the removal is asked again, for a minute at most", async () => {
        await client.joinGroup(group(ROLE_NONE));
        await chatsUpdate({ groupsRemoved: [chatId.groupId] });
        expect(chatSummariesStore.value.has(chatId)).toBe(true);
        gone = true;
        await vi.advanceTimersByTimeAsync(5_000);
        expect(chatSummariesStore.value.has(chatId)).toBe(false);

        gone = false;
        await client.joinGroup(group(ROLE_NONE));
        await chatsUpdate({ groupsRemoved: [chatId.groupId] });
        await vi.advanceTimersByTimeAsync(60_000);
        const askedInAMinute = asked;
        await vi.advanceTimersByTimeAsync(600_000);
        expect(asked).toBe(askedInAMinute);
        expect(chatSummariesStore.value.has(chatId)).toBe(true);
    });

    // invariant 1: the copy joining makes is held for a minute, over the synced one
    test("a community removed just after its first sync goes at once", async () => {
        await client.joinCommunity(community(ROLE_NONE));
        await chatsUpdate({ communitiesAddedUpdated: [community(ROLE_MEMBER)] });
        await chatsUpdate({ communitiesRemoved: [communityId.communityId] });
        expect(communitiesStore.value.has(communityId)).toBe(false);
        expect(chatSummariesStore.value.has(channelId)).toBe(false);
    });

    // invariant 2
    test.each<[string, () => Promise<unknown>]>([
        ["joined", () => client.joinCommunity(community(ROLE_NONE))],
        ["joined through a channel", () => client.joinGroup(community(ROLE_NONE).channels[0])],
        [
            "opened and found joined, on another device say",
            () => {
                preview = community(ROLE_MEMBER);
                return client.setSelectedCommunity(communityId);
            },
        ],
    ])("a community just %s survives an older removal", async (_, join) => {
        await join();
        await chatsUpdate({ communitiesRemoved: [communityId.communityId] });
        await vi.advanceTimersByTimeAsync(10_000);
        expect(communitiesStore.value.get(communityId)?.membership.role).toBe(ROLE_MEMBER);
    });

    // invariant 1: joined, then the app reloaded; a public one still answers someone it removed
    test("a public community opened and found joined goes once it says the user has gone", async () => {
        preview = community(ROLE_MEMBER);
        await client.setSelectedCommunity(communityId);
        gone = true;
        await chatsUpdate({ communitiesRemoved: [communityId.communityId] });
        expect(communitiesStore.value.has(communityId)).toBe(false);
    });

    // invariant 2
    test("a group just joined stays while updates don't list it, or report an older removal", async () => {
        await openGroup();
        await client.joinGroup(group(ROLE_NONE));

        await chatsUpdate({});
        // they had left it, then joined again
        await chatsUpdate({ groupsRemoved: [chatId.groupId] });
        await vi.advanceTimersByTimeAsync(10_000);
        expect(chatSummariesStore.value.get(chatId)?.membership.role).toBe(ROLE_MEMBER);
        expect(invalidated).toBe(0);

        // the sync has the join: the next removal it reports is from after it
        await chatsUpdate({ groupsAddedUpdated: [group(ROLE_MEMBER)] });
        await chatsUpdate({ groupsRemoved: [chatId.groupId] });
        expect(chatSummariesStore.value.has(chatId)).toBe(false);
        expect(invalidated).toBe(1);
    });

    // invariant 3: joined, then the app reloaded before a sync had the group
    test("a group open as a preview is closed once the user is removed and it turns them away", async () => {
        await openGroup();
        expect(client.isPreviewing(chatId)).toBe(true);

        preview = CommonResponses.failure();
        await chatsUpdate({ groupsRemoved: [chatId.groupId] });
        // not being reachable isn't being turned away
        expect(chatSummariesStore.value.has(chatId)).toBe(true);

        preview = { kind: "error", code: ErrorCode.InitiatorNotInChat };
        await vi.advanceTimersByTimeAsync(5_000);
        expect(chatSummariesStore.value.has(chatId)).toBe(false);
        expect(invalidated).toBe(1);
    });

    // invariant 3
    test("a community held as a preview goes once the user is removed and it turns them away", async () => {
        localUpdates.addCommunityPreview(community(ROLE_NONE));
        preview = CommonResponses.failure();
        await chatsUpdate({ communitiesRemoved: [communityId.communityId] });
        expect(communitiesStore.value.has(communityId)).toBe(false);
    });

    // invariant 2
    test("a preview the user may still see stays, whatever removal is reported", async () => {
        await openGroup();
        await chatsUpdate({ groupsRemoved: [chatId.groupId] });
        await vi.advanceTimersByTimeAsync(60_000);
        expect(client.isPreviewing(chatId)).toBe(true);
        expect(invalidated).toBe(0);
    });
});
