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
        const balance = await this.#client.refreshAccountBalance(this.#ledger);
        this.funds =
            balance === undefined ? "unknown" : balance < this.cost.total ? "short" : "covered";
    }
}
