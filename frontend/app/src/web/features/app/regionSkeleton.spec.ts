import { describe, expect, test } from "vitest";
import { regionSkeleton, skeletonDrawsOwnBack } from "./regionSkeleton";

const wide = { narrow: false };
const narrow = { narrow: true, back: "/chats" };

describe("regionSkeleton", () => {
    test("the left column: the chat list for its scope, and the other lists", () => {
        expect(regionSkeleton("left", { kind: "chats", scope: { kind: "chats" } }, wide)).toEqual({
            kind: "chats",
            scope: { kind: "chats" },
        });
        const community = {
            kind: "community" as const,
            id: { kind: "community" as const, communityId: "c1" },
        };
        expect(regionSkeleton("left", { kind: "chats", scope: community }, wide)).toEqual({
            kind: "chats",
            scope: community,
        });
        expect(regionSkeleton("left", { kind: "activity" }, wide)).toEqual({
            kind: "activity",
            back: false,
        });
        // opened over a chat or a wallet page: its back button
        expect(regionSkeleton("left", { kind: "activity", over: true }, wide)).toEqual({
            kind: "activity",
            back: true,
        });
        expect(regionSkeleton("left", { kind: "wallet" }, wide)).toEqual({
            kind: "wallet",
        });
        expect(regionSkeleton("left", { kind: "admin" }, wide)).toBeUndefined();
    });

    test("the middle: a conversation, its header the shape of the route's chat", () => {
        expect(
            regionSkeleton(
                "middle",
                { kind: "conversation", route: { chatId: { kind: "direct_chat", userId: "u1" } } },
                wide,
            ),
        ).toEqual({ kind: "conversation", header: "user", backRoom: false });
        expect(
            regionSkeleton(
                "middle",
                { kind: "conversation", route: { chatId: { kind: "group_chat", groupId: "g1" } } },
                wide,
            ),
        ).toEqual({ kind: "conversation", header: "group", backRoom: false });
        expect(regionSkeleton("middle", { kind: "empty" }, wide)).toBeUndefined();
        expect(regionSkeleton("middle", { kind: "explore" }, wide)).toBeUndefined();
        expect(regionSkeleton("middle", { kind: "wallet", view: "send" }, wide)).toBeUndefined();
        expect(
            regionSkeleton("middle", { kind: "wallet", view: "recipients" }, wide),
        ).toBeUndefined();
    });

    test("the middle: the wallet's All activity and a token's page", () => {
        expect(regionSkeleton("middle", { kind: "wallet", view: "all" }, wide)).toEqual({
            kind: "walletMain",
            token: undefined,
        });
        expect(
            regionSkeleton("middle", { kind: "wallet", view: "token", ledger: "ryjl3" }, wide),
        ).toEqual({ kind: "walletMain", token: "ryjl3" });
    });

    test("a narrow screen's conversation header leaves room for the toolbar's Back", () => {
        const conversation = {
            kind: "conversation",
            route: { chatId: { kind: "group_chat" as const, groupId: "g1" } },
        };
        expect(regionSkeleton("middle", conversation, narrow)).toMatchObject({ backRoom: true });
        // no Back to leave room for
        expect(regionSkeleton("middle", conversation, { narrow: true })).toMatchObject({
            backRoom: false,
        });
    });

    test("the right column: an open thread loading", () => {
        expect(regionSkeleton("right", { kind: "thread" }, wide)).toEqual({ kind: "thread" });
    });

    test("the right column's other panels keep the spinner: they open on no list", () => {
        expect(regionSkeleton("right", { kind: "group_details" }, wide)).toBeUndefined();
        expect(regionSkeleton("right", { kind: "channel_summary" }, wide)).toBeUndefined();
        expect(regionSkeleton("right", { kind: "community_members" }, wide)).toBeUndefined();
        expect(regionSkeleton("right", { kind: "direct_chat_details" }, wide)).toBeUndefined();
    });
});

describe("skeletonDrawsOwnBack", () => {
    test("the wallet's page has its own Back: no toolbar over it", () => {
        expect(skeletonDrawsOwnBack({ kind: "walletMain", token: "ryjl3" })).toBe(true);
        expect(skeletonDrawsOwnBack({ kind: "walletMain", token: undefined })).toBe(true);
    });

    test("the others, and no skeleton, keep the toolbar", () => {
        expect(
            skeletonDrawsOwnBack({ kind: "conversation", header: "group", backRoom: true }),
        ).toBe(false);
        expect(skeletonDrawsOwnBack({ kind: "thread" })).toBe(false);
        expect(skeletonDrawsOwnBack(undefined)).toBe(false);
    });
});
