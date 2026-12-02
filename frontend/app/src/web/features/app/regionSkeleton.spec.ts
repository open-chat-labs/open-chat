import { describe, expect, test } from "vitest";
import { regionSkeleton } from "./regionSkeleton";

describe("regionSkeleton", () => {
    test("the left column's lists", () => {
        expect(regionSkeleton("left", "chats")).toBe("chat");
        expect(regionSkeleton("left", "activity")).toBe("activity");
        expect(regionSkeleton("left", "wallet")).toBe("token");
        expect(regionSkeleton("left", "admin")).toBeUndefined();
    });

    test("the middle: a conversation's messages, nothing else", () => {
        expect(regionSkeleton("middle", "conversation")).toBe("message");
        expect(regionSkeleton("middle", "empty")).toBeUndefined();
        expect(regionSkeleton("middle", "explore")).toBeUndefined();
        expect(regionSkeleton("middle", "wallet")).toBeUndefined();
    });

    test("the right column: a group's, channel's or community's members", () => {
        expect(regionSkeleton("right", "group_details")).toBe("member");
        expect(regionSkeleton("right", "channel_summary")).toBe("member");
        expect(regionSkeleton("right", "community_members")).toBe("member");
        expect(regionSkeleton("right", "direct_chat_details")).toBeUndefined();
        expect(regionSkeleton("right", "message_thread_panel")).toBeUndefined();
    });
});
