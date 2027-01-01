import type { ChatIdentifier, GroupChatIdentifier, QueuedSendExtras } from "@shared";
import { MAX_MISSING, setConnectionUnusable } from "@shared";
import type { Principal } from "@icp-sdk/core/principal";
import { afterAll, afterEach, beforeAll, describe, expect, onTestFinished, test, vi } from "vitest";
import { ChatsDb, createCacheKey } from "./chatsDb";

const chatId: GroupChatIdentifier = { kind: "group_chat", groupId: "gid" };
const WEBSITE_VERSION = "2.0.2210";

beforeAll(() => {
    // jsdom has no IndexedDB, so provide just enough of IDBKeyRange for the code under test.
    if (globalThis.IDBKeyRange === undefined) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (globalThis as any).IDBKeyRange = {
            bound: (lower: string, upper: string) => ({ lower, upper }),
        };
    }
});

type Range = { lower: string; upper: string };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function messageEvent(index: number, messageIndex: number): any {
    return {
        kind: "event",
        index,
        timestamp: BigInt(index),
        expiresAt: undefined,
        event: { kind: "message", messageIndex, messageId: BigInt(index), content: {} },
    };
}

/**
 * A tiny stand-in for the idb database. `entries` is keyed by cache key; a bounded `get`
 * returns the first entry within the bound in key order (which is what IndexedDB does).
 * Both the explicit transaction api and the implicit `db.get` / `db.getFromIndex` helpers
 * are modelled, and each opened transaction (implicit or explicit) is counted.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function fakeDb(entries: Record<string, any>, byMessageIdx: Record<string, any> = {}) {
    const state = { transactions: 0 };
    const keys = Object.keys(entries).sort();
    const boundedGet = (range: Range) =>
        Promise.resolve(entries[keys.find((k) => k >= range.lower && k <= range.upper) ?? ""]);
    const indexGet = (key: string) => Promise.resolve(byMessageIdx[key]);
    const store = {
        get: boundedGet,
        index: (_name: string) => ({ get: indexGet }),
        openCursor: (range: Range, direction: "next" | "prev") => {
            const found = keys.filter((k) => k >= range.lower && k <= range.upper);
            if (direction === "prev") found.reverse();
            let at = 0;
            return Promise.resolve({
                get value() {
                    return entries[found[at]];
                },
                advance: (by: number) => {
                    at += by;
                    return Promise.resolve();
                },
            });
        },
    };
    const db = {
        transaction(_storeName: string, _mode: string) {
            state.transactions++;
            return { store, objectStore: (_n: string) => store, done: Promise.resolve() };
        },
        get(_storeName: string, range: Range) {
            state.transactions++;
            return boundedGet(range);
        },
        getFromIndex(_storeName: string, _indexName: string, key: string) {
            state.transactions++;
            return indexGet(key);
        },
    };
    return { db, state };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function chatsDbWith(entries: Record<string, any>, byMessageIdx: Record<string, any> = {}) {
    const { db, state } = fakeDb(entries, byMessageIdx);
    const chatsDb = new ChatsDb({ toString: () => "principal" } as Principal, WEBSITE_VERSION);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (chatsDb as any).getDb = () => Promise.resolve(db);
    return { chatsDb, state };
}

function key(index: number, threadRootMessageIndex?: number): string {
    return createCacheKey({ chatId: chatId as ChatIdentifier, threadRootMessageIndex }, index);
}

describe("getCachedEventsByIndex", () => {
    test("returns cached events and records the missing indexes", async () => {
        const { chatsDb, state } = chatsDbWith({
            [key(1)]: messageEvent(1, 1),
            [key(3)]: messageEvent(3, 3),
        });

        const [result, missing, dirty] = await chatsDb.getCachedEventsByIndex([1, 2, 3], {
            chatId: chatId as ChatIdentifier,
            threadRootMessageIndex: undefined,
        });

        expect(result.events.map((e) => e.index)).toEqual([1, 3]);
        expect(result.expiredEventRanges).toEqual([]);
        expect(result.latestEventIndex).toBe(undefined);
        expect([...missing]).toEqual([2]);
        expect([...dirty]).toEqual([]);
        expect(state.transactions).toBe(1);
    });

    test("collects dirty event indexes", async () => {
        const dirtyEvent = { ...messageEvent(2, 2), dirty: true };
        const { chatsDb } = chatsDbWith({ [key(2)]: dirtyEvent });

        const [result, missing, dirty] = await chatsDb.getCachedEventsByIndex([2], {
            chatId: chatId as ChatIdentifier,
            threadRootMessageIndex: undefined,
        });

        expect(result.events.map((e) => e.index)).toEqual([2]);
        expect([...missing]).toEqual([]);
        expect([...dirty]).toEqual([2]);
    });

    test("returns expired event ranges separately", async () => {
        const { chatsDb } = chatsDbWith({
            [key(5)]: { kind: "expired_events_range", start: 4, end: 6 },
        });

        const [result, missing] = await chatsDb.getCachedEventsByIndex([5], {
            chatId: chatId as ChatIdentifier,
            threadRootMessageIndex: undefined,
        });

        expect(result.events).toEqual([]);
        expect(result.expiredEventRanges).toEqual([
            { kind: "expired_events_range", start: 4, end: 6 },
        ]);
        expect([...missing]).toEqual([]);
    });
});

describe("getCachedEvents", () => {
    const context = { chatId: chatId as ChatIdentifier, threadRootMessageIndex: undefined };

    // What's cached once more messages than fit a page have come in since the chat was last open
    function chatsDbWithGap() {
        const cached = [1, 2, 3, 398, 399, 400];
        return chatsDbWith(Object.fromEntries(cached.map((i) => [key(i), messageEvent(i, i)])))
            .chatsDb;
    }

    const indexes = (events: { index: number }[]) => events.map((e) => e.index);

    afterEach(() => vi.restoreAllMocks());

    // Invariant: a page never holds events from both sides of a gap it leaves unloaded
    test.each([
        { start: 400, ascending: false, page: [400, 399, 398], nextMissing: 397 },
        { start: 1, ascending: true, page: [1, 2, 3], nextMissing: 4 },
    ])(
        "events past a gap too big to fill aren't in the page (ascending: $ascending)",
        async ({ start, ascending, page, nextMissing }) => {
            const [result, missing] = await chatsDbWithGap().getCachedEvents(
                [0, 400],
                context,
                start,
                ascending,
            );

            expect(indexes(result.events)).toEqual(page);
            expect([...missing][0]).toBe(nextMissing);
            // more than the caller fills in one by one, so it asks the canister for the page
            expect(missing.size).toBeGreaterThan(MAX_MISSING);
        },
    );

    // Invariant: offline, whatever is cached is still shown
    test("offline, the events past the gap are still returned", async () => {
        setConnectionUnusable(true);
        onTestFinished(() => setConnectionUnusable(false));

        const [result] = await chatsDbWithGap().getCachedEvents([0, 400], context, 400, false);

        expect(indexes(result.events)).toEqual([400, 399, 398, 3, 2, 1]);
    });
});

describe("loadMessagesByMessageIndex", () => {
    test("returns the messages found and records the missing indexes", async () => {
        const { chatsDb, state } = chatsDbWith(
            {},
            {
                [key(10)]: messageEvent(100, 10),
                [key(12)]: messageEvent(102, 12),
            },
        );

        const { messageEvents, missing } = await chatsDb.loadMessagesByMessageIndex(
            chatId as ChatIdentifier,
            undefined,
            [10, 11, 12],
        );

        expect(messageEvents.map((m) => m.index)).toEqual([100, 102]);
        expect([...missing]).toEqual([11]);
        expect(state.transactions).toBe(1);
    });

    test("counts a dirty message as missing, by its message index, so it is fetched again", async () => {
        const { chatsDb } = chatsDbWith(
            {},
            { [key(10)]: { ...messageEvent(100, 10), dirty: true } },
        );

        const { messageEvents, missing } = await chatsDb.loadMessagesByMessageIndex(
            chatId as ChatIdentifier,
            undefined,
            [10],
        );

        expect(messageEvents).toEqual([]);
        expect([...missing]).toEqual([10]);
    });
});

describe("message content an older version couldn't read", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    function unsupported(index: number, messageIndex: number, unsupportedIn?: string): any {
        const ev = messageEvent(index, messageIndex);
        return {
            ...ev,
            event: { ...ev.event, content: { kind: "unsupported_content" } },
            unsupportedIn,
        };
    }

    const context = { chatId: chatId as ChatIdentifier, threadRootMessageIndex: undefined };

    // Message 1 was cached by an older version, 2 by this one, 3 before versions were noted and 4
    // by a newer one, in another tab
    const messages = [
        unsupported(101, 1, "2.0.2209"),
        unsupported(102, 2, WEBSITE_VERSION),
        unsupported(103, 3),
        unsupported(104, 4, "2.0.2211"),
    ];

    test("is fetched again when read by event index", async () => {
        const { chatsDb } = chatsDbWith(Object.fromEntries(messages.map((m) => [key(m.index), m])));
        const eventIndexes = [101, 102, 103, 104];

        const [result, missing, dirty] = await chatsDb.getCachedEventsByIndex(
            eventIndexes,
            context,
        );
        expect(result.events.map((e) => e.index)).toEqual(eventIndexes);
        expect([...missing]).toEqual([]);
        expect([...dirty]).toEqual([101, 103]);

        const [notDirty, missingNotDirty] = await chatsDb.getCachedEventsByIndex(
            eventIndexes,
            context,
            false,
        );
        expect(notDirty.events.map((e) => e.index)).toEqual([102, 104]);
        expect([...missingNotDirty]).toEqual([101, 103]);
    });

    test("is fetched again when read by message index", async () => {
        const { chatsDb } = chatsDbWith(
            {},
            Object.fromEntries(messages.map((m) => [key(m.event.messageIndex), m])),
        );

        const { messageEvents, missing } = await chatsDb.loadMessagesByMessageIndex(
            chatId as ChatIdentifier,
            undefined,
            [1, 2, 3, 4],
        );

        expect(messageEvents.map((m) => m.index)).toEqual([102, 104]);
        expect([...missing]).toEqual([1, 3]);
    });
});

describe("the timestamps of cached details", () => {
    function chatsDbWithDetails() {
        const stores: Record<string, Map<string, unknown>> = {
            group_details: new Map(),
            community_details: new Map(),
        };
        const db = {
            get: (store: string, key: string) => Promise.resolve(stores[store].get(key)),
            put: (store: string, value: unknown, key: string) => {
                stores[store].set(key, value);
                return Promise.resolve(key);
            },
        };
        const chatsDb = new ChatsDb({ toString: () => "principal" } as Principal, WEBSITE_VERSION);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (chatsDb as any).getDb = () => Promise.resolve(db);
        return { chatsDb, stores };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const groupDetails = (timestamp: bigint): any => ({ timestamp, members: [] });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const communityDetails = (lastUpdated: bigint): any => ({ lastUpdated, members: [] });

    test("aren't known until the details have been read or written here", async () => {
        const { chatsDb, stores } = chatsDbWithDetails();
        stores.group_details.set("g", groupDetails(10n));
        stores.community_details.set("c", communityDetails(11n));

        expect(chatsDb.cachedGroupDetailsTimestamp("g")).toBeUndefined();
        expect(chatsDb.cachedCommunityDetailsTimestamp("c")).toBeUndefined();

        await chatsDb.getCachedGroupDetails("g");
        await chatsDb.getCachedCommunityDetails("c");

        expect(chatsDb.cachedGroupDetailsTimestamp("g")).toBe(10n);
        expect(chatsDb.cachedCommunityDetailsTimestamp("c")).toBe(11n);
    });

    test("follow the details as they are written, and as another tab's writes are read", async () => {
        const { chatsDb, stores } = chatsDbWithDetails();

        await chatsDb.setCachedGroupDetails("g", groupDetails(10n));
        await chatsDb.setCachedCommunityDetails("c", communityDetails(11n));
        expect(chatsDb.cachedGroupDetailsTimestamp("g")).toBe(10n);
        expect(chatsDb.cachedCommunityDetailsTimestamp("c")).toBe(11n);

        // Written by another tab, which this one only finds out about when it next reads them
        stores.group_details.set("g", groupDetails(20n));
        expect(chatsDb.cachedGroupDetailsTimestamp("g")).toBe(10n);
        await chatsDb.getCachedGroupDetails("g");
        expect(chatsDb.cachedGroupDetailsTimestamp("g")).toBe(20n);
    });

    test("are forgotten if the details turn out no longer to be cached", async () => {
        const { chatsDb, stores } = chatsDbWithDetails();
        await chatsDb.setCachedGroupDetails("g", groupDetails(10n));

        stores.group_details.delete("g");
        await chatsDb.getCachedGroupDetails("g");

        expect(chatsDb.cachedGroupDetailsTimestamp("g")).toBeUndefined();
    });
});

describe("failed messages kept on the device", () => {
    // A failed message's key holds its id, which the worker serialises (see worker.ts)
    type WithToJson = { toJSON?: () => string };
    const proto = BigInt.prototype as WithToJson;
    const original = proto.toJSON;
    beforeAll(() => {
        proto.toJSON = function (this: bigint) {
            return this.toString();
        };
    });
    afterAll(() => {
        proto.toJSON = original;
    });

    function chatsDbWithFailed() {
        const stores: Record<string, Map<string, unknown>> = {
            failed_chat_messages: new Map(),
            failed_thread_messages: new Map(),
        };
        const db = {
            put: (store: string, value: unknown, key: string) => {
                stores[store].set(key, value);
                return Promise.resolve(key);
            },
            getAll: (store: string) => Promise.resolve([...stores[store].values()]),
            delete: (store: string, key: string) => {
                stores[store].delete(key);
                return Promise.resolve();
            },
        };
        const chatsDb = new ChatsDb({ toString: () => "principal" } as Principal, WEBSITE_VERSION);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (chatsDb as any).getDb = () => Promise.resolve(db);
        // the sent message's own cache write isn't what's tested here
        chatsDb.setCachedMessageIfNotExists = () => Promise.resolve();
        return chatsDb;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const textMessage = (messageId: bigint): any => ({
        index: 0,
        timestamp: 1n,
        expiresAt: undefined,
        event: {
            kind: "message",
            messageIndex: 0,
            messageId,
            content: { kind: "text_content", text: "hi" },
        },
    });

    const noExtras: QueuedSendExtras = { mentioned: [], acceptedRules: undefined };

    // Invariants 1 and 2 of #10811: what a queued message goes with survives a reload
    test("one queued for the connection loads queued, with its mentions and the rules accepted for it; one failed doesn't (#10591, #10811)", async () => {
        const chatsDb = chatsDbWithFailed();
        const extras: QueuedSendExtras = {
            mentioned: [{ userId: "bob", username: "bob", displayName: undefined }],
            acceptedRules: { chat: 3, community: undefined },
        };
        await chatsDb.recordFailedMessage(chatId, textMessage(1n), undefined, extras);
        await chatsDb.recordFailedMessage(chatId, textMessage(2n));

        const loaded = (await chatsDb.loadFailedMessages()).get({ chatId });
        expect(loaded?.["1"].queued).toEqual(extras);
        expect(loaded?.["2"].queued).toBeUndefined();
    });

    test("recorded again as failed, a queued one is no longer queued", async () => {
        const chatsDb = chatsDbWithFailed();
        await chatsDb.recordFailedMessage(chatId, textMessage(1n), undefined, noExtras);
        await chatsDb.recordFailedMessage(chatId, textMessage(1n), undefined, undefined);

        const loaded = (await chatsDb.loadFailedMessages()).get({ chatId });
        expect(loaded?.["1"].queued).toBeUndefined();
    });

    test("one sent again stays until the send has gone, then goes (#10591)", async () => {
        const chatsDb = chatsDbWithFailed();
        const msg = textMessage(1n);
        await chatsDb.recordFailedMessage(chatId, msg, undefined, noExtras);

        const failure = { kind: "error", code: 1, message: undefined } as const;
        chatsDb.setCachedMessageFromSendResponse(chatId, msg)([failure, msg.event]);
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect((await chatsDb.loadFailedMessages()).get({ chatId })?.["1"]).toBeDefined();

        const success = { kind: "success", timestamp: 2n, messageIndex: 0, eventIndex: 1 } as const;
        chatsDb.setCachedMessageFromSendResponse(chatId, msg)([success, msg.event]);
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect((await chatsDb.loadFailedMessages()).get({ chatId })).toBeUndefined();
    });
});
