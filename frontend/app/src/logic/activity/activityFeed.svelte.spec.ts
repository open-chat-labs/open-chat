import {
    anonymousUser,
    currentUserStore,
    type MessageActivityEvent,
    type MessageActivityFeedResponse,
    type OpenChat,
} from "@client";
import { flushSync, untrack } from "svelte";
import { activityFeedState } from "./activity.svelte";
import { ActivityFeedLoad, markActivityRead } from "./activityFeed.svelte";

type Subscribe = OpenChat["subscribeToMessageActivityFeed"];

function client() {
    const calls: { onResult: Parameters<Subscribe>[0]; onError?: Parameters<Subscribe>[1] }[] = [];
    const subscribe: Subscribe = (onResult, onError) => {
        calls.push({ onResult, onError });
    };
    return { calls, client: { subscribeToMessageActivityFeed: subscribe } };
}

const response = (timestamp: bigint) =>
    ({ events: [{ timestamp } as MessageActivityEvent], total: 1 }) as MessageActivityFeedResponse;

describe("the activity feed's loading", () => {
    test("loads until the feed has the summary's latest activity", () => {
        const { calls, client: c } = client();
        const load = new ActivityFeedLoad(c);
        expect(load.needed(true, 5n)).toBe(true);
        load.load();
        calls[0].onResult(response(5n), true);
        expect(load.needed(true, 5n)).toBe(false);
        // newer activity than the feed has
        expect(load.needed(true, 6n)).toBe(true);
    });

    // The summary's read-up-to time is 0 until the chats are in. A feed loaded before that showed
    // every row unread until they were.
    test("doesn't load before the summary is in", () => {
        const { client: c } = client();
        expect(new ActivityFeedLoad(c).needed(false, 5n)).toBe(false);
    });

    // Each load asks every chat in the feed for its messages, and sends the whole feed back for
    // each: the summary changing while the first one runs mustn't start another.
    test("doesn't load again while a load has yet to answer", () => {
        const { calls, client: c } = client();
        const load = new ActivityFeedLoad(c);
        load.load();
        expect(load.needed(true, 5n)).toBe(false);
        calls[0].onResult(response(5n), false);
        expect(load.needed(true, 6n)).toBe(true);
    });

    // A lagging replica can answer with a feed that's still behind the summary. The screen loads
    // again when the summary or the feed changes, not because the load answered: that was query
    // after query for as long as the replica lagged.
    test("a load that leaves the feed behind the summary doesn't start another by answering", () => {
        const { calls, client: c } = client();
        const load = new ActivityFeedLoad(c);
        // as the screens load
        const stop = $effect.root(() => {
            $effect(() => {
                if (load.needed(true, 5n)) untrack(() => load.load());
            });
        });
        flushSync();
        calls[0].onResult(response(4n), true);
        flushSync();
        // the feed changed, so it asked once more, and got the same again
        calls[1].onResult(response(4n), true);
        flushSync();
        expect(calls.length).toBe(2);
        stop();
    });

    test("a failed load waits for Retry", () => {
        const { calls, client: c } = client();
        const load = new ActivityFeedLoad(c);
        load.load();
        calls[0].onError?.(new Error("no"));
        expect(load.failed).toBe(true);
        expect(load.needed(true, 99n)).toBe(false);
        load.retry();
        expect(load.failed).toBe(false);
        expect(load.needed(true, 99n)).toBe(true);
    });

    test("a superseded load's failure doesn't fail the later one", () => {
        const { calls, client: c } = client();
        const load = new ActivityFeedLoad(c);
        load.load();
        load.load();
        calls[0].onError?.(new Error("late"));
        expect(load.failed).toBe(false);
    });

    afterEach(() => {
        activityFeedState.activityEvents = [];
    });
});

describe("marking the feed read", () => {
    // a user of their own per test: what's been marked is the signed-in user's
    let users = 0;
    const signIn = (userId: string) => currentUserStore.set({ ...anonymousUser(), userId });
    beforeEach(() => signIn(`user${++users}`));

    test("marks up to the time given, and resolves when it stuck", async () => {
        const mark = vi.fn(async () => true);
        // the summary's read-up-to time is still the server's: it isn't what says it worked
        await expect(
            markActivityRead({ markActivityFeedRead: mark }, 4n, 1n),
        ).resolves.toBeUndefined();
        expect(mark).toHaveBeenCalledWith(4n);
    });

    test("rejects a mark the client undid", async () => {
        const mark = vi.fn(async () => false);
        await expect(markActivityRead({ markActivityFeedRead: mark }, 4n, 1n)).rejects.toThrow();
    });

    test("does nothing for nothing new", async () => {
        const mark = vi.fn(async () => true);
        await markActivityRead({ markActivityFeedRead: mark }, undefined, 1n);
        await markActivityRead({ markActivityFeedRead: mark }, 3n, 3n);
        expect(mark).not.toHaveBeenCalled();
    });

    // #10709 invariants 1 and 2: marking never moves the read-up-to time backwards, so an event
    // once read stays read after a reload. The summary's read-up-to time stays the server's until
    // the next sync, so it can't be what stops opening an older event after a newer one.
    test("never sends a time below one already marked", async () => {
        const mark = vi.fn(async () => true);
        await markActivityRead({ markActivityFeedRead: mark }, 10n, 1n);
        await markActivityRead({ markActivityFeedRead: mark }, 5n, 1n);
        expect(mark.mock.calls).toEqual([[10n]]);
    });

    test("a mark that failed doesn't stop the same mark again", async () => {
        const fails = vi.fn(async () => false);
        await expect(markActivityRead({ markActivityFeedRead: fails }, 10n, 1n)).rejects.toThrow();
        const mark = vi.fn(async () => true);
        await markActivityRead({ markActivityFeedRead: mark }, 10n, 1n);
        expect(mark).toHaveBeenCalledWith(10n);
    });

    test("another user's marks don't hold back yours", async () => {
        const mark = vi.fn(async () => true);
        await markActivityRead({ markActivityFeedRead: mark }, 10n, 1n);
        signIn("someone else");
        await markActivityRead({ markActivityFeedRead: mark }, 5n, 1n);
        expect(mark).toHaveBeenLastCalledWith(5n);
    });
});
