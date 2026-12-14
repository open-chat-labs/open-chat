import type { ChatEvent, EventWrapper, Message, P2PSwapContent } from "@client";
import { describe, expect, test } from "vitest";
import { contentNow } from "./openedMessage";

const swap = (kind: string) =>
    ({ kind: "p2p_swap_content", status: { kind } }) as unknown as P2PSwapContent;

const evt = (messageId: bigint, content: unknown) =>
    ({ event: { kind: "message", messageId, content } }) as EventWrapper<Message>;

// #11046: a swap offer's details and a poll's votes keep up with the message while they're open
describe("an opened message's content", () => {
    const opened = { sender: "alice", messageId: 7n, content: swap("p2p_swap_open") };
    const done = swap("p2p_swap_completed");

    test("is the message's as it is now, in the list or as the thread's root", () => {
        const events: EventWrapper<ChatEvent>[] = [evt(6n, swap("p2p_swap_open")), evt(7n, done)];
        expect(contentNow(opened, events, undefined)).toBe(done);
        expect(contentNow(opened, [], evt(7n, done))).toBe(done);
    });

    test("stays as it was opened once the message is gone or deleted", () => {
        expect(contentNow(opened, [], undefined)).toBe(opened.content);
        const deleted = evt(7n, { kind: "deleted_content" });
        expect(contentNow(opened, [deleted], undefined)).toBe(opened.content);
    });
});
