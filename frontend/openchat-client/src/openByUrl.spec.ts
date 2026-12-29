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
    ROLE_MEMBER,
    ROLE_NONE,
    Stream,
    subscribe,
    type ChatIdentifier,
    type GroupChatSummary,
    type UpdatesResult,
    type WorkerRequest,
} from "@shared";
import type { OpenChatConfig } from "./config";
import { OpenChat } from "./openchat";
import { chatSummariesStore, currentUserStore, routeStore, serverGroupChatsStore } from "./state";
import { localUpdates } from "./state/localUpdates";
import { WorkerAgent } from "./workerAgent";

// A chat opened from its URL (a link, a notification, a reload) that isn't in the chat list yet.

const groupId = { kind: "group_chat" as const, groupId: "rdmx6-jaaaa-aaaaa-aaadq-cai" };
const dmId = { kind: "direct_chat" as const, userId: "someone-new" };

class FakeWorker {
    onmessage: ((ev: MessageEvent) => void) | undefined;
    postMessage() {}
    addEventListener() {}
}

const frozenGroup = (role: typeof ROLE_MEMBER | typeof ROLE_NONE) =>
    ({
        kind: "group_chat",
        id: groupId,
        level: "group",
        name: "g",
        public: true,
        frozen: true,
        membership: { role, joined: 5n, archived: false, lapsed: false },
        gateConfig: { gate: { kind: "no_gate" } },
        localUserIndex: "lui",
        lastUpdated: 1n,
        latestEventIndex: 1,
        minVisibleEventIndex: 0,
        minVisibleMessageIndex: 0,
        isInvited: false,
    }) as unknown as GroupChatSummary;

describe("a chat opened by its URL before it's in the list", () => {
    let client: OpenChat;
    let worker: FakeWorker;
    let notFound: number;
    let navigations: string[];
    let groupsAdded: GroupChatSummary[];
    // ends the session's first chats pass
    let endFirstPass: () => void;
    let unsubscribes: (() => void)[];

    const settle = () => vi.advanceTimersByTimeAsync(10);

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
        notFound = 0;
        navigations = [];
        groupsAdded = [];
        unsubscribes = [
            subscribe("notFound", () => notFound++),
            subscribe("navigateTo", ({ url }) => navigations.push(url)),
        ];
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation(((req: WorkerRequest) => {
            if (req.kind !== "getUpdates") return new Stream(() => {});
            // the cached chats, which have neither chat; the fold stops at once at a suspension
            // change
            const cached = { userId: "me", version: 0, updates: { suspensionChanged: false } };
            return new Stream((resolve) => {
                setTimeout(() => resolve(cached as never, false), 0);
                endFirstPass = () => resolve(undefined as never, true);
            });
        }) as never);
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
            switch (req.kind) {
                case "getPublicGroupSummary":
                    return Promise.resolve({ kind: "success", group: frozenGroup(ROLE_NONE) });
                case "getUsers":
                    return Promise.resolve({
                        users: req.users.userGroups
                            .flatMap((g) => g.users)
                            .map((userId) => ({ kind: "user", userId, username: userId })),
                        deletedUserIds: new Set(),
                    });
                case "syncSince":
                    return Promise.resolve({
                        userId: "me",
                        version: 1,
                        updates: {
                            directChatsAddedUpdated: [],
                            directChatsRemoved: [],
                            groupsAddedUpdated: groupsAdded,
                            groupsRemoved: [],
                            communitiesAddedUpdated: [],
                            communitiesRemoved: [],
                            updatedEvents: new Map(),
                            newAchievements: [],
                        } as unknown as UpdatesResult,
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
        unsubscribes.forEach((u) => u());
        vi.clearAllTimers();
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        localUpdates.clearAll();
        currentUserStore.set(anonymousUser());
        serverGroupChatsStore.set(new ChatMap<GroupChatSummary>());
        routeStore.set({ kind: "home_route", scope: { kind: "chats" } });
    });

    async function open(chatId: ChatIdentifier) {
        routeStore.set({
            kind: "global_chat_selected_route",
            scope: { kind: "chats" },
            chatType: chatId.kind as "group_chat" | "direct_chat",
            chatId,
            open: false,
        } as never);
        // not awaited: it waits for the chat's details, which never come here
        void client.setSelectedChat(chatId);
        await settle();
    }

    /** #11494 invariants 1 and 2: the DM opens, and nothing navigates, which would close a dialog
     * opened over it meanwhile. */
    test("a new direct chat opens without navigating to where the user already is", async () => {
        await open(dmId);

        expect(chatSummariesStore.value.get(dmId)).toBeDefined();
        expect(navigations).toEqual([]);
        expect(notFound).toBe(0);
    });

    /** #11511 invariant 1 */
    test("a platform moderator can open a frozen group they aren't in", async () => {
        currentUserStore.set({ ...anonymousUser(), userId: "me", isPlatformModerator: true });
        await open(groupId);

        expect(chatSummariesStore.value.get(groupId)?.membership.role).toBe(ROLE_NONE);
        expect(notFound).toBe(0);
    });

    /** #11511 invariant 2 */
    test("someone who has just joined a group sees it once the chats bring it, though it's frozen", async () => {
        await open(groupId);

        groupsAdded = [frozenGroup(ROLE_MEMBER)];
        const event = { subkind: "sync_head", userId: "me", version: 1 };
        worker.onmessage?.({ data: { kind: "worker_event", event } } as MessageEvent);
        endFirstPass();
        await settle();

        expect(chatSummariesStore.value.get(groupId)?.membership.role).toBe(ROLE_MEMBER);
        expect(notFound).toBe(0);
    });

    /** #11511 invariant 3 */
    test("anyone else is told a frozen group isn't found, and doesn't see it", async () => {
        await open(groupId);
        endFirstPass();
        await settle();

        expect(notFound).toBe(1);
        expect(chatSummariesStore.value.get(groupId)).toBeUndefined();
    });

    test("someone who has moved on from a frozen group isn't told it's not found", async () => {
        await open(groupId);
        routeStore.set({ kind: "home_route", scope: { kind: "chats" } });
        endFirstPass();
        await settle();

        expect(notFound).toBe(0);
    });
});
