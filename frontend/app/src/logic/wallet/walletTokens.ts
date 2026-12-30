// The wallet's tokens and a token's history in the library's shapes, for both wallets: the web's
// (WalletPanel, WalletMain) and the native one (src/native/features/wallet). Moved here from the
// web's wallet adapter (native N10a) so both trees read the same tokens.
import {
    walletApprovalFee,
    type AccountTransaction,
    type EnhancedTokenDetails,
    type NamedAccount,
    type TokenExchangeRates,
    type UserLookup,
    type WalletConfig,
} from "@client";
import { unitsInput } from "@openchat/ui/src/lib/amount";
import { AVATAR_GRADIENTS } from "@openchat/ui/src/lib/avatarGradients";
import type {
    WalletActivity,
    WalletPanelSettings,
    WalletToken,
    WalletTokenAction,
} from "@openchat/ui/src/lib/types";
import { swatchFor } from "../swatch";
import {
    accountTransactionUrl,
    counterpartyName,
    transactionCounterparty,
    transactionDirection,
    type MyWallets,
} from "./accountTransactions";
import { tokenActions, type TokenAction, type TokenActionsContext } from "./tokenActions";
import type { TransactionHistoryState } from "./transactionHistoryState.svelte";
import { sendNetworks } from "./walletSend";

/** The standard the token page names: ICRC-2 when the ledger has it (approvals), else ICRC-1. */
export function tokenStandard(standards: string[]): string | undefined {
    return ["ICRC-2", "ICRC-1"].find((s) => standards.includes(s));
}

/** A whole-token amount from the ledger's units. */
export function wholeTokens(amount: bigint, decimals: number): number {
    return Number(amount) / 10 ** decimals;
}

/**
 * How many decimal places the wallet shows for a token: 8 (at most its own) for one worth a lot a
 * unit (BTC, ETH), 2 for a dollar-ish one (stablecoins), else 4, as the design's tokens do.
 */
export function displayDecimals(decimals: number, price: number): number {
    const dp = price >= 1000 ? 8 : price > 0.9 && price < 1.1 ? 2 : 4;
    return Math.min(dp, decimals);
}

/**
 * The library's actions from the wallet's (tokenActions): Remove is the panel's Hide.
 */
export function walletTokenActions(actions: TokenAction[]): WalletTokenAction[] {
    return actions.flatMap((a): WalletTokenAction[] => {
        switch (a) {
            case "refresh":
                return ["refresh"];
            case "send":
                return ["send"];
            case "swap":
                return ["swap"];
            case "receive":
                return ["receive"];
            case "remove":
                return ["hide"];
            default:
                return [];
        }
    });
}

/**
 * The networks Send can send a token on, as the library names them: the IC (an ICRC account, or
 * an ICP account identifier for ICP) and, for BTC, ckSOL and oneSec's tokens, Bitcoin, Solana or
 * the EVM chains (`sendNetworks`).
 */
export function sendTokenNets(token: Parameters<typeof sendNetworks>[0]): string[] {
    return [...new Set(sendNetworks(token).map((n) => (n === "icrc" ? "icp" : n)))];
}

/**
 * A token as the wallet lists it, identified by its ledger (invariant 1: two tokens can share a
 * symbol). Its face is its logo; its colour (in the bars, and behind a missing logo) the swatch its
 * ledger picks.
 */
export function walletToken(
    token: EnhancedTokenDetails,
    price: number | undefined,
    actions: TokenAction[],
): WalletToken {
    const usd = price ?? 0;
    return {
        id: token.ledger,
        symbol: token.symbol,
        name: token.name,
        mark: token.symbol.slice(0, 1),
        grad: AVATAR_GRADIENTS[swatchFor(token.ledger)],
        logo: token.logo || undefined,
        held: wholeTokens(token.balance, token.decimals),
        heldText: unitsInput(token.balance, token.decimals),
        price: usd,
        dp: displayDecimals(token.decimals, usd),
        // Send takes what's typed, not just the places shown (#11423)
        decimals: Math.min(token.decimals, 8),
        fee: wholeTokens(token.transferFee, token.decimals),
        // a send to a user is a transfer pulled from the wallet once approved: the approval's fee too
        userFee: wholeTokens(
            token.transferFee + walletApprovalFee(token.transferFee),
            token.decimals,
        ),
        nets: sendTokenNets(token),
        ledger: token.ledger,
        standard: tokenStandard(token.supportedStandards),
        actions: walletTokenActions(actions),
    };
}

/**
 * The wallet's catalogue as the panel and the token page list it: every token it can receive or
 * holds (`cryptoTokensSorted`), each with its price and what it offers. Never CHIT, which isn't a
 * token.
 */
export function walletTokens(
    catalogue: EnhancedTokenDetails[],
    rates: { get(ledger: string): TokenExchangeRates | undefined },
    actions: TokenActionsContext,
): WalletToken[] {
    return catalogue.map((token) =>
        walletToken(token, rates.get(token.ledger)?.toUSD, tokenActions(token, actions)),
    );
}

/** How many tokens the wallet can receive: the catalogue, one per ledger, as the Supported tokens picker lists it. */
export function supportedCount(tokens: Pick<WalletToken, "id" | "symbol">[]): number {
    return new Set(tokens.map((t) => t.id ?? t.symbol)).size;
}

/**
 * The wallet config as the panel reads it: automatic lists what you own worth at least the
 * minimum (the rest folded into small balances); manual lists the chosen tokens, by ledger.
 */
export function panelSettings(config: WalletConfig): WalletPanelSettings {
    return config.kind === "auto_wallet"
        ? { autoConfig: true, minBalance: String(config.minDollarValue) }
        : { autoConfig: false, tokens: [...config.tokens] };
}

/** Who's on the other side of the user's transactions. */
export type ActivityContext = {
    me: MyWallets;
    users: UserLookup;
    saved: readonly NamedAccount[];
    /** The other side's name when there's none (a mint has no sender, a burn no recipient). */
    unknown: string;
    /** What a row says of its transaction besides who and how much (`transactionPurpose`). */
    purpose?: (transaction: AccountTransaction) => string | undefined;
};

/**
 * A token's history as activity rows, newest first: received, sent, or between the user's own
 * wallets (invariant 2), with the other side's name for the library to word the title.
 */
export function tokenActivity(
    transactions: AccountTransaction[],
    token: Pick<EnhancedTokenDetails, "ledger" | "symbol" | "decimals">,
    price: number | undefined,
    ctx: ActivityContext,
): WalletActivity[] {
    return transactions.map((tx) => {
        const direction = transactionDirection(tx, ctx.me);
        const amount = wholeTokens(tx.amount, token.decimals);
        return {
            // a block index is only unique within its ledger, and All activity lists several
            id: activityId(token.ledger, tx.id),
            symbol: token.symbol,
            token: token.ledger,
            kind: direction === "own" ? "own" : direction === "out" ? "send" : "receive",
            party:
                counterpartyName(transactionCounterparty(tx, ctx.me, ctx.users, ctx.saved)) ??
                ctx.unknown,
            timestamp: tx.timestamp.getTime(),
            context: ctx.purpose?.(tx),
            amount,
            fiat: amount * (price ?? 0),
        };
    });
}

/**
 * Every history loaded so far (WalletHistories' `all`) as activity rows: a token page lists its
 * own, the web's All activity all of them. A history still loading or failed, or a token the app
 * doesn't know, lists nothing.
 */
export function historyActivity(
    histories: [string, Pick<TransactionHistoryState, "state">][],
    tokens: {
        get(
            ledger: string,
        ): Pick<EnhancedTokenDetails, "ledger" | "symbol" | "decimals"> | undefined;
    },
    rates: { get(ledger: string): TokenExchangeRates | undefined },
    ctx: ActivityContext,
): WalletActivity[] {
    return ledgerActivity(
        histories.flatMap(([ledger, history]): [string, AccountTransaction[]][] =>
            history.state.kind === "loaded" ? [[ledger, history.state.history.transactions]] : [],
        ),
        tokens,
        rates,
        ctx,
    );
}

/** Transactions by ledger as activity rows. A token the app doesn't know lists nothing. */
export function ledgerActivity(
    transactions: [string, AccountTransaction[]][],
    tokens: {
        get(
            ledger: string,
        ): Pick<EnhancedTokenDetails, "ledger" | "symbol" | "decimals"> | undefined;
    },
    rates: { get(ledger: string): TokenExchangeRates | undefined },
    ctx: ActivityContext,
): WalletActivity[] {
    return transactions.flatMap(([ledger, txs]) => {
        const token = tokens.get(ledger);
        if (token === undefined) return [];
        return tokenActivity(txs, token, rates.get(token.ledger)?.toUSD, ctx);
    });
}

/**
 * All activity as far as the wallet's histories are loaded, merged by time. Each history
 * loads a page at a time, so a row is listed only once every history with older pages to load has
 * reached back past it: an older row could otherwise have a newer one from another token loaded
 * above it later. Load older (`next`) loads the next page of the histories that have reached back
 * least. A history that failed is named (`failed`), not left out.
 */
export type AllActivityPage = {
    /** Each loaded history's transactions down to where every history has reached, by ledger. */
    transactions: [string, AccountTransaction[]][];
    /** There are older transactions to load. */
    more: boolean;
    loadingMore: boolean;
    /** The ledgers whose history failed to load. */
    failed: string[];
    /** The ledgers Load older loads the next page of. */
    next: string[];
};

export function allActivityPage(
    histories: [string, Pick<TransactionHistoryState, "state" | "moreAvailable">][],
): AllActivityPage {
    const loaded = histories.flatMap(([ledger, history]) => {
        const state = history.state;
        if (state.kind !== "loaded") return [];
        const times = state.history.transactions.map((t) => t.timestamp.getTime());
        return [
            {
                ledger,
                transactions: state.history.transactions,
                // undefined: nothing to show yet (a page of approvals only)
                oldest: times.length === 0 ? undefined : Math.min(...times),
                more: history.moreAvailable,
                loadingMore: state.loadingMore,
            },
        ];
    });
    const paging = loaded.filter((h) => h.more);
    // the oldest time every history with more to load has reached back to
    const reached = Math.max(-Infinity, ...paging.map((h) => h.oldest ?? -Infinity));
    return {
        transactions: loaded.map((h) => [
            h.ledger,
            h.transactions.filter((t) => t.timestamp.getTime() >= reached),
        ]),
        more: paging.length > 0,
        loadingMore: loaded.some((h) => h.loadingMore),
        failed: histories.filter(([, h]) => h.state.kind === "failed").map(([ledger]) => ledger),
        next: paging
            .filter((h) => h.oldest === undefined || h.oldest >= reached)
            .map((h) => h.ledger),
    };
}

/**
 * What a send resolves WalletMain's `onSent` with: when the send names the block it went in, the
 * id the token's history will list it under (`activityId`), for its pending row (#10826 invariant
 * 1), and the block index for the receipt; otherwise only that it went.
 */
export function sentTransaction(
    ledger: string,
    blockIndex: bigint | undefined,
): { id: string; ref: string } | true {
    return blockIndex === undefined
        ? true
        : { id: activityId(ledger, blockIndex), ref: String(blockIndex) };
}

/** An activity row's id: its ledger and the transaction's block index there. */
export function activityId(ledger: string, blockIndex: bigint): string {
    return `${ledger}:${blockIndex}`;
}

/** The ledger and block index an activity row's id names (`activityId`). */
export function parseActivityId(id: string): { ledger: string; blockIndex: bigint } | undefined {
    const at = id.lastIndexOf(":");
    if (at <= 0) return undefined;
    try {
        return { ledger: id.slice(0, at), blockIndex: BigInt(id.slice(at + 1)) };
    } catch {
        return undefined;
    }
}

/**
 * Where an activity row opens (invariant: exactly that transaction, on its own token's explorer):
 * the block index its id names, on the explorer of the ledger its id names. Undefined for a token
 * the app doesn't know or one without an explorer.
 */
export function activityExplorerUrl(
    id: string,
    tokens: { get(ledger: string): { transactionUrlFormat?: string } | undefined },
): string | undefined {
    const row = parseActivityId(id);
    if (row === undefined) return undefined;
    const format = tokens.get(row.ledger)?.transactionUrlFormat;
    return format ? accountTransactionUrl(format, row.blockIndex) : undefined;
}
