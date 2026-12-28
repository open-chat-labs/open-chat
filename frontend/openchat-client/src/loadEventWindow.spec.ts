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
    ChatMap,
    Stream,
    subscribe,
    type ChatEvent,
    type EventsResponse,
    type EventWrapper,
    type GroupChatSummary,
    type Message,
} from "@shared";
import type { OpenChatConfig } from "./config";
import { OpenChat } from "./openchat";
import {
    routeStore,
    selectedThreadIdStore,
    serverEventsStore,
    serverGroupChatsStore,
    serverThreadEventsStore,
} from "./state";
import { connectionUnusableChanged } from "./stores/network";
import { selectedChatIdStore } from "./state";
import { startChatVisit } from "./state/selectedChat";
import { CatchUpGate } from "./utils/eventWindowTarget";
import { WorkerAgent } from "./workerAgent";

// Invariants from #9358 (chat selection focused message jitter):
//   1. a message window load announces its target before any of its events
//      are applied: loadEventWindow publishes loadingMessageWindow with the
//      context and message index
//   4. (client side) a window load that ends without a window publishes
//      loadedMessageWindow with an undefined message index, so the list can
//      reveal itself

class FakeWorker {
    onmessage: ((ev: MessageEvent) => void) | undefined;
    postMessage() {}
    addEventListener() {}
}

const chatId = { kind: "group_chat" as const, groupId: "aaaaa-aa" };

function groupChat(): GroupChatSummary {
    return {
        kind: "group_chat",
        id: chatId,
        name: "g",
        description: "",
        public: true,
        minVisibleEventIndex: 0,
        minVisibleMessageIndex: 0,
        latestEventIndex: 40,
        latestMessageIndex: 20,
        latestMessage: messageEvent(20, 40),
        membership: { role: 1, archived: false, lapsed: false },
        gateConfig: { gate: { kind: "no_gate" }, expiry: undefined },
        permissions: {},
        level: "group",
        eventsTTL: undefined,
        eventsTtlLastUpdated: 0n,
        lastUpdated: 0n,
        memberCount: 1,
        subtype: undefined,
        frozen: false,
        dateLastPinned: undefined,
        messagesVisibleToNonMembers: false,
        localUserIndex: "",
        isInvited: false,
        historyVisible: true,
        blobReference: undefined,
        blobData: undefined,
    } as unknown as GroupChatSummary;
}

function messageEvent(messageIndex: number, index: number) {
    return {
        index,
        timestamp: BigInt(1000 + index),
        expiresAt: undefined,
        event: {
            kind: "message",
            messageIndex,
            messageId: BigInt(100 + messageIndex),
            sender: "user1",
            content: { kind: "text_content", text: `m${messageIndex}` },
            reactions: [],
            tips: {},
            edited: false,
            forwarded: false,
            deleted: false,
            blockLevelMarkdown: false,
        },
    };
}

function config(): OpenChatConfig {
    return {
        mobileLayout: "v1",
        websiteVersion: "test",
        logger: { error: vi.fn(), debug: vi.fn(), warn: vi.fn(), log: vi.fn() },
        proposalBotCanister: "aaaaa-aa",
    } as unknown as OpenChatConfig;
}

describe("loadEventWindow announces its target (#9358)", () => {
    let client: OpenChat;

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        vi.spyOn(console, "debug").mockImplementation(() => {});
        // the events of a window go to the selected chat's store
        routeStore.set({
            kind: "global_chat_selected_route",
            scope: { kind: "chats" },
            chatId,
            chatType: "group_chat",
            open: false,
        });
        const chats = new ChatMap<GroupChatSummary>();
        chats.set(chatId, groupChat());
        serverGroupChatsStore.set(chats);
        client = new OpenChat(config());
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        // a new visit to whatever is selected, which starts with no events
        startChatVisit(selectedChatIdStore.value);
    });

    // invariant 1
    test("publishes loadingMessageWindow before the window's events are applied", async () => {
        const order: string[] = [];
        const unsubs = [
            subscribe("loadingMessageWindow", ({ context, messageIndex }) => {
                order.push(`announce:${context.chatId.kind}:${messageIndex}`);
            }),
            serverEventsStore.subscribe((events) => {
                if (events.length > 0) order.push(`events:${events.length}`);
            }),
        ];
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation(() => {
            order.push("stream");
            const resp: EventsResponse<ChatEvent> = {
                events: [messageEvent(4, 10), messageEvent(5, 11), messageEvent(6, 12)],
                expiredEventRanges: [],
                latestEventIndex: 40,
            } as unknown as EventsResponse<ChatEvent>;
            // the client subscribes after construction: resolve on a later tick
            return new Stream((resolve) => setTimeout(() => resolve(resp, true), 0)) as never;
        });

        client.loadEventWindow(chatId, 5, undefined, true);
        await new Promise((r) => setTimeout(r, 10));

        expect(order[0]).toBe("announce:group_chat:5");
        expect(order.indexOf("stream")).toBeGreaterThan(0);
        expect(order.some((o) => o.startsWith("events:"))).toBe(true);
        expect(order.indexOf("announce:group_chat:5")).toBeLessThan(
            order.findIndex((o) => o.startsWith("events:")),
        );
        unsubs.forEach((u) => u());
    });

    // invariant 4 (client side)
    test("a failed window load publishes loadedMessageWindow without a message index", async () => {
        const loaded: (number | undefined)[] = [];
        const unsub = subscribe("loadedMessageWindow", ({ messageIndex }) => {
            loaded.push(messageIndex);
        });
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation(
            () =>
                new Stream((_resolve, reject) =>
                    setTimeout(() => reject(new Error("offline")), 0),
                ) as never,
        );

        // not an initial load: no fallback to the latest messages follows
        await client.loadEventWindow(chatId, 5, undefined, false);

        expect(loaded).toEqual([undefined]);
        unsub();
    });
});

// #10789: on a cold load the cached summary arrives first, and a link to a message posted since
// it was written is past its latest message
describe("loadEventWindow past the summary's latest message (#10789)", () => {
    let client: OpenChat;
    let requested: number[];

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        vi.spyOn(console, "debug").mockImplementation(() => {});
        routeStore.set({
            kind: "global_chat_selected_route",
            scope: { kind: "chats" },
            chatId,
            chatType: "group_chat",
            open: false,
        });
        const chats = new ChatMap<GroupChatSummary>();
        chats.set(chatId, groupChat());
        serverGroupChatsStore.set(chats);
        client = new OpenChat(config());
        requested = [];
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation((req) => {
            if (req.kind === "chatEventsWindow") requested.push(req.messageIndex);
            const resp = {
                events: [],
                expiredEventRanges: [],
                latestEventIndex: 40,
            } as unknown as EventsResponse<ChatEvent>;
            return new Stream((resolve) => setTimeout(() => resolve(resp, true), 0)) as never;
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        startChatVisit(selectedChatIdStore.value);
    });

    function freshSummary(latestMessageIndex: number, latestEventIndex: number) {
        const chats = new ChatMap<GroupChatSummary>();
        chats.set(chatId, {
            ...groupChat(),
            latestEventIndex,
            latestMessageIndex,
            latestMessage: messageEvent(latestMessageIndex, latestEventIndex),
        } as unknown as GroupChatSummary);
        serverGroupChatsStore.set(chats);
    }

    test("caught up: the target moves down to the latest message, as it always has", async () => {
        const wait = vi.spyOn(CatchUpGate.prototype, "whenCaughtUp");
        await client.loadEventWindow(chatId, 30, undefined, false);
        expect(wait).not.toHaveBeenCalled();
        expect(requested).toEqual([20]);
    });

    test("not caught up: a target within the chat loads at once", async () => {
        vi.spyOn(CatchUpGate.prototype, "caughtUp", "get").mockReturnValue(false);
        const wait = vi.spyOn(CatchUpGate.prototype, "whenCaughtUp");
        await client.loadEventWindow(chatId, 5, undefined, false);
        expect(wait).not.toHaveBeenCalled();
        expect(requested).toEqual([5]);
    });

    test("not caught up: a target past the latest message waits for the fresh summary", async () => {
        vi.spyOn(CatchUpGate.prototype, "caughtUp", "get").mockReturnValue(false);
        let caughtUp: () => void = () => {};
        vi.spyOn(CatchUpGate.prototype, "whenCaughtUp").mockReturnValue(
            new Promise((resolve) => (caughtUp = resolve)),
        );
        const announced: number[] = [];
        const unsub = subscribe("loadingMessageWindow", ({ messageIndex }) =>
            announced.push(messageIndex),
        );

        const load = client.loadEventWindow(chatId, 30, undefined, false);
        await new Promise((r) => setTimeout(r, 10));
        // nothing loads against the stale summary, but the target is announced
        expect(requested).toEqual([]);
        expect(announced).toEqual([30]);

        freshSummary(35, 70);
        caughtUp();
        expect(await load).toBe(30);
        expect(requested).toEqual([30]);
        unsub();
    });

    test("a target past even the fresh summary's latest message moves down to it", async () => {
        vi.spyOn(CatchUpGate.prototype, "caughtUp", "get").mockReturnValue(false);
        vi.spyOn(CatchUpGate.prototype, "whenCaughtUp").mockResolvedValue();

        const load = client.loadEventWindow(chatId, 30, undefined, false);
        // the catch-up brings a fresh summary, still short of the target
        freshSummary(25, 50);
        expect(await load).toBe(25);
        expect(requested).toEqual([25]);
    });

    test("nothing loads if the user moved on while it waited", async () => {
        vi.spyOn(CatchUpGate.prototype, "caughtUp", "get").mockReturnValue(false);
        let caughtUp: () => void = () => {};
        vi.spyOn(CatchUpGate.prototype, "whenCaughtUp").mockReturnValue(
            new Promise((resolve) => (caughtUp = resolve)),
        );

        const load = client.loadEventWindow(chatId, 30, undefined, false);
        await new Promise((r) => setTimeout(r, 0));
        // a new visit: the selection the load was for has gone
        startChatVisit(selectedChatIdStore.value);
        caughtUp();
        expect(await load).toBeUndefined();
        expect(requested).toEqual([]);
    });

    test("a newer load in the same chat while it waits wins: the waiting one loads nothing", async () => {
        vi.spyOn(CatchUpGate.prototype, "caughtUp", "get").mockReturnValue(false);
        let caughtUp: () => void = () => {};
        vi.spyOn(CatchUpGate.prototype, "whenCaughtUp").mockReturnValue(
            new Promise((resolve) => (caughtUp = resolve)),
        );
        const announced: number[] = [];
        const unsub = subscribe("loadingMessageWindow", ({ messageIndex }) =>
            announced.push(messageIndex),
        );

        const stale = client.loadEventWindow(chatId, 30, undefined, false);
        await new Promise((r) => setTimeout(r, 0));
        // a pinned message, say: within the chat, so it loads at once
        expect(await client.loadEventWindow(chatId, 5, undefined, false)).toBe(5);
        expect(requested).toEqual([5]);

        freshSummary(35, 70);
        caughtUp();
        expect(await stale).toBeUndefined();
        expect(requested).toEqual([5]);
        expect(announced).toEqual([30, 5]);
        unsub();
    });

    test("a waiting load superseded by another still in flight ends with it", async () => {
        vi.spyOn(CatchUpGate.prototype, "caughtUp", "get").mockReturnValue(false);
        let caughtUp: () => void = () => {};
        vi.spyOn(CatchUpGate.prototype, "whenCaughtUp").mockReturnValue(
            new Promise((resolve) => (caughtUp = resolve)),
        );

        const first = client.loadEventWindow(chatId, 30, undefined, true);
        const second = client.loadEventWindow(chatId, 30, undefined, false);
        freshSummary(35, 70);
        caughtUp();
        const order: string[] = [];
        await Promise.all([
            first.then(() => order.push("first")),
            second.then(() => order.push("second")),
        ]);
        // only the newer one loads, and the older one doesn't end before it
        expect(requested).toEqual([30]);
        expect(order).toEqual(["second", "first"]);
    });

    test("if the fresh summary drops the chat, the announced window ends without a target", async () => {
        vi.spyOn(CatchUpGate.prototype, "caughtUp", "get").mockReturnValue(false);
        let caughtUp: () => void = () => {};
        vi.spyOn(CatchUpGate.prototype, "whenCaughtUp").mockReturnValue(
            new Promise((resolve) => (caughtUp = resolve)),
        );
        const loaded: (number | undefined)[] = [];
        const unsub = subscribe("loadedMessageWindow", ({ messageIndex }) =>
            loaded.push(messageIndex),
        );

        const load = client.loadEventWindow(chatId, 30, undefined, false);
        await new Promise((r) => setTimeout(r, 0));
        // removed from the group while away
        serverGroupChatsStore.set(new ChatMap<GroupChatSummary>());
        caughtUp();
        expect(await load).toBeUndefined();
        expect(loaded).toEqual([undefined]);
        expect(requested).toEqual([]);
        unsub();
    });

    test("a waiting load whose newer one ends without announcing ends its own announcement", async () => {
        vi.spyOn(CatchUpGate.prototype, "caughtUp", "get").mockReturnValue(false);
        let caughtUp: () => void = () => {};
        vi.spyOn(CatchUpGate.prototype, "whenCaughtUp").mockReturnValue(
            new Promise((resolve) => (caughtUp = resolve)),
        );
        const loaded: (number | undefined)[] = [];
        const unsub = subscribe("loadedMessageWindow", ({ messageIndex }) =>
            loaded.push(messageIndex),
        );

        const waiting = client.loadEventWindow(chatId, 30, undefined, false);
        await new Promise((r) => setTimeout(r, 0));
        // a newer load with no target to announce
        expect(await client.loadEventWindow(chatId, -1, undefined, false)).toBeUndefined();
        caughtUp();
        expect(await waiting).toBeUndefined();
        expect(loaded).toEqual([undefined]);
        expect(requested).toEqual([]);
        unsub();
    });

    test("offline, it doesn't wait: nothing fresher can come", async () => {
        vi.spyOn(CatchUpGate.prototype, "caughtUp", "get").mockReturnValue(false);
        const wait = vi.spyOn(CatchUpGate.prototype, "whenCaughtUp");
        connectionUnusableChanged(true);
        try {
            expect(await client.loadEventWindow(chatId, 30, undefined, false)).toBe(20);
        } finally {
            connectionUnusableChanged(false);
        }
        expect(wait).not.toHaveBeenCalled();
        expect(requested).toEqual([20]);
    });

    test("a catch-up that never settles gives up after 15s, and the target moves down", async () => {
        vi.useFakeTimers();
        try {
            // the real wait, on a catch-up that never settles
            vi.spyOn(CatchUpGate.prototype, "caughtUp", "get").mockReturnValue(false);
            const announced: number[] = [];
            const unsub = subscribe("loadingMessageWindow", ({ messageIndex }) =>
                announced.push(messageIndex),
            );

            const load = client.loadEventWindow(chatId, 30, undefined, false);
            await vi.advanceTimersByTimeAsync(14_999);
            expect(requested).toEqual([]);
            expect(announced).toEqual([30]);

            await vi.advanceTimersByTimeAsync(1);
            await vi.advanceTimersByTimeAsync(10);
            expect(await load).toBe(20);
            expect(announced).toEqual([30, 20]);
            expect(requested).toEqual([20]);
            unsub();
        } finally {
            vi.useRealTimers();
        }
    });
});

// Sending a message while a jump to an older one loads: the window, landing afterwards, replaced
// the events, the message just sent among them
describe("cancelEventWindows", () => {
    let client: OpenChat;
    let respond: Map<number, (events: unknown[], final?: boolean) => void>;

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        vi.spyOn(console, "debug").mockImplementation(() => {});
        // nobody answers the worker's calls here, and a window waits for its users
        vi.spyOn(OpenChat.prototype, "getMissingUsers").mockResolvedValue(undefined as never);
        routeStore.set({
            kind: "global_chat_selected_route",
            scope: { kind: "chats" },
            chatId,
            chatType: "group_chat",
            open: false,
        });
        const chats = new ChatMap<GroupChatSummary>();
        chats.set(chatId, groupChat());
        serverGroupChatsStore.set(chats);
        client = new OpenChat(config());
        respond = new Map();
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation((req) => {
            return new Stream((resolve) => {
                if (req.kind !== "chatEventsWindow") return;
                respond.set(req.messageIndex, (events, final = true) =>
                    resolve(
                        {
                            events,
                            expiredEventRanges: [],
                            latestEventIndex: 40,
                        } as unknown as EventsResponse<ChatEvent>,
                        final,
                    ),
                );
            }) as never;
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        startChatVisit(selectedChatIdStore.value);
    });

    const loadedIndexes = () => serverEventsStore.value.map((e) => e.index);

    async function atTheLatest() {
        const load = client.loadEventWindow(chatId, 20);
        respond.get(20)!([messageEvent(19, 39), messageEvent(20, 40)]);
        await load;
    }

    test("the window doesn't replace the events, and nothing is published about it", async () => {
        await atTheLatest();
        const loaded = vi.fn();
        const unsub = subscribe("loadedMessageWindow", loaded);

        // two jumps, the first superseded by the second
        const loads = [client.loadEventWindow(chatId, 5), client.loadEventWindow(chatId, 8)];
        client.cancelEventWindows(chatId);
        respond.get(5)!([messageEvent(5, 11)]);
        respond.get(8)!([messageEvent(8, 14)]);

        expect(await Promise.all(loads)).toEqual([undefined, undefined]);
        expect(loadedIndexes()).toEqual([39, 40]);
        expect(loaded).not.toHaveBeenCalled();
        unsub();
    });

    test("one that answers after the window loaded instead doesn't replace it", async () => {
        const older = client.loadEventWindow(chatId, 5);
        client.cancelEventWindows(chatId);
        await atTheLatest();
        respond.get(5)!([messageEvent(5, 11)]);

        expect(await older).toBeUndefined();
        expect(loadedIndexes()).toEqual([39, 40]);
    });

    test("it ends with the window loaded instead", async () => {
        const order: string[] = [];
        const older = client.loadEventWindow(chatId, 5).then(() => order.push("older"));
        client.cancelEventWindows(chatId);
        const latest = client.loadEventWindow(chatId, 20).then(() => order.push("latest"));
        respond.get(5)!([messageEvent(5, 11)]);
        await new Promise((r) => setTimeout(r, 5));
        expect(order).toEqual([]);
        respond.get(20)!([messageEvent(20, 40)]);
        await Promise.all([older, latest]);
        expect(order).toEqual(["latest", "older"]);
    });
});

// Replying in a thread with an older window of its replies loaded
describe("a thread's window that doesn't join the replies loaded", () => {
    let client: OpenChat;
    const root = {
        ...messageEvent(3, 9),
        event: {
            ...messageEvent(3, 9).event,
            thread: { numberOfReplies: 200, latestEventIndex: 199 },
        },
    } as unknown as EventWrapper<Message>;

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        vi.spyOn(console, "debug").mockImplementation(() => {});
        // nobody answers the worker's calls here, and a window waits for its users
        vi.spyOn(OpenChat.prototype, "getMissingUsers").mockResolvedValue(undefined as never);
        vi.spyOn(console, "log").mockImplementation(() => {});
        const chats = new ChatMap<GroupChatSummary>();
        chats.set(chatId, groupChat());
        serverGroupChatsStore.set(chats);
        routeStore.set({
            kind: "global_chat_selected_route",
            scope: { kind: "chats" },
            chatId,
            chatType: "group_chat",
            open: false,
        });
        client = new OpenChat(config());
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation((req) => {
            const i = req.kind === "chatEventsWindow" ? req.messageIndex : 0;
            const resp = {
                events: [messageEvent(i - 1, i - 1), messageEvent(i, i)],
                expiredEventRanges: [],
                latestEventIndex: 199,
            } as unknown as EventsResponse<ChatEvent>;
            return new Stream((resolve) => setTimeout(() => resolve(resp, true), 0)) as never;
        });
        selectedThreadIdStore.set({ chatId, threadRootMessageIndex: 3 });
    });

    afterEach(() => {
        selectedThreadIdStore.set(undefined);
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        startChatVisit(selectedChatIdStore.value);
    });

    const loadedIndexes = () => serverThreadEventsStore.value.map((e) => e.index);

    test("is left out unless it's asked to replace them", async () => {
        await client.loadEventWindow(chatId, 20, root);
        await client.loadEventWindow(chatId, 199, root);
        expect(loadedIndexes()).toEqual([19, 20]);

        await client.loadEventWindow(chatId, 199, root, false, true);
        expect(loadedIndexes()).toEqual([198, 199]);
    });

    test("one that joins them is added, though asked to replace", async () => {
        await client.loadEventWindow(chatId, 20, root);
        await client.loadEventWindow(chatId, 22, root, false, true);
        expect(loadedIndexes()).toEqual([19, 20, 21, 22]);
    });
});

// #10789 re-review: a deep link into A waits, the user goes to B and follows another link back
// into A, which waits too. The same catch-up wakes both: the first visit's empty chat check
// must not run against the second visit's store while its window is still loading.
describe("a waiting deep link's visit that has ended (#10789)", () => {
    const chatB = { kind: "group_chat" as const, groupId: "bbbbb-bb" };
    let client: OpenChat;
    let logger: OpenChatConfig["logger"];

    function route(id: typeof chatId, messageIndex?: number) {
        routeStore.set({
            kind: "global_chat_selected_route",
            scope: { kind: "chats" },
            chatId: id,
            chatType: "group_chat",
            messageIndex,
            open: false,
        });
    }

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        vi.spyOn(console, "debug").mockImplementation(() => {});
        route(chatId);
        const chats = new ChatMap<GroupChatSummary>();
        chats.set(chatId, groupChat());
        chats.set(chatB, { ...groupChat(), id: chatB } as unknown as GroupChatSummary);
        serverGroupChatsStore.set(chats);
        const cfg = config();
        logger = cfg.logger;
        client = new OpenChat(cfg);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        startChatVisit(selectedChatIdStore.value);
    });

    test("doesn't check the later visit for an empty chat", async () => {
        vi.spyOn(CatchUpGate.prototype, "caughtUp", "get").mockReturnValue(false);
        let caughtUp: () => void = () => {};
        const settled = new Promise<void>((resolve) => (caughtUp = resolve));
        vi.spyOn(CatchUpGate.prototype, "whenCaughtUp").mockReturnValue(settled);
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation((req) => {
            // the window comes a while after the catch-up; everything else at once
            const delay = req.kind === "chatEventsWindow" ? 50 : 0;
            const events = req.kind === "chatEventsWindow" ? [messageEvent(30, 60)] : [];
            const resp = {
                events,
                expiredEventRanges: [],
                latestEventIndex: 70,
            } as unknown as EventsResponse<ChatEvent>;
            return new Stream((resolve) => setTimeout(() => resolve(resp, true), delay)) as never;
        });
        const previous: unknown[] = [];
        const unsub = subscribe("loadedPreviousMessages", (args) => previous.push(args));

        route(chatId, 30);
        await client.setSelectedChat(chatId, 30);
        route(chatB);
        await client.setSelectedChat(chatB);
        await new Promise((r) => setTimeout(r, 10));
        previous.length = 0;
        route(chatId, 30);
        await client.setSelectedChat(chatId, 30);

        // the catch-up brings A's fresh summary, with the linked message
        const chats = new ChatMap<GroupChatSummary>();
        chats.set(chatId, {
            ...groupChat(),
            latestEventIndex: 70,
            latestMessageIndex: 35,
            latestMessage: messageEvent(35, 70),
        } as unknown as GroupChatSummary);
        chats.set(chatB, { ...groupChat(), id: chatB } as unknown as GroupChatSummary);
        serverGroupChatsStore.set(chats);
        caughtUp();
        await new Promise((r) => setTimeout(r, 100));

        expect(previous).toEqual([]);
        expect(logger.error).not.toHaveBeenCalledWith(
            expect.stringContaining("still_empty_after_load"),
            expect.anything(),
            expect.anything(),
        );
        expect(serverEventsStore.value.map((e) => e.index)).toEqual([60]);
        unsub();
    });
});
