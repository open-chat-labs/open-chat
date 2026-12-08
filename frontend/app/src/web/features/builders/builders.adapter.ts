// The composer's "+" builders (5d) in the library's shapes, and back: what a builder dialog hands
// over, as the client's builders take it, and what the composer stages, as the library shows it.
import {
    formatTokens,
    ONE_DAY,
    ONE_HOUR,
    ONE_WEEK,
    swapOfferCosts,
    walletApprovalFee,
    type EnhancedTokenDetails,
    type P2PSwapContentInitial,
    type TokenExchangeRates,
} from "@client";
import type { PrizeToken } from "@openchat/ui/src/features/components/PrizeBuilderDialog.svelte";
import type { CryptoToken } from "@openchat/ui/src/features/components/SendCryptoDialog.svelte";
import type { SwapOffer } from "@openchat/ui/src/lib/types";
import {
    nearest,
    tokenRef,
    typedAmount,
    type TokenFacts,
    type Translate,
} from "@src/logic/builders/payment";
import { formatConvertedValue } from "@src/logic/wallet/walletState.svelte";
import { displayDecimals, wholeTokens } from "@src/logic/wallet/walletTokens";

/** A token as a builder lists it (its `id` is its ledger), and the ledger it stands for. */
export type BuilderToken = { ledger: string; token: CryptoToken };

/**
 * The ledger of the token a builder picked, by the id its draft names (#10812 invariant 1: never
 * by symbol, which two tokens can share); none for a token the builder doesn't offer.
 */
export function builderLedger(tokens: { ledger: string }[], id: string): string | undefined {
    return tokens.find((t) => t.ledger === id)?.ledger;
}

/**
 * The tokens a payment builder offers, `first` first (the token last sent, as the old builders
 * start from), in the wallet's order after it, each known by its ledger (two can share a symbol).
 * Amounts are in the ledger's units, exactly (#10812 invariant 2). A payment pulled from the wallet
 * costs the transfer's fee and its approval's (`fee`); the least it can be is 10 transfer fees
 * (`min`, the old builders' `minAmount`).
 */
export function builderTokens(
    tokens: EnhancedTokenDetails[],
    rates: { get(ledger: string): TokenExchangeRates | undefined },
    first: string | undefined,
): BuilderToken[] {
    const ordered = [
        ...tokens.filter((t) => t.ledger === first),
        ...tokens.filter((t) => t.ledger !== first),
    ];
    return ordered.map((t) => {
        const usd = rates.get(t.ledger)?.toUSD ?? 0;
        return {
            ledger: t.ledger,
            token: {
                ...tokenRef(t),
                id: t.ledger,
                name: t.name,
                decimals: t.decimals,
                bal: t.balance,
                fee: t.transferFee + walletApprovalFee(t.transferFee),
                min: t.transferFee * 10n,
                usd,
                dp: displayDecimals(t.decimals, usd),
            },
        };
    });
}

// SwapOfferDialog's expiries, in its order (its `dur` is an index into them)
const SWAP_EXPIRIES: [ms: number, count: number, unit: "h" | "d"][] = [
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
        amount: formatTokens(amount, token.decimals),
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

// PrizeBuilderDialog's durations, in its order (its `dur` is an index into them), with their labels
/** A token a prize can be paid in, as `PrizeBuilderDialog` lists it (`builderTokens`' order). */
export function prizeTokens(
    tokens: EnhancedTokenDetails[],
    rates: { get(ledger: string): TokenExchangeRates | undefined },
    first: string | undefined,
): { ledger: string; token: PrizeToken }[] {
    return builderTokens(tokens, rates, first).flatMap(({ ledger, token }) => {
        const details = tokens.find((t) => t.ledger === ledger);
        if (details === undefined) return [];
        return [
            {
                ledger,
                token: {
                    id: ledger,
                    symbol: token.symbol,
                    mark: token.mark,
                    gradient: token.gradient,
                    decimals: details.decimals,
                    bal: details.balance,
                    fee: details.transferFee,
                    minPer: details.transferFee * 100n,
                    dp: token.dp,
                },
            },
        ];
    });
}
