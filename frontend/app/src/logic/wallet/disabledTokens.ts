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
