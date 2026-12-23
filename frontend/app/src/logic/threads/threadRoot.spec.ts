import type { ChatEvent, EventWrapper, Message, ThreadSummary } from "@client";
import DRange from "drange";
import { describe, expect, test } from "vitest";
import {
    deepLinkedThreadRoot,
    listGoesToMessage,
    threadRootGone,
    type RootChat,
} from "./threadRoot";

// #11352: a notification for a reply to an old message, tapped with its chat already open
test("the list goes to a thread's first message only when it isn't loaded, and to any other always", () => {
    const loaded = [
        { index: 9, event: { kind: "message", messageIndex: 7 } },
    ] as EventWrapper<ChatEvent>[];

    expect(listGoesToMessage(7, true, loaded)).toBe(false);
    expect(listGoesToMessage(0, true, loaded)).toBe(true);
    expect(listGoesToMessage(7, false, loaded)).toBe(true);
});

// #11362: a thread whose first message is deleted or not found closes; one still loading stays open
test("a thread closes only when its root is deleted or not found", () => {
    expect(threadRootGone({ kind: "deleted" })).toBe(true);
    expect(threadRootGone({ kind: "not_found" })).toBe(true);
    expect(threadRootGone({ kind: "loading" })).toBe(false);
    expect(threadRootGone({ kind: "thread" })).toBe(false);
});

// message N at event index 10 + N, as the chat's events hold them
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

// messages 0-20 at events 10-30, all loaded
const fullChat: RootChat = { minVisibleEventIndex: 0, minVisibleMessageIndex: 0, latestEventIndex: 30 };

describe("a thread screen whose root is deleted or missing closes (#11362)", () => {
    const loaded = new DRange(0, 30);

    test("a deleted root with no replies closes the screen", () => {
        const events = [message(0), message(1, { deleted: true }), message(2)];
        const root = deepLinkedThreadRoot(1, false, events, loaded, fullChat);
        expect(root.kind).toBe("deleted");
        expect(threadRootGone(root)).toBe(true);
    });

    test("a root missing from loaded events between its neighbours closes the screen", () => {
        // message 1 (event 11) is absent: events 10 and 12 are loaded around it
        const events = [message(0), message(2)];
        const root = deepLinkedThreadRoot(1, false, events, loaded, fullChat);
        expect(root.kind).toBe("not_found");
        expect(threadRootGone(root)).toBe(true);
    });

    test("a root whose events aren't loaded yet stays open", () => {
        // only events 0-10 loaded; message 15 would be at event 25, not loaded
        const events = [message(0)];
        const partial = new DRange(0, 10);
        const root = deepLinkedThreadRoot(15, false, events, partial, fullChat);
        expect(root.kind).toBe("loading");
        expect(threadRootGone(root)).toBe(false);
    });

    test("a root that has replies stays open", () => {
        const events = [message(0), message(1, { thread: { numberOfReplies: 2 } as ThreadSummary })];
        const root = deepLinkedThreadRoot(1, false, events, loaded, fullChat);
        expect(root.kind).toBe("thread");
        expect(threadRootGone(root)).toBe(false);
    });
});
