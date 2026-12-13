/**
 * What a minter says of a withdrawal (the ckSOL minter's minimum and fee, oneSec's fees) while a
 * Send that could go through it is open (both wallets' Send): asked as it starts, and again
 * `retryMs` after a failure. Stopping drops what's still on its way and what it knew, so the next
 * opening asks again. Bitcoin's is BtcWithdrawalFees.
 */
export class MinterAnswer<T> {
    #current = $state.raw<T>();
    #retry: ReturnType<typeof setTimeout> | undefined;
    // the latest start: an answer to an earlier one doesn't count
    #run = 0;

    constructor(
        private ask: () => Promise<T>,
        private retryMs = 10_000,
    ) {}

    /** The minter's answer since it started; none before. */
    get current(): T | undefined {
        return this.#current;
    }

    /** Asks the minter now. */
    start(): void {
        this.stop();
        void this.#fetch(this.#run);
    }

    /** Stops asking and forgets the answer. */
    stop(): void {
        this.#run += 1;
        clearTimeout(this.#retry);
        this.#current = undefined;
    }

    async #fetch(run: number): Promise<void> {
        try {
            const answer = await this.ask();
            if (run === this.#run) this.#current = answer;
        } catch (err) {
            if (run !== this.#run) return;
            console.warn("Send couldn't get a minter's withdrawal fees", err);
            this.#retry = setTimeout(() => this.#fetch(run), this.retryMs);
        }
    }
}
