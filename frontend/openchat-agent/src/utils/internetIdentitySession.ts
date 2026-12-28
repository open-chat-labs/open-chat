import { SessionGoneError, SessionMinter } from "@icp-sdk/auth/client";
import type { DerEncodedPublicKey, HttpAgentRequest, SignIdentity } from "@icp-sdk/core/agent";
import { DelegationChain, DelegationIdentity, ECDSAKeyIdentity } from "@icp-sdk/core/identity";
import { Principal } from "@icp-sdk/core/principal";
import {
    type IdentitySession,
    type JsonnableIdentityKeyAndChain,
    type JsonnableIdentitySession,
    type RenewingIdentity,
    asRenewingIdentity,
    buildIdentityFromJson,
    identitySessionFromJsonnable,
    isMainnet,
} from "@shared";
import { isExpiryRejection } from "./httpAgent";

// Internet Identity (since September 2026) signs a session in, not the app: the delegation a
// sign-in gives can call nothing but Internet Identity itself, to ask for ("mint") a delegation
// for the account, the principal OpenChat's canisters see. Those last five minutes and are asked
// for again from the session, which lasts up to 30 days.

/** Where to ask for an account's delegations. */
export type InternetIdentity = {
    canisterId: string;
    icUrl: string;
};

// How much life a delegation needs left to sign a request with: enough for the request to reach a
// replica and be verified. With less, the next one is asked for first.
const RENEW_MARGIN_MS = 15_000;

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

// Asks Internet Identity for a delegation to `key`, and checks it is one
async function mintFor(sessionMinter: SessionMinter, key: SignIdentity): Promise<DelegationChain> {
    const publicKey = key.getPublicKey().toDer();
    let chain: DelegationChain;
    try {
        chain = await sessionMinter.mint(publicKey);
    } catch (err) {
        // A device whose clock runs fast sets its request's expiry further ahead than a replica
        // allows. The minter's agent has measured the difference by the time it reports that, but
        // doesn't send the request again; nothing was accepted, so this does.
        if (!isExpiryRejection(err)) throw err;
        chain = await sessionMinter.mint(publicKey);
    }
    const delegatedTo = chain.delegations.at(-1)?.delegation.pubkey;
    if (delegatedTo === undefined || !bytesEqual(delegatedTo, publicKey)) {
        throw new Error("Internet Identity's delegation isn't for the key it was asked for");
    }
    return chain;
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
    const chain = await mintFor(await minter(session, ii), key);
    return { key: key.getKeyPair(), delegation: chain.toJSON(), session: json };
}

type Credential = { key: SignIdentity; chain: DelegationChain };

/**
 * An account signed in with a session. It signs with a delegation that lasts minutes, and asks
 * Internet Identity for the next when there is something to sign and the one it holds has run
 * out: nothing is asked for just to keep it fresh. Its principal is the account's throughout.
 *
 * "Run out" is judged by this device's clock, and a clock that runs slow goes on thinking a
 * delegation is good after a replica has stopped accepting it. A replica that refuses one says so
 * (`delegationRefused`), and the next request is signed with a new one.
 */
class InternetIdentityAccount extends DelegationIdentity implements RenewingIdentity {
    readonly sessionExpiresAtMs: number;
    readonly #account: Uint8Array;
    readonly #mint: (key: SignIdentity) => Promise<DelegationChain>;
    readonly #held: { credential?: Credential };
    #renewing: Promise<Credential> | undefined;
    #sessionGone = false;

    constructor(
        accountKey: DerEncodedPublicKey,
        sessionExpiresAtMs: number,
        credential: Credential,
        mint: (key: SignIdentity) => Promise<DelegationChain>,
    ) {
        const held: { credential?: Credential } = { credential };
        // An empty chain rooted at the account's key gives the principal; requests are signed
        // with whichever credential is held (transformRequest)
        super(
            {
                sign: (blob) => {
                    if (held.credential === undefined) {
                        throw new Error("This identity holds no delegation at the moment");
                    }
                    return held.credential.key.sign(blob);
                },
            },
            DelegationChain.fromDelegations([], accountKey),
        );
        this.#held = held;
        this.#account = new Uint8Array(accountKey);
        this.#mint = mint;
        this.sessionExpiresAtMs = sessionExpiresAtMs;
    }

    get sessionGone(): boolean {
        return this.#sessionGone;
    }

    delegationRefused(): void {
        this.#held.credential = undefined;
    }

    override getDelegation(): DelegationChain {
        return this.#held.credential?.chain ?? super.getDelegation();
    }

    override async transformRequest(request: HttpAgentRequest): Promise<unknown> {
        const { key, chain } = await this.#usable();
        return DelegationIdentity.fromDelegation(key, chain).transformRequest(request);
    }

    #usable(): Promise<Credential> {
        const held = this.#held.credential;
        if (held !== undefined && expiresAtMs(held.chain) - Date.now() > RENEW_MARGIN_MS) {
            return Promise.resolve(held);
        }
        // requests waiting on the same renewal share it
        this.#renewing ??= this.#renew().finally(() => (this.#renewing = undefined));
        return this.#renewing;
    }

    async #renew(): Promise<Credential> {
        if (this.sessionExpiresAtMs - Date.now() <= RENEW_MARGIN_MS) {
            this.#sessionGone = true;
            throw new SessionGoneError("The session has run out");
        }
        const key = await ECDSAKeyIdentity.generate();
        let chain: DelegationChain;
        try {
            chain = await this.#mint(key);
        } catch (err) {
            // Internet Identity no longer has the session (it was ended there). Any other
            // failure leaves the session alone, and the next request asks again.
            if (err instanceof SessionGoneError) this.#sessionGone = true;
            throw err;
        }
        // every delegation is the same account's: one that isn't is a failure, never a new principal
        if (!bytesEqual(new Uint8Array(chain.publicKey), this.#account)) {
            throw new Error("Internet Identity's delegation is for another account");
        }
        const credential = { key, chain };
        this.#held.credential = credential;
        return credential;
    }
}

/**
 * Whether the Internet Identity session behind an identity is over (it ran out, or was ended
 * there): its requests fail from then on, and only a new sign-in helps.
 */
export function sessionGone(identity: object): boolean {
    return asRenewingIdentity(identity)?.sessionGone ?? false;
}

/**
 * The identity to sign with as a signed-in principal. One with a session starts with the
 * delegation it was given and renews it from the session (`InternetIdentityAccount`); one
 * without is that delegation and nothing more.
 */
export async function buildAuthIdentity(
    json: JsonnableIdentityKeyAndChain,
    ii: InternetIdentity,
): Promise<SignIdentity> {
    if (json.session === undefined) return buildIdentityFromJson(json);

    const session = await identitySessionFromJsonnable(json.session);
    const chain = DelegationChain.fromJSON(json.delegation);
    const key = await ECDSAKeyIdentity.fromKeyPair(json.key);

    let sessionMinter: Promise<SessionMinter> | undefined;
    return new InternetIdentityAccount(
        chain.publicKey,
        expiresAtMs(session.delegation),
        { key, chain },
        async (newKey) => {
            const made = (sessionMinter ??= minter(session, ii));
            // an agent that couldn't be made (the network) is made again next time
            made.catch(() => {
                if (sessionMinter === made) sessionMinter = undefined;
            });
            return mintFor(await made, newKey);
        },
    );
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
