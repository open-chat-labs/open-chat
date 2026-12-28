import { LEDGER_CANISTER_ICP, type EnhancedTokenDetails } from "@client";

/**
 * The tokens a picker offers to receive, swap, tip, give as a prize, send in a chat or offer in a
 * swap: never a disabled one, even while the wallet still holds some (the wallet's own Send lets it
 * be sent away). `keep` are ledgers already chosen, in a staged payment being edited.
 */
export function offeredTokens<T extends { ledger: string; enabled: boolean }>(
    tokens: Iterable<T>,
    keep: readonly (string | undefined)[] = [],
): T[] {
    return [...tokens].filter((t) => t.enabled || keep.includes(t.ledger));
}

/**
 * The ledgers the token paid with can be swapped for: those a DEX has a pool for with it (`swaps`),
 * never itself, nor a disabled token. None when the token paid with is itself disabled.
 */
export function offeredSwapTargets(
    swaps: Record<string, unknown>,
    inLedger: string,
    tokens: { get(ledger: string): { enabled: boolean } | undefined },
): string[] {
    if (!tokens.get(inLedger)?.enabled) return [];
    return Object.keys(swaps).filter((l) => l !== inLedger && tokens.get(l)?.enabled);
}

type Token = Pick<EnhancedTokenDetails, "ledger" | "enabled">;

/** The ledgers of the tokens that aren't disabled. */
export function enabledLedgers(tokens: Iterable<Token>): Set<string> {
    return new Set(offeredTokens(tokens).map((t) => t.ledger));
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
        offeredTokens(tokens, [keep])
            .filter((t) => t.ledger === keep || t.balance > 0n)
            .map((t) => t.ledger),
    );
}

/**
 * The token a new payment starts on: `preferred` where it can pay, else the first that can, else
 * ICP (never `preferred` then: it may be a disabled token the wallet still holds).
 */
export function startLedger(payable: ReadonlySet<string>, preferred: string): string {
    return payable.has(preferred) ? preferred : ([...payable][0] ?? LEDGER_CANISTER_ICP);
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
