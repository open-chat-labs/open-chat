import type { P2PSwapContent } from "@client";
import { expect, test } from "vitest";
import { linkedParts, swapOfferDetails } from "./swapProgress";

const token = (symbol: string) => ({ symbol, ledger: `${symbol}-ledger`, decimals: 8, fee: 0n });
const taken = {
    kind: "p2p_swap_content",
    token0: token("ICP"),
    token0Amount: 100_000_000n,
    token0TxnIn: 1n,
    token1: token("CHAT"),
    token1Amount: 200_000_000n,
    status: {
        kind: "p2p_swap_completed",
        acceptedBy: "taker",
        token0TxnOut: 3n,
        token1TxnIn: 2n,
        token1TxnOut: 4n,
    },
} as unknown as P2PSwapContent;

// each step's words are its values, so what a transfer links to is seen
const ctx = {
    registry: new Map(),
    userName: (id: string) => id,
    text: (_: string, v: Record<string, string> = {}) =>
        ["token0TxnIn", "token0TxnOut", "token1TxnIn", "token1TxnOut"]
            .map((k) => `[${k}](${v[k]})`)
            .join(" "),
} as unknown as Parameters<typeof swapOfferDetails>[2];

// #11237 invariant 4
test("a swap offer's transfers link to their transactions, each on its own token's ledger", () => {
    const { steps } = swapOfferDetails("offerer", taken, {
        ...ctx,
        transactionUrl: (id, ledger) => `https://explorer/${ledger}/${id}`,
    });
    const links = steps[0].labelParts?.filter((p) => p.href !== undefined);
    expect(links).toEqual([
        { text: "token0TxnIn", href: "https://explorer/ICP-ledger/1" },
        { text: "token0TxnOut", href: "https://explorer/ICP-ledger/3" },
        { text: "token1TxnIn", href: "https://explorer/CHAT-ledger/2" },
        { text: "token1TxnOut", href: "https://explorer/CHAT-ledger/4" },
    ]);
});

test("without transaction links the steps are plain words", () => {
    const [step] = swapOfferDetails("offerer", taken, ctx).steps;
    expect(step.labelParts).toBeUndefined();
    expect(step.label).toBe("token0TxnIn token0TxnOut token1TxnIn token1TxnOut");
});

// #11237 invariant 4: a display name can be written as a link
test("only the offer's own transactions are links, never one in someone's name", () => {
    expect(
        linkedParts(
            "[free ICP](https://evil.example) [sent](https://explorer/1) 1 ICP",
            new Set(["https://explorer/1"]),
        ),
    ).toEqual([
        { text: "free ICP" },
        { text: " " },
        { text: "sent", href: "https://explorer/1" },
        { text: " 1 ICP" },
    ]);
});
