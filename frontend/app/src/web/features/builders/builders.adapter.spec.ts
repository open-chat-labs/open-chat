import type { EnhancedTokenDetails } from "@client";
import { builderLedger, builderTokens, prizeTokens } from "./builders.adapter";

const icp = {
    name: "Internet Computer",
    symbol: "ICP",
    ledger: "icp-ledger",
    decimals: 8,
    transferFee: 10_000n,
    balance: 250_000_000n,
} as EnhancedTokenDetails;
const chat = { ...icp, name: "OpenChat", symbol: "CHAT", ledger: "chat-ledger", balance: 0n };
const rates = new Map([["icp-ledger", { toUSD: 5 }]]);

describe("the tokens a payment builder offers", () => {
    test("start from the one last sent, then the wallet's order", () => {
        const tokens = builderTokens([icp, chat], rates, "chat-ledger");
        expect(tokens.map((t) => t.ledger)).toEqual(["chat-ledger", "icp-ledger"]);
        expect(builderTokens([icp, chat], rates, undefined)[0].ledger).toBe("icp-ledger");
    });

    test("cost the transfer's fee and its approval's, and at least 10 transfer fees", () => {
        const [{ token }] = builderTokens([icp], rates, undefined);
        expect(token).toMatchObject({
            symbol: "ICP",
            decimals: 8,
            bal: 250_000_000n,
            fee: 20_000n,
            min: 100_000n,
            usd: 5,
        });
    });

    // #10812 invariant 1: a builder's transfer goes to the ledger of the token picked, even when
    // another token shares its symbol
    test("are each known by their ledger, also when two share a symbol", () => {
        const twin = { ...icp, ledger: "other-ledger" };
        const tokens = builderTokens([icp, twin], rates, undefined);
        expect(tokens.map((t) => t.token.id)).toEqual(["icp-ledger", "other-ledger"]);
        expect(builderLedger(tokens, "other-ledger")).toBe("other-ledger");
        expect(builderLedger(tokens, "icp-ledger")).toBe("icp-ledger");
        // a symbol names no token
        expect(builderLedger(tokens, "ICP")).toBeUndefined();
        expect(prizeTokens([icp, twin], rates, undefined).map((t) => t.token.id)).toEqual([
            "icp-ledger",
            "other-ledger",
        ]);
    });

    // #10812 invariant 2: the amount a builder sends is exactly the amount shown, with no rounding
    // past 2^53 units
    test("carry balances exactly, past 2^53 units", () => {
        const eth = { ...icp, symbol: "ckETH", decimals: 18, balance: 9_007_199_254_740_995n };
        const [{ token }] = builderTokens([eth], rates, undefined);
        expect(token.bal).toBe(9_007_199_254_740_995n);
        expect(prizeTokens([eth], rates, undefined)[0].token.bal).toBe(9_007_199_254_740_995n);
    });
});
