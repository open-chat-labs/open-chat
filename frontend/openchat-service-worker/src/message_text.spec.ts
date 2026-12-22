import { describe, expect, test } from "vitest";
import { messageText } from "./message_text";

describe("messageText", () => {
    test("is the message's own text when it has any", () => {
        expect(messageText("hello", "Image", undefined)).toBe("hello");
    });

    test("shows a custom emoji by its name", () => {
        expect(messageText("gm @CustomEmoji(chat) @CE(wave)", "Text", undefined)).toBe(
            "gm :chat: :wave:",
        );
    });

    // The names are those of `MessageContentType`'s Display in the backend
    test.each([
        ["Image", "Image message"],
        ["Poll", "Created a poll"],
        ["VideoCall", "Video call message"],
        ["P2PSwap", "P2P swap message"],
        ["PrizeWinner", "Prize winner message"],
        ["user_referral_card", "User referral card message"],
    ])("describes a %s message without text as '%s'", (messageType, expected) => {
        expect(messageText(undefined, messageType, undefined)).toBe(expected);
        expect(messageText("", messageType, undefined)).toBe(expected);
    });
});
