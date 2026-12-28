import { openDB, type DBSchema } from "idb";
import type { RegistryValue } from "@shared";
import { IndexedDbConnectionManager } from "./indexedDb";

const CACHE_VERSION = 18;
const DB_NAME = "openchat_registry";
const STORE_NAME = "registry";
const KEY = "registry";

interface RegistrySchema extends DBSchema {
    registry: {
        key: string;
        value: RegistryValue;
    };
}

export class RegistryDb {
    private readonly connectionManager: IndexedDbConnectionManager<RegistrySchema>;

    constructor() {
        this.connectionManager = IndexedDbConnectionManager.create<RegistrySchema>(
            DB_NAME,
            [{ name: STORE_NAME }],
            CACHE_VERSION,
        );
    }

    async get(): Promise<RegistryValue | undefined> {
        const db = await this.connectionManager.getDb();
        return db.get(STORE_NAME, KEY);
    }

    async set(value: RegistryValue): Promise<void> {
        const db = await this.connectionManager.getDb();
        await db.put(STORE_NAME, value, KEY);
    }
}

/**
 * A token's decimals according to the cached registry, or undefined if it isn't there.
 *
 * For the service worker, which may be newer or older than the tabs which are open. So it opens the
 * database at the version it finds, where asking for a version could wipe the cache or wait for a tab
 * to close, and it leaves nothing behind when there is no database.
 */
export async function getCachedTokenDecimals(ledger: string): Promise<number | undefined> {
    const db = await openDB<RegistrySchema>(DB_NAME, undefined, {
        // Only called when the database doesn't exist. Aborting stops it being created, and rejects.
        upgrade: (_db, _oldVersion, _newVersion, tx) => {
            tx.done.catch(() => {});
            tx.abort();
        },
    });
    try {
        const registry = await db.get(STORE_NAME, KEY);
        return registry?.tokenDetails.find((t) => t.ledger === ledger)?.decimals;
    } finally {
        db.close();
    }
}
