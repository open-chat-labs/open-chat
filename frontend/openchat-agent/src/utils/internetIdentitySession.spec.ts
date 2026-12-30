import { SessionGoneError } from "@icp-sdk/auth/client";
import { IngressExpiryInvalidErrorCode, InputError } from "@icp-sdk/core/agent";
import { DelegationChain, DelegationIdentity, ECDSAKeyIdentity } from "@icp-sdk/core/identity";
import { Principal } from "@icp-sdk/core/principal";
import {
    getSessionExpiryMs,
    type JsonnableIdentityKeyAndChain,
    type JsonnableIdentitySession,
} from "@shared";
import { beforeEach, describe, expect, test, vi } from "vitest";

// Internet Identity itself: each test says what it mints
const internetIdentity = vi.hoisted(() => ({
    create: vi.fn(),
    mint: vi.fn(),
    revoke: vi.fn(),
}));
vi.mock("@icp-sdk/auth/client", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    SessionMinter: {
        create: async (options: unknown) => {
            await internetIdentity.create(options);
            return { mint: internetIdentity.mint, revoke: internetIdentity.revoke };
        },
    },
}));

import {
    buildAuthIdentity,
    mintAccountDelegation,
    revokeSession,
    sessionGone,
} from "./internetIdentitySession";

const II = { canisterId: "rdmx6-jaaaa-aaaaa-aaadq-cai", icUrl: "https://icp-api.io" };
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

type Signed = {
    body: {
        sender_pubkey: Uint8Array;
        sender_delegation: { delegation: { pubkey: Uint8Array } }[];
    };
};

// what an agent asks an identity to sign
function sign(identity: { transformRequest: (request: never) => Promise<unknown> }) {
    const request = {
        endpoint: "query",
        request: {},
        body: {
            request_type: "query",
            method_name: "check_auth_principal_v2",
            arg: new Uint8Array(),
        },
    };
    return identity.transformRequest(request as never) as Promise<Signed>;
}

function der(key: ECDSAKeyIdentity): Uint8Array {
    return new Uint8Array(key.getPublicKey().toDer());
}

describe("an identity signed in with Internet Identity", () => {
    // the account's key at Internet Identity: every delegation it mints is rooted at this
    let account: ECDSAKeyIdentity;
    let sessionKey: ECDSAKeyIdentity;

    async function session(expiresInMs: number = 30 * DAY): Promise<JsonnableIdentitySession> {
        const root = await ECDSAKeyIdentity.generate();
        const chain = await DelegationChain.create(
            root,
            sessionKey.getPublicKey(),
            new Date(Date.now() + expiresInMs),
        );
        return { key: sessionKey.getKeyPair(), delegation: chain.toJSON() };
    }

    // a delegation from the account to `key`, as minted
    async function delegation(key: { toDer: () => unknown }, expiresInMs: number = 5 * MINUTE) {
        return DelegationChain.create(account, key as never, new Date(Date.now() + expiresInMs));
    }

    async function stored(
        expiresInMs: number,
        withSession: JsonnableIdentitySession | undefined,
    ): Promise<{ json: JsonnableIdentityKeyAndChain; key: ECDSAKeyIdentity }> {
        const key = await ECDSAKeyIdentity.generate();
        const chain = await delegation(key.getPublicKey(), expiresInMs);
        return {
            key,
            json: { key: key.getKeyPair(), delegation: chain.toJSON(), session: withSession },
        };
    }

    beforeEach(async () => {
        internetIdentity.create.mockReset();
        internetIdentity.mint.mockReset();
        internetIdentity.revoke.mockReset();
        account = await ECDSAKeyIdentity.generate();
        sessionKey = await ECDSAKeyIdentity.generate();
        // mints for whichever key it is asked for
        internetIdentity.mint.mockImplementation((publicKey: Uint8Array) =>
            delegation({ toDer: () => publicKey }),
        );
    });

    test("without a session it is the delegation it was given, and nothing more", async () => {
        const { json, key } = await stored(DAY, undefined);

        const identity = await buildAuthIdentity(json, II);

        expect(identity).toBeInstanceOf(DelegationIdentity);
        expect(identity.getPrincipal().toText()).toBe(
            Principal.selfAuthenticating(der(account)).toText(),
        );
        const signed = await sign(identity);
        expect(new Uint8Array(signed.body.sender_delegation[0].delegation.pubkey)).toEqual(
            der(key),
        );
        expect(internetIdentity.create).not.toHaveBeenCalled();
    });

    test("its principal is the account's, whatever delegation it holds", async () => {
        const { json } = await stored(-MINUTE, await session());

        const identity = await buildAuthIdentity(json, II);

        expect(identity.getPrincipal().toText()).toBe(
            Principal.selfAuthenticating(der(account)).toText(),
        );
        // and it took nothing from Internet Identity to say so
        expect(internetIdentity.create).not.toHaveBeenCalled();
    });

    test("it signs with the delegation it was given while that lasts", async () => {
        const { json, key } = await stored(5 * MINUTE, await session());
        const identity = await buildAuthIdentity(json, II);

        const signed = await sign(identity);

        expect(new Uint8Array(signed.body.sender_pubkey)).toEqual(der(account));
        expect(new Uint8Array(signed.body.sender_delegation[0].delegation.pubkey)).toEqual(
            der(key),
        );
        expect(internetIdentity.mint).not.toHaveBeenCalled();
    });

    test("once that has run out it asks Internet Identity for the next, as the session", async () => {
        const { json, key } = await stored(-MINUTE, await session());
        const identity = await buildAuthIdentity(json, II);

        const signed = await sign(identity);

        expect(internetIdentity.mint).toHaveBeenCalledOnce();
        const mintedFor = new Uint8Array(internetIdentity.mint.mock.calls[0][0]);
        expect(mintedFor).not.toEqual(der(key));
        expect(new Uint8Array(signed.body.sender_delegation[0].delegation.pubkey)).toEqual(
            mintedFor,
        );
        expect(new Uint8Array(signed.body.sender_pubkey)).toEqual(der(account));

        const asked = internetIdentity.create.mock.calls[0][0];
        expect(der(asked.sessionKey)).toEqual(der(sessionKey));
        expect(asked.canisterId.toText()).toBe(II.canisterId);
        expect(asked.agentOptions).toEqual({ host: II.icUrl, shouldFetchRootKey: false });

        // the new one is kept: signing again asks for nothing
        await sign(identity);
        expect(internetIdentity.mint).toHaveBeenCalledOnce();
        expect(internetIdentity.create).toHaveBeenCalledOnce();
    });

    test("a local replica's root key is fetched", async () => {
        const { json } = await stored(-MINUTE, await session());
        const identity = await buildAuthIdentity(json, { ...II, icUrl: "http://localhost:8080" });

        await sign(identity);

        expect(internetIdentity.create.mock.calls[0][0].agentOptions).toEqual({
            host: "http://localhost:8080",
            shouldFetchRootKey: true,
        });
    });

    test("a delegation minted for some other account is refused", async () => {
        const { json } = await stored(-MINUTE, await session());
        const someoneElse = await ECDSAKeyIdentity.generate();
        internetIdentity.mint.mockImplementation((publicKey: Uint8Array) =>
            DelegationChain.create(
                someoneElse,
                { toDer: () => publicKey } as never,
                new Date(Date.now() + 5 * MINUTE),
            ),
        );
        const identity = await buildAuthIdentity(json, II);

        await expect(sign(identity)).rejects.toThrow();
        expect(sessionGone(identity)).toBe(false);
    });

    // A device whose clock runs slow thinks a delegation is good after the IC has stopped
    // accepting it. The replica's refusal is how it finds out (services/error).
    test("a delegation a replica refused is replaced for the next request", async () => {
        const { json, key } = await stored(5 * MINUTE, await session());
        const identity = await buildAuthIdentity(json, II);
        await sign(identity);
        expect(internetIdentity.mint).not.toHaveBeenCalled();

        (identity as unknown as { delegationRefused: () => void }).delegationRefused();
        const signed = await sign(identity);

        expect(internetIdentity.mint).toHaveBeenCalledOnce();
        const signedWith = new Uint8Array(signed.body.sender_delegation[0].delegation.pubkey);
        expect(signedWith).not.toEqual(der(key));
        expect(signedWith).toEqual(new Uint8Array(internetIdentity.mint.mock.calls[0][0]));
        expect(sessionGone(identity)).toBe(false);
    });

    test("requests waiting on a new delegation share the one request for it", async () => {
        const { json } = await stored(-MINUTE, await session());
        const identity = await buildAuthIdentity(json, II);

        const [first, second] = await Promise.all([sign(identity), sign(identity)]);

        expect(internetIdentity.mint).toHaveBeenCalledOnce();
        expect(first.body.sender_delegation[0].delegation.pubkey).toEqual(
            second.body.sender_delegation[0].delegation.pubkey,
        );
    });

    // A device whose clock runs fast sets its request's expiry further ahead than a replica
    // allows. The SDK's agent measures the difference when it's told, but doesn't send again.
    test("a request for a delegation refused over its expiry is made again", async () => {
        const { json } = await stored(-MINUTE, await session());
        internetIdentity.mint.mockRejectedValueOnce(
            InputError.fromCode(new IngressExpiryInvalidErrorCode("Invalid request expiry", 5)),
        );
        const identity = await buildAuthIdentity(json, II);

        await sign(identity);

        expect(internetIdentity.mint).toHaveBeenCalledTimes(2);
        // with the same agent, which knows the difference by now
        expect(internetIdentity.create).toHaveBeenCalledOnce();
    });

    test("the first delegation of a sign-in is asked for again when refused over its expiry", async () => {
        internetIdentity.mint.mockRejectedValueOnce(
            InputError.fromCode(new IngressExpiryInvalidErrorCode("Invalid request expiry", 5)),
        );

        const minted = await mintAccountDelegation(await session(), II);

        expect(internetIdentity.mint).toHaveBeenCalledTimes(2);
        expect(new Uint8Array(DelegationChain.fromJSON(minted.delegation).publicKey)).toEqual(
            der(account),
        );
    });

    test("a failure to reach Internet Identity fails that request only", async () => {
        const { json } = await stored(-MINUTE, await session());
        internetIdentity.create.mockRejectedValueOnce(new Error("offline"));
        const identity = await buildAuthIdentity(json, II);

        await expect(sign(identity)).rejects.toThrow("offline");
        expect(sessionGone(identity)).toBe(false);

        // the next one asks again
        await sign(identity);
        expect(internetIdentity.mint).toHaveBeenCalledOnce();
    });

    test("a session Internet Identity no longer has is gone", async () => {
        const { json } = await stored(-MINUTE, await session());
        internetIdentity.mint.mockRejectedValue(new SessionGoneError());
        const identity = await buildAuthIdentity(json, II);
        expect(sessionGone(identity)).toBe(false);

        await expect(sign(identity)).rejects.toThrow();

        expect(sessionGone(identity)).toBe(true);
    });

    test("a session that has run out is gone, without asking", async () => {
        const { json } = await stored(-MINUTE, await session(-MINUTE));
        const identity = await buildAuthIdentity(json, II);

        await expect(sign(identity)).rejects.toThrow();

        expect(sessionGone(identity)).toBe(true);
        expect(internetIdentity.create).not.toHaveBeenCalled();
    });

    test("what runs out is its session, not the delegation it holds", async () => {
        const withSession = await session(7 * DAY);
        const { json } = await stored(-MINUTE, withSession);

        const identity = await buildAuthIdentity(json, II);

        const expiry = getSessionExpiryMs(identity);
        expect(Math.abs(expiry - (Date.now() + 7 * DAY))).toBeLessThan(5000);
    });

    describe("the first delegation of a sign-in", () => {
        test("is minted for a new key, and comes back with the session", async () => {
            const withSession = await session();

            const minted = await mintAccountDelegation(withSession, II);

            expect(minted.session).toBe(withSession);
            const chain = DelegationChain.fromJSON(minted.delegation);
            expect(new Uint8Array(chain.publicKey)).toEqual(der(account));
            const key = await ECDSAKeyIdentity.fromKeyPair(minted.key);
            expect(new Uint8Array(chain.delegations[0].delegation.pubkey)).toEqual(der(key));
            expect(der(internetIdentity.create.mock.calls[0][0].sessionKey)).toEqual(
                der(sessionKey),
            );
        });

        test("one that isn't for the key asked for is refused", async () => {
            const otherKey = await ECDSAKeyIdentity.generate();
            internetIdentity.mint.mockImplementation(() => delegation(otherKey.getPublicKey()));

            await expect(mintAccountDelegation(await session(), II)).rejects.toThrow(
                "isn't for the key",
            );
        });
    });

    test("signing out ends the session at Internet Identity", async () => {
        await revokeSession(await session(), II);

        expect(internetIdentity.revoke).toHaveBeenCalledOnce();
        expect(der(internetIdentity.create.mock.calls[0][0].sessionKey)).toEqual(der(sessionKey));
    });
});
