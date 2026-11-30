/**
 * Whether the wallet panel's token list is still loading, so it shows the token skeleton rather
 * than an empty list (#10705): until the tokens are known, and while the first balances are on
 * their way with none held yet (the list shows held tokens only, so it would be empty). Once a
 * balance shows something held, the list shows it, and any still coming join it as they land.
 */
export function walletListLoading(
    tokenCount: number,
    balancesLoading: boolean,
    anyHeld: boolean,
): boolean {
    if (tokenCount === 0) return true;
    return balancesLoading && !anyHeld;
}
