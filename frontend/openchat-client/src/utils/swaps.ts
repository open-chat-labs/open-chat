import {
    ErrorCode,
    i18nKey,
    walletApprovalFee,
    type AcceptP2PSwapResponse,
    type CancelP2PSwapResponse,
    type CryptocurrencyDetails,
    type MessageContent,
    type P2PSwapContent,
    type P2PSwapStatus,
    type ReadonlyMap,
    type ResourceKey,
    type TokenInfo,
} from "@shared";
import { formatTokens } from "./cryptoFormatter";

/** Who has taken a swap offer: who reserved it, or who accepted it. */
export function swapTakenBy(status: P2PSwapStatus): string | undefined {
    switch (status.kind) {
        case "p2p_swap_reserved":
            return status.reservedBy;
        case "p2p_swap_accepted":
        case "p2p_swap_completed":
            return status.acceptedBy;
    }
}

/** How far a swap has got: open, reserved, accepted, then over (completed, cancelled or expired). */
function swapProgress(status: P2PSwapStatus): number {
    switch (status.kind) {
        case "p2p_swap_open":
            return 0;
        case "p2p_swap_reserved":
            return 1;
        case "p2p_swap_accepted":
            return 2;
        case "p2p_swap_completed":
        case "p2p_swap_cancelled":
        case "p2p_swap_expired":
            return 3;
    }
}

/**
 * A swap's status as it shows: the one this client set when the user accepted or cancelled it
 * (`local`) while that's further along than the message's own, the message's after that. The
 * message moves on as the swap settles (reserved, accepted, completed); a local status kept past
 * it would hold the offer at "pending" until the local update lapses.
 */
export function swapStatusWithLocal(
    status: P2PSwapStatus,
    local: P2PSwapStatus | undefined,
): P2PSwapStatus {
    return local !== undefined && swapProgress(local) > swapProgress(status) ? local : status;
}

/**
 * A swap offer's labels as the mobile app words them: its button and its header. An open offer's
 * header is its time left, which the caller words (`headerLabelKey` is undefined then). Someone
 * else's progress on an offer that's neither the reader's nor taken by them is "not available".
 */
export function swapLabels(
    content: P2PSwapContent,
    reader: { me: string; mine: boolean },
): {
    takenBy: string | undefined;
    takenByYou: boolean;
    buttonLabelKey: string;
    headerLabelKey: string | undefined;
} {
    const takenBy = swapTakenBy(content.status);
    const takenByYou = takenBy === reader.me;
    const ifYours = (key: string) => (takenByYou || reader.mine ? key : "p2pSwap.notAvailable");
    switch (content.status.kind) {
        case "p2p_swap_open":
            return {
                takenBy,
                takenByYou,
                buttonLabelKey: reader.mine ? "p2pSwap.cancel" : "p2pSwap.accept",
                headerLabelKey: undefined,
            };
        case "p2p_swap_cancelled":
            return {
                takenBy,
                takenByYou,
                buttonLabelKey: "p2pSwap.cancelled",
                headerLabelKey: "p2pSwap.cancelled",
            };
        case "p2p_swap_expired":
            return {
                takenBy,
                takenByYou,
                buttonLabelKey: "p2pSwap.expired",
                headerLabelKey: "p2pSwap.expired",
            };
        case "p2p_swap_reserved":
            return {
                takenBy,
                takenByYou,
                buttonLabelKey: ifYours("p2pSwap.progress.pendingCompletion"),
                headerLabelKey: takenByYou ? "p2pSwap.reserved" : "p2pSwap.progress.acceptedBy",
            };
        case "p2p_swap_accepted":
            return {
                takenBy,
                takenByYou,
                buttonLabelKey: ifYours("p2pSwap.progress.pendingCompletion"),
                headerLabelKey: takenByYou ? "p2pSwap.accepted" : "p2pSwap.progress.acceptedBy",
            };
        case "p2p_swap_completed":
            return {
                takenBy,
                takenByYou,
                buttonLabelKey: ifYours("p2pSwap.progress.success"),
                headerLabelKey: takenByYou
                    ? "p2pSwap.progress.completed"
                    : takenBy
                      ? "p2pSwap.progress.acceptedBy"
                      : "p2pSwap.accepted",
            };
    }
}

/**
 * A swap offer's two tokens as the token registry has them for the offer's ledgers: their symbol,
 * decimals and fee are the registry's, never the message's own. One is undefined when the registry
 * doesn't carry its ledger. The offer is `acceptable` only when both are enabled registry tokens
 * and the message gives each the registry's symbol and decimals.
 */
export type SwapTokens = {
    token0: TokenInfo | undefined;
    token1: TokenInfo | undefined;
    acceptable: boolean;
};

export function swapTokens(
    content: { token0: TokenInfo; token1: TokenInfo },
    registry: ReadonlyMap<
        string,
        Pick<CryptocurrencyDetails, "symbol" | "decimals" | "transferFee" | "enabled">
    >,
): SwapTokens {
    const resolve = (info: TokenInfo): { token: TokenInfo | undefined; agrees: boolean } => {
        const entry = registry.get(info.ledger);
        if (entry === undefined) return { token: undefined, agrees: false };
        return {
            token: {
                ledger: info.ledger,
                symbol: entry.symbol,
                decimals: entry.decimals,
                fee: entry.transferFee,
            },
            agrees:
                entry.enabled && entry.symbol === info.symbol && entry.decimals === info.decimals,
        };
    };
    const zero = resolve(content.token0);
    const one = resolve(content.token1);
    return { token0: zero.token, token1: one.token, acceptable: zero.agrees && one.agrees };
}

/**
 * What accepting a swap offer pays: the offer's amount of its second token, as the registry has
 * that token. Undefined when the offer isn't `acceptable` (`swapTokens`), which is never paid.
 */
export function swapPayment(
    content: Pick<P2PSwapContent, "token0" | "token1" | "token1Amount">,
    registry: Parameters<typeof swapTokens>[1],
): { token1: TokenInfo; token1Amount: bigint } | undefined {
    const { token1, acceptable } = swapTokens(content, registry);
    return acceptable && token1 !== undefined
        ? { token1, token1Amount: content.token1Amount }
        : undefined;
}

/**
 * An amount of one of a swap offer's tokens (`swapTokens`) as it shows: in the registry's decimals,
 * with the registry's symbol. For a ledger the registry doesn't carry, no amount and `unknown` (the
 * caller's word for it) in the symbol's place.
 */
export function swapLeg(
    token: TokenInfo | undefined,
    amount: bigint,
    unknown: string,
): { amount: string; symbol: string } {
    return token === undefined
        ? { amount: "", symbol: unknown }
        : { amount: formatTokens(amount, token.decimals), symbol: token.symbol };
}

/**
 * What the reader may do with a swap offer: its sender may cancel it, anyone else may accept it,
 * and only while it's open and hasn't run out (`now` in ms), and not from a chat they can only
 * read (previewing, suspended). Only an offer whose tokens are the registry's (`swapTokens`) can be
 * accepted.
 */
export function swapActions(
    content: P2PSwapContent,
    reader: { mine: boolean; now: number; readonly: boolean },
    tokens: Pick<SwapTokens, "acceptable">,
): { canAccept: boolean; canCancel: boolean } {
    const open =
        !reader.readonly &&
        content.status.kind === "p2p_swap_open" &&
        reader.now < Number(content.expiresAt);
    return {
        canAccept: open && !reader.mine && tokens.acceptable,
        canCancel: open && reader.mine,
    };
}

/**
 * Why a message's swap offer can't be accepted any more, as the error the backend would give: it's
 * taken, cancelled, deleted, or has run out (`now` in ms). Undefined while it's open, and for
 * content that doesn't say (a message hidden as its sender is blocked).
 */
export function swapClosed(content: MessageContent, now: number): ErrorCode | undefined {
    if (content.kind === "deleted_content") return ErrorCode.SwapNotFound;
    if (content.kind !== "p2p_swap_content") return undefined;
    switch (content.status.kind) {
        case "p2p_swap_open":
            return now < Number(content.expiresAt) ? undefined : ErrorCode.SwapStatusExpired;
        case "p2p_swap_reserved":
            return ErrorCode.SwapStatusReserved;
        case "p2p_swap_accepted":
            return ErrorCode.SwapStatusAccepted;
        case "p2p_swap_completed":
            return ErrorCode.SwapStatusCompleted;
        case "p2p_swap_cancelled":
            return ErrorCode.SwapStatusCancelled;
        case "p2p_swap_expired":
            return ErrorCode.SwapStatusExpired;
    }
}

/**
 * What accepting a swap offer takes from the reader's wallet: the amount asked, plus two fees (the
 * deposit into escrow and paying it out) and the approval fee, if there is one. The fee is token1's
 * as the registry has it (`swapTokens`), which is also what the wallet approves before the deposit.
 */
export function swapAcceptCost(
    amount: bigint,
    fee: bigint,
): { fees: bigint; feeCount: number; total: bigint } {
    const approvalFee = walletApprovalFee(fee);
    const fees = 2n * fee + approvalFee;
    return { fees, feeCount: approvalFee > 0n ? 3 : 2, total: amount + fees };
}

/** A failed accept or cancel, as a toast says it: why, where the response says, else which failed. */
export function swapFailureMessage(
    accepting: boolean,
    resp: AcceptP2PSwapResponse | CancelP2PSwapResponse,
): ResourceKey {
    if (resp.kind === "error") {
        switch (resp.code) {
            case ErrorCode.SwapStatusCancelled:
                return i18nKey("p2pSwap.swap_cancelled");
            case ErrorCode.SwapStatusExpired:
                return i18nKey("p2pSwap.swap_expired");
            case ErrorCode.SwapStatusReserved:
            case ErrorCode.SwapStatusAccepted:
            case ErrorCode.SwapStatusCompleted:
                return i18nKey("p2pSwap.already_accepted");
            case ErrorCode.SwapNotFound:
                return i18nKey("p2pSwap.swap_not_found");
            case ErrorCode.InsufficientFunds:
                if (accepting) return i18nKey("p2pSwap.insufficient_funds");
        }
    }
    return i18nKey(accepting ? "p2pSwap.unknown_accept_error" : "p2pSwap.unknown_cancel_error");
}
