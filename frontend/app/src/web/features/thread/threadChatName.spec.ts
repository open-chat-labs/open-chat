import { describe, expect, test } from "vitest";
import type { ChatSummary } from "@client";
import { threadChatName } from "./threadChatName";

const name = (userId: string) => `name of ${userId}`;

describe("threadChatName", () => {
    test("no chat yet: nothing (the loading panel shimmers it)", () => {
        expect(threadChatName(undefined, name)).toBe("");
    });

    test("a group's or channel's name", () => {
        expect(threadChatName({ kind: "group_chat", name: "Book club" } as ChatSummary, name)).toBe(
            "Book club",
        );
        expect(threadChatName({ kind: "channel", name: "general" } as ChatSummary, name)).toBe(
            "general",
        );
    });

    test("a DM's user's display name", () => {
        expect(
            threadChatName({ kind: "direct_chat", them: { userId: "u1" } } as ChatSummary, name),
        ).toBe("name of u1");
    });
});
