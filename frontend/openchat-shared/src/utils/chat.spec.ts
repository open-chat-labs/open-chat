import { describe, expect, test } from "vitest";
import type { ChatEvent, EventsSuccessResult, EventWrapper } from "../domain";
import { mergeEventStreamResponses, userIdsFromEvents } from "./chat";

describe("mergeEventStreamResponses", () => {
    function response(...indexes: number[]): EventsSuccessResult<ChatEvent> {
        return {
            events: indexes.map((index) => ({ index }) as EventWrapper<ChatEvent>),
            expiredEventRanges: [],
            latestEventIndex: undefined,
        };
    }

    test("gives the events of both, newest first, the next response's where both have one", () => {
        const current = response(3, 2, 1);
        const next = response(2, 4);
        const nextsTwo = next.events[0];

        const merged = mergeEventStreamResponses(current, next);

        expect(merged.events.map((e) => e.index)).toEqual([4, 3, 2, 1]);
        expect(merged.events[2]).toBe(nextsTwo);
    });

    // the agent caches each response from the backend after giving it to the stream, so events
    // merged into the response itself were all written to the cache again
    test("leaves both responses as they were", () => {
        const current = response(3, 2, 1);
        const next = response(2, 4);

        mergeEventStreamResponses(current, next);

        expect(current.events.map((e) => e.index)).toEqual([3, 2, 1]);
        expect(next.events.map((e) => e.index)).toEqual([2, 4]);
    });
});

describe("userIdsFromEvents", () => {
    // a swap offer's details name who took it, who may not be a member the chat holds (#11046)
    test("loads who took a completed swap offer", () => {
        const offer = {
            event: {
                kind: "message",
                sender: "alice",
                content: {
                    kind: "p2p_swap_content",
                    status: { kind: "p2p_swap_completed", acceptedBy: "bob" },
                },
                reactions: [],
            },
        } as unknown as EventWrapper<ChatEvent>;

        expect(userIdsFromEvents([offer]).userIds).toEqual(new Set(["alice", "bob"]));
    });

    // a bot's reply names who ran its command ("@alice used /poll"), who may not be a member the
    // chat holds (a big group, or someone who has left), so they're loaded with the events
    test("loads who ran the command a bot's message replies to", () => {
        const reply: EventWrapper<ChatEvent> = {
            event: {
                kind: "message",
                messageId: 1n,
                messageIndex: 0,
                sender: "bot",
                content: { kind: "text_content", text: "done" },
                reactions: [],
                tips: {},
                edited: false,
                forwarded: false,
                deleted: false,
                blockLevelMarkdown: false,
                senderContext: {
                    kind: "bot",
                    finalised: true,
                    command: { name: "poll", args: [], initiator: "alice" },
                },
                ogPreviews: [],
                messagePreviews: [],
            },
            timestamp: 0n,
            index: 0,
        };

        expect(userIdsFromEvents([reply]).userIds).toEqual(new Set(["bot", "alice"]));
    });
});
