import { afterEach, beforeEach, describe, expect, test, vi, type Mock } from "vitest";

// A store the client builds at import time reads the screen width through
// matchMedia, which jsdom does not provide
vi.hoisted(() => {
    window.matchMedia = ((query: string) =>
        ({
            matches: false,
            media: query,
            addEventListener: () => {},
            removeEventListener: () => {},
            addListener: () => {},
            removeListener: () => {},
            onchange: null,
            dispatchEvent: () => false,
        }) as unknown as MediaQueryList) as typeof window.matchMedia;
});

// The providers' sign-in windows: each test says how they end
const providerWindow = vi.hoisted(() => ({
    internetIdentity: (): Promise<unknown> => new Promise(() => {}),
    nfid: (): Promise<unknown> => new Promise(() => {}),
}));
vi.mock("./utils/providerWindow", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    signInForInternetIdentitySession: () => providerWindow.internetIdentity(),
    signInWithAuthorizeWindow: () => providerWindow.nfid(),
}));

// The browser's passkey prompt, when a test makes one (a linking code's new passkey)
const browserPasskey = vi.hoisted(() => ({
    create: undefined as
        | undefined
        | ((origin: string, cache: (key: never) => Promise<void>) => Promise<unknown>),
}));
vi.mock("./utils/webAuthn", async (importOriginal) => {
    const actual = await importOriginal<typeof import("./utils/webAuthn")>();
    return {
        ...actual,
        createWebAuthnIdentity: ((...args: Parameters<typeof actual.createWebAuthnIdentity>) =>
            browserPasskey.create
                ? browserPasskey.create(args[0], args[1] as never)
                : actual.createWebAuthnIdentity(...args)) as typeof actual.createWebAuthnIdentity,
    };
});

import { DelegationChain, DelegationIdentity, ECDSAKeyIdentity } from "@icp-sdk/core/identity";
import { AuthProvider, IdentityStorage, Stream, type IdentityState } from "@shared";
import type { OpenChat as OpenChatType } from "./openchat";
import type { OpenChatConfig } from "./config";
import { OpenChat } from "./openchat";
import { identityStateStore, selectedAuthProviderStore } from "./state";
import { MultiWebAuthnIdentity } from "./utils/webAuthn";
import { WorkerAgent } from "./workerAgent";

class FakeWorker {
    onmessage: ((ev: MessageEvent) => void) | undefined;
    postMessage() {}
    addEventListener() {}
}

function config(): OpenChatConfig {
    return {
        mobileLayout: "v1",
        websiteVersion: "test",
        logger: { error: vi.fn(), debug: vi.fn(), warn: vi.fn(), log: vi.fn() },
        proposalBotCanister: "aaaaa-aa",
        webAuthnOrigin: "oc.app",
        internetIdentityUrl: "https://id.ai",
        nfidUrl: "https://nfid.one/authenticate/?applicationName=OpenChat",
    } as unknown as OpenChatConfig;
}

const set = (state: IdentityState) => identityStateStore.set(state);

describe("signing in", () => {
    let client: OpenChatType;

    beforeEach(async () => {
        vi.stubGlobal("Worker", FakeWorker);
        // the stored identity the client starts from, which jsdom has no IndexedDB to hold
        vi.spyOn(IdentityStorage.prototype, "getKeyAndChain").mockResolvedValue(undefined);
        client = new OpenChat(config());
        // let the client finish starting as anonymous before each sign-in
        await new Promise((r) => setTimeout(r, 0));
        set({ kind: "anon" });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        set({ kind: "anon" });
    });

    // a passkey sign-in whose identity loads to `state`, as #loadedAuthenticationIdentity leaves it
    function passkeyLoadsTo(state: IdentityState) {
        return vi.spyOn(client, "signInWithWebAuthn").mockImplementation(async () => set(state));
    }

    /** Invariant 2: needs_account only for an identity without an account (registering); a user is
     * logged_in; an identity that didn't load (no OpenChat identity, so signed out) fails. */
    test("settles with where the identity got to", async () => {
        passkeyLoadsTo({ kind: "logged_in" });
        expect(await client.signIn({ kind: "passkey" })).toEqual({ kind: "logged_in" });

        passkeyLoadsTo({ kind: "registering" });
        expect(await client.signIn({ kind: "passkey" })).toEqual({ kind: "needs_account" });

        passkeyLoadsTo({ kind: "anon" });
        expect((await client.signIn({ kind: "passkey" })).kind).toBe("failed");
        expect(selectedAuthProviderStore.value).toBe(AuthProvider.PASSKEY);
    });

    /** Invariant 1: a dismissed passkey prompt (or one OpenChat doesn't know) is cancelled, so the
     * choices come back; the native credential manager failing outright is a failure to show.
     * The browser's passkey says whether its prompt was dismissed (#10901): the new web UI shows
     * anything else as a failure. */
    test("a declined passkey is cancelled; a native auth failure fails", async () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        const passkey = vi.spyOn(client, "signInWithWebAuthn");
        passkey.mockRejectedValueOnce(new DOMException("dismissed", "NotAllowedError"));
        expect(await client.signIn({ kind: "passkey" })).toEqual({
            kind: "cancelled",
            dismissed: true,
        });
        passkey.mockRejectedValueOnce(new Error("Failed to lookup WebAuthn PubKey"));
        expect(await client.signIn({ kind: "passkey" })).toEqual({
            kind: "cancelled",
            dismissed: false,
        });
        passkey.mockRejectedValueOnce(new DOMException("wrong origin", "SecurityError"));
        expect(await client.signIn({ kind: "passkey" })).toEqual({
            kind: "cancelled",
            dismissed: false,
        });
        expect(warn).toHaveBeenCalledTimes(2);

        vi.spyOn(client, "isNativeApp").mockReturnValue(true);
        const android = vi.spyOn(client, "signInWithAndroidWebAuthn");
        android.mockRejectedValueOnce({ code: "userCancelled" });
        expect(await client.signIn({ kind: "passkey" })).toEqual({ kind: "cancelled" });
        android.mockRejectedValue("AUTH_FAILED");
        const outcome = await client.signIn({ kind: "passkey" });
        expect(outcome.kind === "failed" && outcome.reason.key).toBe("native.auth.errors.default");
    });

    /** Invariant 2: an identity whose load failed (once the prompt was through) fails, rather
     * than looking like a dismissed prompt. */
    test("a passkey whose identity can't be loaded fails", async () => {
        const logError = vi.spyOn(client, "logError").mockImplementation(() => {});
        vi.spyOn(client, "signInWithWebAuthn").mockImplementation(async () => {
            set({ kind: "loading_user", registering: false });
            throw new Error("worker gone");
        });
        expect((await client.signIn({ kind: "passkey" })).kind).toBe("failed");
        expect(logError).toHaveBeenCalledOnce();
    });

    /** Invariant 3: the native app uses its own passkeys, the browser its WebAuthn. */
    test("the passkey is the native app's in the app, the browser's otherwise", async () => {
        const web = passkeyLoadsTo({ kind: "logged_in" });
        const native = vi
            .spyOn(client, "signInWithAndroidWebAuthn")
            .mockImplementation(async () => (set({ kind: "logged_in" }), [] as never));
        await client.signIn({ kind: "passkey" });
        expect(web).toHaveBeenCalledOnce();
        expect(native).not.toHaveBeenCalled();

        vi.spyOn(client, "isNativeApp").mockReturnValue(true);
        await client.signIn({ kind: "passkey" });
        expect(native).toHaveBeenCalledOnce();
        expect(web).toHaveBeenCalledOnce();
    });

    /** Invariant 1: the provider's window closed is cancelled, back to anonymous. */
    test("a closed Internet Identity window is cancelled", async () => {
        providerWindow.internetIdentity = () => Promise.reject(new Error("closed"));
        vi.spyOn(console, "warn").mockImplementation(() => {});
        expect(await client.signIn({ kind: "auth_client", provider: "ii" })).toEqual({
            kind: "cancelled",
        });
        expect(identityStateStore.value.kind).toBe("anon");
        expect(selectedAuthProviderStore.value).toBe(AuthProvider.II);
    });

    test("a closed NFID window is cancelled", async () => {
        providerWindow.nfid = () => Promise.reject(new Error("closed"));
        vi.spyOn(console, "warn").mockImplementation(() => {});
        expect(await client.signIn({ kind: "auth_client", provider: "nfid" })).toEqual({
            kind: "cancelled",
        });
        expect(identityStateStore.value.kind).toBe("anon");
        expect(selectedAuthProviderStore.value).toBe(AuthProvider.NFID);
    });

    /** #10719 invariant 1: a throw on the way to the provider's window (an invalid URL, say)
     * fails the sign-in with a message, back to anonymous, rather than leaving it waiting for
     * ever. */
    test("a throw from the provider's window fails, with a message", async () => {
        const logError = vi.spyOn(client, "logError").mockImplementation(() => {});
        providerWindow.nfid = () => {
            throw new TypeError("Invalid URL");
        };
        const outcome = await client.signIn({ kind: "auth_client", provider: "nfid" });
        expect(outcome.kind === "failed" && outcome.reason.key).toBe("loginDialog.unexpectedError");
        expect(identityStateStore.value.kind).toBe("anon");
        expect(logError).toHaveBeenCalledOnce();
    });

    // Internet Identity signs a session in, and the account's delegations are asked of it with
    // that: the first by the worker as part of the sign-in, the rest as they're needed
    describe("through a provider's window", () => {
        type Sent = { kind: string; session?: unknown; identity?: Record<string, unknown> };
        let sent: Sent[];
        let stored: unknown[] | undefined;
        let mint: Mock<(req: Sent) => Promise<unknown>>;

        async function keyAndChain(expiresInMs: number) {
            const root = await ECDSAKeyIdentity.generate();
            const key = await ECDSAKeyIdentity.generate();
            const delegation = await DelegationChain.create(
                root,
                key.getPublicKey(),
                new Date(Date.now() + expiresInMs),
            );
            return { key, delegation };
        }

        beforeEach(() => {
            sent = [];
            stored = undefined;
            vi.spyOn(IdentityStorage.prototype, "set").mockImplementation(async (...args) => {
                stored = args;
            });
            mint = vi.fn<(req: Sent) => Promise<unknown>>();
            vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: Sent) => {
                sent.push(req);
                switch (req.kind) {
                    case "mintAccountDelegation":
                        return mint(req);
                    case "setAuthIdentity":
                        return Promise.resolve({
                            kind: "success",
                            ocIdentityPrincipal: "oc-principal",
                            ocIdentityExpiry: Date.now() + 86_400_000,
                        });
                    default:
                        return new Promise(() => {});
                }
            }) as never);
            vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation(((req: {
                kind: string;
            }) =>
                req.kind === "getCurrentUser"
                    ? Stream.fromAsync(async (resolve) =>
                          resolve({ kind: "unknown_user" } as never, true),
                      )
                    : new Stream(() => {})) as never);
        });

        test("Internet Identity's session gets the account's delegation, and is kept with it", async () => {
            const session = await keyAndChain(30 * 86_400_000);
            const account = await keyAndChain(5 * 60_000);
            providerWindow.internetIdentity = async () => session;
            mint.mockImplementation(async (req) => ({
                key: account.key.getKeyPair(),
                delegation: account.delegation.toJSON(),
                session: req.session,
            }));

            const outcome = await client.signIn({ kind: "auth_client", provider: "ii" });

            // signed in, with no account yet for this made-up principal
            expect(outcome).toEqual({ kind: "needs_account" });
            // the worker was asked for the delegation, with the session
            expect(mint).toHaveBeenCalledOnce();
            expect(mint.mock.calls[0][0].session).toEqual({
                key: session.key.getKeyPair(),
                delegation: session.delegation.toJSON(),
            });
            // both are stored, and both go to the worker as the identity signed in
            const [key, delegation, authPrincipal, storedSession] = stored as [
                ECDSAKeyIdentity,
                DelegationChain,
                string | undefined,
                { key: ECDSAKeyIdentity; delegation: DelegationChain },
            ];
            expect(key.getPublicKey().toDer()).toEqual(account.key.getPublicKey().toDer());
            expect(delegation.toJSON()).toEqual(account.delegation.toJSON());
            expect(authPrincipal).toBeUndefined();
            expect(storedSession.key.getPublicKey().toDer()).toEqual(
                session.key.getPublicKey().toDer(),
            );
            expect(storedSession.delegation.toJSON()).toEqual(session.delegation.toJSON());
            const set = sent.find((req) => req.kind === "setAuthIdentity");
            expect(set?.identity?.delegation).toEqual(account.delegation.toJSON());
            expect(set?.identity?.session).toEqual({
                key: session.key.getKeyPair(),
                delegation: session.delegation.toJSON(),
            });
            expect(client.AuthPrincipal).toBe(
                DelegationIdentity.fromDelegation(account.key, account.delegation)
                    .getPrincipal()
                    .toString(),
            );
        });

        test("a delegation Internet Identity won't give fails the sign-in, with a message", async () => {
            const logError = vi.spyOn(client, "logError").mockImplementation(() => {});
            providerWindow.internetIdentity = async () => keyAndChain(30 * 86_400_000);
            mint.mockRejectedValue(new Error("Internet Identity is down"));

            const outcome = await client.signIn({ kind: "auth_client", provider: "ii" });

            expect(outcome.kind === "failed" && outcome.reason.key).toBe(
                "loginDialog.unexpectedError",
            );
            expect(identityStateStore.value.kind).toBe("anon");
            expect(logError).toHaveBeenCalledOnce();
            expect(stored).toBeUndefined();
            expect(sent.some((req) => req.kind === "setAuthIdentity")).toBe(false);
        });

        test("NFID's delegation is the sign-in itself: no session, nothing asked of the worker", async () => {
            const identity = await keyAndChain(30 * 86_400_000);
            providerWindow.nfid = async () => identity;

            const outcome = await client.signIn({ kind: "auth_client", provider: "nfid" });

            expect(outcome).toEqual({ kind: "needs_account" });
            expect(mint).not.toHaveBeenCalled();
            expect(stored?.[3]).toBeUndefined();
            const set = sent.find((req) => req.kind === "setAuthIdentity");
            expect(set?.identity?.delegation).toEqual(identity.delegation.toJSON());
            expect(set?.identity?.session).toBeUndefined();
        });

        test("signing in for linking gives the identity without taking it", async () => {
            const session = await keyAndChain(30 * 86_400_000);
            const account = await keyAndChain(5 * 60_000);
            providerWindow.internetIdentity = async () => session;
            mint.mockImplementation(async (req) => ({
                key: account.key.getKeyPair(),
                delegation: account.delegation.toJSON(),
                session: req.session,
            }));

            const identity = await client.signInWithProviderWindow(AuthProvider.II);

            expect(identity?.delegation.toJSON()).toEqual(account.delegation.toJSON());
            expect(stored).toBeUndefined();
            expect(sent.some((req) => req.kind === "setAuthIdentity")).toBe(false);
            expect(identityStateStore.value.kind).toBe("anon");
        });

        test("a sign-in for linking that doesn't go through gives nothing", async () => {
            vi.spyOn(console, "warn").mockImplementation(() => {});
            providerWindow.nfid = () => Promise.reject(new Error("closed"));

            expect(await client.signInWithProviderWindow(AuthProvider.NFID)).toBeUndefined();
        });
    });

    /** Invariant 4: a sign-in given up settles cancelled, even if its identity goes on to load. */
    test("given up, it's cancelled whatever the identity comes to", async () => {
        let finish!: () => void;
        vi.spyOn(client, "signInWithWebAuthn").mockImplementation(
            () => new Promise<void>((r) => (finish = () => (set({ kind: "logged_in" }), r()))),
        );
        const walkedAway = new AbortController();
        const outcome = client.signIn({ kind: "passkey" }, walkedAway.signal);
        walkedAway.abort();
        expect(await outcome).toEqual({ kind: "cancelled" });
        finish();

        const already = new AbortController();
        already.abort();
        expect(await client.signIn({ kind: "passkey" }, already.signal)).toEqual({
            kind: "cancelled",
        });
    });

    test("a wallet the backend won't sign in fails", async () => {
        vi.spyOn(client, "signInWithWallet").mockResolvedValue({ kind: "failure" });
        const outcome = await client.signIn({
            kind: "wallet",
            token: "eth",
            address: "0xabc",
            signature: "0xsig",
        });
        expect(outcome.kind).toBe("failed");
        expect(selectedAuthProviderStore.value).toBe(AuthProvider.ETH);
    });

    describe("with a linking code", () => {
        afterEach(() => (browserPasskey.create = undefined));

        /** Invariant 1: the backend unreachable while the code is checked (offline, the worker
         * gone) fails with a reason to show, rather than looking like a dismissed prompt. */
        test("a code that couldn't be checked fails", async () => {
            vi.spyOn(console, "warn").mockImplementation(() => {});
            vi.spyOn(client, "verifyAccountLinkingCode").mockRejectedValue({ message: "offline" });
            const outcome = await client.signIn({ kind: "linking_code", code: "abc123" });
            expect(outcome.kind === "failed" && outcome.reason.key).toBe(
                "native.auth.errors.default",
            );
            expect(selectedAuthProviderStore.value).toBe(AuthProvider.PASSKEY);
        });

        /** Invariant 1: the same once the passkey is made, while the link is being finalised. */
        test("a passkey that couldn't be linked fails", async () => {
            vi.spyOn(console, "warn").mockImplementation(() => {});
            vi.spyOn(client, "verifyAccountLinkingCode").mockResolvedValue({
                kind: "success",
                username: "me",
            });
            browserPasskey.create = async (_origin, cache) => {
                // cached by the worker, which this test hasn't got
                void cache({} as never);
                return ECDSAKeyIdentity.generate();
            };
            const finalise = vi
                .spyOn(client, "finaliseAccountLinkingWithCode")
                .mockRejectedValue(new Error("worker gone"));
            const outcome = await client.signIn({ kind: "linking_code", code: "abc123" });
            expect(finalise).toHaveBeenCalledOnce();
            expect(outcome.kind === "failed" && outcome.reason.key).toBe(
                "native.auth.errors.default",
            );
        });
    });

    describe("by an emailed link", () => {
        const sent = { kind: "success", code: "123", userKey: new Uint8Array(), expiration: 1n };
        let polls: ReturnType<typeof vi.fn>;

        beforeEach(() => {
            vi.useFakeTimers({
                toFake: ["setTimeout", "setInterval", "clearTimeout", "clearInterval"],
            });
            vi.spyOn(console, "debug").mockImplementation(() => {});
            vi.spyOn(client, "gaTrack").mockImplementation(() => {});
            polls = vi.fn(async () => ({ kind: "not_found" }));
            vi.spyOn(client, "getSignInWithEmailDelegation").mockImplementation(polls as never);
        });
        afterEach(() => vi.useRealTimers());

        /** Invariant 5: a link that couldn't be sent says why, and nothing is waited for. */
        test("a link that couldn't be sent fails with the reason, and isn't waited for", async () => {
            vi.spyOn(client, "generateMagicLink").mockResolvedValue({ kind: "email_invalid" });
            const resp = await client.requestEmailSignIn("bad");
            expect(resp.kind === "failed" && resp.reason.key).toBe("loginDialog.invalidEmail");
            await vi.advanceTimersByTimeAsync(5000);
            expect(polls).not.toHaveBeenCalled();
            expect(selectedAuthProviderStore.value).toBe(AuthProvider.EMAIL);
        });

        /** Invariant 6: once the link is followed, the sign-in settles with where the identity got
         * to, and the checking stops. */
        test("sent, it signs in once the link is followed, and stops checking", async () => {
            vi.spyOn(client, "generateMagicLink").mockResolvedValue(sent as never);
            const resp = await client.requestEmailSignIn("me@example.com");
            if (resp.kind !== "sent") throw new Error(resp.kind);
            expect(resp.code).toBe("123");
            await vi.advanceTimersByTimeAsync(2500);
            expect(polls).toHaveBeenCalled();
            // signing in takes the identity the link signs in
            expect(polls.mock.calls.every((call) => call[4] === true)).toBe(true);
            polls.mockImplementation(async () => {
                set({ kind: "registering" });
                return { kind: "success" };
            });
            await vi.advanceTimersByTimeAsync(1000);
            expect(await resp.signedIn).toEqual({ kind: "needs_account" });
            const checks = polls.mock.calls.length;
            await vi.advanceTimersByTimeAsync(5000);
            expect(polls.mock.calls.length).toBe(checks);
        });

        /** Invariant 7: given up, a sent link settles cancelled and stops being checked; given up
         * while it's being sent, it's cancelled and never checked. */
        test("given up, the link is cancelled and no longer checked", async () => {
            vi.spyOn(client, "generateMagicLink").mockResolvedValue(sent as never);
            const walkedAway = new AbortController();
            const resp = await client.requestEmailSignIn("me@example.com", walkedAway.signal);
            if (resp.kind !== "sent") throw new Error(resp.kind);
            walkedAway.abort();
            expect(await resp.signedIn).toEqual({ kind: "cancelled" });
            await vi.advanceTimersByTimeAsync(5000);
            expect(polls).not.toHaveBeenCalled();

            const closed = new AbortController();
            vi.spyOn(client, "generateMagicLink").mockImplementation(async () => {
                closed.abort();
                return sent as never;
            });
            expect(await client.requestEmailSignIn("me@example.com", closed.signal)).toEqual({
                kind: "cancelled",
            });
            await vi.advanceTimersByTimeAsync(5000);
            expect(polls).not.toHaveBeenCalled();
        });
    });

    describe("signing in again", () => {
        const CURRENT = "current-principal";

        // a signed-in identity of its own: a delegation from a new root key to a new session key
        async function anIdentity() {
            const root = await ECDSAKeyIdentity.generate();
            const key = await ECDSAKeyIdentity.generate();
            const delegation = await DelegationChain.create(
                root,
                key.getPublicKey(),
                new Date(Date.now() + 60_000),
            );
            const principal = DelegationIdentity.fromDelegation(key, delegation)
                .getPrincipal()
                .toString();
            return { key, delegation, principal };
        }

        let proof: ReturnType<typeof vi.fn>;
        let linked: string[];

        beforeEach(() => {
            vi.spyOn(console, "error").mockImplementation(() => {});
            vi.spyOn(client, "AuthPrincipal", "get").mockReturnValue(CURRENT);
            linked = [];
            vi.spyOn(client, "getAuthenticationPrincipals").mockImplementation(
                async () => linked.map((principal) => ({ principal })) as never,
            );
            proof = vi.fn(async () => "jwt");
            vi.spyOn(client, "getSignInProof").mockImplementation(proof as never);
        });

        /** Invariant: signing in again never succeeds with a principal that isn't the user's or
         * linked to it (account deletion relies on this alone). */
        test("never succeeds with a principal that isn't the user's or linked to it", async () => {
            const someoneElse = await anIdentity();
            const outcome = await client.reAuthenticate({
                kind: "identity",
                provider: AuthProvider.PASSKEY,
                ...someoneElse,
            });
            expect(outcome.kind === "failed" && outcome.reason.key).toBe(
                "identity.failure.signInNotLinked",
            );
            expect(proof).not.toHaveBeenCalled();
        });

        test("accepts a principal linked to the user's account, with its proof", async () => {
            const linkedIdentity = await anIdentity();
            linked = [linkedIdentity.principal];
            const outcome = await client.reAuthenticate({
                kind: "identity",
                provider: AuthProvider.II,
                ...linkedIdentity,
            });
            expect(outcome.kind === "success" && outcome.signInProofJwt).toBe("jwt");
        });

        describe("with a passkey", () => {
            // the passkey the user picks in the browser's prompt
            async function picksPasskey() {
                const passkey = await ECDSAKeyIdentity.generate();
                const prototype = MultiWebAuthnIdentity.prototype;
                vi.spyOn(prototype, "sign").mockImplementation((blob) => passkey.sign(blob));
                vi.spyOn(prototype, "getPublicKey").mockReturnValue(passkey.getPublicKey());
                vi.spyOn(prototype, "innerIdentity").mockReturnValue(passkey as never);
                return passkey.getPrincipal().toString();
            }

            /** Invariant: any passkey linked to the account will do, whichever way this session
             * signed in, and it's never taken as the identity. */
            test("accepts a linked passkey in a session that signed in another way", async () => {
                set({ kind: "logged_in" });
                linked = [await picksPasskey()];
                const sessionsOwn = vi.spyOn(client, "reSignInWithCurrentWebAuthnIdentity");
                const outcome = await client.reAuthenticate({ kind: "passkey" });
                expect(outcome.kind === "success" && outcome.provider).toBe(AuthProvider.PASSKEY);
                expect(sessionsOwn).not.toHaveBeenCalled();
                expect(identityStateStore.value).toEqual({ kind: "logged_in" });
            });

            /** Invariant: confirming a link can only be done with the session's own passkey. */
            test("can be only the passkey this session signed in with", async () => {
                const { key, delegation, principal } = await anIdentity();
                linked = [principal];
                const sessionsOwn = vi
                    .spyOn(client, "reSignInWithCurrentWebAuthnIdentity")
                    .mockResolvedValue([key, delegation, {} as never]);
                const outcome = await client.reAuthenticate({ kind: "session_passkey" });
                expect(outcome.kind === "success" && outcome.provider).toBe(AuthProvider.PASSKEY);
                expect(sessionsOwn).toHaveBeenCalledOnce();
            });

            test("refuses a passkey that isn't linked to the account", async () => {
                await picksPasskey();
                const outcome = await client.reAuthenticate({ kind: "passkey" });
                expect(outcome.kind === "failed" && outcome.reason.key).toBe(
                    "identity.failure.signInNotLinked",
                );
                expect(proof).not.toHaveBeenCalled();
            });

            /** #10901: a dismissed prompt is still `failed` (`loginApprover`, as the old trees
             * show it), marked `dismissed` for the new web UI; any other passkey error isn't. */
            test("a dismissed passkey prompt fails, marked dismissed", async () => {
                const error = vi.spyOn(console, "error").mockImplementation(() => {});
                await picksPasskey();
                const get = vi.spyOn(MultiWebAuthnIdentity.prototype, "sign");
                get.mockRejectedValueOnce(new DOMException("dismissed", "NotAllowedError"));
                expect(await client.reAuthenticate({ kind: "passkey" })).toEqual({
                    kind: "failed",
                    reason: expect.objectContaining({ key: "identity.failure.loginApprover" }),
                    dismissed: true,
                });
                get.mockRejectedValueOnce(new DOMException("wrong origin", "SecurityError"));
                expect(await client.reAuthenticate({ kind: "passkey" })).toEqual({
                    kind: "failed",
                    reason: expect.objectContaining({ key: "identity.failure.loginApprover" }),
                });
                expect(error).toHaveBeenCalledOnce();
            });

            test("uses the native app's own passkeys, without taking the identity", async () => {
                const { key, delegation, principal } = await anIdentity();
                linked = [principal];
                vi.spyOn(client, "isNativeApp").mockReturnValue(true);
                const native = vi
                    .spyOn(client, "signInWithAndroidWebAuthn")
                    .mockResolvedValue([key, delegation, {} as never]);
                const outcome = await client.reAuthenticate({ kind: "passkey" });
                expect(outcome.kind).toBe("success");
                expect(native).toHaveBeenCalledWith(false);
            });
        });

        describe("the ways offered", () => {
            test("are those linked to the account", async () => {
                vi.spyOn(client, "getAuthenticationPrincipals").mockResolvedValue([
                    { provider: AuthProvider.EMAIL },
                    { provider: AuthProvider.PASSKEY },
                ] as never);
                expect(await client.reAuthProviders()).toEqual(
                    new Set([AuthProvider.EMAIL, AuthProvider.PASSKEY]),
                );
            });

            /** Invariant: failing to look them up never leaves the user with nothing to pick. */
            test("are all of them when they can't be looked up", async () => {
                vi.spyOn(console, "warn").mockImplementation(() => {});
                vi.spyOn(client, "getAuthenticationPrincipals").mockRejectedValue(
                    new Error("down"),
                );
                expect(await client.reAuthProviders()).toEqual(new Set());
            });
        });

        test("doesn't reject: a failed lookup is a failure to show", async () => {
            vi.spyOn(client, "getAuthenticationPrincipals").mockRejectedValue(new Error("down"));
            const outcome = await client.reAuthenticate({
                kind: "identity",
                provider: AuthProvider.PASSKEY,
                ...(await anIdentity()),
            });
            expect(outcome.kind === "failed" && outcome.reason.key).toBe(
                "identity.failure.loginApprover",
            );
        });

        describe("by an emailed link", () => {
            const sent = {
                kind: "success",
                code: "123",
                userKey: new Uint8Array(),
                expiration: 1n,
            };
            let polls: ReturnType<typeof vi.fn>;

            beforeEach(() => {
                vi.useFakeTimers({
                    toFake: ["setTimeout", "setInterval", "clearTimeout", "clearInterval"],
                });
                vi.spyOn(console, "debug").mockImplementation(() => {});
                vi.spyOn(client, "gaTrack").mockImplementation(() => {});
                vi.spyOn(client, "generateMagicLink").mockResolvedValue(sent as never);
                polls = vi.fn(async () => ({ kind: "not_found" }));
                vi.spyOn(client, "getSignInWithEmailDelegation").mockImplementation(polls as never);
            });
            afterEach(() => vi.useRealTimers());

            /** Invariant: signing in again never takes (assumes) the identity it signs in. */
            test("never takes the identity the link signs in", async () => {
                const resp = await client.requestEmailReAuthentication("me@example.com");
                if (resp.kind !== "sent") throw new Error(resp.kind);
                await vi.advanceTimersByTimeAsync(2500);
                expect(polls).toHaveBeenCalled();
                expect(polls.mock.calls.every((call) => call[4] === false)).toBe(true);
            });

            /** Invariant: a link asked for to sign in again, or to add an address to the
             * account, leaves no session for the page it opens to take: followed in this
             * browser, this browser stays signed in as it was. */
            test("leaves the browser it's followed in signed in as it was", async () => {
                await client.requestEmailReAuthentication("me@example.com");
                await client.requestEmailLinkToLink("me@example.com");
                const takes = vi.mocked(client.generateMagicLink).mock.calls.map((c) => c[2]);
                expect(takes).toEqual([false, false]);

                await client.requestEmailSignIn("me@example.com");
                expect(vi.mocked(client.generateMagicLink).mock.calls[2][2]).toBe(true);
            });

            /** As the old trees: a failed check is reported (they show pollingError) and the
             * checking goes on, so following the link later still signs in again. */
            test("a failed check is reported, and the link still works once followed", async () => {
                const identity = await anIdentity();
                linked = [identity.principal];
                polls.mockImplementation(async () => ({ kind: "error", error: "boom" }));
                const checkFailed = vi.fn();
                const resp = await client.requestEmailReAuthentication(
                    "me@example.com",
                    undefined,
                    checkFailed,
                );
                if (resp.kind !== "sent") throw new Error(resp.kind);
                await vi.advanceTimersByTimeAsync(1500);
                expect(checkFailed).toHaveBeenCalled();

                polls.mockImplementation(async () => ({
                    kind: "success",
                    key: identity.key,
                    delegation: identity.delegation,
                }));
                await vi.advanceTimersByTimeAsync(1000);
                const outcome = await resp.reAuthenticated;
                expect(outcome.kind === "success" && outcome.signInProofJwt).toBe("jwt");
            });
        });
    });

    describe("signing up", () => {
        const success = { kind: "success", userId: "u1", icpAccount: "acc" } as const;
        let register: ReturnType<typeof vi.fn>;
        let passkey: ReturnType<typeof vi.fn>;
        let handedOver: ReturnType<typeof vi.fn>;

        beforeEach(() => {
            register = vi.fn(async () => success);
            vi.spyOn(client, "registerUser").mockImplementation(register as never);
            // a passkey whose identity has no account yet
            passkey = vi.fn(async () => set({ kind: "registering" }));
            vi.spyOn(client, "signUpWithWebAuthn").mockImplementation(passkey as never);
            handedOver = vi.fn();
            vi.spyOn(client, "onRegisteredUser").mockImplementation(handedOver as never);
        });

        test("makes a passkey, then the account, and hands the user to the client", async () => {
            expect(await client.signUp("newperson", "me@example.com", true)).toEqual({
                kind: "success",
            });
            expect(passkey).toHaveBeenCalledWith(true, "newperson");
            expect(register).toHaveBeenCalledWith("newperson", "me@example.com");
            expect(handedOver).toHaveBeenCalledWith(
                expect.objectContaining({ username: "newperson", userId: "u1" }),
            );
        });

        /** Invariant 11: no passkey and no account unless the person agreed to the terms. */
        test("without the terms agreed to, nothing is made", async () => {
            set({ kind: "anon" });
            expect((await client.signUp("newperson", undefined, false)).kind).toBe("failed");
            expect(passkey).not.toHaveBeenCalled();
            expect(register).not.toHaveBeenCalled();
        });

        test("an identity without an account only needs the account", async () => {
            set({ kind: "registering" });
            await client.signUp("newperson", undefined, true);
            expect(passkey).not.toHaveBeenCalled();
            expect(register).toHaveBeenCalledOnce();
        });

        /** The last way signed in is the one used: a passkey only when the sign-up made one. */
        test("the last sign-in method is the wallet that signed in, not a passkey", async () => {
            set({ kind: "registering" });
            selectedAuthProviderStore.set(AuthProvider.ETH);
            await client.signUp("newperson", undefined, true);
            expect(selectedAuthProviderStore.value).toBe(AuthProvider.ETH);

            set({ kind: "anon" });
            await client.signUp("another", undefined, true);
            expect(passkey).toHaveBeenCalledOnce();
            expect(selectedAuthProviderStore.value).toBe(AuthProvider.PASSKEY);
        });

        /** Invariant 8: one sign-up never makes a second passkey, even when the first left no
         * identity to make the account with. */
        test("never makes a second passkey", async () => {
            // no OpenChat identity for the passkey, so it's signed out
            passkey.mockImplementation(async () => set({ kind: "anon" }));
            expect((await client.signUp("newperson", undefined, true)).kind).toBe("failed");
            expect((await client.signUp("newperson", undefined, true)).kind).toBe("failed");
            expect(passkey).toHaveBeenCalledOnce();
            expect(register).not.toHaveBeenCalled();
        });

        /** Invariant 8: a passkey made whose identity then failed to load isn't made again. The
         * next try loads that identity again (see "when the passkey's OpenChat identity can't be
         * made"); with nothing stored to load, it fails, and asks for no account on the worker's
         * anonymous agent (#9635). */
        test("a passkey made but not loaded isn't made again", async () => {
            vi.spyOn(client, "logError").mockImplementation(() => {});
            passkey.mockImplementation(async () => {
                set({ kind: "loading_user", registering: true });
                throw new Error("worker gone");
            });
            expect((await client.signUp("newperson", undefined, true)).kind).toBe("failed");
            expect((await client.signUp("newperson", undefined, true)).kind).toBe("failed");
            expect(passkey).toHaveBeenCalledOnce();
            expect(register).not.toHaveBeenCalled();
        });

        /** #10901 invariant 1: dismissing the browser's passkey prompt (NotAllowedError, or an
         * AbortError) is the person changing their mind: cancelled, no account, and the next try
         * asks for a passkey again. */
        test("a dismissed passkey prompt is cancelled, and the next try asks again", async () => {
            passkey.mockRejectedValueOnce(new DOMException("dismissed", "NotAllowedError"));
            expect(await client.signUp("newperson", undefined, true)).toEqual({
                kind: "cancelled",
            });
            passkey.mockRejectedValueOnce(new DOMException("aborted", "AbortError"));
            expect(await client.signUp("newperson", undefined, true)).toEqual({
                kind: "cancelled",
            });
            expect(register).not.toHaveBeenCalled();
            expect(await client.signUp("newperson", undefined, true)).toEqual({ kind: "success" });
            expect(passkey).toHaveBeenCalledTimes(3);
        });

        /** #10901 invariant 2: a browser passkey that couldn't be made for any other reason
         * fails, and the next try asks for a passkey again. */
        test("a passkey that couldn't be made fails, and the next try asks again", async () => {
            vi.spyOn(console, "warn").mockImplementation(() => {});
            passkey.mockRejectedValueOnce(new DOMException("no", "InvalidStateError"));
            const outcome = await client.signUp("newperson", undefined, true);
            expect(outcome.kind === "failed" && outcome.reason.key).toBe("unexpectedError");
            passkey.mockRejectedValueOnce(new Error("WebAuthn origin not set"));
            expect((await client.signUp("newperson", undefined, true)).kind).toBe("failed");
            expect(register).not.toHaveBeenCalled();
            expect(await client.signUp("newperson", undefined, true)).toEqual({ kind: "success" });
            expect(passkey).toHaveBeenCalledTimes(3);
        });

        /** The native app's passkey errors are all a cancel, as before. */
        test("in the native app, a passkey error is cancelled", async () => {
            vi.spyOn(client, "isNativeApp").mockReturnValue(true);
            const android = vi
                .spyOn(client, "signUpWithAndroidWebAuthn")
                .mockRejectedValue({ code: "passkeyCreateFailed" });
            expect(await client.signUp("newperson", undefined, true)).toEqual({
                kind: "cancelled",
            });
            expect(android).toHaveBeenCalledOnce();
            expect(register).not.toHaveBeenCalled();
        });

        /** Invariant 9: a sign-up given up before the account is asked for makes no account. */
        test("given up after its passkey, it makes no account", async () => {
            const closed = new AbortController();
            passkey.mockImplementation(async () => {
                set({ kind: "registering" });
                closed.abort();
            });
            expect(await client.signUp("newperson", undefined, true, closed.signal)).toEqual({
                kind: "cancelled",
            });
            expect(register).not.toHaveBeenCalled();
        });

        /** Invariant 10: a referral code the backend turned down is never sent again, so the next
         * try goes ahead without it. */
        test("a refused referral code isn't sent again", async () => {
            set({ kind: "registering" });
            const clear = vi.spyOn(client, "clearReferralCode");
            client.setReferralCode("r1");
            // as registerUser does, the refused code is cleared once it's turned down
            register.mockImplementationOnce(async () => {
                client.clearReferralCode();
                return { kind: "referral_code_invalid" };
            });
            const refused = await client.signUp("newperson", undefined, true);
            expect(refused.kind === "referral_refused" && refused.reason.key).toBe(
                "register.referralCodeInvalid",
            );
            // the form still has the referrer, and sets it again
            client.setReferralCode("r1");
            clear.mockClear();
            expect(await client.signUp("newperson", undefined, true)).toEqual({ kind: "success" });
            expect(clear.mock.invocationCallOrder[0]).toBeLessThan(
                register.mock.invocationCallOrder[1],
            );
            expect(await client.getReferringUser()).toBeUndefined();
        });

        /** Invariant (#10832): an invite link's `ref`, handed over before the URL has it (a native
         * app opened by the link while signed out), is the referrer the sign-up credits, exactly. */
        test("a referral code handed over from an invite link is the referrer", async () => {
            const referrer = "rrkah-fqaaa-aaaaa-aaaaq-cai";
            vi.stubGlobal("gtag", vi.fn());
            const lookUp = vi.spyOn(client, "getUser").mockResolvedValue(undefined);
            try {
                expect(client.captureReferralCode(referrer)).toBe(true);
                await client.getReferringUser();
                expect(lookUp).toHaveBeenCalledWith(referrer);
                // not a user id: never kept
                expect(client.captureReferralCode("someone")).toBe(false);
            } finally {
                client.clearReferralCode();
            }
        });

        // #10580: the passkey made, its identity loaded, but no OpenChat identity made for it (the
        // replica stalled or refused): the sign-up ends signed in or says why, and never signs out
        describe("when the passkey's OpenChat identity can't be made", () => {
            let createIdentity: Mock<(req: unknown) => Promise<unknown>>;
            let authIdentity: Mock<() => Promise<unknown>>;
            let logout: ReturnType<typeof vi.fn>;

            beforeEach(() => {
                // the real passkey sign-up, with the browser's prompt and the worker faked
                passkey.mockImplementation((...args: [boolean, string?]) =>
                    OpenChat.prototype.signUpWithWebAuthn.apply(client, args),
                );
                browserPasskey.create = async () => ({
                    getPublicKey: () => ({ toDer: () => new ArrayBuffer(8) }),
                    rawId: new ArrayBuffer(4),
                });
                let stored: unknown = undefined;
                vi.spyOn(IdentityStorage.prototype, "set").mockImplementation(
                    async (key, delegation) => {
                        stored = { key, delegation };
                    },
                );
                vi.spyOn(IdentityStorage.prototype, "getKeyAndChain").mockImplementation(
                    async () => stored as never,
                );
                createIdentity = vi
                    .fn<(req: unknown) => Promise<unknown>>()
                    .mockRejectedValueOnce(new Error("replica stalled"))
                    .mockResolvedValue({
                        kind: "success",
                        ocIdentityPrincipal: "oc-principal",
                        ocIdentityExpiry: Date.now() + 86_400_000,
                    });
                authIdentity = vi
                    .fn<() => Promise<unknown>>()
                    .mockResolvedValue({ kind: "oc_identity_not_found" });
                vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: {
                    kind: string;
                }) => {
                    switch (req.kind) {
                        case "setAuthIdentity":
                            return authIdentity();
                        case "createOpenChatIdentity":
                            return createIdentity(req);
                        default:
                            return new Promise(() => {});
                    }
                }) as never);
                vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation(((req: {
                    kind: string;
                }) =>
                    req.kind === "getCurrentUser"
                        ? Stream.fromAsync(async (resolve) =>
                              resolve({ kind: "unknown_user" } as never, true),
                          )
                        : new Stream(() => {})) as never);
                logout = vi.fn(async () => {});
                vi.spyOn(client, "logout").mockImplementation(logout as never);
            });

            afterEach(() => (browserPasskey.create = undefined));

            test("it fails without signing out, and the next try finishes with the same passkey", async () => {
                set({ kind: "anon" });
                const failed = await client.signUp("newperson", undefined, true);
                expect(failed.kind === "failed" && failed.reason.key).toBe("unexpectedError");
                expect(logout).not.toHaveBeenCalled();
                expect(register).not.toHaveBeenCalled();
                // still signed in without an account, so the sign-up form stays up
                expect(identityStateStore.value.kind).toBe("registering");

                expect(await client.signUp("newperson", undefined, true)).toEqual({
                    kind: "success",
                });
                expect(passkey).toHaveBeenCalledOnce();
                expect(createIdentity).toHaveBeenCalledTimes(2);
                expect(register).toHaveBeenCalledOnce();
                expect(logout).not.toHaveBeenCalled();
            });

            // a step earlier: setAuthIdentity (which checks for the OpenChat identity) fails, so the
            // load throws with no OpenChat identity. The next try loads it again rather than
            // registering on the worker's anonymous agent (#9635)
            test("a load that threw before the OpenChat identity is made again on the next try", async () => {
                vi.spyOn(client, "logError").mockImplementation(() => {});
                authIdentity.mockRejectedValueOnce(new Error("replica stalled"));
                createIdentity.mockReset().mockResolvedValue({
                    kind: "success",
                    ocIdentityPrincipal: "oc-principal",
                    ocIdentityExpiry: Date.now() + 86_400_000,
                });
                set({ kind: "anon" });
                const failed = await client.signUp("newperson", undefined, true);
                expect(failed.kind === "failed" && failed.reason.key).toBe("unexpectedError");
                expect(register).not.toHaveBeenCalled();

                expect(await client.signUp("newperson", undefined, true)).toEqual({
                    kind: "success",
                });
                expect(passkey).toHaveBeenCalledOnce();
                expect(authIdentity).toHaveBeenCalledTimes(2);
                expect(createIdentity).toHaveBeenCalledOnce();
                expect(register).toHaveBeenCalledOnce();
                expect(logout).not.toHaveBeenCalled();
            });

            // the load made again throws the same way: the try after still loads it again
            test("a load that throws again is made again on the try after", async () => {
                vi.spyOn(client, "logError").mockImplementation(() => {});
                authIdentity
                    .mockRejectedValueOnce(new Error("replica stalled"))
                    .mockRejectedValueOnce(new Error("replica stalled"));
                createIdentity.mockReset().mockResolvedValue({
                    kind: "success",
                    ocIdentityPrincipal: "oc-principal",
                    ocIdentityExpiry: Date.now() + 86_400_000,
                });
                set({ kind: "anon" });
                expect((await client.signUp("newperson", undefined, true)).kind).toBe("failed");
                expect((await client.signUp("newperson", undefined, true)).kind).toBe("failed");
                expect(register).not.toHaveBeenCalled();

                expect(await client.signUp("newperson", undefined, true)).toEqual({
                    kind: "success",
                });
                expect(passkey).toHaveBeenCalledOnce();
                expect(authIdentity).toHaveBeenCalledTimes(3);
                expect(register).toHaveBeenCalledOnce();
                expect(logout).not.toHaveBeenCalled();
            });
        });

        describe("with a photo", () => {
            const avatar = { data: new Uint8Array([1, 2, 3]), url: "data:image/png;base64,AQID" };
            let upload: ReturnType<typeof vi.fn>;

            beforeEach(() => {
                upload = vi.fn(async () => 42n);
                vi.spyOn(client, "setUserAvatar").mockImplementation(upload as never);
                vi.spyOn(console, "warn").mockImplementation(() => {});
            });

            test("uploads it once the account is made", async () => {
                expect(
                    await client.signUp("newperson", undefined, true, undefined, avatar),
                ).toEqual({ kind: "success" });
                expect(upload).toHaveBeenCalledWith(avatar.data, avatar.url);
                expect(handedOver.mock.invocationCallOrder[0]).toBeLessThan(
                    upload.mock.invocationCallOrder[0],
                );
            });

            test("an upload that fails still leaves the sign-up a success", async () => {
                upload.mockResolvedValueOnce(undefined);
                expect(
                    await client.signUp("newperson", undefined, true, undefined, avatar),
                ).toEqual({ kind: "success" });
                upload.mockRejectedValueOnce(new Error("worker gone"));
                set({ kind: "registering" });
                expect(
                    await client.signUp("newperson", undefined, true, undefined, avatar),
                ).toEqual({ kind: "success" });
                await vi.waitFor(() => expect(console.warn).toHaveBeenCalledTimes(2));
            });

            test("isn't uploaded when the account isn't made", async () => {
                set({ kind: "registering" });
                register.mockResolvedValueOnce({ kind: "username_taken" });
                const outcome = await client.signUp("taken1", undefined, true, undefined, avatar);
                expect(outcome.kind).toBe("failed");
                expect(upload).not.toHaveBeenCalled();
            });
        });

        test("a refused account says why in the app's words", async () => {
            set({ kind: "registering" });
            register.mockResolvedValueOnce({ kind: "username_taken" });
            const outcome = await client.signUp("taken1", undefined, true);
            expect(outcome.kind === "failed" && outcome.reason.key).toBe("register.usernameTaken");
            expect(handedOver).not.toHaveBeenCalled();
        });
    });
});
