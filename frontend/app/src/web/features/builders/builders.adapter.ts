// The composer's "+" builders (5d) in the library's shapes, and back: what a builder dialog hands
// over, as the client's builders take it, and what the composer stages, as the library shows it.
import { walletApprovalFee, type EnhancedTokenDetails, type TokenExchangeRates } from "@client";
import type { PrizeToken } from "@openchat/ui/src/features/components/PrizeBuilderDialog.svelte";
import type { CryptoToken } from "@openchat/ui/src/features/components/SendCryptoDialog.svelte";
import { tokenRef } from "@src/logic/builders/payment";
import { displayDecimals } from "@src/logic/wallet/walletTokens";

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
