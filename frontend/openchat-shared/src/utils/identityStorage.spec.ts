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
