import { DelegationChain, ECDSAKeyIdentity } from "@icp-sdk/core/identity";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// Internet Identity's window, as the signer library opens and talks to it: each test says how the
// request for a session ends
const signerLibrary = vi.hoisted(() => ({
    transports: [] as {
        url: string;
        detectNonClickEstablishment?: boolean;
        disconnectTimeout?: number;
    }[],
    signers: [] as { derivationOrigin?: string; closeChannel: () => Promise<void> }[],
    request: (_signer: unknown, _params: Promise<unknown>): Promise<unknown> =>
        new Promise(() => {}),
}));
vi.mock("@icp-sdk/signer/web", () => ({
    PostMessageTransport: class {
        constructor(options: {
            url: string;
            detectNonClickEstablishment?: boolean;
            disconnectTimeout?: number;
        }) {
            signerLibrary.transports.push(options);
        }
    },
}));
vi.mock("@icp-sdk/signer", () => ({
    Signer: class {
        derivationOrigin?: string;
        closeChannel = vi.fn(() => Promise.resolve());
        constructor(options: { derivationOrigin?: string }) {
            this.derivationOrigin = options.derivationOrigin;
            signerLibrary.signers.push(this);
        }
    },
}));
vi.mock("@icp-sdk/auth/client", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    requestSessionDelegation: (signer: unknown, params: Promise<unknown>) =>
        signerLibrary.request(signer, params),
}));

import {
    internetIdentityAuthorizeUrl,
    signInForInternetIdentitySession,
    signInWithAuthorizeWindow,
} from "./providerWindow";

describe("Internet Identity's sign-in page", () => {
    test("is /authorize on the configured URL", () => {
        expect(internetIdentityAuthorizeUrl("https://id.ai")).toBe("https://id.ai/authorize");
        expect(internetIdentityAuthorizeUrl("https://identity.internetcomputer.org/")).toBe(
            "https://identity.internetcomputer.org/authorize",
        );
    });

    test("keeps the configured URL's query, as prod's has a feature flag in it", () => {
        expect(
            internetIdentityAuthorizeUrl("https://id.ai/?feature_flag_guided_upgrade=true"),
        ).toBe("https://id.ai/authorize?feature_flag_guided_upgrade=true");
    });

    test("is on the canister's own host for a local build", () => {
        expect(
            internetIdentityAuthorizeUrl("http://qhbym-qaaaa-aaaaa-aaafq-cai.localhost:8080"),
        ).toBe("http://qhbym-qaaaa-aaaaa-aaafq-cai.localhost:8080/authorize");
    });

    test("drops the hash the first protocol used", () => {
        expect(internetIdentityAuthorizeUrl("https://id.ai/#authorize")).toBe(
            "https://id.ai/authorize",
        );
    });
});

describe("signing in with Internet Identity for a session", () => {
    const DAY_NANOS = 86_400_000_000_000n;
    type Params = { sessionPublicKey: Uint8Array; maxTimeToLive: bigint; maxTimeToIdle: bigint };

    function signIn() {
        return signInForInternetIdentitySession({
            authorizeUrl: "https://id.ai/authorize",
            derivationOrigin: "https://oc.app",
            maxTimeToLive: 30n * DAY_NANOS,
        });
    }

    async function delegationTo(publicKey: Uint8Array): Promise<DelegationChain> {
        const internetIdentity = await ECDSAKeyIdentity.generate();
        return DelegationChain.create(
            internetIdentity,
            { toDer: () => publicKey as never },
            new Date(Date.now() + 60_000),
        );
    }

    beforeEach(() => {
        signerLibrary.transports.length = 0;
        signerLibrary.signers.length = 0;
        signerLibrary.request = () => new Promise(() => {});
    });

    // A browser blocks a window that isn't opened in the task of the click that asked for it,
    // and the signer opens it when the request is sent
    test("asks for the session on the call itself, before anything is awaited", () => {
        const request = vi.fn(() => new Promise(() => {}));
        signerLibrary.request = request;

        void signIn().catch(() => undefined);

        expect(request).toHaveBeenCalledOnce();
        expect(signerLibrary.transports).toEqual([
            {
                url: "https://id.ai/authorize",
                detectNonClickEstablishment: false,
                // a window that is held up isn't taken for gone
                disconnectTimeout: 5 * 60 * 1000,
            },
        ]);
        expect(signerLibrary.signers[0].derivationOrigin).toBe("https://oc.app");
    });

    test("asks for a session to a new key, to last as long whether used or not", async () => {
        let asked: Params | undefined;
        signerLibrary.request = async (_signer, params) => {
            asked = (await params) as Params;
            return delegationTo(asked.sessionPublicKey);
        };

        const session = await signIn();

        expect(asked?.maxTimeToLive).toBe(30n * DAY_NANOS);
        expect(asked?.maxTimeToIdle).toBe(30n * DAY_NANOS);
        expect(new Uint8Array(session.key.getPublicKey().toDer())).toEqual(
            new Uint8Array(asked!.sessionPublicKey),
        );
        expect(new Uint8Array(session.delegation.delegations[0].delegation.pubkey)).toEqual(
            new Uint8Array(asked!.sessionPublicKey),
        );
        expect(signerLibrary.signers[0].closeChannel).toHaveBeenCalled();
    });

    test("a window that's closed or refused rejects, and its channel is closed", async () => {
        signerLibrary.request = () =>
            Promise.reject(new Error("Channel was closed before a response was received"));

        await expect(signIn()).rejects.toThrow("Channel was closed");
        expect(signerLibrary.signers[0].closeChannel).toHaveBeenCalled();
    });

    test("starting another closes the window of the one before it", () => {
        void signIn().catch(() => undefined);
        expect(signerLibrary.signers[0].closeChannel).not.toHaveBeenCalled();

        void signIn().catch(() => undefined);

        expect(signerLibrary.signers[0].closeChannel).toHaveBeenCalledOnce();
        expect(signerLibrary.signers[1].closeChannel).not.toHaveBeenCalled();
    });
});

// NFID's window, speaking Internet Identity's first protocol
describe("signing in with a window that speaks the first protocol", () => {
    const PROVIDER = "https://nfid.one";
    const DAY_NANOS = 86_400_000_000_000n;

    type Posted = { message: Record<string, unknown>; origin: string };
    let posted: Posted[];
    let provider: {
        closed: boolean;
        close: () => void;
        postMessage: (m: never, o: string) => void;
    };
    let open: ReturnType<typeof vi.fn>;

    function say(data: unknown, origin: string = PROVIDER): void {
        window.dispatchEvent(new MessageEvent("message", { data, origin }));
    }

    // the request the window is sent, once it has said it is ready
    async function request(): Promise<Record<string, unknown>> {
        await vi.waitFor(() => expect(posted).toHaveLength(1));
        return posted[0].message;
    }

    // what the provider answers a request with: a delegation to `publicKey` from a principal's key
    async function success(publicKey: Uint8Array, expiresInMs: number = 60_000) {
        const user = await ECDSAKeyIdentity.generate();
        const chain = await DelegationChain.create(
            user,
            { toDer: () => publicKey as never },
            new Date(Date.now() + expiresInMs),
        );
        return {
            user,
            message: {
                kind: "authorize-client-success",
                delegations: chain.delegations.map(({ delegation, signature }) => ({
                    delegation: { pubkey: delegation.pubkey, expiration: delegation.expiration },
                    signature,
                })),
                userPublicKey: chain.publicKey,
            },
        };
    }

    function signIn() {
        return signInWithAuthorizeWindow({
            identityProviderUrl: `${PROVIDER}/authenticate/?applicationName=OpenChat`,
            derivationOrigin: "https://oc.app",
            maxTimeToLive: 30n * DAY_NANOS,
        });
    }

    function providerWindow(): typeof provider {
        const opened: typeof provider = {
            closed: false,
            close: () => (opened.closed = true),
            postMessage: (message, origin) => posted.push({ message, origin }),
        };
        return opened;
    }

    beforeEach(() => {
        posted = [];
        provider = providerWindow();
        open = vi.fn(() => provider);
        vi.stubGlobal("open", open);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    test("opens the provider's #authorize page at once", async () => {
        const signingIn = signIn();

        expect(open).toHaveBeenCalledOnce();
        expect(open.mock.calls[0][0]).toBe(
            `${PROVIDER}/authenticate/?applicationName=OpenChat#authorize`,
        );
        say({ kind: "authorize-client-failure", text: "done" });
        await expect(signingIn).rejects.toThrow("done");
    });

    test("sends a new key once the window is ready, and takes the delegation to it", async () => {
        const signingIn = signIn();
        say({ kind: "authorize-ready" });
        const sent = await request();

        expect(posted[0].origin).toBe(PROVIDER);
        expect(sent.kind).toBe("authorize-client");
        expect(sent.maxTimeToLive).toBe(30n * DAY_NANOS);
        expect(sent.derivationOrigin).toBe("https://oc.app");

        const answer = await success(sent.sessionPublicKey as Uint8Array);
        say(answer.message);
        const identity = await signingIn;

        expect(new Uint8Array(identity.key.getPublicKey().toDer())).toEqual(sent.sessionPublicKey);
        expect(new Uint8Array(identity.delegation.publicKey)).toEqual(
            new Uint8Array(answer.user.getPublicKey().toDer()),
        );
        expect(identity.session).toBeUndefined();
        expect(provider.closed).toBe(true);
    });

    test("a refusal from the provider rejects, and closes the window", async () => {
        const signingIn = signIn();
        say({ kind: "authorize-client-failure", text: "No thanks" });

        await expect(signingIn).rejects.toThrow("No thanks");
        expect(provider.closed).toBe(true);
    });

    test("a window the person closes rejects", async () => {
        vi.useFakeTimers();
        const signingIn = signIn();
        const rejected = expect(signingIn).rejects.toThrow("closed");
        provider.closed = true;
        await vi.advanceTimersByTimeAsync(500);

        await rejected;
    });

    test("a window that can't be opened rejects", async () => {
        open.mockReturnValue(null);

        await expect(signIn()).rejects.toThrow("could not be opened");
    });

    test("messages from anywhere but the provider are ignored", async () => {
        const signingIn = signIn();
        say({ kind: "authorize-ready" }, "https://evil.example");
        say({ kind: "authorize-client-failure", text: "spoofed" }, "https://evil.example");
        await new Promise((r) => setTimeout(r, 0));
        expect(posted).toHaveLength(0);

        // the provider itself still gets through
        say({ kind: "authorize-client-failure", text: "real" });
        await expect(signingIn).rejects.toThrow("real");
    });

    test("a delegation to some other key is refused", async () => {
        const signingIn = signIn();
        say({ kind: "authorize-ready" });
        await request();
        const otherKey = await ECDSAKeyIdentity.generate();
        const answer = await success(new Uint8Array(otherKey.getPublicKey().toDer()));
        say(answer.message);

        await expect(signingIn).rejects.toThrow("isn't for the key");
        expect(provider.closed).toBe(true);
    });

    test("stops listening once it has ended", async () => {
        const signingIn = signIn();
        say({ kind: "authorize-client-failure", text: "first" });
        await expect(signingIn).rejects.toThrow("first");

        say({ kind: "authorize-ready" });
        await new Promise((r) => setTimeout(r, 0));
        expect(posted).toHaveLength(0);
    });

    // The windows share a name, so a second attempt reuses the first's: left running, the first
    // would see the second's answer, find it isn't for its key, and close the window on both.
    test("starting another gives up the one before it", async () => {
        const first = signIn();
        const firstGivenUp = expect(first).rejects.toThrow("Another sign-in was started");
        const firstWindow = provider;
        const secondWindow = providerWindow();
        open.mockReturnValue(secondWindow);

        const second = signIn();
        await firstGivenUp;
        expect(firstWindow.closed).toBe(true);
        expect(secondWindow.closed).toBe(false);

        // the second goes on to sign in, and only it asked for a delegation
        say({ kind: "authorize-ready" });
        const sent = await request();
        say((await success(sent.sessionPublicKey as Uint8Array)).message);
        const identity = await second;
        expect(new Uint8Array(identity.key.getPublicKey().toDer())).toEqual(sent.sessionPublicKey);
    });
});
