import { describe, expect, test } from "vitest";
import { regionSkeleton } from "./regionSkeleton";

describe("regionSkeleton", () => {
    test("the left column: the chat list for its scope, and the other lists", () => {
        expect(regionSkeleton("left", { kind: "chats", scope: { kind: "chats" } })).toEqual({
            kind: "chats",
            scope: { kind: "chats" },
        });
        const community = { kind: "community" as const, id: { kind: "community" as const, communityId: "c1" } };
        expect(regionSkeleton("left", { kind: "chats", scope: community })).toEqual({
            kind: "chats",
            scope: community,
        });
        expect(regionSkeleton("left", { kind: "activity" })).toEqual({
            kind: "list",
            variant: "activity",
        });
        expect(regionSkeleton("left", { kind: "wallet" })).toEqual({ kind: "list", variant: "token" });
        expect(regionSkeleton("left", { kind: "admin" })).toBeUndefined();
    });

    test("the middle: a conversation, its header the shape of the route's chat", () => {
        expect(
            regionSkeleton("middle", {
                kind: "conversation",
                route: { chatId: { kind: "direct_chat", userId: "u1" } },
            }),
        ).toEqual({ kind: "conversation", header: "user" });
        expect(
            regionSkeleton("middle", {
                kind: "conversation",
                route: { chatId: { kind: "group_chat", groupId: "g1" } },
            }),
        ).toEqual({ kind: "conversation", header: "group" });
        expect(regionSkeleton("middle", { kind: "empty" })).toBeUndefined();
        expect(regionSkeleton("middle", { kind: "explore" })).toBeUndefined();
        expect(regionSkeleton("middle", { kind: "wallet" })).toBeUndefined();
    });

    test("the right column: a group's, channel's or community's members", () => {
        const member = { kind: "list", variant: "member" };
        expect(regionSkeleton("right", { kind: "group_details" })).toEqual(member);
        expect(regionSkeleton("right", { kind: "channel_summary" })).toEqual(member);
        expect(regionSkeleton("right", { kind: "community_members" })).toEqual(member);
        expect(regionSkeleton("right", { kind: "direct_chat_details" })).toBeUndefined();
        expect(regionSkeleton("right", { kind: "thread" })).toBeUndefined();
    });
});
