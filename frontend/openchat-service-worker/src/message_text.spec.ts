import { describe, expect, test } from "vitest";
import { messageText } from "./message_text";

describe("messageText", () => {
    test("is the message's own text when it has any", () => {
        expect(messageText("hello", "Image", undefined, undefined)).toBe("hello");
    });

    test("shows a custom emoji by its name", () => {
        expect(messageText("gm @CustomEmoji(chat) @CE(wave)", "Text", undefined, undefined)).toBe(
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
        expect(messageText(undefined, messageType, undefined, undefined)).toBe(expected);
        expect(messageText("", messageType, undefined, undefined)).toBe(expected);
    });

    describe("of a crypto transfer", () => {
        const sent = (amount: bigint, symbol: string, decimals: number | undefined) =>
            messageText(
                undefined,
                "Crypto",
                {
                    recipient: "bob",
                    recipientUsername: undefined,
                    ledger: "ledger",
                    symbol,
                    amount,
                },
                decimals,
            );

        test.each([
            [150_000_000n, "ICP", 8, "Sent 1.50 ICP"],
            [2_000_000n, "ckUSDC", 6, "Sent 2.00 ckUSDC"],
            [10_000_000_000_000_000n, "ckETH", 18, "Sent 0.01 ckETH"],
            [1n, "ckBTC", 8, "Sent 0.00000001 ckBTC"],
            [1_234_567_890_123_456_789n, "ckETH", 18, "Sent 1.234567890123456789 ckETH"],
            [1_234_500_000_000n, "ICP", 8, "Sent 12345.0 ICP"],
            [123_456_700_000_000n, "ICP", 8, "Sent 1234567 ICP"],
            [7n, "NFTs", 0, "Sent 7 NFTs"],
        ])("shows %s of %s, which has %s decimals, as '%s'", (amount, symbol, decimals, text) => {
            expect(sent(amount, symbol, decimals)).toBe(text);
        });

        test("shows no amount when the token's decimals aren't known", () => {
            expect(sent(2_000_000n, "ckUSDC", undefined)).toBe("Sent ckUSDC");
        });
    });
});
