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
// events 0-9 before the first message (the chat's creation …), messages 0-20 at events 10-30
const chat: RootChat = { minVisibleEventIndex: 0, minVisibleMessageIndex: 0, latestEventIndex: 30 };

// what's loaded: messages `from` to `to`, and their event indexes
function window(from: number, to: number, ...replace: EventWrapper<ChatEvent>[]) {
    const events: EventWrapper<ChatEvent>[] = [];
    for (let i = from; i <= to; i++) {
        events.push(replace.find((e) => e.index === 10 + i) ?? message(i));
    }
    return { events, loaded: new DRange(10 + from, 10 + to) };
}

// the messages `from` to `to` loaded, without message `gone` (expired: still a loaded index)
function expired(gone: number[], from: number, to: number) {
    const { events, loaded } = window(from, to);
    return { events: events.filter((e) => !gone.includes(e.index - 10)), loaded };
}

describe("deepLinkedThreadRoot", () => {
    test("a root with a thread is left to ChatEventList, which opens it", () => {
        const { events, loaded } = window(3, 7, message(5, { thread }));
        expect(deepLinkedThreadRoot(5, false, events, loaded, chat)).toEqual({ kind: "thread" });
    });

    test("a root with no thread yet opens an empty one on it", () => {
        const { events, loaded } = window(3, 7);
        const root = deepLinkedThreadRoot(5, false, events, loaded, chat);
        expect(root.kind).toBe("no_thread");
        expect(root.kind === "no_thread" && root.rootEvent).toBe(events[2]);
    });

    test("a link to a reply (/:tmi) whose root doesn't show its thread yet keeps loading", () => {
        // a cached root, its thread summary not refreshed: an empty thread would never load the reply
        const { events, loaded } = window(3, 7);
        expect(deepLinkedThreadRoot(5, true, events, loaded, chat)).toEqual({ kind: "loading" });
        const fresh = window(3, 7, message(5, { thread }));
        expect(deepLinkedThreadRoot(5, true, fresh.events, fresh.loaded, chat)).toEqual({
            kind: "thread",
        });
    });

    test("a deleted root with no replies has nothing to open", () => {
        const { events, loaded } = window(3, 7, message(5, { deleted: true }));
        expect(deepLinkedThreadRoot(5, false, events, loaded, chat)).toEqual({ kind: "deleted" });
    });

    test("a deleted root whose thread has replies keeps its thread", () => {
        const { events, loaded } = window(3, 7, message(5, { deleted: true, thread }));
        expect(deepLinkedThreadRoot(5, false, events, loaded, chat)).toEqual({ kind: "thread" });
    });

    test("a message posted since the chat's summary (a stale one) is waited for, then found", () => {
        // the summary's latest is message 20 (event 30): the link is to 25, newer. Nothing's decided
        // from the summary before the events load …
        expect(deepLinkedThreadRoot(25, false, [], new DRange(), chat).kind).toBe("loading");
        // … nor while events past the summary's latest are loaded, short of the root
        const { events, loaded } = window(20, 24);
        expect(deepLinkedThreadRoot(25, false, events, loaded, chat).kind).toBe("loading");
        const later = window(20, 26);
        expect(deepLinkedThreadRoot(25, false, later.events, later.loaded, chat).kind).toBe(
            "no_thread",
        );
    });

    test("a root past the latest message, all loaded to the chat's latest event, isn't there", () => {
        const { events, loaded } = window(15, 20);
        expect(deepLinkedThreadRoot(21, false, events, loaded, chat)).toEqual({
            kind: "not_found",
        });
    });

    test("nor in a chat with no messages, all of it loaded, nor at a negative index", () => {
        const empty = { minVisibleEventIndex: 0, minVisibleMessageIndex: 0, latestEventIndex: 2 };
        expect(deepLinkedThreadRoot(0, false, [], new DRange(0, 2), empty)).toEqual({
            kind: "not_found",
        });
        expect(deepLinkedThreadRoot(-1, false, [], new DRange(), undefined)).toEqual({
            kind: "not_found",
        });
    });

    test("nor in history hidden from the user", () => {
        const { events, loaded } = window(8, 12);
        const hidden = { minVisibleEventIndex: 18, minVisibleMessageIndex: 8, latestEventIndex: 30 };
        expect(deepLinkedThreadRoot(3, false, events, loaded, hidden)).toEqual({
            kind: "not_found",
        });
    });

    test("nor gone (expired) from the events loaded either side of it", () => {
        const { events, loaded } = expired([5], 3, 7);
        expect(deepLinkedThreadRoot(5, false, events, loaded, chat)).toEqual({
            kind: "not_found",
        });
    });

    test("nor expired at the chat's end: the latest messages", () => {
        const { events, loaded } = expired([19, 20], 15, 20);
        expect(deepLinkedThreadRoot(20, false, events, loaded, chat)).toEqual({
            kind: "not_found",
        });
    });

    test("nor expired at the chat's start: its first messages", () => {
        const { events, loaded } = expired([0, 1], 0, 4);
        loaded.add(0, 9);
        expect(deepLinkedThreadRoot(0, false, events, loaded, chat)).toEqual({
            kind: "not_found",
        });
    });

    test("an end of the chat not loaded yet is still loading", () => {
        const start = expired([0, 1], 0, 4); // events 0-9 not loaded
        expect(deepLinkedThreadRoot(0, false, start.events, start.loaded, chat).kind).toBe(
            "loading",
        );
        const end = window(15, 18); // events 29-30 not loaded
        expect(deepLinkedThreadRoot(20, false, end.events, end.loaded, chat).kind).toBe(
            "loading",
        );
    });

    test("still loading while the events don't reach it", () => {
        expect(deepLinkedThreadRoot(5, false, [], new DRange(), chat)).toEqual({
            kind: "loading",
        });
        const { events, loaded } = window(15, 20);
        expect(deepLinkedThreadRoot(5, false, events, loaded, chat)).toEqual({ kind: "loading" });
    });

    test("still loading while the chat isn't there, with a message loaded on one side only", () => {
        expect(deepLinkedThreadRoot(500, false, [], new DRange(), undefined)).toEqual({
            kind: "loading",
        });
        const { events, loaded } = window(15, 20);
        expect(deepLinkedThreadRoot(21, false, events, loaded, undefined)).toEqual({
            kind: "loading",
        });
    });

    test("still loading where the events either side of it aren't all loaded", () => {
        // disjoint stretches: 3 and 7 loaded, the events between them not
        const events = [message(3), message(7)];
        const loaded = new DRange(13).add(17);
        expect(deepLinkedThreadRoot(5, false, events, loaded, chat)).toEqual({ kind: "loading" });
    });
});
