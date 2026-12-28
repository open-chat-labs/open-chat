import { AnonymousIdentity } from "@icp-sdk/core/agent";
import { DelegationChain, DelegationIdentity, ECDSAKeyIdentity } from "@icp-sdk/core/identity";
import { getSessionExpiryMs } from "./session";

describe("getSessionExpiryMs", () => {
    test("an anonymous identity has no session", () => {
        expect(getSessionExpiryMs(new AnonymousIdentity())).toBe(0);
    });

    test("a delegation identity's is when its delegation runs out", async () => {
        const root = await ECDSAKeyIdentity.generate();
        const key = await ECDSAKeyIdentity.generate();
        const expiry = new Date(Date.now() + 60_000);
        const chain = await DelegationChain.create(root, key.getPublicKey(), expiry);

        expect(getSessionExpiryMs(DelegationIdentity.fromDelegation(key, chain))).toBe(
            expiry.getTime(),
        );
    });

    // An Internet Identity account's identity holds nothing until it first signs: reading its
    // expiry (as mapping an error does) must not throw
    test("an identity holding no delegation yet has no session", async () => {
        const key = await ECDSAKeyIdentity.generate();
        const empty = DelegationChain.fromDelegations([], key.getPublicKey().toDer());

        expect(getSessionExpiryMs(DelegationIdentity.fromDelegation(key, empty))).toBe(0);
    });

    test("an identity renewed from a session runs out when the session does", async () => {
        const root = await ECDSAKeyIdentity.generate();
        const key = await ECDSAKeyIdentity.generate();
        // the delegation it holds ran out a minute ago, as they do every few minutes
        const chain = await DelegationChain.create(
            root,
            key.getPublicKey(),
            new Date(Date.now() - 60_000),
        );
        const sessionExpiresAtMs = Date.now() + 86_400_000;
        const identity = Object.assign(DelegationIdentity.fromDelegation(key, chain), {
            sessionExpiresAtMs,
            sessionGone: false,
            delegationRefused: () => {},
        });

        expect(getSessionExpiryMs(identity)).toBe(sessionExpiresAtMs);
    });
});
