import { type Signature, SignIdentity } from "@icp-sdk/core/agent";
import { type Delegation, DelegationChain, DelegationIdentity, ECDSAKeyIdentity } from "@icp-sdk/core/identity";
import type {
    IdentityKeyAndChain,
    IdentitySession,
    JsonnableIdentityKeyAndChain,
    JsonnableIdentitySession,
} from "../domain";

export async function buildIdentityFromJson(json: JsonnableIdentityKeyAndChain): Promise<SignIdentity> {
    const key = await ECDSAKeyIdentity.fromKeyPair(json.key);
    const delegationChain = DelegationChain.fromJSON(json.delegation);

    return DelegationIdentity.fromDelegation(key, delegationChain);
}

/** An identity's keys and delegations as they cross to the worker and back. */
export function toJsonnableIdentity(identity: IdentityKeyAndChain): JsonnableIdentityKeyAndChain {
    return {
        key: identity.key.getKeyPair(),
        delegation: identity.delegation.toJSON(),
        ...(identity.session === undefined
            ? {}
            : {
                  session: {
                      key: identity.session.key.getKeyPair(),
                      delegation: identity.session.delegation.toJSON(),
                  },
              }),
    };
}

export async function identityFromJsonnable(
    json: JsonnableIdentityKeyAndChain,
): Promise<IdentityKeyAndChain> {
    const identity: IdentityKeyAndChain = {
        key: await ECDSAKeyIdentity.fromKeyPair(json.key),
        delegation: DelegationChain.fromJSON(json.delegation),
    };
    if (json.session !== undefined) {
        identity.session = await identitySessionFromJsonnable(json.session);
    }
    return identity;
}

export async function identitySessionFromJsonnable(
    json: JsonnableIdentitySession,
): Promise<IdentitySession> {
    return {
        key: await ECDSAKeyIdentity.fromKeyPair(json.key),
        delegation: DelegationChain.fromJSON(json.delegation),
    };
}

export function buildDelegationChain(userKey: Uint8Array, delegation: Delegation, signature: Signature): DelegationChain {
    const delegations = [
        {
            delegation,
            signature,
        },
    ];

    return DelegationChain.fromDelegations(delegations, Uint8Array.from(userKey));
}

export function buildDelegationIdentity(
    userKey: Uint8Array,
    sessionKey: SignIdentity,
    delegation: Delegation,
    signature: Signature,
): DelegationIdentity {
    const delegationChain = buildDelegationChain(userKey, delegation, signature);

    return DelegationIdentity.fromDelegation(sessionKey, delegationChain);
}

export function toDer(key: SignIdentity): Uint8Array {
    return key.getPublicKey().toDer();
}
