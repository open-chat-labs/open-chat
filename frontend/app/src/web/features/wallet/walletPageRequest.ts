/** A wallet page the URL names, as the main screen asks WalletMain for it. */
export type WalletPageView = "all" | "token" | "send" | "receive" | "swap" | "recipients";

export type WalletPageAsk = { view: WalletPageView; token?: string };

/** What the wallet knows so far of the token the URL names. */
export type WalletUrlToken =
    | { kind: "tokens_loading" }
    | { kind: "unknown" }
    | { kind: "known"; balance: "loading" | "held" | "none" };

/**
 * What the main screen asks WalletMain for, for the URL's page (`view`, and `ledger` from
 * `?token=` or /wallet/:ledger), or undefined to wait until the wallet knows enough to say (#10904).
 *
 * Send, Receive and Swap naming a ledger the app doesn't know (a stale or mistyped `?token=`) open
 * as they do without one: Send and Receive ask which token, Swap starts on its default. Send naming
 * a token you hold none of asks which token too (its "Nothing to pick" in an empty wallet), rather
 * than a Send with nothing to send, a blank pane. Receive and Swap of a token you don't hold still
 * open on it: you can receive it, and Swap's form shows its balance of 0.
 *
 * So a flow with a token waits for the tokens, and Send for the first balances too (the form shows
 * and sends from the balance). A token's page doesn't wait: WalletMain shows it loading, and says
 * when the token isn't found.
 */
export function walletPageRequest(
    view: WalletPageView,
    ledger: string | undefined,
    token: WalletUrlToken,
): WalletPageAsk | undefined {
    if (ledger === undefined) return { view };
    if (view !== "send" && view !== "receive" && view !== "swap") return { view, token: ledger };
    switch (token.kind) {
        case "tokens_loading":
            return undefined;
        case "unknown":
            return { view };
        case "known":
            if (view !== "send") return { view, token: ledger };
            if (token.balance === "loading") return undefined;
            return token.balance === "held" ? { view, token: ledger } : { view };
    }
}

/** What the wallet knows of `ledger`: from the app's tokens (none yet while they load) and balances. */
export function walletUrlToken(
    ledger: string | undefined,
    tokens: ReadonlyMap<string, { balance: bigint }>,
    balancesKnown: boolean,
): WalletUrlToken {
    if (tokens.size === 0) return { kind: "tokens_loading" };
    const token = ledger === undefined ? undefined : tokens.get(ledger);
    if (token === undefined) return { kind: "unknown" };
    if (!balancesKnown) return { kind: "known", balance: "loading" };
    return { kind: "known", balance: token.balance > 0n ? "held" : "none" };
}

/** What the main screen does with the URL's page this time: `send` it to WalletMain, or not; `asked` is the page it
 *  has asked for (or WalletMain moved to itself), its key from walletPageKey. */
export type WalletAskStep = { asked: string | undefined; send?: WalletPageAsk };

/** A page's key: its view and the ledger the URL names. */
export function walletPageKey(view: WalletPageView, ledger: string | undefined): string {
    return `${view}:${ledger ?? ""}`;
}

/**
 * When the main screen asks WalletMain for the URL's page (`key`, and `ask` from walletPageRequest), given the page
 * it asked for last (`asked`) and whether WalletMain moved to this page itself and reported it (`reportedHere`).
 *
 * A page WalletMain moved to itself counts as asked: asking again would reopen a flow already open. A page is asked
 * for once, not again as the balances change. While a page waits (`ask` undefined) it isn't asked for, and one asked
 * for before is forgotten, so it's asked for again when the URL comes back to it.
 */
export function walletAskStep(
    asked: string | undefined,
    key: string,
    reportedHere: boolean,
    ask: WalletPageAsk | undefined,
): WalletAskStep {
    if (reportedHere) return { asked: key };
    if (ask === undefined) return { asked: asked === key ? asked : undefined };
    if (asked === key) return { asked };
    return { asked: key, send: ask };
}
