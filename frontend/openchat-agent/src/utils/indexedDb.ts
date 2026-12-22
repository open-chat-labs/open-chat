import {
    type DBSchema,
    type IDBPDatabase,
    type IDBPTransaction,
    type IndexNames,
    openDB,
    type StoreNames,
} from "idb";

export type IndexedDbStore<Schema extends DBSchema> = {
    name: StoreNames<Schema>;
    indexes?: Record<IndexNames<Schema, StoreNames<Schema>>, string>;
};

// Whether a failed request or aborted transaction failed with IndexedDB's UnknownError, which
// the spec leaves to transient failures such as a broken connection to the database
function isUnknownError(target: EventTarget | null): boolean {
    const error = target !== null && "error" in target ? target.error : undefined;
    return error instanceof DOMException && error.name === "UnknownError";
}

export class IndexedDbConnectionManager<Schema extends DBSchema> {
    private readonly migrations: Map<
        number,
        (
            db: IDBPDatabase<Schema>,
            tx: IDBPTransaction<Schema, StoreNames<Schema>[], "versionchange">
        ) => Promise<void>
    > = new Map();

    private openDbPromise: Promise<IDBPDatabase<Schema>> | undefined = undefined;

    private constructor(
        private readonly name: string,
        private readonly stores: IndexedDbStore<Schema>[],
        private readonly currentVersion: number
    ) {}

    public static create<Schema extends DBSchema>(
        name: string,
        stores: IndexedDbStore<Schema>[],
        currentVersion: number
    ): IndexedDbConnectionManager<Schema> {
        return new IndexedDbConnectionManager<Schema>(name, stores, currentVersion);
    }

    public withMigration(
        fromVersion: number,
        action: (
            db: IDBPDatabase<Schema>,
            tx: IDBPTransaction<Schema, StoreNames<Schema>[], "versionchange">
        ) => Promise<void>
    ): IndexedDbConnectionManager<Schema> {
        this.migrations.set(fromVersion, action);
        return this;
    }

    public getDb(): Promise<IDBPDatabase<Schema>> {
        if (this.openDbPromise === undefined) {
            const promise = this._openDB().then((db) => {
                db.addEventListener("close", () => {
                    if (this.openDbPromise === promise) {
                        this.openDbPromise = undefined;
                    }
                });
                // Safari can break a connection without closing it, after iOS suspends the app:
                // every request on it then fails with an UnknownError ("Attempt to get records
                // from database without an in-progress transaction") until the page is reloaded.
                // A failed request bubbles up to its database as "error", and the transaction it
                // aborts as "abort", so on either the next request opens a new connection.
                const reopenAfterUnknownError = (event: Event) => {
                    if (this.openDbPromise !== promise || !isUnknownError(event.target)) return;
                    console.warn("DB: reopening the connection after an UnknownError", this.name);
                    this.openDbPromise = undefined;
                    db.close();
                };
                db.addEventListener("error", reopenAfterUnknownError);
                db.addEventListener("abort", reopenAfterUnknownError);
                return db;
            });
            this.openDbPromise = promise;
            promise.catch(() => {
                if (this.openDbPromise === promise) {
                    this.openDbPromise = undefined;
                }
            });
        }
        return this.openDbPromise;
    }

    // A database at an earlier version is migrated to the current one when a migration is
    // registered for every version in between, and otherwise wiped and recreated, as a new one is.
    // So dropping the migrations, or never writing one for a bump, clears the cache for everyone.
    private _openDB(): Promise<IDBPDatabase<Schema>> {
        const currentVersion = this.currentVersion;
        const nuke = this.nukeDb.bind(this);
        const migrate = this.migrate.bind(this);
        const canMigrateFrom = this.canMigrateFrom.bind(this);

        return openDB<Schema>(this.name, this.currentVersion, {
            upgrade(db, previousVersion, _, tx) {
                if (previousVersion == null || !canMigrateFrom(previousVersion)) {
                    nuke(db);
                } else {
                    console.debug(
                        `DB: migrating database from ${previousVersion} to ${currentVersion}`
                    );
                    migrate(previousVersion, db, tx).then(() => {
                        console.debug(
                            `DB: migration from ${previousVersion} to ${currentVersion} complete`
                        );
                    });
                }
            },
        });
    }

    private nukeDb(db: IDBPDatabase<Schema>) {
        for (const existing of db.objectStoreNames) {
            db.deleteObjectStore(existing);
        }

        for (const store of this.stores) {
            const storeInstance = db.createObjectStore(store.name);

            if (store.indexes !== undefined) {
                for (const [name, key] of Object.entries(store.indexes) as [
                    IndexNames<Schema, StoreNames<Schema>>,
                    string,
                ][]) {
                    storeInstance.createIndex(name, key);
                }
            }
        }
    }

    private canMigrateFrom(fromVersion: number): boolean {
        for (let version = fromVersion; version < this.currentVersion; version++) {
            if (!this.migrations.has(version)) {
                return false;
            }
        }
        return true;
    }

    private async migrate(
        fromVersion: number,
        db: IDBPDatabase<Schema>,
        tx: IDBPTransaction<Schema, StoreNames<Schema>[], "versionchange">
    ): Promise<void> {
        for (let version = fromVersion; version < this.currentVersion; version++) {
            const migration = this.migrations.get(version);
            if (migration) {
                await migration(db, tx);
            }
        }
    }
}
