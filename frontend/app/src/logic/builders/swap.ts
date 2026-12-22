// A swap offer from the composer's Swap builder (both trees): how long it can stay open, what it costs,
// and how it's staged in the composer, as the composer's chip shows it and as the builder edits it
// again.
import {
    formatTokens,
    ONE_DAY,
    ONE_HOUR,
    ONE_WEEK,
    swapOfferCosts,
    type AttachmentContent,
    type P2PSwapContentInitial,
} from "@client";
import type { SwapOffer } from "@openchat/ui/src/lib/types";
import { formatConvertedValue } from "@src/logic/wallet/walletState.svelte";
import { wholeTokens } from "@src/logic/wallet/walletTokens";
import { nearest, tokenRef, typedAmount, type TokenFacts, type Translate } from "./payment";

// SwapOfferDialog's expiries, in its order (its `dur` is an index into them)
export const SWAP_EXPIRIES: [ms: number, count: number, unit: "h" | "d"][] = [
    [ONE_HOUR, 1, "h"],
    [6 * ONE_HOUR, 6, "h"],
    [ONE_DAY, 1, "d"],
    [ONE_WEEK, 7, "d"],
    [30 * ONE_DAY, 30, "d"],
    [90 * ONE_DAY, 90, "d"],
];

/**
 * What an offer of a token costs on top of the amount offered, in its ledger's units, as
 * `SwapOfferDialog` prices it (`swapOfferCosts`: the deposit's two fees and the approval's).
 */
export function swapDepositFees(token: Pick<TokenFacts, "transferFee">): bigint {
    return swapOfferCosts(token.transferFee).totalFees;
}

/** A side of a staged offer, as the composer's chip shows it. */
function swapSide(token: TokenFacts, amount: bigint, price: number | undefined): SwapOffer["give"] {
    const usd = price === undefined ? 0 : wholeTokens(amount, token.decimals) * price;
    return {
        ...tokenRef(token),
        amount: formatTokens(amount, token.decimals, undefined, true),
        usd: price === undefined ? "" : `≈ ${formatConvertedValue("usd", usd)}`,
    };
}

/**
 * A swap offer staged in the composer, as the composer's chip shows it and as `SwapOfferDialog`
 * edits it again: what's offered for what, how long it stays open, and what it takes from the
 * wallet with its fees.
 */
export function composerSwapOffer(
    content: P2PSwapContentInitial,
    give: TokenFacts,
    get: TokenFacts,
    prices: { give: number | undefined; get: number | undefined },
    t: Translate,
): SwapOffer {
    const dur = nearest(
        SWAP_EXPIRIES.map(([ms]) => ms),
        Number(content.expiresIn),
    );
    const [ms, count, unit] = SWAP_EXPIRIES[dur];
    const giveSide = swapSide(give, content.token0Amount, prices.give);
    const getSide = swapSide(get, content.token1Amount, prices.get);
    const lock = formatTokens(
        content.token0Amount + swapOfferCosts(give.transferFee).totalFees,
        give.decimals,
        undefined,
        true,
    );
    const short = t("ui.swapOfferDialog.durationShort", { count, unit });
    const label = t(unit === "h" ? "ui.duration.hours" : "ui.duration.days", { count });
    return {
        type: "swap",
        give: giveSide,
        get: getSide,
        pair: [tokenRef(give), tokenRef(get)],
        giveAmount: content.token0Amount,
        getAmount: content.token1Amount,
        expiresIn: `${count}${unit}`,
        expiresInMs: ms,
        title: `${giveSide.amount} ${give.symbol} → ${getSide.amount} ${get.symbol}`,
        summary: t("ui.swapOfferDialog.summary", {
            expires: short,
            amount: lock,
            symbol: give.symbol,
        }),
        hint: t("ui.swapOfferDialog.hint", { duration: label, amount: lock, symbol: give.symbol }),
        draft: {
            give: give.ledger,
            get: get.ledger,
            amt: typedAmount(content.token0Amount, give.decimals),
            want: typedAmount(content.token1Amount, get.decimals),
            dur,
            prem: null,
        },
    };
}

/**
 * The draft's attachment as the composer's chip shows it, when it's a swap offer in two tokens the
 * registry carries (`tokens`, by ledger); none for anything else.
 */
export function stagedSwapOffer(
    content: AttachmentContent | undefined,
    tokens: { get(ledger: string): TokenFacts | undefined },
    prices: { get(ledger: string): { toUSD?: number } | undefined },
    t: Translate,
): SwapOffer | undefined {
    if (content?.kind !== "p2p_swap_content_initial") return undefined;
    const give = tokens.get(content.token0.ledger);
    const get = tokens.get(content.token1.ledger);
    if (give === undefined || get === undefined) return undefined;
    return composerSwapOffer(
        content,
        give,
        get,
        { give: prices.get(give.ledger)?.toUSD, get: prices.get(get.ledger)?.toUSD },
        t,
    );
}
