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
    funds = $state<SwapAcceptFunds>("checking");
    /** The balance last read, in the ledger's units. */
    balance = $state<bigint>();
    /** A refresh is on its way. */
    refreshing = $state(false);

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

    async fetch(): Promise<void> {
        if (!this.#read(await this.#client.refreshAccountBalance(this.#ledger))) {
            this.funds = "unknown";
        }
    }

    /**
     * Reads the balance again, after a top-up; false when the ledger didn't answer, and then the
     * wallet is as short as it was. Nothing more is asked for while one is on its way.
     */
    async refresh(): Promise<boolean> {
        if (this.refreshing) return true;
        this.refreshing = true;
        try {
            return this.#read(await this.#client.refreshAccountBalance(this.#ledger));
        } finally {
            this.refreshing = false;
        }
    }

    #read(balance: bigint | undefined): boolean {
        if (balance === undefined) return false;
        this.balance = balance;
        this.funds = balance < this.cost.total ? "short" : "covered";
        return true;
    }
}
