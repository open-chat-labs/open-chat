import { newSwapOfferContent, validateTokenInput, type EnhancedTokenDetails } from "@client";
import type { Translate } from "./payment";
import { composerSwapOffer, swapDepositFees } from "./swap";

const icp = {
    name: "Internet Computer",
    symbol: "ICP",
    ledger: "icp-ledger",
    decimals: 8,
    transferFee: 10_000n,
    balance: 250_000_000n,
} as EnhancedTokenDetails;
const chat = { ...icp, name: "OpenChat", symbol: "CHAT", ledger: "chat-ledger", balance: 0n };

// the library's copy as its keys and values, so what's built can be checked
const t: Translate = (key, values) => `${key}${JSON.stringify(values ?? {})}`;

describe("a swap offer in the builder", () => {
    const content = newSwapOfferContent({
        token0: { ledger: "icp-ledger", symbol: "ICP", fee: 10_000n, decimals: 8 },
        token1: { ledger: "chat-ledger", symbol: "CHAT", fee: 10_000n, decimals: 8 },
        amount0: 129_000_000n,
        amount1: 5_000_000_000n,
        expiresInMs: 7 * 24 * 60 * 60 * 1000,
    });
    if (content === undefined) throw new Error("no offer");

    // 5d invariant 2, as the dialog prices it
    test("costs two transfer fees and the approval fee on top of what's offered", () => {
        expect(swapDepositFees(icp)).toBe(30_000n);
    });

    test("staged, shows what's offered for what, how long it's open and what it takes", () => {
        expect(composerSwapOffer(content, icp, chat, { give: 5, get: undefined }, t)).toMatchObject(
            {
                type: "swap",
                title: "1.29 ICP → 50.00 CHAT",
                give: { amount: "1.29", usd: "≈ $6.45" },
                get: { amount: "50.00", usd: "" },
                expiresIn: "7d",
                expiresInMs: 7 * 24 * 60 * 60 * 1000,
                summary:
                    'ui.swapOfferDialog.summary{"expires":"ui.swapOfferDialog.durationShort{\\"count\\":7,\\"unit\\":\\"d\\"}","amount":"1.2903","symbol":"ICP"}',
            },
        );
    });

    // 5d invariant 3: edited again, the amounts read back exactly
    test("is edited from what it holds", () => {
        const offer = composerSwapOffer(content, icp, chat, { give: 5, get: 1 }, t);
        expect(offer.draft).toEqual({
            give: "icp-ledger",
            get: "chat-ledger",
            amt: "1.29",
            want: "50.00",
            dur: 3,
            prem: null,
        });
        expect(validateTokenInput(offer.draft.amt, 8).amount).toBe(129_000_000n);
    });

    // N9 invariant 5 (#10376): Edit reads back what's staged; #11082: so do the chip and the PIN prompt
    test("is shown and edited with all of its amounts", () => {
        const precise = newSwapOfferContent({
            token0: { ledger: "icp-ledger", symbol: "ICP", fee: 10_000n, decimals: 8 },
            token1: { ledger: "chat-ledger", symbol: "CHAT", fee: 10_000n, decimals: 8 },
            amount0: 123_456_789n,
            amount1: 987_654_321n,
            expiresInMs: 60 * 60 * 1000,
        });
        if (precise === undefined) throw new Error("no offer");
        const offer = composerSwapOffer(precise, icp, chat, { give: 5, get: 1 }, t);
        expect(offer.title).toBe("1.23456789 ICP → 9.87654321 CHAT");
        expect(offer.summary).toContain('"amount":"1.23486789"');
        expect(validateTokenInput(offer.draft.amt, 8).amount).toBe(123_456_789n);
        expect(validateTokenInput(offer.draft.want, 8).amount).toBe(987_654_321n);
    });
});
