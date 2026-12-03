import type { ChatEvent, EventWrapper, Message, ThreadSummary } from "@client";
import DRange from "drange";
import { describe, expect, test } from "vitest";
import { deepLinkedThreadRoot, threadLoading, type RootChat } from "./rightColumnLoading";

const threadPanel = { kind: "message_thread_panel" };
const noPanel = { kind: "no_panel" };
const none = { kind: "none" };

describe("threadLoading", () => {
    test("a thread in the URL whose panel isn't asked for yet (a deep link) is loading", () => {
        expect(threadLoading(true, noPanel, none)).toBe(true);
    });

    test("a thread asked for with nothing to show yet is loading", () => {
        expect(threadLoading(true, threadPanel, none)).toBe(true);
    });

    test("not once the thread is there", () => {
        expect(threadLoading(true, threadPanel, { kind: "thread" })).toBe(false);
    });

    test("no thread in the URL: not a thread loading", () => {
        expect(threadLoading(false, noPanel, none)).toBe(false);
        expect(threadLoading(false, { kind: "group_details" }, none)).toBe(false);
    });
});

// message N at event index 10 + N
function message(
    messageIndex: number,
    fields: { thread?: ThreadSummary; deleted?: boolean } = {},
): EventWrapper<ChatEvent> {
    return {
        index: 10 + messageIndex,
        timestamp: 0n,
        event: {
            kind: "message",
            messageIndex,
            messageId: BigInt(messageIndex),
            sender: "alice",
            content: fields.deleted
                ? { kind: "deleted_content", deletedBy: "alice", timestamp: 0n }
                : { kind: "text_content", text: "hi" },
            reactions: [],
            tips: {},
            edited: false,
            forwarded: false,
            deleted: fields.deleted ?? false,
            thread: fields.thread,
        } as unknown as Message,
    } as EventWrapper<ChatEvent>;
}

const thread = { numberOfReplies: 2 } as ThreadSummary;
const chat: RootChat = { latestMessageIndex: 20, minVisibleMessageIndex: 0 };

// what's loaded: messages `from` to `to`, and their event indexes
function window(from: number, to: number, ...replace: EventWrapper<ChatEvent>[]) {
    const events: EventWrapper<ChatEvent>[] = [];
    for (let i = from; i <= to; i++) {
        events.push(replace.find((e) => e.index === 10 + i) ?? message(i));
    }
    return { events, loaded: new DRange(10 + from, 10 + to) };
}

describe("deepLinkedThreadRoot", () => {
    test("a root with a thread is left to ChatEventList, which opens it", () => {
        const { events, loaded } = window(3, 7, message(5, { thread }));
        expect(deepLinkedThreadRoot(5, events, loaded, chat)).toEqual({ kind: "thread" });
    });

    test("a root with no thread yet opens an empty one on it", () => {
        const { events, loaded } = window(3, 7);
        const root = deepLinkedThreadRoot(5, events, loaded, chat);
        expect(root.kind).toBe("no_thread");
        expect(root.kind === "no_thread" && root.rootEvent).toBe(events[2]);
    });

    test("a deleted root with no replies has nothing to open", () => {
        const { events, loaded } = window(3, 7, message(5, { deleted: true }));
        expect(deepLinkedThreadRoot(5, events, loaded, chat)).toEqual({ kind: "deleted" });
    });

    test("a deleted root whose thread has replies keeps its thread", () => {
        const { events, loaded } = window(3, 7, message(5, { deleted: true, thread }));
        expect(deepLinkedThreadRoot(5, events, loaded, chat)).toEqual({ kind: "thread" });
    });

    test("a root past the chat's latest message isn't there", () => {
        const { events, loaded } = window(15, 20);
        expect(deepLinkedThreadRoot(21, events, loaded, chat)).toEqual({ kind: "not_found" });
        expect(deepLinkedThreadRoot(500, [], new DRange(), chat)).toEqual({ kind: "not_found" });
    });

    test("nor in a chat with no messages, nor at a negative index", () => {
        const empty = { latestMessageIndex: undefined, minVisibleMessageIndex: 0 };
        expect(deepLinkedThreadRoot(0, [], new DRange(), empty)).toEqual({ kind: "not_found" });
        expect(deepLinkedThreadRoot(-1, [], new DRange(), undefined)).toEqual({
            kind: "not_found",
        });
    });

    test("nor in history hidden from the user", () => {
        const { events, loaded } = window(8, 12);
        const hidden = { latestMessageIndex: 20, minVisibleMessageIndex: 8 };
        expect(deepLinkedThreadRoot(3, events, loaded, hidden)).toEqual({ kind: "not_found" });
    });

    test("nor gone (expired) from the events loaded either side of it", () => {
        const { events, loaded } = window(3, 7);
        const withoutRoot = events.filter((e) => e.index !== 15);
        expect(deepLinkedThreadRoot(5, withoutRoot, loaded, chat)).toEqual({
            kind: "not_found",
        });
    });

    test("still loading while the events don't reach it", () => {
        expect(deepLinkedThreadRoot(5, [], new DRange(), chat)).toEqual({ kind: "loading" });
        const { events, loaded } = window(15, 20);
        expect(deepLinkedThreadRoot(5, events, loaded, chat)).toEqual({ kind: "loading" });
    });

    test("still loading while the chat isn't there, whatever the index", () => {
        expect(deepLinkedThreadRoot(500, [], new DRange(), undefined)).toEqual({
            kind: "loading",
        });
    });

    test("still loading where the events either side of it aren't all loaded", () => {
        // disjoint stretches: 3 and 7 loaded, the events between them not
        const events = [message(3), message(7)];
        const loaded = new DRange(13).add(17);
        expect(deepLinkedThreadRoot(5, events, loaded, chat)).toEqual({ kind: "loading" });
    });
});
