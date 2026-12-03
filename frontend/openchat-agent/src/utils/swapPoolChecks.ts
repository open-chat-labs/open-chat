import { type DBSchema } from "idb";
import { Lazy } from "@shared";
import { IndexedDbConnectionManager } from "./indexedDb";

const CACHE_VERSION = 1;
const STORE_NAME = "swap_pool_checks" as const;

type SwapPoolCheck = { canisterId: string; ledger: string; checkedAt: number };

// The last time each swap pool was found holding nothing worth withdrawing of one of its tokens
// for one user, keyed by [the user's principal, the pool's canister id, the token's ledger]
interface SwapPoolChecksSchema extends DBSchema {
    swap_pool_checks: {
        key: [string, string, string];
        value: SwapPoolCheck;
    };
}

// When the user's swap pools were last found holding nothing worth withdrawing of each of their
// tokens, which saves checking them again for swaps made before then
export type SwapPoolChecks = {
    // The time of each pool and token's last check, keyed by `swapPoolTokenKey`
    lastChecked(principal: string): Promise<Map<string, number>>;
    recordChecked(
        principal: string,
        canisterId: string,
        ledgers: string[],
        checkedAt: number,
    ): Promise<void>;
};

export function swapPoolTokenKey(canisterId: string, ledger: string): string {
    return `${canisterId}_${ledger}`;
}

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
        return new Map(
            checks.map(({ canisterId, ledger, checkedAt }) => [
                swapPoolTokenKey(canisterId, ledger),
                checkedAt,
            ]),
        );
    }

    async recordChecked(
        principal: string,
        canisterId: string,
        ledgers: string[],
        checkedAt: number,
    ): Promise<void> {
        const db = await this.connectionManager.getDb();
        const tx = db.transaction(STORE_NAME, "readwrite");
        await Promise.all([
            ...ledgers.map((ledger) =>
                tx.store.put({ canisterId, ledger, checkedAt }, [principal, canisterId, ledger]),
            ),
            tx.done,
        ]);
    }
}

const SwapPoolChecksDbInstance = new Lazy(() => new SwapPoolChecksDb());

export const swapPoolChecksDb: SwapPoolChecks = {
    lastChecked: (principal) => SwapPoolChecksDbInstance.get().lastChecked(principal),
    recordChecked: (principal, canisterId, ledgers, checkedAt) =>
        SwapPoolChecksDbInstance.get().recordChecked(principal, canisterId, ledgers, checkedAt),
};
