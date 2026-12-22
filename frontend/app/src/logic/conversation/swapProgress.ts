import { swapLeg, swapTokens, type P2PSwapContent, type TransactionId } from "@client";

/** How far a step of a swap offer's progress got. */
export type SwapStepStatus = "done" | "doing" | "todo" | "failed";

/** A step of a swap offer's progress: its label's key (`p2pSwap.progress.*`) and how far it got. */
export type SwapStep = { label: string; status: SwapStepStatus };

/**
 * A swap offer's progress, as the old trees' details show it: its steps, how it ended (none while
 * it's under way), who took it (`user1` in the steps' labels) and the escrow's transactions the
 * labels link to (each on its own token's ledger).
 */
export type SwapProgress = {
    steps: SwapStep[];
    result: { label: string; status: "done" | "failed" } | undefined;
    takenBy: string | undefined;
    token0TxnOut: TransactionId | undefined;
    token1TxnIn: TransactionId | undefined;
    token1TxnOut: TransactionId | undefined;
};

const key = (label: string): string => `p2pSwap.progress.${label}`;

const step = (label: string, status: SwapStepStatus): SwapStep => ({ label: key(label), status });

/**
 * A swap offer's progress from its status: open and waiting to be taken; taken (reserved, then
 * accepted with the taker's transfer in) and swapping; swapped; or cancelled or expired, pending
 * the refund until its transaction is known.
 */
export function swapProgress(content: P2PSwapContent): SwapProgress {
    const none = {
        result: undefined,
        takenBy: undefined,
        token0TxnOut: undefined,
        token1TxnIn: undefined,
        token1TxnOut: undefined,
    };
    const status = content.status;
    switch (status.kind) {
        case "p2p_swap_open":
            return { ...none, steps: [step("open", "done"), step("waiting", "todo")] };
        case "p2p_swap_cancelled":
        case "p2p_swap_expired": {
            const ended = status.kind === "p2p_swap_cancelled" ? "cancelled" : "expired";
            return status.token0TxnOut === undefined
                ? { ...none, steps: [step("open", "done"), step(`${ended}_pending`, "doing")] }
                : {
                      ...none,
                      steps: [step("open", "done"), step("refunded", "done")],
                      result: { label: key(ended), status: "failed" },
                      token0TxnOut: status.token0TxnOut,
                  };
        }
        case "p2p_swap_reserved":
            return {
                ...none,
                steps: [step("open", "done"), step("reserved", "doing")],
                takenBy: status.reservedBy,
            };
        case "p2p_swap_accepted":
            return {
                ...none,
                steps: [
                    step("open", "done"),
                    step("accepting", "done"),
                    step("accepted", "done"),
                    step("swapping", "doing"),
                ],
                takenBy: status.acceptedBy,
                token1TxnIn: status.token1TxnIn,
            };
        case "p2p_swap_completed":
            return {
                steps: [
                    step("open", "done"),
                    step("accepting", "done"),
                    step("accepted", "done"),
                    step("swapped", "done"),
                ],
                result: { label: key("completed"), status: "done" },
                takenBy: status.acceptedBy,
                token0TxnOut: status.token0TxnOut,
                token1TxnIn: status.token1TxnIn,
                token1TxnOut: status.token1TxnOut,
            };
    }
}

/** A swap offer's progress as one list of steps (ProgressTimeline's), how it ended last. */
export function swapTimeline(
    progress: SwapProgress,
): { label: string; state: "done" | "active" | "todo" | "failed" }[] {
    const steps =
        progress.result === undefined ? progress.steps : [...progress.steps, progress.result];
    return steps.map(({ label, status }) => ({
        label,
        state: status === "doing" ? "active" : status,
    }));
}

/** A step's words in pieces, some of them a link. */
export type LinkedText = { text: string; href?: string }[];

/**
 * A progress step's words with its links (`[text](url)`), where the url is one of `urls`: the
 * words have people's names in them, and nothing in a name may become a link. Any other link is its
 * text alone.
 */
export function linkedText(text: string, urls: ReadonlySet<string>): LinkedText {
    const pieces: LinkedText = [];
    let from = 0;
    for (const link of text.matchAll(/\[([^\]]*)\]\(([^)]*)\)/g)) {
        if (link.index > from) pieces.push({ text: text.slice(from, link.index) });
        pieces.push(urls.has(link[2]) ? { text: link[1], href: link[2] } : { text: link[1] });
        from = link.index + link[0].length;
    }
    if (from < text.length) pieces.push({ text: text.slice(from) });
    return pieces;
}

/** A swap offer's details, ready to show: what it swaps, and its progress step by step. */
export type SwapOfferDetails = {
    title: string;
    steps: {
        label: string;
        state: "done" | "active" | "todo" | "failed";
        /** The label in pieces, its transfers linked, for a view that asked for them (`txnUrl`). */
        parts?: LinkedText;
    }[];
};

/**
 * A swap offer's details (who took it, its escrow transfers), as the old trees' P2PSwapProgress,
 * in the app's language (`text`). Each transfer links to its transaction on its own token's ledger
 * where `txnUrl` gives its page (the client's buildTransactionUrl); without it there are no links.
 * Its tokens are the registry's, not the message's own.
 */
export function swapOfferDetails(
    sender: string,
    content: P2PSwapContent,
    ctx: {
        registry: Parameters<typeof swapTokens>[1];
        userName: (userId: string) => string;
        text: (key: string, values?: Record<string, string>) => string;
        txnUrl?: (txn: TransactionId, ledger: string) => string | undefined;
    },
): SwapOfferDetails {
    const progress = swapProgress(content);
    const tokens = swapTokens(content, ctx.registry);
    const leg0 = swapLeg(tokens.token0, content.token0Amount, ctx.text("unknown"));
    const leg1 = swapLeg(tokens.token1, content.token1Amount, ctx.text("unknown"));
    const url = (txn: TransactionId | undefined, token: { ledger: string }): string =>
        (txn === undefined ? undefined : ctx.txnUrl?.(txn, token.ledger)) ?? "";
    const links = {
        token0TxnIn: url(content.token0TxnIn, content.token0),
        token0TxnOut: url(progress.token0TxnOut, content.token0),
        token1TxnIn: url(progress.token1TxnIn, content.token1),
        token1TxnOut: url(progress.token1TxnOut, content.token1),
    };
    const urls = new Set(Object.values(links).filter((u) => u !== ""));
    const values = {
        token0: leg0.symbol,
        token1: leg1.symbol,
        amount0: leg0.amount,
        amount1: leg1.amount,
        user0: ctx.userName(sender),
        user1: progress.takenBy === undefined ? "" : ctx.userName(progress.takenBy),
        ...links,
    };
    return {
        title: ctx.text("p2pSwap.swapTokenTo", values),
        steps: swapTimeline(progress).map((s) => {
            const parts = linkedText(ctx.text(s.label, values), urls);
            const step = { ...s, label: parts.map((p) => p.text).join("") };
            return urls.size === 0 ? step : { ...step, parts };
        }),
    };
}
