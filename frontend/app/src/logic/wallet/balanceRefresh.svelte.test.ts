import { describe, expect, test, vi } from "vitest";
import { BalanceRefresh } from "./balanceRefresh.svelte";

describe("the wallet's balances as it opens", () => {
    test("each ledger asked for once, a recent balance accepted; loading until they're all in", async () => {
        const waiting: (() => void)[] = [];
        const refreshAccountBalance = vi.fn(
            (_ledger: string, _allowCached?: boolean) =>
                new Promise<bigint>((resolve) => waiting.push(() => resolve(1n))),
        );
        const balances = new BalanceRefresh({
            refreshAccountBalance,
            refreshBalancesInSeries: vi.fn(),
        });
        balances.refresh(["icp", "chat"]);
        balances.refresh(["icp", "chat", "ckbtc"]);
        expect(refreshAccountBalance.mock.calls).toEqual([
            ["icp", true],
            ["chat", true],
            ["ckbtc", true],
        ]);
        expect(balances.loading).toBe(true);
        waiting.forEach((done) => done());
        await new Promise((r) => setTimeout(r));
        expect(balances.loading).toBe(false);
    });
});

describe("Refresh", () => {
    function setup() {
        let finish: (balance: bigint | undefined) => void = () => {};
        const asked = () => new Promise<bigint | undefined>((resolve) => (finish = resolve));
        const refreshAccountBalance = vi.fn((_ledger: string, _allowCached?: boolean) => asked());
        const refreshBalancesInSeries = vi.fn(async () => void (await asked()));
        return {
            balances: new BalanceRefresh({ refreshAccountBalance, refreshBalancesInSeries }),
            refreshAccountBalance,
            refreshBalancesInSeries,
            finish: (balance: bigint | undefined) => finish(balance),
        };
    }

    test("every balance: one run at a time, showing while it goes, and again once it's over", async () => {
        const { balances, refreshAccountBalance, refreshBalancesInSeries, finish } = setup();
        const first = balances.refreshNow();
        expect(balances.refreshing).toBe(true);
        expect(await balances.refreshNow()).toBe("running");
        expect(await balances.refreshNow("icp")).toBe("running");
        expect(refreshBalancesInSeries).toHaveBeenCalledTimes(1);
        expect(refreshAccountBalance).not.toHaveBeenCalled();
        finish(undefined);
        expect(await first).toBe("refreshed");
        expect(balances.refreshing).toBe(false);
        void balances.refreshNow();
        expect(refreshBalancesInSeries).toHaveBeenCalledTimes(2);
    });

    test("one token's: never a cached balance, and it says when it couldn't be fetched", async () => {
        const { balances, refreshAccountBalance, finish } = setup();
        const failing = balances.refreshNow("icp");
        expect(refreshAccountBalance.mock.calls).toEqual([["icp", false]]);
        finish(undefined);
        expect(await failing).toBe("failed");
        expect(balances.refreshing).toBe(false);
        const working = balances.refreshNow("icp");
        // an empty balance is a balance
        finish(0n);
        expect(await working).toBe("refreshed");
    });
});
