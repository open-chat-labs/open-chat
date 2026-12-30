import {
    AuthProvider,
    selectedAuthProviderStore,
    type LinkedAuthenticationPrincipal,
} from "@client";
import { DelegationChain, ECDSAKeyIdentity } from "@icp-sdk/core/identity";
import type { LinkingIdentity } from "./identityLinking.svelte";
import {
    forgetRecoveryEmail,
    RecoveryEmailLinking,
    recoveryEmailPrompt,
    recoveryEmailToConfirm,
    signedUpWithRecoveryEmail,
    type RecoveryEmailStorage,
} from "./recoveryEmail.svelte";

// a sign-in as `root`: a session key, and the delegation from `root` to it
async function signIn(root: ECDSAKeyIdentity, provider: AuthProvider): Promise<LinkingIdentity> {
    const key = await ECDSAKeyIdentity.generate();
    const delegation = await DelegationChain.create(root, key.getPublicKey());
    return { key, delegation, provider };
}

const webAuthnKey = { publicKey: new Uint8Array([1]), credentialId: new Uint8Array([2]) };

async function setup() {
    const session = await ECDSAKeyIdentity.generate();
    const emailed = await signIn(await ECDSAKeyIdentity.generate(), AuthProvider.EMAIL);
    // the emailed link, followed when the test says so
    let follow: (followed: { key: ECDSAKeyIdentity; delegation: DelegationChain }) => void;
    const followed = new Promise<{ key: ECDSAKeyIdentity; delegation: DelegationChain }>(
        (resolve) => (follow = resolve),
    );
    const client = {
        AuthPrincipal: session.getPrincipal().toString(),
        getAuthenticationPrincipals: vi.fn(
            async (): Promise<LinkedAuthenticationPrincipal[]> => [],
        ),
        linkIdentities: vi.fn(async () => "success" as const),
        requestEmailLinkToLink: vi.fn(async () => ({
            kind: "sent" as const,
            code: "1234",
            followed,
        })),
        reSignInWithCurrentWebAuthnIdentity: vi.fn(),
        // the session's kept passkey sign-in: none unless the test gives one
        sessionPasskeySignIn: vi.fn(
            async (): Promise<
                Required<Omit<LinkingIdentity, "provider" | "session">> | undefined
            > => undefined,
        ),
    };
    const onLinked = vi.fn();
    const linking = new RecoveryEmailLinking(client, onLinked);
    return {
        client,
        linking,
        onLinked,
        session,
        followLink: () => follow({ key: emailed.key, delegation: emailed.delegation }),
    };
}

function memoryStorage(): RecoveryEmailStorage {
    const items = new Map<string, string>();
    return () => ({
        getItem: (k) => items.get(k) ?? null,
        setItem: (k, v) => void items.set(k, v),
        removeItem: (k) => void items.delete(k),
    });
}

describe("a recovery email", () => {
    test("is not linked by the account's sign-in until the emailed link has been followed", async () => {
        const { client, linking, session } = await setup();
        void linking.send("a@b.com");
        await vi.waitFor(() => expect(linking.stage.kind).toBe("sent"));

        expect(await linking.confirm(await signIn(session, AuthProvider.PASSKEY))).toBe(false);

        expect(client.linkIdentities).not.toHaveBeenCalled();
        expect(linking.stage.kind).toBe("sent");
    });

    test("is not linked when the confirming sign-in isn't the account's own", async () => {
        const { client, linking, onLinked, followLink } = await setup();
        const sending = linking.send("a@b.com");
        followLink();
        await sending;
        const someoneElse = await signIn(await ECDSAKeyIdentity.generate(), AuthProvider.PASSKEY);

        expect(await linking.confirm(someoneElse)).toBe(false);

        expect(client.linkIdentities).not.toHaveBeenCalled();
        expect(onLinked).not.toHaveBeenCalled();
        expect(linking.error?.key).toBe("identity.failure.principalMismatch");
    });

    test("is linked once its link is followed and the account's sign-in confirms it", async () => {
        const { client, linking, onLinked, session, followLink } = await setup();
        const sending = linking.send("a@b.com");
        followLink();
        await sending;
        expect(linking.stage.kind).toBe("confirm");

        expect(await linking.confirm(await signIn(session, AuthProvider.PASSKEY))).toBe(true);

        expect(client.linkIdentities).toHaveBeenCalledTimes(1);
        expect(linking.stage.kind).toBe("linked");
        expect(onLinked).toHaveBeenCalledTimes(1);
    });

    test("is linked as soon as its link is followed when the session signed in with a passkey", async () => {
        const { client, linking, onLinked, session, followLink } = await setup();
        client.sessionPasskeySignIn.mockResolvedValue({
            ...(await signIn(session, AuthProvider.PASSKEY)),
            webAuthnKey,
        });
        const sending = linking.send("a@b.com");
        await vi.waitFor(() => expect(linking.stage.kind).toBe("sent"));
        expect(client.linkIdentities).not.toHaveBeenCalled();

        followLink();
        await sending;

        expect(client.linkIdentities).toHaveBeenCalledTimes(1);
        expect(client.reSignInWithCurrentWebAuthnIdentity).not.toHaveBeenCalled();
        expect(linking.stage.kind).toBe("linked");
        expect(onLinked).toHaveBeenCalledTimes(1);
    });

    test("is not linked by a kept passkey sign-in that isn't the account's own", async () => {
        const { client, linking, onLinked, followLink } = await setup();
        client.sessionPasskeySignIn.mockResolvedValue({
            ...(await signIn(await ECDSAKeyIdentity.generate(), AuthProvider.PASSKEY)),
            webAuthnKey,
        });
        const sending = linking.send("a@b.com");
        followLink();
        await sending;

        expect(client.linkIdentities).not.toHaveBeenCalled();
        expect(onLinked).not.toHaveBeenCalled();
        expect(linking.stage).toEqual({ kind: "confirm", passkey: true });
    });

    // #11238 invariant 1. Signing up records a passkey as the way last used, however the session
    // signed in, so that alone would ask for a passkey the account hasn't got
    test("typed in a session without a passkey is confirmed by the way that session signed in", async () => {
        const { client, linking, session, followLink } = await setup();
        selectedAuthProviderStore.set(AuthProvider.PASSKEY);
        client.getAuthenticationPrincipals.mockResolvedValue([
            {
                principal: session.getPrincipal().toString(),
                originatingCanister: "",
                isIIPrincipal: true,
                isCurrentIdentity: true,
                provider: AuthProvider.II,
                webAuthnKey: undefined,
                lastUsed: undefined,
            },
        ]);
        const sending = linking.send("a@b.com");
        followLink();
        await sending;

        expect(linking.stage).toEqual({ kind: "confirm", passkey: false });
        expect(await linking.confirmingProvider()).toBe(AuthProvider.II);
        expect(await linking.confirm(await signIn(session, AuthProvider.II))).toBe(true);
        expect(linking.stage.kind).toBe("linked");
    });

    test("that already signs in to an account says so, stops, and is no longer remembered", async () => {
        const { client, onLinked, session, followLink } = await setup();
        const onTaken = vi.fn();
        const linking = new RecoveryEmailLinking(client, onLinked, onTaken);
        client.linkIdentities.mockResolvedValue("already_registered" as never);
        const sending = linking.send("a@b.com");
        followLink();
        await sending;

        expect(await linking.confirm(await signIn(session, AuthProvider.PASSKEY))).toBe(false);

        expect(linking.stage.kind).toBe("taken");
        expect(linking.done).toBe(true);
        expect(linking.error?.key).toBe("identity.recoveryEmail.taken");
        expect(onTaken).toHaveBeenCalledTimes(1);
        expect(onLinked).not.toHaveBeenCalled();
    });

    test("another address can be tried in place of one that's taken, and is linked", async () => {
        const { client, linking, onLinked, session, followLink } = await setup();
        client.sessionPasskeySignIn.mockResolvedValue({
            ...(await signIn(session, AuthProvider.PASSKEY)),
            webAuthnKey,
        });
        client.linkIdentities.mockResolvedValueOnce("already_registered" as never);
        const first = linking.send("a@b.com");
        followLink();
        await first;
        expect(linking.stage.kind).toBe("taken");

        await linking.send("c@d.com");

        expect(client.requestEmailLinkToLink).toHaveBeenLastCalledWith(
            "c@d.com",
            expect.anything(),
            expect.anything(),
        );
        expect(linking.stage.kind).toBe("linked");
        expect(linking.error).toBeUndefined();
        expect(onLinked).toHaveBeenCalledTimes(1);
    });

    test("given up before its link is followed is never linked", async () => {
        const { client, linking, session, followLink } = await setup();
        const sending = linking.send("a@b.com");
        await vi.waitFor(() => expect(linking.stage.kind).toBe("sent"));
        linking.cancel();
        followLink();
        await sending;

        expect(linking.stage.kind).toBe("idle");
        expect(await linking.confirm(await signIn(session, AuthProvider.PASSKEY))).toBe(false);
        expect(client.linkIdentities).not.toHaveBeenCalled();
    });

    test("typed when signing up is kept on the device for that user until it's confirmed", () => {
        const storage = memoryStorage();
        signedUpWithRecoveryEmail("user1", "a@b.com", storage);

        expect(recoveryEmailToConfirm("user1", storage)).toBe("a@b.com");
        expect(recoveryEmailToConfirm("user2", storage)).toBeUndefined();
        expect(recoveryEmailPrompt.email).toBe("a@b.com");

        forgetRecoveryEmail("user1", storage);

        expect(recoveryEmailToConfirm("user1", storage)).toBeUndefined();
        expect(recoveryEmailPrompt.email).toBeUndefined();
    });

    test("that can't be remembered doesn't fail the sign-up that typed it", () => {
        const broken: RecoveryEmailStorage = () => {
            throw new Error("no storage");
        };
        expect(() => signedUpWithRecoveryEmail("user1", "a@b.com", broken)).not.toThrow();
        expect(recoveryEmailToConfirm("user1", broken)).toBeUndefined();
        forgetRecoveryEmail("user1", broken);
    });
});
