import { describe, expect, test } from "vitest";
import { chatListLoading } from "./chatListLoading";

const community = { kind: "community" as const, communityId: "c1" };
const other = { kind: "other" as const };

describe("chatListLoading", () => {
    test("loading until the user's chats are first in, whatever the scope", () => {
        expect(chatListLoading(false, other, undefined)).toBe(true);
        expect(chatListLoading(false, community, "c1")).toBe(true);
    });

    test("loaded once they are, outside a community", () => {
        expect(chatListLoading(true, other, undefined)).toBe(false);
    });

    test("a community's list waits for that community", () => {
        expect(chatListLoading(true, community, undefined)).toBe(true);
        // the one before it is still selected
        expect(chatListLoading(true, community, "c0")).toBe(true);
        expect(chatListLoading(true, community, "c1")).toBe(false);
    });
});
