import { DelegationChain, ECDSAKeyIdentity } from "@icp-sdk/core/identity";
import { IdentityStorage } from "./identityStorage";

/** jsdom has no IndexedDB, so the store's get/set/remove are backed by an in-memory map. */
function memoryBacked(storage: IdentityStorage): void {
    const data = new Map<string, unknown>();
    vi.spyOn(storage.storage, "get").mockImplementation(async (k: string) => data.get(k) ?? null);
    vi.spyOn(storage.storage, "set").mockImplementation(async (k: string, v: unknown) => {
        data.set(k, v);
    });
    vi.spyOn(storage.storage, "remove").mockImplementation(async (k: string) => {
        data.delete(k);
    });
}

describe("IdentityStorage.getKeyAndChain", () => {
    test("a stored key that is not the one the stored delegation targets doesn't load, and is cleared", async () => {
        const storage = IdentityStorage.createForOcIdentity();
        memoryBacked(storage);
        const root = await ECDSAKeyIdentity.generate();
        const delegatedKey = await ECDSAKeyIdentity.generate();
        const otherKey = await ECDSAKeyIdentity.generate();
        // the chain targets delegatedKey, but the key stored next to it is otherKey
        const chain = await DelegationChain.create(
            root,
            delegatedKey.getPublicKey(),
            new Date(Date.now() + 60 * 60 * 1000),
        );
        await storage.set(otherKey, chain);

        const loaded = await storage.getKeyAndChain();

        expect(loaded).toBeUndefined();
        expect(await storage.storage.get("identity")).toBeNull();
        expect(await storage.storage.get("delegation")).toBeNull();
    });

    test("a key and delegation stored together by set still load", async () => {
        const storage = IdentityStorage.createForOcIdentity();
        memoryBacked(storage);
        const root = await ECDSAKeyIdentity.generate();
        const delegatedKey = await ECDSAKeyIdentity.generate();
        const chain = await DelegationChain.create(
            root,
            delegatedKey.getPublicKey(),
            new Date(Date.now() + 60 * 60 * 1000),
        );
        await storage.set(delegatedKey, chain);

        const loaded = await storage.getKeyAndChain();

        expect(loaded).toBeDefined();
        expect(loaded?.key.getPublicKey().toDer()).toEqual(delegatedKey.getPublicKey().toDer());
    });
});

// Internet Identity signs a session in: the account's delegation lasts minutes, and the session
// gets the next one for as long as it lasts
describe("IdentityStorage with an Internet Identity session", () => {
    const HOUR = 60 * 60 * 1000;

    async function identity(expiresInMs: number) {
        const root = await ECDSAKeyIdentity.generate();
        const key = await ECDSAKeyIdentity.generate();
        const delegation = await DelegationChain.create(
            root,
            key.getPublicKey(),
            new Date(Date.now() + expiresInMs),
        );
        return { key, delegation };
    }

    function stored(): IdentityStorage {
        const storage = IdentityStorage.createForAuthIdentity();
        memoryBacked(storage);
        return storage;
    }

    test("an identity whose delegation has run out still loads while its session lasts", async () => {
        const storage = stored();
        const account = await identity(-1000);
        const session = await identity(HOUR);
        await storage.set(account.key, account.delegation, undefined, session);

        const loaded = await storage.getKeyAndChain();

        expect(loaded?.key.getPublicKey().toDer()).toEqual(account.key.getPublicKey().toDer());
        expect(loaded?.session?.key.getPublicKey().toDer()).toEqual(
            session.key.getPublicKey().toDer(),
        );
        expect(loaded?.session?.delegation.toJSON()).toEqual(session.delegation.toJSON());
    });

    test("one whose session has run out too doesn't load, and is cleared", async () => {
        const storage = stored();
        const account = await identity(-1000);
        await storage.set(account.key, account.delegation, undefined, await identity(-1000));

        expect(await storage.getKeyAndChain()).toBeUndefined();
        expect(await storage.storage.get("identity")).toBeNull();
        expect(await storage.storage.get("session_identity")).toBeNull();
        expect(await storage.storage.get("session_delegation")).toBeNull();
    });

    test("without a session, a delegation that has run out doesn't load", async () => {
        const storage = stored();
        const account = await identity(-1000);
        await storage.set(account.key, account.delegation);

        expect(await storage.getKeyAndChain()).toBeUndefined();
    });

    test("a session whose key isn't the one its delegation targets is left out", async () => {
        const storage = stored();
        const account = await identity(HOUR);
        const session = await identity(HOUR);
        const otherKey = await ECDSAKeyIdentity.generate();
        await storage.set(account.key, account.delegation, undefined, {
            key: otherKey,
            delegation: session.delegation,
        });

        const loaded = await storage.getKeyAndChain();

        expect(loaded).toBeDefined();
        expect(loaded?.session).toBeUndefined();
    });

    test("a sign-in stored without a session drops the one stored before it", async () => {
        const storage = stored();
        const first = await identity(HOUR);
        await storage.set(first.key, first.delegation, undefined, await identity(HOUR));
        // someone else signs in, by email say
        const second = await identity(HOUR);
        await storage.set(second.key, second.delegation);

        const loaded = await storage.getKeyAndChain();

        expect(loaded?.key.getPublicKey().toDer()).toEqual(second.key.getPublicKey().toDer());
        expect(loaded?.session).toBeUndefined();
        expect(await storage.storage.get("session_identity")).toBeNull();
    });

    test("removing the identity removes its session", async () => {
        const storage = stored();
        const account = await identity(HOUR);
        await storage.set(account.key, account.delegation, undefined, await identity(HOUR));

        await storage.remove();

        expect(await storage.storage.get("session_identity")).toBeNull();
        expect(await storage.storage.get("session_delegation")).toBeNull();
    });
});
