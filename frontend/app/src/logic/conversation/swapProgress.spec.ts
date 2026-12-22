import type { P2PSwapContent } from "@client";
import { describe, expect, test } from "vitest";
import { swapOfferDetails } from "./swapProgress";

const token = (symbol: string) => ({
    symbol,
    ledger: symbol.toLowerCase(),
    decimals: 8,
    fee: 10_000n,
});

const content = {
    kind: "p2p_swap_content",
    token0: token("CHAT"),
    token1: token("ICP"),
    token0Amount: 5_000_000_000n,
    token1Amount: 100_000_000n,
    expiresAt: 0n,
    swapId: 1,
    token0TxnIn: 1n,
    status: {
        kind: "p2p_swap_completed",
        acceptedBy: "bob",
        token1TxnIn: 2n,
        token0TxnOut: 3n,
        token1TxnOut: 4n,
    },
} as P2PSwapContent;

const registry = new Map(
    ["CHAT", "ICP"].map((symbol) => [
        symbol.toLowerCase(),
        { symbol, decimals: 8, transferFee: 10_000n, enabled: true },
    ]),
);

// the app's words, as en.json has them
const words: Record<string, string> = {
    open: "[Transfer of {token0}]({token0TxnIn}) from {user0} to escrow",
    accepting: "Accepted by {user1}",
    accepted: "[Transfer of {token1}]({token1TxnIn}) from {user1} to escrow",
    swapped: "[{token1}]({token1TxnOut}) to {user0} [and {token0}]({token0TxnOut}) to {user1}",
};
const text = (key: string, values: Record<string, string> = {}) =>
    (words[key.split(".").pop() ?? ""] ?? key).replace(/{(\w+)}/g, (_, name) => values[name]);

const details = (
    txnUrl?: (txn: bigint, ledger: string) => string | undefined,
    userName = (userId: string) => userId,
) => swapOfferDetails("alice", content, { registry, userName, text, txnUrl }).steps;

describe("#11216 invariant 4: a swap offer's details link each escrow transfer to its transaction", () => {
    const url = (txn: bigint, ledger: string) => `https://${ledger}/${txn}`;

    test("each transfer links to its own transaction, on its own token's ledger", () => {
        const links = details(url).map((s) =>
            s.parts?.flatMap((p) => (p.href === undefined ? [] : [p.href])),
        );
        expect(links).toEqual([
            ["https://chat/1"],
            [],
            ["https://icp/2"],
            ["https://icp/4", "https://chat/3"],
            [],
        ]);
        expect(details(url)[0].label).toBe("Transfer of CHAT from alice to escrow");
    });

    test("a token with no explorer, or a view that asks for none, has no links", () => {
        expect(details(() => "")[0]).toEqual({
            label: "Transfer of CHAT from alice to escrow",
            state: "done",
        });
        expect(details().every((s) => s.parts === undefined)).toBe(true);
    });

    test("someone's name can't put a link in it", () => {
        const step = details(url, () => "[free ICP](https://evil.example)")[1];
        expect(step.label).toBe("Accepted by free ICP");
        expect(step.parts?.some((p) => p.href !== undefined)).toBe(false);
    });
});
