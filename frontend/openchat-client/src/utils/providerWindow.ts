import { requestSessionDelegation } from "@icp-sdk/auth/client";
import type { DerEncodedPublicKey, Signature } from "@icp-sdk/core/agent";
import { Delegation, DelegationChain, ECDSAKeyIdentity } from "@icp-sdk/core/identity";
import type { Principal } from "@icp-sdk/core/principal";
import { Signer } from "@icp-sdk/signer";
import { PostMessageTransport } from "@icp-sdk/signer/web";
import type { IdentityKeyAndChain, IdentitySession } from "@shared";

// Signing in with a provider that shows its own window: Internet Identity, and NFID. Each opens
// the window in the same task as the click that asked for it (the browser blocks it otherwise), so
// nothing here awaits before its window is open, and neither may its callers.

/**
 * Where Internet Identity shows its sign-in: the `/authorize` page of the configured URL, keeping
 * that URL's own query (prod's has a feature flag in it).
 */
export function internetIdentityAuthorizeUrl(internetIdentityUrl: string): string {
    const url = new URL(internetIdentityUrl);
    url.pathname = "/authorize";
    url.hash = "";
    return url.toString();
}

/**
 * How a sign-in through a provider's window went: `closed` if the window gave up (closed, blocked,
 * or the provider refused), `failed` if it signed in but the identity's delegation couldn't be had.
 */
export type ProviderWindowSignIn =
    | { kind: "signed_in"; identity: IdentityKeyAndChain }
    | { kind: "closed"; error: unknown }
    | { kind: "failed"; error: unknown };

// How long Internet Identity's window may go without answering the channel's heartbeat before the
// sign-in gives up on it. The library's default is 10 seconds, which a window that is merely held
// up outlasts: the local Internet Identity asks for its identity in a prompt, which stops its
// window until it is answered, and a browser may pause a tab that is in the background. A window
// that has been closed is still noticed straight away.
const WINDOW_SILENCE_MS = 5 * 60 * 1000;

// One sign-in window at a time: starting another gives up the one before it, whose window closes
// and whose promise rejects. Left alone, an attempt the person had moved on from could still
// complete later, and two NFID attempts would share one window and each other's answers.
let giveUpCurrent: (() => void) | undefined;

function startAttempt(giveUp: () => void): () => void {
    giveUpCurrent?.();
    giveUpCurrent = giveUp;
    return () => {
        if (giveUpCurrent === giveUp) giveUpCurrent = undefined;
    };
}

export type InternetIdentitySignIn = {
    // the `/authorize` page (internetIdentityAuthorizeUrl)
    authorizeUrl: string;
    derivationOrigin: string | undefined;
    // how long the session may last, and how long it may go unused, in nanoseconds
    maxTimeToLive: bigint;
};

/**
 * Signs in with Internet Identity in its window, for a session (IdentitySession): a new key, and
 * Internet Identity's delegation to it. Rejects if the window is closed, can't be opened, or
 * Internet Identity refuses.
 */
export async function signInForInternetIdentitySession({
    authorizeUrl,
    derivationOrigin,
    maxTimeToLive,
}: InternetIdentitySignIn): Promise<IdentitySession> {
    const signer = new Signer({
        transport: new PostMessageTransport({
            url: authorizeUrl,
            // the browser's own popup blocker decides, as it did for the window this replaces
            detectNonClickEstablishment: false,
            disconnectTimeout: WINDOW_SILENCE_MS,
        }),
        derivationOrigin,
    });
    // closing the channel closes the window and rejects the request below
    const ended = startAttempt(() => void signer.closeChannel().catch(() => undefined));
    const key = ECDSAKeyIdentity.generate();
    // seen below, unless the window fails first
    key.catch(() => undefined);
    try {
        // Sent before the key is made: the window opens on this call
        const delegation = await requestSessionDelegation(
            signer,
            key.then((key) => ({
                sessionPublicKey: key.getPublicKey().toDer(),
                maxTimeToLive,
                // a session isn't to end sooner for not being used: an account's delegations are
                // only asked for when something needs signing as the sign-in's own principal
                maxTimeToIdle: maxTimeToLive,
            })),
        );
        return { key: await key, delegation };
    } finally {
        ended();
        void signer.closeChannel().catch(() => undefined);
    }
}

// The protocol Internet Identity began with, which NFID still speaks and @icp-sdk/auth dropped in
// version 6: the window says `authorize-ready`, is sent the key to delegate to, and answers with
// the delegation or a failure.
// https://github.com/dfinity/internet-identity/blob/main/docs/ii-spec.mdx#client-authentication-protocol

type AuthorizeReady = { kind: "authorize-ready" };

type AuthorizeRequest = {
    kind: "authorize-client";
    sessionPublicKey: Uint8Array;
    maxTimeToLive: bigint;
    derivationOrigin?: string;
};

type AuthorizeSuccess = {
    kind: "authorize-client-success";
    delegations: {
        delegation: { pubkey: Uint8Array; expiration: bigint; targets?: Principal[] };
        signature: Uint8Array;
    }[];
    userPublicKey: Uint8Array;
};

type AuthorizeFailure = { kind: "authorize-client-failure"; text: string };

type AuthorizeMessage = AuthorizeReady | AuthorizeSuccess | AuthorizeFailure;

const WINDOW_CLOSED_CHECK_MS = 500;

export type AuthorizeWindowSignIn = {
    identityProviderUrl: string;
    derivationOrigin: string | undefined;
    maxTimeToLive: bigint;
};

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
    return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

/**
 * Signs in with a provider that speaks the first Internet Identity protocol (NFID), in its window:
 * a new key and the provider's delegation to it, which lasts `maxTimeToLive`. Rejects if the
 * window is closed, can't be opened, or the provider refuses.
 */
export function signInWithAuthorizeWindow({
    identityProviderUrl,
    derivationOrigin,
    maxTimeToLive,
}: AuthorizeWindowSignIn): Promise<IdentityKeyAndChain> {
    const url = new URL(identityProviderUrl);
    url.hash = "#authorize";
    // before this one's window opens: the windows share a name, so closing the last attempt's
    // afterwards would close this one's
    let giveUp: () => void = () => {};
    const ended = startAttempt(() => giveUp());
    const providerWindow = window.open(url.toString(), "idpWindow");
    const key = ECDSAKeyIdentity.generate();
    // seen when the window asks for it, unless the window fails first
    key.catch(() => undefined);

    return new Promise((resolve, reject) => {
        if (providerWindow === null) {
            ended();
            reject(new Error("The sign-in window could not be opened"));
            return;
        }

        let closedCheck: ReturnType<typeof setTimeout> | undefined;
        let done = false;
        const finish = (settle: () => void): void => {
            if (done) return;
            done = true;
            ended();
            window.removeEventListener("message", onMessage);
            clearTimeout(closedCheck);
            providerWindow.close();
            settle();
        };

        const onMessage = async (event: MessageEvent): Promise<void> => {
            if (event.origin !== url.origin) return;
            const message = event.data as AuthorizeMessage;
            try {
                switch (message?.kind) {
                    case "authorize-ready": {
                        const request: AuthorizeRequest = {
                            kind: "authorize-client",
                            sessionPublicKey: new Uint8Array((await key).getPublicKey().toDer()),
                            maxTimeToLive,
                            derivationOrigin,
                        };
                        providerWindow.postMessage(request, url.origin);
                        break;
                    }
                    case "authorize-client-success": {
                        const sessionKey = await key;
                        const delegation = DelegationChain.fromDelegations(
                            message.delegations.map(({ delegation, signature }) => ({
                                delegation: new Delegation(
                                    delegation.pubkey,
                                    delegation.expiration,
                                    delegation.targets,
                                ),
                                signature: signature as Signature,
                            })),
                            message.userPublicKey as DerEncodedPublicKey,
                        );
                        const delegatedTo = delegation.delegations.at(-1)?.delegation.pubkey;
                        if (
                            delegatedTo === undefined ||
                            !bytesEqual(delegatedTo, sessionKey.getPublicKey().toDer())
                        ) {
                            throw new Error("The delegation isn't for the key it was asked for");
                        }
                        finish(() => resolve({ key: sessionKey, delegation }));
                        break;
                    }
                    case "authorize-client-failure":
                        finish(() => reject(new Error(message.text)));
                        break;
                }
            } catch (err) {
                finish(() => reject(err));
            }
        };
        window.addEventListener("message", onMessage);
        giveUp = () => finish(() => reject(new Error("Another sign-in was started")));

        const checkClosed = (): void => {
            if (providerWindow.closed) {
                finish(() => reject(new Error("The sign-in window was closed")));
            } else {
                closedCheck = setTimeout(checkClosed, WINDOW_CLOSED_CHECK_MS);
            }
        };
        checkClosed();
    });
}
