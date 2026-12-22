import { swapAcceptCost } from "@client";
import { SwapAcceptCheck } from "./swapAccept.svelte";

const ledger = "ledger-1";
const amount = 100_000_000n;
const fee = 10_000n;
const { total } = swapAcceptCost(amount, fee);

function client(balance: bigint | undefined) {
    return { refreshAccountBalance: vi.fn(async (_ledger: string) => balance) };
}

describe("accepting a swap offer", () => {
    test("checks a balance fetched from the ledger as it opens, not a cached one", async () => {
        const c = client(total);
        const check = new SwapAcceptCheck(c, ledger, amount, fee);
        expect(check.funds).toBe("checking");
        await check.fetch();
        // allowCached is left out: the client's cached balance may be stale, or 0 for a token
        // outside the wallet's
        expect(c.refreshAccountBalance).toHaveBeenCalledWith(ledger);
        expect(check.funds).toBe("covered");
    });

    test("is held back only when the fetched balance is too low", async () => {
        const short = new SwapAcceptCheck(client(total - 1n), ledger, amount, fee);
        expect(short.canAccept).toBe(false);
        await short.fetch();
        expect(short.funds).toBe("short");
        expect(short.canAccept).toBe(false);

        const covered = new SwapAcceptCheck(client(total), ledger, amount, fee);
        await covered.fetch();
        expect(covered.canAccept).toBe(true);

        // the ledger didn't answer: the canister checks the balance when it takes the deposit
        const unknown = new SwapAcceptCheck(client(undefined), ledger, amount, fee);
        await unknown.fetch();
        expect(unknown.funds).toBe("unknown");
        expect(unknown.canAccept).toBe(true);
    });

    // #11237 invariant 6
    test("a wallet that was short can accept once a refresh finds it covers the cost", async () => {
        const c = client(total - 1n);
        const check = new SwapAcceptCheck(c, ledger, amount, fee);
        await check.fetch();
        expect(check.balance).toBe(total - 1n);

        // still short, then the ledger doesn't answer: neither lets it through
        await check.refresh();
        expect(check.canAccept).toBe(false);
        c.refreshAccountBalance.mockResolvedValueOnce(undefined);
        expect(await check.refresh()).toBe(false);
        expect(check.canAccept).toBe(false);

        c.refreshAccountBalance.mockResolvedValueOnce(total);
        expect(await check.refresh()).toBe(true);
        expect(check.balance).toBe(total);
        expect(check.canAccept).toBe(true);
    });
});
