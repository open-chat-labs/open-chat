import { IdbStorage } from "@icp-sdk/auth/client";
import { SignIdentity } from "@icp-sdk/core/agent";
import {
    DelegationChain,
    DelegationIdentity,
    ECDSAKeyIdentity,
    isDelegationValid,
} from "@icp-sdk/core/identity";
import type { IdentityKeyAndChain } from "../domain";

const KEY_STORAGE_AUTH_PRINCIPAL = "auth_principal";
const KEY_STORAGE_KEY = "identity";
const KEY_STORAGE_DELEGATION = "delegation";

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
    return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

export class IdentityStorage {
    readonly storage: IdbStorage;

    private constructor(dbName: string) {
        this.storage = new IdbStorage({ dbName });
    }

    static createForAuthIdentity(): IdentityStorage {
        return new IdentityStorage("auth-client-db");
    }

    static createForOcIdentity(): IdentityStorage {
        return new IdentityStorage("oc-auth-db");
    }

    async get(authPrincipal?: string): Promise<SignIdentity | undefined> {
        const keyAndChain = await this.getKeyAndChain(authPrincipal);
        return keyAndChain === undefined
            ? undefined
            : DelegationIdentity.fromDelegation(keyAndChain.key, keyAndChain.delegation);
    }

    async getKeyAndChain(authPrincipal?: string): Promise<IdentityKeyAndChain | undefined> {
        if (authPrincipal !== undefined) {
            const storedAuthPrincipal = await this.storage.get<string>(KEY_STORAGE_AUTH_PRINCIPAL);
            if (storedAuthPrincipal == null) return undefined;
            if (storedAuthPrincipal !== authPrincipal) {
                this.remove();
                return undefined;
            }
        }

        const cryptoKey = await this.storage.get<CryptoKeyPair>(KEY_STORAGE_KEY);
        if (cryptoKey == null) return undefined;

        const chainJson = await this.storage.get<string>(KEY_STORAGE_DELEGATION);
        if (chainJson == null) return undefined;
        const delegationChain = DelegationChain.fromJSON(chainJson);

        if (!isDelegationValid(delegationChain)) {
            this.remove();
            return undefined;
        }

        const key = await ECDSAKeyIdentity.fromKeyPair(cryptoKey);

        // The replica verifies requests against the key the last delegation targets. A key that
        // doesn't match it (e.g. a key written after a failed load) can never sign in, so clear it.
        const lastDelegation = delegationChain.delegations.at(-1)?.delegation;
        if (
            lastDelegation === undefined ||
            !bytesEqual(key.getPublicKey().toDer(), lastDelegation.pubkey)
        ) {
            await this.remove();
            return undefined;
        }

        return {
            key,
            delegation: delegationChain,
        };
    }

    async set(
        key: ECDSAKeyIdentity,
        chain: DelegationChain,
        authPrincipal?: string,
    ): Promise<void> {
        if (authPrincipal !== undefined) {
            await this.storage.set(KEY_STORAGE_AUTH_PRINCIPAL, authPrincipal);
        }
        await this.storage.set(KEY_STORAGE_KEY, key.getKeyPair());
        await this.storage.set(KEY_STORAGE_DELEGATION, JSON.stringify(chain.toJSON()));
    }

    async remove(): Promise<void> {
        await this.storage.remove(KEY_STORAGE_AUTH_PRINCIPAL);
        await this.storage.remove(KEY_STORAGE_KEY);
        await this.storage.remove(KEY_STORAGE_DELEGATION);
    }
}
