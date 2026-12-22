import { describe, expect, test } from "vitest";
import { MESSAGE_SKELETON_ROWS, messageSkeletonRows, messagesLoading } from "./messagesLoading";

describe("messageSkeletonRows", () => {
    test("a chat's list draws the most", () => {
        expect(messageSkeletonRows(undefined)).toBe(MESSAGE_SKELETON_ROWS);
    });

    test("a thread draws as many as its replies, at least one, at most the most", () => {
        expect(messageSkeletonRows(3)).toBe(3);
        expect(messageSkeletonRows(0)).toBe(1);
        expect(messageSkeletonRows(40)).toBe(MESSAGE_SKELETON_ROWS);
    });
});

const chat = { thread: false, threadHasReplies: false };
const thread = { thread: true, threadHasReplies: true };

describe("messagesLoading", () => {
    test("a chat's list waiting for its first messages has the skeleton over it", () => {
        expect(messagesLoading({ ...chat, initialised: false, eventCount: 0 })).toBe(
            "skeleton_over_list",
        );
    });

    test("a chat's list shows as it is once it has messages or is initialised", () => {
        expect(messagesLoading({ ...chat, initialised: false, eventCount: 3 })).toBe("none");
        expect(messagesLoading({ ...chat, initialised: true, eventCount: 0 })).toBe("none");
    });

    test("a thread's list waiting for its replies is the skeleton alone", () => {
        expect(messagesLoading({ ...thread, initialised: false, eventCount: 0 })).toBe(
            "skeleton",
        );
    });

    test("a thread with no replies yet, or with its replies in, has no skeleton", () => {
        expect(
            messagesLoading({ ...thread, threadHasReplies: false, initialised: false, eventCount: 0 }),
        ).toBe("none");
        expect(messagesLoading({ ...thread, initialised: false, eventCount: 2 })).toBe("none");
        expect(messagesLoading({ ...thread, initialised: true, eventCount: 0 })).toBe("none");
    });
});
