import type { EnhancedTokenDetails } from "@client";

// A token OpenChat has disabled can still be sent away, but nothing new starts with it: it isn't
// received, swapped, tipped, given as a prize or offered. The old wallet's picker left it out of
// every list but Send's.

type Token = Pick<EnhancedTokenDetails, "ledger" | "enabled">;

/** The ledgers of the tokens that aren't disabled. */
export function enabledLedgers(tokens: Iterable<Token>): Set<string> {
    return new Set([...tokens].filter((t) => t.enabled).map((t) => t.ledger));
}

/**
 * The ledgers of the tokens a chat's payment can be made in: held, and not disabled. A staged
 * payment being edited keeps its own token (`keep`), whatever has happened to it since.
 */
export function payableLedgers(
    tokens: Iterable<Token & Pick<EnhancedTokenDetails, "balance">>,
    keep?: string,
): Set<string> {
    return new Set(
        [...tokens]
            .filter((t) => t.ledger === keep || (t.enabled && t.balance > 0n))
            .map((t) => t.ledger),
    );
}

/** The token a new payment starts on: `preferred` where it can pay, else the first that can. */
export function startLedger(payable: ReadonlySet<string>, preferred: string): string {
    return payable.has(preferred) ? preferred : ([...payable][0] ?? preferred);
}

/**
 * The token a tip or a transfer starts on: the one asked for (the last sent, a tip chip's), unless
 * it has been disabled.
 */
export function startUnlessDisabled(
    ledger: string,
    tokens: { get(ledger: string): Pick<Token, "enabled"> | undefined },
    payable: ReadonlySet<string>,
): string {
    return tokens.get(ledger)?.enabled === false ? startLedger(payable, ledger) : ledger;
}
