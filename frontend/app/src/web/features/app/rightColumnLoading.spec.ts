import { describe, expect, test } from "vitest";
import { threadLoading } from "./rightColumnLoading";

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
