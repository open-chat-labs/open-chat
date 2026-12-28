import {
    LEDGER_CANISTER_CKBTC,
    LEDGER_CANISTER_CKSOL,
    type AccountTransaction,
    type EnhancedTokenDetails,
} from "@client";
import { parseAmount } from "@openchat/ui/src/lib/amount";
import { swapAmountBlock, swapPick } from "@openchat/ui/src/lib/wallet";
import { describe, expect, test } from "vitest";
import type { HistoryState } from "./transactionHistoryState.svelte";
import {
    activityExplorerUrl,
    activityId,
    allActivityPage,
    displayDecimals,
    panelSettings,
    parseActivityId,
    sendTokenNets,
    sentTransaction,
    supportedCount,
    tokenActivity,
    walletToken,
    walletTokenActions,
    walletTokens,
} from "./walletTokens";
import { amountUnits } from "./walletSend";

function token(over: Partial<EnhancedTokenDetails> = {}): EnhancedTokenDetails {
    return {
        name: "OpenChat",
        symbol: "CHAT",
        ledger: "chat-ledger",
        index: "chat-index",
        decimals: 8,
        transferFee: 100_000n,
        logo: "",
        infoUrl: "",
        transactionUrlFormat: "",
        supportedStandards: ["ICRC-1", "ICRC-2"],
        added: 0n,
        enabled: true,
        oneSecEnabled: false,
        evmContractAddresses: [],
        lastUpdated: 0n,
        balance: 150_000_000n,
        dollarBalance: undefined,
        icpBalance: undefined,
        btcBalance: undefined,
        ethBalance: undefined,
        zero: false,
        urlFormat: "",
        ...over,
    };
}

describe("the wallet's tokens", () => {
    test("invariant 1: a token is identified by its ledger, so two with one symbol stay apart", () => {
        const a = walletToken(token(), 0.05, []);
        const b = walletToken(token({ ledger: "another-chat" }), 0.05, []);
        expect(a.id).toBe("chat-ledger");
        expect(b.id).toBe("another-chat");
        expect(a.symbol).toBe(b.symbol);
    });

    test("amounts are in whole tokens, the logo is its face", () => {
        const t = walletToken(token({ logo: "/chat.svg" }), 0.05, ["send", "refresh"]);
        expect(t).toMatchObject({ held: 1.5, fee: 0.001, price: 0.05, standard: "ICRC-2" });
        // to a user: the transfer, and the approval it's pulled through
        expect(t.userFee).toBe(0.002);
        expect(t.logo).toBe("/chat.svg");
        expect(t.grad).toMatch(/^linear-gradient/);
    });

    test.each([
        [8, 123_456_789n],
        // more digits than a float holds
        [8, 9_007_199_254_740_993n],
        [9, 100_123_456_789n],
        [18, 1_999_999_999_999_999_999n],
        // 90.49649791, a hair less as a float
        [18, 90_496_497_910_000_000_000n],
    ])(
        "Swap's Max is the balance and a share never above it (%i decimals)",
        (decimals, balance) => {
            const t = walletToken(token({ decimals, balance }), 0.05, []);
            const picked = (share: number) => amountUnits(swapPick(t, share), decimals)!;
            expect(picked(1)).toBe(balance);
            expect(swapAmountBlock(parseAmount(swapPick(t, 1)), t)).not.toBe("over");
            for (const [share, of] of [
                [0.25, 4n],
                [0.5, 2n],
            ] as const) {
                expect(picked(share) * of).toBeLessThanOrEqual(balance);
                // no more is left out than a unit of the decimals Swap counts in
                const step = 10n ** BigInt(decimals - Math.min(decimals, 8));
                expect((picked(share) + step) * of).toBeGreaterThan(balance);
            }
        },
    );

    test("Remove is the panel's Hide", () => {
        expect(walletTokenActions(["send", "receive", "swap", "refresh", "remove"])).toEqual([
            "send",
            "receive",
            "swap",
            "refresh",
            "hide",
        ]);
    });

    test("Send's networks: the IC for every token, Bitcoin's own for BTC, Solana for ckSOL, the EVM chains for oneSec's", () => {
        expect(sendTokenNets(token())).toEqual(["icp"]);
        expect(sendTokenNets(token({ symbol: "ICP" }))).toEqual(["icp"]);
        expect(sendTokenNets(token({ symbol: "BTC", ledger: LEDGER_CANISTER_CKBTC }))).toEqual([
            "icp",
            "btc",
        ]);
        expect(sendTokenNets(token({ symbol: "ckSOL", ledger: LEDGER_CANISTER_CKSOL }))).toEqual([
            "icp",
            "sol",
        ]);
        const usdc = token({
            symbol: "USDC",
            oneSecEnabled: true,
            evmContractAddresses: [{ token: "USDC", chain: "Base", address: "0x1" }],
        });
        expect(sendTokenNets(usdc)).toEqual(["icp", "eth"]);
    });

    test("shows 8 places for a token worth a lot, 2 for a dollar one, else 4, never more than it has", () => {
        expect(displayDecimals(8, 62_000)).toBe(8);
        expect(displayDecimals(6, 1)).toBe(2);
        expect(displayDecimals(8, 5.4)).toBe(4);
        expect(displayDecimals(2, 0.05)).toBe(2);
    });
});

describe("a token's activity", () => {
    const me = { userId: "me-user", cryptoAccount: "me-account" };
    const tx = (id: bigint, from: string, to: string): AccountTransaction => ({
        kind: "transfer",
        id,
        amount: 200_000_000n,
        timestamp: new Date(1000),
        from,
        to,
    });

    test("invariant 2: between the user's own wallets is neither sent nor received", () => {
        const rows = tokenActivity(
            [
                tx(3n, "me-user", "me-account"),
                tx(2n, "me-account", "them"),
                tx(1n, "them", "me-account"),
            ],
            token(),
            0.5,
            {
                me,
                users: new Map(),
                saved: [{ name: "Exchange", account: "them" }],
                unknown: "Unknown",
            },
        );
        expect(rows.map((r) => r.kind)).toEqual(["own", "send", "receive"]);
        expect(rows[1]).toMatchObject({
            id: "chat-ledger:2",
            token: "chat-ledger",
            party: "Exchange",
            amount: 2,
            fiat: 1,
            timestamp: 1000,
        });
    });

    test("a mint (no sender) or a burn (no recipient) names the other side as unknown", () => {
        const mint: AccountTransaction = {
            kind: "mint",
            id: 5n,
            amount: 1n,
            timestamp: new Date(0),
            to: "me-account",
        };
        const burn: AccountTransaction = {
            kind: "burn",
            id: 4n,
            amount: 1n,
            timestamp: new Date(0),
            from: "me-user",
        };
        const rows = tokenActivity([mint, burn], token(), 0, {
            me,
            users: new Map(),
            saved: [],
            unknown: "Unknown",
        });
        expect(rows.map((r) => [r.kind, r.party])).toEqual([
            ["receive", "Unknown"],
            ["send", "Unknown"],
        ]);
    });
});

describe("the wallet's catalogue", () => {
    test("every token with its price; one counted per ledger, as the picker lists them", () => {
        const list = walletTokens(
            [
                token(),
                token({ ledger: "another-chat", balance: 0n }),
                token({ symbol: "ICP", ledger: "icp" }),
            ],
            new Map([["icp", { toUSD: 5 }]]),
            {
                swappable: new Set(),
                manualWallet: false,
                disabled: { send: false, receive: false, swap: false },
            },
        );
        expect(list.map((t) => [t.id, t.price])).toEqual([
            ["chat-ledger", 0],
            ["another-chat", 0],
            ["icp", 5],
        ]);
        expect(supportedCount(list)).toBe(3);
    });

    test("the panel reads the wallet config: a minimum value, or the chosen ledgers", () => {
        expect(panelSettings({ kind: "auto_wallet", minDollarValue: 2.5 })).toEqual({
            autoConfig: true,
            minBalance: "2.5",
        });
        expect(panelSettings({ kind: "manual_wallet", tokens: new Set(["a", "b"]) })).toEqual({
            autoConfig: false,
            tokens: ["a", "b"],
        });
    });
});

describe("activity ids", () => {
    test("a row's id holds its ledger, as a block index is only unique within one", () => {
        expect(activityId("ryjl3-tyaaa-aaaaa-aaaba-cai", 42n)).toBe(
            "ryjl3-tyaaa-aaaaa-aaaba-cai:42",
        );
        expect(parseActivityId("ryjl3-tyaaa-aaaaa-aaaba-cai:42")).toEqual({
            ledger: "ryjl3-tyaaa-aaaaa-aaaba-cai",
            blockIndex: 42n,
        });
        expect(activityId("a", 1n)).not.toBe(activityId("b", 1n));
        expect(parseActivityId("42")).toBeUndefined();
        expect(parseActivityId("ledger:x")).toBeUndefined();
    });
});

describe("a history row's explorer link", () => {
    const tokens = new Map([
        ["icp-ledger", { transactionUrlFormat: "https://icp.example/tx/{block_index}" }],
        ["chat-ledger", { transactionUrlFormat: "https://chat.example/{transaction_index}" }],
        ["no-explorer", { transactionUrlFormat: "" }],
    ]);

    test("invariant: it opens exactly that transaction, on its own token's ledger", () => {
        expect(activityExplorerUrl(activityId("icp-ledger", 42n), tokens)).toBe(
            "https://icp.example/tx/42",
        );
        // the same block index on another ledger is another transaction, on that token's explorer
        expect(activityExplorerUrl(activityId("chat-ledger", 42n), tokens)).toBe(
            "https://chat.example/42",
        );
        expect(activityExplorerUrl(activityId("chat-ledger", 7n), tokens)).toBe(
            "https://chat.example/7",
        );
    });

    test("no link for a token without an explorer, or one the app doesn't know", () => {
        expect(activityExplorerUrl(activityId("no-explorer", 1n), tokens)).toBeUndefined();
        expect(activityExplorerUrl(activityId("unknown", 1n), tokens)).toBeUndefined();
    });
});

describe("a send's pending row", () => {
    // #10826 invariant 1: the pending row is named by the block the send returned, and is the id
    // the token's history lists that transaction under, so it goes once the history has it
    test("is named by the send's block, as the history's row for that block is", () => {
        const sent = sentTransaction("chat-ledger", 42n);
        if (sent === true) throw new Error("expected an id");
        const tx: AccountTransaction = {
            kind: "transfer",
            id: 42n,
            amount: 1n,
            timestamp: new Date(0),
            from: "me-account",
            to: "them",
        };
        const [row] = tokenActivity([tx], token(), 0, {
            me: { userId: "me-user", cryptoAccount: "me-account" },
            users: new Map(),
            saved: [],
            unknown: "?",
        });
        expect(sent.id).toBe(row.id);
        expect(sent.ref).toBe("42");
        expect(sentTransaction("chat-ledger", undefined)).toBe(true);
    });
});

describe("All activity", () => {
    const at = (id: bigint, time: number): AccountTransaction => ({
        kind: "transfer",
        id,
        amount: 1n,
        timestamp: new Date(time),
        from: "a",
        to: "b",
    });
    const history = (transactions: AccountTransaction[], more: boolean, loadingMore = false) => ({
        state: {
            kind: "loaded",
            history: { transactions },
            loadingMore,
        } satisfies HistoryState,
        moreAvailable: more,
    });
    const ids = (page: ReturnType<typeof allActivityPage>) =>
        Object.fromEntries(page.transactions.map(([l, txs]) => [l, txs.map((t) => t.id)]));

    test("lists a row only once every history with more to load has reached back past it", () => {
        // ICP's page reaches back to 50, CHAT's to 10 with more to come, BTC's is all there is
        const page = allActivityPage([
            ["icp", history([at(3n, 90), at(2n, 70), at(1n, 50)], true)],
            ["chat", history([at(9n, 80), at(8n, 10)], true)],
            ["btc", history([at(5n, 60), at(4n, 5)], false)],
        ]);
        expect(ids(page)).toEqual({ icp: [3n, 2n, 1n], chat: [9n], btc: [5n] });
        expect(page.more).toBe(true);
        // ICP has reached back least: its next page comes first
        expect(page.next).toEqual(["icp"]);
    });

    test("with nothing more to load, every row is listed", () => {
        const page = allActivityPage([
            ["icp", history([at(1n, 50)], false)],
            ["chat", history([at(8n, 10)], false)],
        ]);
        expect(ids(page)).toEqual({ icp: [1n], chat: [8n] });
        expect(page.more).toBe(false);
        expect(page.next).toEqual([]);
    });

    test("a history that failed is named, one still loading isn't yet", () => {
        const page = allActivityPage([
            ["icp", { state: { kind: "failed" }, moreAvailable: false }],
            ["chat", { state: { kind: "loading" }, moreAvailable: false }],
            ["btc", history([at(1n, 1)], false, true)],
        ]);
        expect(page.failed).toEqual(["icp"]);
        expect(page.loadingMore).toBe(true);
    });
});
