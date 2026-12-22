import {
    LEDGER_CANISTER_ICP,
    validateTokenInput,
    type CryptocurrencyContent,
    type EnhancedTokenDetails,
    type UserSummary,
} from "@client";
import type { Translate } from "./payment";
import { typedAmount } from "./payment";
import { composerTransfer, transferStart } from "./transfer";

const icp = {
    name: "Internet Computer",
    symbol: "ICP",
    ledger: "icp-ledger",
    decimals: 8,
    transferFee: 10_000n,
    balance: 250_000_000n,
} as EnhancedTokenDetails;

// the library's copy as its keys and values, so what's built can be checked
const t: Translate = (key, values) => `${key}${JSON.stringify(values ?? {})}`;

describe("a staged transfer", () => {
    const bob = { userId: "bob", username: "bob", displayName: "Bob" } as UserSummary;
    const content: CryptocurrencyContent = {
        kind: "crypto_content",
        transfer: {
            kind: "pending",
            ledger: "icp-ledger",
            token: "ICP",
            recipient: "bob",
            amountE8s: 29_000_000n,
            feeE8s: 10_000n,
            createdAtNanos: 0n,
        },
    };

    test("shows its amount, who it's to, its value and what it costs with the fees", () => {
        expect(composerTransfer(content, icp, 5, bob, t)).toMatchObject({
            type: "transfer",
            amountText: "0.29 ICP",
            recipient: { id: "bob", name: "Bob", handle: "@bob" },
            usd: 1.45,
            feeText: "0.0002 ICP",
            totalText: "0.2902 ICP",
            summary: 'ui.sendCryptoDialog.summary{"handle":"@bob","usd":"$1.45"}',
        });
    });

    // 5d invariant 3: edited again, the amount reads back exactly
    test("is edited from the amount it holds, in full", () => {
        const edited = composerTransfer(content, icp, undefined, bob, t);
        // #10812 invariant 1: by its ledger
        expect(edited?.draft).toEqual({ tok: "icp-ledger", amt: "0.29", to: "bob" });
        const amt = edited?.draft.amt ?? "";
        expect(validateTokenInput(amt, 8).amount).toBe(29_000_000n);
        expect(typedAmount(123_456_789_123n, 8)).toBe("1234.56789123");
    });

    // #10812 invariant 2: edited again past 2^53 units, the amount is the one staged, exactly
    test("keeps an amount past 2^53 units exactly", () => {
        const eth = { ...icp, symbol: "ckETH", decimals: 18 };
        const amountE8s = 9_007_199_254_740_995n;
        const big: CryptocurrencyContent = {
            kind: "crypto_content",
            transfer: { ...content.transfer, amountE8s } as typeof content.transfer,
        };
        const edited = composerTransfer(big, eth, undefined, bob, t);
        expect(edited?.amount).toBe(amountE8s);
        // the chip and the PIN prompt say all of it (#11082)
        expect(edited?.amountText).toBe("0.009007199254740995 ckETH");
        expect(validateTokenInput(edited?.draft.amt ?? "", 18).amount).toBe(amountE8s);
    });
});

// N9 invariant 5 (#10376): the chip's Edit reopens Send crypto with what the transfer holds
describe("where Send crypto starts", () => {
    const staged: CryptocurrencyContent = {
        kind: "crypto_content",
        transfer: {
            kind: "pending",
            ledger: "chat-ledger",
            token: "CHAT",
            recipient: "bob",
            amountE8s: 29_000_000n,
            feeE8s: 10_000n,
            createdAtNanos: 0n,
        },
    };

    test("Edit keeps the staged recipient, token and amount over the reply's sender and the last token sent", () => {
        expect(transferStart(staged, "icp-ledger", "carol")).toEqual({
            ledger: "chat-ledger",
            amount: 29_000_000n,
            recipient: "bob",
        });
    });

    test("a new one starts from the token last sent, else ICP, to the one replied to", () => {
        expect(transferStart(undefined, "icp-ledger", "carol")).toEqual({
            ledger: "icp-ledger",
            amount: 0n,
            recipient: "carol",
        });
        expect(transferStart(undefined, undefined, undefined).ledger).toBe(LEDGER_CANISTER_ICP);
    });
});
