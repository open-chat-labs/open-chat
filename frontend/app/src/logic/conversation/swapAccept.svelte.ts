// Accepting someone's swap offer: whether the OpenChat wallet covers what it takes, from the token1
// balance fetched as the accept opens, as the old accept modals fetched it (BalanceWithRefresh). The
// client's cached balance isn't used: it may be stale, or 0 for a token outside the wallet's.

import { swapAcceptCost, type OpenChat } from "@client";

/**
 * `checking` until the balance is fetched; `unknown` when the ledger didn't answer, and then the
 * canister checks the balance when it takes the deposit.
 */
export type SwapAcceptFunds = "checking" | "short" | "covered" | "unknown";

export class SwapAcceptCheck {
    #client: Pick<OpenChat, "refreshAccountBalance">;
    #ledger: string;
    readonly cost: ReturnType<typeof swapAcceptCost>;
    #balance = $state<bigint>();
    #refreshing = $state(false);
    funds = $state<SwapAcceptFunds>("checking");

    /** `amount` and `fee` are the offer's token1's, on `ledger`. */
    constructor(
        client: Pick<OpenChat, "refreshAccountBalance">,
        ledger: string,
        amount: bigint,
        fee: bigint,
    ) {
        this.#client = client;
        this.#ledger = ledger;
        this.cost = swapAcceptCost(amount, fee);
    }

    get canAccept(): boolean {
        return this.funds === "covered" || this.funds === "unknown";
    }

    /** What the wallet holds of token1, once the ledger has said. */
    get balance(): bigint | undefined {
        return this.#balance;
    }

    get refreshing(): boolean {
        return this.#refreshing;
    }

    /** False when the ledger didn't answer. */
    async fetch(): Promise<boolean> {
        const balance = await this.#client.refreshAccountBalance(this.#ledger);
        if (balance === undefined) {
            // a wallet known to be short isn't let through because the ledger didn't answer again
            if (this.funds !== "short") this.funds = "unknown";
            return false;
        }
        this.#balance = balance;
        this.funds = balance < this.cost.total ? "short" : "covered";
        return true;
    }

    /**
     * The balance read again, after a deposit: the accept is offered once it covers the cost. False
     * when the ledger didn't answer.
     */
    async refresh(): Promise<boolean> {
        if (this.#refreshing) return true;
        this.#refreshing = true;
        try {
            return await this.fetch();
        } finally {
            this.#refreshing = false;
        }
    }
}
