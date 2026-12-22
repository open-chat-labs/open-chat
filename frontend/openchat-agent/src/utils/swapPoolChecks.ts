import { type DBSchema } from "idb";
import { Lazy } from "@shared";
import { IndexedDbConnectionManager } from "./indexedDb";

const CACHE_VERSION = 1;
const STORE_NAME = "swap_pool_checks" as const;

type SwapPoolCheck = { canisterId: string; checkedAt: number };

// The last time each swap pool was found holding nothing worth withdrawing for one user, keyed by
// [the user's principal, the pool's canister id]
interface SwapPoolChecksSchema extends DBSchema {
    swap_pool_checks: {
        key: [string, string];
        value: SwapPoolCheck;
    };
}

// When the user's swap pools were last found holding nothing worth withdrawing for them, which
// saves checking them again for swaps made before then
export type SwapPoolChecks = {
    // The time of each pool's last check, keyed by its canister id
    lastChecked(principal: string): Promise<Map<string, number>>;
    recordChecked(principal: string, canisterId: string, checkedAt: number): Promise<void>;
};

class SwapPoolChecksDb implements SwapPoolChecks {
    private readonly connectionManager = IndexedDbConnectionManager.create<SwapPoolChecksSchema>(
        "openchat_swap_pool_checks",
        [{ name: STORE_NAME }],
        CACHE_VERSION,
    );

    async lastChecked(principal: string): Promise<Map<string, number>> {
        const db = await this.connectionManager.getDb();
        // An array sorts after every string, so this covers every key starting with `principal`
        const checks = await db.getAll(STORE_NAME, IDBKeyRange.bound([principal], [principal, []]));
        return new Map(checks.map(({ canisterId, checkedAt }) => [canisterId, checkedAt]));
    }

    async recordChecked(principal: string, canisterId: string, checkedAt: number): Promise<void> {
        const db = await this.connectionManager.getDb();
        await db.put(STORE_NAME, { canisterId, checkedAt }, [principal, canisterId]);
    }
}

const SwapPoolChecksDbInstance = new Lazy(() => new SwapPoolChecksDb());

export const swapPoolChecksDb: SwapPoolChecks = {
    lastChecked: (principal) => SwapPoolChecksDbInstance.get().lastChecked(principal),
    recordChecked: (principal, canisterId, checkedAt) =>
        SwapPoolChecksDbInstance.get().recordChecked(principal, canisterId, checkedAt),
};
