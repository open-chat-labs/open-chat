import type { OpenChat } from "@client";
import { SvelteSet } from "svelte/reactivity";

/** How a Refresh went: `running`, one was already going and nothing more was asked for. */
export type RefreshOutcome = "refreshed" | "failed" | "running";

/**
 * The wallet's balances as its list first shows them: each token's asked for once (a recent one
 * accepted), and which are still on their way, for the total's small spinner. And Refresh: every
 * balance, or one token's, asked for again, one at a time. The web panel's and the native wallet's.
 */
export class BalanceRefresh {
    #asked = new Set<string>();
    #loading = new SvelteSet<string>();

    #refreshing = $state(false);

    constructor(
        private client: Pick<OpenChat, "refreshAccountBalance" | "refreshBalancesInSeries">,
    ) {}

    /** Asks for the balances of the ledgers not asked for yet. */
    refresh(ledgers: string[]): void {
        for (const ledger of ledgers) {
            if (this.#asked.has(ledger)) continue;
            this.#asked.add(ledger);
            this.#loading.add(ledger);
            this.client
                .refreshAccountBalance(ledger, true)
                .finally(() => this.#loading.delete(ledger));
        }
    }

    /** Some of the balances asked for are still on their way. */
    get loading(): boolean {
        return this.#loading.size > 0;
    }

    /** A Refresh is going. */
    get refreshing(): boolean {
        return this.#refreshing;
    }

    /**
     * Refresh: the token's balance, or every one in the wallet without a ledger, never a cached
     * one. Nothing while one is going. Only one token's says it failed: the client keeps a balance
     * it couldn't fetch as it was and goes on to the next.
     */
    async refreshNow(ledger?: string): Promise<RefreshOutcome> {
        if (this.#refreshing) return "running";
        this.#refreshing = true;
        try {
            if (ledger === undefined) {
                await this.client.refreshBalancesInSeries();
                return "refreshed";
            }
            const balance = await this.client.refreshAccountBalance(ledger, false);
            return balance === undefined ? "failed" : "refreshed";
        } finally {
            this.#refreshing = false;
        }
    }
}
