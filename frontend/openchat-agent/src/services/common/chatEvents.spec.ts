import {
    emptyEventsResponse,
    isSuccessfulEventsResponse,
    mergeEventStreamResponses,
    ResponseTooLargeError,
    type ChatEvent,
    type EventsResponse,
    type EventsSuccessResult,
    type EventWrapper,
    type Stream,
} from "@shared";
import { describe, expect, test, vi } from "vitest";
import type { ChatsDb } from "../../utils/chatsDb";
import { CachedChatEventsReader, type IChatEventsReader } from "./chatEvents";

const GROUP = { kind: "group_chat", groupId: "rdmx6-jaaaa-aaaaa-aaadq-cai" } as const;
const failure = new Error("Failed to fetch");

// The error the stream rejects with, failing if it gives a final result first
function errorFrom<T>(stream: Stream<T>): Promise<unknown> {
    return new Promise((resolve, reject) =>
        stream.subscribe({
            onResult: (_value, final) => {
                if (final) reject(new Error("resolved"));
            },
            onError: resolve,
        }),
    );
}

function eventsReader(
    groupClient: Partial<IChatEventsReader>,
    chatsDb: Partial<ChatsDb>,
): CachedChatEventsReader {
    return new CachedChatEventsReader(
        {} as IChatEventsReader,
        groupClient as IChatEventsReader,
        {} as IChatEventsReader,
        { setCachedEvents: () => Promise.resolve(), ...chatsDb } as ChatsDb,
    );
}

describe("loading a chat's events, when it fails", () => {
    test("a cache that can't be read fails the stream", async () => {
        const reader = eventsReader({}, { getCachedEvents: () => Promise.reject(failure) });

        expect(await errorFrom(reader.chatEvents(GROUP, [0, 100], 50, false, undefined, 1n))).toBe(
            failure,
        );
    });

    test("a response too large, then a failure loading it in chunks, fails the stream", async () => {
        const tooLarge = new ResponseTooLargeError(new Error("too large"), 3_000_000, 2_000_000);
        const reader = eventsReader(
            {
                chatEvents: vi.fn().mockRejectedValueOnce(tooLarge).mockRejectedValue(failure),
            },
            {
                // Nothing cached and nothing said to be missing, so it goes to the backend
                getCachedEvents: () =>
                    Promise.resolve([emptyEventsResponse(), new Set<number>(), new Set<number>()]),
            },
        );

        expect(await errorFrom(reader.chatEvents(GROUP, [0, 100], 50, false, undefined, 1n))).toBe(
            failure,
        );
    });

    test("a message window too large, then a failure loading it in chunks, fails the stream", async () => {
        const tooLarge = new ResponseTooLargeError(new Error("too large"), 3_000_000, 2_000_000);
        const reader = eventsReader(
            {
                chatEventsWindow: vi
                    .fn()
                    .mockRejectedValueOnce(tooLarge)
                    .mockRejectedValue(failure),
            },
            {
                getCachedEventsWindowByMessageIndex: () =>
                    Promise.resolve([
                        emptyEventsResponse(),
                        new Set<number>(),
                        new Set<number>(),
                        true,
                    ]),
            },
        );

        expect(await errorFrom(reader.chatEventsWindow(GROUP, [0, 100], 50, undefined, 1n))).toBe(
            failure,
        );
    });
});

describe("loading a chat's events, with some already cached", () => {
    function response(...indexes: number[]): EventsSuccessResult<ChatEvent> {
        return {
            events: indexes.map((index) => ({ index }) as EventWrapper<ChatEvent>),
            expiredEventRanges: [],
            latestEventIndex: undefined,
        };
    }

    // The final result of a stream merged the way the agent merges every events stream
    function merged(
        stream: Stream<EventsResponse<ChatEvent>>,
    ): Promise<EventsSuccessResult<ChatEvent>> {
        return new Promise((resolve, reject) =>
            stream
                .aggregate(mergeEventStreamResponses, emptyEventsResponse<ChatEvent>())
                .subscribe({
                    onResult: (value, final) => {
                        if (final) resolve(value);
                    },
                    onError: reject,
                }),
        );
    }

    test("only the events fetched are written to the cache, though the result has them all", async () => {
        const written: number[] = [];
        const reader = eventsReader(
            { chatEventsByIndex: () => Promise.resolve(response(4)) },
            {
                getCachedEvents: () =>
                    Promise.resolve([response(3, 2, 1), new Set([4]), new Set<number>()]),
                // like the real one, which reads the response only once the database is open
                setCachedEvents: async (_chatId, resp) => {
                    await Promise.resolve();
                    if (isSuccessfulEventsResponse(resp)) {
                        written.push(...resp.events.map((e) => e.index));
                    }
                },
            },
        );

        const result = await merged(reader.chatEvents(GROUP, [0, 100], 4, false, undefined, 1n));
        await Promise.resolve();

        expect(result.events.map((e) => e.index)).toEqual([4, 3, 2, 1]);
        expect(written).toEqual([4]);
    });
});
