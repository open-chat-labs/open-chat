import type { ChatEvent, ChatSummary, EventWrapper } from "@client";
import { describe, expect, test, vi } from "vitest";
import { lastMessageIndex, threadReadOnSight, threadUnreadCount } from "./threadRead";

function reply(messageIndex: number): EventWrapper<ChatEvent> {
    return {
        index: messageIndex,
        timestamp: 1n,
        event: { kind: "message", messageIndex },
    } as EventWrapper<ChatEvent>;
}

function other(index: number): EventWrapper<ChatEvent> {
    return {
        index,
        timestamp: 1n,
        event: { kind: "empty" },
    } as EventWrapper<ChatEvent>;
}

describe("threadReadOnSight", () => {
    const latest = [reply(7), reply(8), reply(9)];

    // A preview of replies 7-9 of the thread off message 4, whose replies run to 9, of which the
    // last `myLatestReplies` are the user's own, read up to `readUpTo`
    function sight(readUpTo: number, myLatestReplies = 0) {
        const chat = {
            kind: "group_chat",
            membership: {
                latestThreads: [
                    {
                        threadRootMessageIndex: 4,
                        lastUpdated: 1n,
                        latestEventIndex: 9,
                        latestMessageIndex: 9,
                        myLatestReplies,
                    },
                ],
            },
        } as unknown as ChatSummary;
        return threadReadOnSight(chat, 4, (l) => Math.max(l - readUpTo, 0), latest);
    }

    test("4c invariant 6: marks read up to the last reply when every unread reply is on screen", () => {
        expect(sight(8)).toBe(9);
        expect(sight(6)).toBe(9);
    });

    test("4c invariant 6: not while some unread replies aren't among those shown", () => {
        expect(sight(5)).toBeUndefined();
    });

    test("nothing to mark with nothing unread", () => {
        expect(sight(9)).toBeUndefined();
    });

    test("nothing to mark in a thread the chat doesn't list as followed", () => {
        expect(threadReadOnSight(undefined, 4, () => 1, latest)).toBeUndefined();
    });

    // #11127: a read of the user's own reply that never reached the server is made again
    test("a preview showing the user's own unread reply marks it read", () => {
        expect(sight(8, 1)).toBe(9);
    });

    // #11127: another person's reply is never marked read because of the user's own
    test("the user's own latest replies don't hide someone else's unread reply off screen", () => {
        // 7 is someone else's unread reply, 8 and 9 the user's own: all three are on screen
        expect(sight(6, 2)).toBe(9);
        // 6 is someone else's too, and isn't on screen
        expect(sight(5, 2)).toBeUndefined();
    });
});

describe("threadUnreadCount", () => {
    const chat = {
        kind: "group_chat",
        membership: {
            latestThreads: [
                {
                    threadRootMessageIndex: 4,
                    lastUpdated: 1n,
                    latestEventIndex: 8,
                    latestMessageIndex: 7,
                },
            ],
        },
    } as unknown as ChatSummary;

    test("counts up to the thread's latest message as the chat's sync last said", () => {
        const unread = vi.fn((latest: number) => latest - 5);
        expect(threadUnreadCount(chat, 4, unread)).toBe(2);
        expect(unread).toHaveBeenCalledWith(7);
    });

    // #11127: a thread whose unread replies are all the user's own has nothing unread
    test("counts only up to the reply before the user's own latest replies", () => {
        // replies 0-7, of which 6 and 7 are the user's own
        const mine = {
            kind: "group_chat",
            membership: {
                latestThreads: [
                    {
                        threadRootMessageIndex: 4,
                        lastUpdated: 1n,
                        latestEventIndex: 8,
                        latestMessageIndex: 7,
                        myLatestReplies: 2,
                    },
                ],
            },
        } as unknown as ChatSummary;
        const unread = vi.fn((latest: number) => Math.max(latest - 5, 0));
        expect(threadUnreadCount(mine, 4, unread)).toBe(0);
        expect(unread).toHaveBeenCalledWith(5);
    });

    test("4c invariant 2: a thread the chat doesn't list as followed has nothing unread", () => {
        expect(threadUnreadCount(chat, 5, () => 3)).toBe(0);
        expect(threadUnreadCount(undefined, 4, () => 3)).toBe(0);
    });
});

describe("lastMessageIndex", () => {
    test("is the last message's, skipping other events", () => {
        expect(lastMessageIndex([reply(2), reply(5), other(6)])).toBe(5);
        expect(lastMessageIndex([other(1)])).toBeUndefined();
    });
});
