import { AuthProvider, type LinkedAuthenticationPrincipal, type OpenChat } from "@client";
import { DelegationChain, ECDSAKeyIdentity } from "@icp-sdk/core/identity";
import type { ReAuthSuccess } from "./reAuthentication.svelte";
import { linkingRecoveryPhrase, recoveryPhraseAction, recoveryPhraseOffer } from "./recoveryPhrase";

const PHRASE_KEY = {
    publicKey: new Uint8Array([1]),
    credentialId: new Uint8Array([2]),
    origin: "oc.app",
    crossPlatform: true,
    aaguid: new TextEncoder().encode("oc-recovery-phra"),
};

function method(
    principal: string,
    { phrase = false, current = false } = {},
): LinkedAuthenticationPrincipal {
    return {
        principal,
        originatingCanister: "zzzxd-webau-thnke-yr7oc-cai",
        isIIPrincipal: false,
        isCurrentIdentity: current,
        webAuthnKey: phrase ? PHRASE_KEY : undefined,
        lastUsed: undefined,
        provider: AuthProvider.PASSKEY,
    };
}

async function signInAs(root: ECDSAKeyIdentity): Promise<ReAuthSuccess> {
    const key = await ECDSAKeyIdentity.generate();
    const delegation = await DelegationChain.create(root, key.getPublicKey());
    return {
        kind: "success",
        provider: AuthProvider.PASSKEY,
        key,
        delegation,
        signInProofJwt: undefined,
    };
}

// an account with a passkey, which this session signed in with, and a phrase
async function setup() {
    const session = await ECDSAKeyIdentity.generate();
    const own = session.getPrincipal().toString();
    let linked = [method(own, { current: true }), method("old-phrase", { phrase: true })];
    const calls: string[] = [];
    const newPhrase = await signInAs(await ECDSAKeyIdentity.generate());
    const newKey = { ...PHRASE_KEY, credentialId: new Uint8Array([3]) };
    const client = {
        AuthPrincipal: own,
        getAuthenticationPrincipals: async () => linked,
        recoveryPhraseForLinking: async () => [newPhrase.key, newPhrase.delegation, newKey],
        linkIdentities: vi.fn(async () => {
            calls.push("link");
            linked = [...linked, { ...method("new-phrase"), webAuthnKey: newKey }];
            return "success" as const;
        }),
        removeIdentityLink: vi.fn(async (principal: string) => {
            calls.push(`unlink ${principal}`);
            linked = linked.filter((p) => p.principal !== principal);
            return "success" as const;
        }),
    };
    const { confirm } = await linkingRecoveryPhrase(client as unknown as OpenChat, "");
    const add = (principal: string) => (linked = [...linked, method(principal, { phrase: true })]);
    return { client, calls, session, confirm, add };
}

describe("linking a recovery phrase (#11407)", () => {
    /** Invariant 5: adding or replacing a phrase makes the user sign in again first. */
    test("nothing is linked or unlinked until the session's own sign-in confirms it", async () => {
        const { calls, confirm } = await setup();
        expect(calls).toEqual([]);
        const someoneElse = await signInAs(await ECDSAKeyIdentity.generate());
        expect(await confirm(someoneElse)).toBeDefined();
        expect(calls).toEqual([]);
    });

    /** Invariant 5: a confirmation the user walked away from links nothing. */
    test("given up while the sign-in is checked, nothing is linked or unlinked", async () => {
        const { calls, session, confirm } = await setup();
        expect(await confirm(await signInAs(session), () => true)).toBeDefined();
        expect(calls).toEqual([]);
    });

    /** Invariant 6: the new phrase first, then every other the account has now, whatever the page had loaded. */
    test("the new phrase is linked, and only then every other phrase unlinked", async () => {
        const { calls, session, confirm, add } = await setup();
        add("another-device's-phrase");
        expect(await confirm(await signInAs(session))).toBeUndefined();
        expect(calls).toEqual(["link", "unlink old-phrase", "unlink another-device's-phrase"]);
    });

    /** Invariant 6: a link that fails leaves the old phrase working, and can be tried again. */
    test("a link that fails unlinks nothing, and trying again links it", async () => {
        const { client, calls, session, confirm } = await setup();
        client.linkIdentities.mockRejectedValueOnce(new Error("offline"));
        expect(await confirm(await signInAs(session))).toBeDefined();
        expect(calls).toEqual([]);
        expect(await confirm(await signInAs(session))).toBeUndefined();
        expect(calls).toEqual(["link", "unlink old-phrase"]);
    });

    /** Invariant 6: it isn't reported as replaced while the old one still works. */
    test("an old phrase that couldn't be unlinked is a failure, and trying again only unlinks", async () => {
        const { client, calls, session, confirm } = await setup();
        client.removeIdentityLink.mockRejectedValueOnce(new Error("offline"));
        expect((await confirm(await signInAs(session)))?.key).toBe(
            "identity.recoveryPhrase.oldStillLinked",
        );
        expect(await confirm(await signInAs(session))).toBeUndefined();
        expect(calls).toEqual(["link", "unlink old-phrase"]);
    });
});

describe("linking a recovery phrase when the network lets it down (#11407)", () => {
    /** Invariant 6: the reply to the link was lost, so the next try finds it linked already. */
    test("a link whose reply was lost isn't made again", async () => {
        const { client, calls, session, confirm } = await setup();
        const link = client.linkIdentities.getMockImplementation()!;
        client.linkIdentities.mockImplementationOnce(async () => {
            await link();
            throw new Error("offline");
        });
        expect(await confirm(await signInAs(session))).toBeDefined();
        expect(await confirm(await signInAs(session))).toBeUndefined();
        expect(calls).toEqual(["link", "unlink old-phrase"]);
    });

    /** Invariant 6: the reply to the unlink was lost, so the next try finds nothing left to do. */
    test("an unlink whose reply was lost is done", async () => {
        const { client, calls, session, confirm } = await setup();
        const unlink = client.removeIdentityLink.getMockImplementation()!;
        client.removeIdentityLink.mockImplementationOnce(async (principal) => {
            await unlink(principal);
            throw new Error("offline");
        });
        expect(await confirm(await signInAs(session))).toBeDefined();
        expect(await confirm(await signInAs(session))).toBeUndefined();
        expect(calls).toEqual(["link", "unlink old-phrase"]);
    });

    /** The list is a query, which can lag: a phrase that was linked mustn't be reported as a failure. */
    test("a list without the new phrase yet still replaces the old one, and only that", async () => {
        const { client, calls, session, confirm } = await setup();
        const stale = await client.getAuthenticationPrincipals();
        client.getAuthenticationPrincipals = async () => stale;
        expect(await confirm(await signInAs(session))).toBeUndefined();
        expect(calls).toEqual(["link", "unlink old-phrase"]);
    });
});

describe("what's offered", () => {
    const passkey = method("passkey", { current: true });
    const phrase = method("phrase", { phrase: true });
    const phraseSession = [method("passkey"), method("phrase", { phrase: true, current: true })];

    /** A session can't unlink its own sign-in, so the old phrase would go on working. */
    test("a session the phrase signed in can't replace it", () => {
        expect(recoveryPhraseAction([passkey])).toBe("add");
        expect(recoveryPhraseAction([passkey, phrase])).toBe("replace");
        expect(recoveryPhraseAction(phraseSession)).toBeUndefined();
        // the list hasn't loaded: there may be one
        expect(recoveryPhraseAction([])).toBeUndefined();
    });

    /** Invariants 7 and 8: a phrase session can confirm with its phrase, and only that. */
    test("signing in again takes the phrase where the account has one", async () => {
        const offer = (linked: LinkedAuthenticationPrincipal[], sessionsOwn: boolean) =>
            recoveryPhraseOffer({ getAuthenticationPrincipals: async () => linked }, sessionsOwn);
        expect(await offer([passkey], false)).toBe("none");
        expect(await offer([passkey, phrase], false)).toBe("offered");
        expect(await offer([passkey, phrase], true)).toBe("none");
        expect(await offer(phraseSession, true)).toBe("only");
    });
});
