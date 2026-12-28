import { SignIdentity } from "@icp-sdk/core/agent";
import {
    DelegationChain,
    DelegationIdentity,
    ECDSAKeyIdentity,
    isDelegationValid,
} from "@icp-sdk/core/identity";
import type { IdentityKeyAndChain, IdentitySession } from "../domain";
import { IdbKeyValueStore } from "./keyValueStore";

const KEY_STORAGE_AUTH_PRINCIPAL = "auth_principal";
const KEY_STORAGE_KEY = "identity";
const KEY_STORAGE_DELEGATION = "delegation";
// An Internet Identity sign-in's session (IdentitySession), next to the delegation it last got
const KEY_STORAGE_SESSION_KEY = "session_identity";
const KEY_STORAGE_SESSION_DELEGATION = "session_delegation";

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
    return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

// The replica verifies requests against the key the last delegation targets
function delegatesTo(chain: DelegationChain, key: ECDSAKeyIdentity): boolean {
    const lastDelegation = chain.delegations.at(-1)?.delegation;
    return (
        lastDelegation !== undefined &&
        bytesEqual(key.getPublicKey().toDer(), lastDelegation.pubkey)
    );
}

export class IdentityStorage {
    readonly storage: IdbKeyValueStore;

    private constructor(dbName: string) {
        this.storage = new IdbKeyValueStore(dbName);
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

    /**
     * The stored identity, if it can still sign in. One with a session (Internet Identity) is
     * given for as long as the session lasts, though its delegation has usually run out: its
     * principal still says who is signed in, and the session gets the next delegation.
     */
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

        const session = await this.#getSession();

        if (!isDelegationValid(delegationChain) && session === undefined) {
            await this.remove();
            return undefined;
        }

        const key = await ECDSAKeyIdentity.fromKeyPair(cryptoKey);

        // A key that doesn't match its delegation (e.g. a key written after a failed load) can
        // never sign in, so clear it.
        if (!delegatesTo(delegationChain, key)) {
            await this.remove();
            return undefined;
        }

        return session === undefined
            ? { key, delegation: delegationChain }
            : { key, delegation: delegationChain, session };
    }

    // The stored session, if it hasn't run out and its key is the one its delegation is for
    async #getSession(): Promise<IdentitySession | undefined> {
        const cryptoKey = await this.storage.get<CryptoKeyPair>(KEY_STORAGE_SESSION_KEY);
        if (cryptoKey == null) return undefined;

        const chainJson = await this.storage.get<string>(KEY_STORAGE_SESSION_DELEGATION);
        if (chainJson == null) return undefined;
        const delegation = DelegationChain.fromJSON(chainJson);
        if (!isDelegationValid(delegation)) return undefined;

        const key = await ECDSAKeyIdentity.fromKeyPair(cryptoKey);
        return delegatesTo(delegation, key) ? { key, delegation } : undefined;
    }

    // Without a session, one stored for an earlier sign-in is removed: it was someone else's
    async set(
        key: ECDSAKeyIdentity,
        chain: DelegationChain,
        authPrincipal?: string,
        session?: IdentitySession,
    ): Promise<void> {
        if (authPrincipal !== undefined) {
            await this.storage.set(KEY_STORAGE_AUTH_PRINCIPAL, authPrincipal);
        }
        await this.storage.set(KEY_STORAGE_KEY, key.getKeyPair());
        await this.storage.set(KEY_STORAGE_DELEGATION, JSON.stringify(chain.toJSON()));
        if (session === undefined) {
            await this.#removeSession();
        } else {
            await this.storage.set(KEY_STORAGE_SESSION_KEY, session.key.getKeyPair());
            await this.storage.set(
                KEY_STORAGE_SESSION_DELEGATION,
                JSON.stringify(session.delegation.toJSON()),
            );
        }
    }

    async remove(): Promise<void> {
        await this.storage.remove(KEY_STORAGE_AUTH_PRINCIPAL);
        await this.storage.remove(KEY_STORAGE_KEY);
        await this.storage.remove(KEY_STORAGE_DELEGATION);
        await this.#removeSession();
    }

    async #removeSession(): Promise<void> {
        await this.storage.remove(KEY_STORAGE_SESSION_KEY);
        await this.storage.remove(KEY_STORAGE_SESSION_DELEGATION);
    }
}
