import { enhancedCryptoLookup, i18nKey, type OpenChat, type ResourceKey } from "@client";
import { offline } from "@shared";

/**
 * The balances Send crypto, Prize and Swap offer work from. They are read again as a builder opens
 * and on its Refresh, so tokens that have just arrived can be used, even ones the wallet held none
 * of.
 */
export class BuilderBalances {
    #reading = $state(0);
    #readingAll = false;
    // the tokens the builder has listed: one whose balance turns out to be empty stays, or the
    // builder would move on to another token under the amount already typed
    #listed = new Set<string>();

    constructor(
        private client: Pick<OpenChat, "refreshAccountBalance" | "refreshBalancesInSeries">,
    ) {}

    /** Some balances are still being read. */
    get refreshing(): boolean {
        return this.#reading > 0;
    }

    /**
     * Reads the picked token's balance, never a cached one, and behind it every other balance in
     * the wallet. Resolves once the picked token's is in, with the failure to show if it couldn't
     * be read. A balance that can't be read stays as it was.
     */
    async refresh(ledger: string): Promise<ResourceKey | undefined> {
        // offline, the agent answers 0 without asking the ledger, which would replace the balance
        if (offline()) return this.#failure(ledger);
        void this.#refreshAll();
        // a token the registry no longer carries has no ledger to ask
        if (!enhancedCryptoLookup.value.has(ledger)) return undefined;
        const balance = await this.#track(this.client.refreshAccountBalance(ledger, false));
        return balance === undefined ? this.#failure(ledger) : undefined;
    }

    /** The tokens to list: those held, any listed before, and `kept` (an edited draft's). */
    held<T extends { ledger: string; balance: bigint }>(tokens: T[], kept?: string): T[] {
        const held = tokens.filter(
            (t) => t.balance > 0n || t.ledger === kept || this.#listed.has(t.ledger),
        );
        for (const t of held) this.#listed.add(t.ledger);
        return held;
    }

    async #refreshAll(): Promise<void> {
        if (this.#readingAll) return;
        this.#readingAll = true;
        try {
            await this.#track(this.client.refreshBalancesInSeries());
        } finally {
            this.#readingAll = false;
        }
    }

    async #track<T>(reading: Promise<T>): Promise<T> {
        this.#reading += 1;
        try {
            return await reading;
        } finally {
            this.#reading -= 1;
        }
    }

    #failure(ledger: string): ResourceKey {
        const token = enhancedCryptoLookup.value.get(ledger)?.symbol ?? "";
        return i18nKey("unableToRefreshAccountBalance", { token });
    }
}
