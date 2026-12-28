import {
    MemoryCredentialStorage,
    SessionIdentity,
    type SessionIdentityOptions,
    SessionMinter,
} from "@icp-sdk/auth/client";
import type { Identity, SignIdentity } from "@icp-sdk/core/agent";
import { DelegationChain, ECDSAKeyIdentity } from "@icp-sdk/core/identity";
import { Principal } from "@icp-sdk/core/principal";
import {
    type HasSessionExpiry,
    type IdentitySession,
    type JsonnableIdentityKeyAndChain,
    type JsonnableIdentitySession,
    buildIdentityFromJson,
    identitySessionFromJsonnable,
    isMainnet,
} from "@shared";

// Internet Identity (since September 2026) signs a session in, not the app: the delegation a
// sign-in gives can call nothing but Internet Identity itself, to ask for ("mint") a delegation
// for the account, the principal OpenChat's canisters see. Those last five minutes and are asked
// for again from the session, which lasts up to 30 days.

/** Where to ask for an account's delegations. */
export type InternetIdentity = {
    canisterId: string;
    icUrl: string;
};

// The one credential an identity holds, in a store of its own
const SLOT = "account";

function minter(session: IdentitySession, ii: InternetIdentity): Promise<SessionMinter> {
    return SessionMinter.create({
        sessionKey: session.key,
        sessionChain: session.delegation,
        canisterId: Principal.fromText(ii.canisterId),
        agentOptions: { host: ii.icUrl, shouldFetchRootKey: !isMainnet(ii.icUrl) },
    });
}

function expiresAtMs(chain: DelegationChain): number {
    const soonest = chain.delegations.reduce(
        (soonest, { delegation }) =>
            delegation.expiration < soonest ? delegation.expiration : soonest,
        chain.delegations[0]?.delegation.expiration ?? 0n,
    );
    return Number(soonest / 1_000_000n);
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
    return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

/**
 * The first delegation for the account a session has just signed in as, with a new key of its
 * own. The principal it gives is the same one the account always had with this app.
 */
export async function mintAccountDelegation(
    json: JsonnableIdentitySession,
    ii: InternetIdentity,
): Promise<JsonnableIdentityKeyAndChain> {
    const session = await identitySessionFromJsonnable(json);
    const key = await ECDSAKeyIdentity.generate();
    const chain = await (await minter(session, ii)).mint(key.getPublicKey().toDer());
    const delegatedTo = chain.delegations.at(-1)?.delegation.pubkey;
    if (delegatedTo === undefined || !bytesEqual(delegatedTo, key.getPublicKey().toDer())) {
        throw new Error("Internet Identity's delegation isn't for the key it was asked for");
    }
    return { key: key.getKeyPair(), delegation: chain.toJSON(), session: json };
}

// What runs out for this identity is its session (getSessionExpiryMs): the delegation it holds
// at any moment lasts minutes and is replaced as it's used
class InternetIdentityAccount extends SessionIdentity implements HasSessionExpiry {
    readonly sessionExpiresAtMs: number;

    constructor(options: SessionIdentityOptions) {
        super(options);
        this.sessionExpiresAtMs = options.sessionExpiresAtMs;
    }
}

const sessionsGone = new WeakSet<Identity>();

/**
 * Whether the Internet Identity session behind an identity is over (it ran out, or was ended
 * there): its requests fail from then on, and only a new sign-in helps.
 */
export function sessionGone(identity: Identity): boolean {
    return sessionsGone.has(identity);
}

/**
 * The identity to sign with as the signed-in principal. One with a session signs with the
 * delegation it was given while that lasts, then asks Internet Identity for the next, only when
 * there is something to sign: nothing is asked for just to keep it fresh, and none at start-up.
 * Its principal never changes.
 */
export async function buildAuthIdentity(
    json: JsonnableIdentityKeyAndChain,
    ii: InternetIdentity,
): Promise<SignIdentity> {
    if (json.session === undefined) return buildIdentityFromJson(json);

    const session = await identitySessionFromJsonnable(json.session);
    const chain = DelegationChain.fromJSON(json.delegation);
    const storage = new MemoryCredentialStorage();
    await storage.set(SLOT, { identity: await ECDSAKeyIdentity.fromKeyPair(json.key), chain });

    let sessionMinter: Promise<SessionMinter> | undefined;
    const identity: SignIdentity = new InternetIdentityAccount({
        accountKey: chain.publicKey,
        sessionExpiresAtMs: expiresAtMs(session.delegation),
        source: {
            mint: async (publicKey) => {
                const made = (sessionMinter ??= minter(session, ii));
                // an agent that couldn't be made (the network) is made again next time
                made.catch(() => {
                    if (sessionMinter === made) sessionMinter = undefined;
                });
                return (await made).mint(publicKey);
            },
        },
        storage,
        slot: SLOT,
        onSessionGone: () => sessionsGone.add(identity),
    });
    return identity;
}

/**
 * Ends a session at Internet Identity, for a sign-out. Deleting its key already makes it
 * unusable; this takes it off the list of sessions the person sees there.
 */
export async function revokeSession(
    json: JsonnableIdentitySession,
    ii: InternetIdentity,
): Promise<void> {
    await (await minter(await identitySessionFromJsonnable(json), ii)).revoke();
}
