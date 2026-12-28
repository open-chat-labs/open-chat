import { IdbKeyVal } from "@icp-sdk/auth/client";

export type StoredValue = string | CryptoKeyPair;

/** Values kept by key: a sign-in's keys and delegations, and what one in progress needs after a reload. */
export interface KeyValueStore {
    get(key: string): Promise<StoredValue | null>;
    set(key: string, value: StoredValue): Promise<void>;
    remove(key: string): Promise<void>;
}

/**
 * A key-value store in an IndexedDB database of its own, opened when first used. The database and
 * its object store are the ones the auth client kept its sign-in in before version 6, so a sign-in
 * stored by an earlier version of the app is still read.
 */
export class IdbKeyValueStore implements KeyValueStore {
    readonly #dbName: string;
    #db: Promise<IdbKeyVal> | undefined;

    constructor(dbName: string) {
        this.#dbName = dbName;
    }

    // A database that couldn't be opened is asked for again by the next read or write
    #open(): Promise<IdbKeyVal> {
        const db = (this.#db ??= IdbKeyVal.create({ dbName: this.#dbName }));
        db.catch(() => {
            if (this.#db === db) this.#db = undefined;
        });
        return db;
    }

    async get<T = StoredValue>(key: string): Promise<T | null> {
        return (await this.#open()).get<T>(key);
    }

    async set<T = StoredValue>(key: string, value: T): Promise<void> {
        await (await this.#open()).set(key, value);
    }

    async remove(key: string): Promise<void> {
        await (await this.#open()).remove(key);
    }
}
