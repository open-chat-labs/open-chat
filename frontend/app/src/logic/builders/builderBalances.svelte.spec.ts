import { cryptoLookup, LEDGER_CANISTER_ICP, type CryptocurrencyDetails } from "@client";
import { setConnectionUnusable } from "@shared";
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from "vitest";
import { BuilderBalances } from "./builderBalances.svelte";

const icp = {
    name: "Internet Computer",
    symbol: "ICP",
    ledger: LEDGER_CANISTER_ICP,
    decimals: 8,
    transferFee: 10_000n,
    enabled: true,
} as CryptocurrencyDetails;

function setup(balance: bigint | undefined) {
    const client = {
        refreshAccountBalance: vi.fn(async (_ledger: string, _allowCached?: boolean) => balance),
        refreshBalancesInSeries: vi.fn(async () => {}),
    };
    return { client, balances: new BuilderBalances(client) };
}

describe("the balances a payment builder works from", () => {
    beforeEach(() => cryptoLookup.set(new Map([[icp.ledger, icp]])));
    afterEach(() => {
        cryptoLookup.set(new Map());
        vi.restoreAllMocks();
    });

    // #11232 invariant 1: tokens that have just arrived can be used
    test("a refresh asks the picked token's ledger, never the cache, and every other token's", async () => {
        const { client, balances } = setup(5n);
        const refreshing = balances.refresh(icp.ledger);
        expect(balances.refreshing).toBe(true);
        expect(await refreshing).toBeUndefined();
        expect(client.refreshAccountBalance.mock.calls).toEqual([[icp.ledger, false]]);
        expect(client.refreshBalancesInSeries).toHaveBeenCalledTimes(1);
        await vi.waitFor(() => expect(balances.refreshing).toBe(false));
    });

    // #11232 invariant 2: a balance that can't be read isn't shown as zero
    test("a failed read says so", async () => {
        const { balances } = setup(undefined);
        expect(await balances.refresh(icp.ledger)).toEqual(
            expect.objectContaining({
                key: "unableToRefreshAccountBalance",
                params: { token: "ICP" },
            }),
        );
    });

    // #11232 invariant 2: offline, the agent answers 0 without asking, which would be shown
    test("offline, nothing is asked for, and it says the read failed", async () => {
        const { client, balances } = setup(0n);
        setConnectionUnusable(true);
        onTestFinished(() => setConnectionUnusable(false));
        expect(await balances.refresh(icp.ledger)).toBeDefined();
        expect(client.refreshAccountBalance).not.toHaveBeenCalled();
        expect(client.refreshBalancesInSeries).not.toHaveBeenCalled();
    });

    // #11232 invariant 3: a refresh never moves the builder to another token
    test("a token listed stays listed when its balance is read again as empty", () => {
        const { balances } = setup(5n);
        const ledgers = (icpBalance: bigint) =>
            balances
                .held([
                    { ledger: "icp", balance: icpBalance },
                    { ledger: "chat", balance: 1n },
                    { ledger: "never held", balance: 0n },
                ])
                .map((t) => t.ledger);
        expect(ledgers(5n)).toEqual(["icp", "chat"]);
        expect(ledgers(0n)).toEqual(["icp", "chat"]);
    });
});
