import { describe, expect, test } from "vitest";
import { conversationHeaderKind } from "./conversationChrome";

describe("conversationHeaderKind", () => {
    test("a DM's header is a user's, a group's a group's, a channel's a channel's", () => {
        expect(conversationHeaderKind("direct_chat")).toBe("user");
        expect(conversationHeaderKind("group_chat")).toBe("group");
        expect(conversationHeaderKind("channel")).toBe("channel");
    });

    test("no chat yet reads as a channel, as the header did", () => {
        expect(conversationHeaderKind(undefined)).toBe("channel");
    });
});
