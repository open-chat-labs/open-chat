// The recovery email, in every tree: an address becomes a way to sign in once its owner has followed
// the link emailed to it and the account's own sign-in has confirmed it (identityLinking). A session
// signed in with a passkey confirms with that sign-in as it's kept, so following the link is all
// that's asked; any other signs in again. One typed when signing up is asked to be confirmed
// straight after, without holding the sign-up up; until then it's remembered on this device only,
// to offer again.

import {
    AuthProvider,
    configKeys,
    selectedAuthProviderStore,
    type OpenChat,
    type ResourceKey,
} from "@client";
import { i18nKey } from "@src/i18n/i18n";
import EmailValidator from "email-validator";
import {
    IdentityLinking,
    sessionProvider,
    type LinkingIdentity,
    type LinkStage,
} from "./identityLinking.svelte";

/** Where the address is remembered: localStorage, which may be missing or throw. */
export type RecoveryEmailStorage = () => Pick<Storage, "getItem" | "setItem" | "removeItem">;

const deviceStorage: RecoveryEmailStorage = () => localStorage;

function key(userId: string): string {
    return `${configKeys.recoveryEmailToConfirm}_${userId}`;
}

/** The address this user typed when signing up on this device and hasn't confirmed yet. */
export function recoveryEmailToConfirm(
    userId: string,
    storage: RecoveryEmailStorage = deviceStorage,
): string | undefined {
    try {
        return storage().getItem(key(userId)) ?? undefined;
    } catch {
        return undefined;
    }
}

function remember(userId: string, email: string, storage: RecoveryEmailStorage): void {
    try {
        storage().setItem(key(userId), email);
    } catch (err) {
        console.warn("Unable to remember the recovery email to confirm", err);
    }
}

/**
 * Another address, given in place of one that couldn't be added: remembered as one typed when
 * signing up is, so it's offered again if it's left unconfirmed.
 */
export function rememberRecoveryEmail(
    userId: string,
    email: string,
    storage: RecoveryEmailStorage = deviceStorage,
): void {
    remember(userId, email.trim(), storage);
}

/** Whether what's typed can be sent a link: something that looks like an address. */
export function recoveryEmailSendable(email: string): boolean {
    return EmailValidator.validate(email.trim());
}

/** The address is confirmed (or no longer wanted): this device forgets it. */
export function forgetRecoveryEmail(
    userId: string,
    storage: RecoveryEmailStorage = deviceStorage,
): void {
    try {
        storage().removeItem(key(userId));
    } catch {
        // nothing to forget
    }
    if (recoveryEmailPrompt.email !== undefined) recoveryEmailPrompt.email = undefined;
}

/**
 * The address to ask the person who has just signed up to confirm, for the tree's shell to open its
 * dialog with: set once the account is made, cleared when the dialog is closed. It doesn't outlive
 * the page, so the dialog is offered once; after that the trees' notices offer it.
 */
export const recoveryEmailPrompt = new (class {
    email = $state<string>();
})();

/** An account was made with this recovery email typed: remembered, and asked to be confirmed. */
export function signedUpWithRecoveryEmail(
    userId: string,
    email: string,
    storage: RecoveryEmailStorage = deviceStorage,
): void {
    remember(userId, email, storage);
    recoveryEmailPrompt.email = email;
}

/** Whether an account could be locked out by losing one thing: it has a single way to sign in. */
export function hasOneSignInMethod(linked: readonly unknown[] | undefined): boolean {
    return linked?.length === 1;
}

export type RecoveryEmailStage =
    | { kind: "idle" }
    | { kind: "sending" }
    // the link is sent: `code` is what its page shows, to tell it's this request's
    | { kind: "sent"; code: string }
    // the link was followed, and this session's passkey sign-in is confirming it
    | { kind: "linking" }
    // the link was followed: the account's own sign-in has to be made again to confirm it, with
    // this session's passkey if it signed in with one (`passkey`), else some other way
    | { kind: "confirm"; passkey: boolean }
    // linked: `initiator` is the address's sign-in, to find it among the account's by
    | { kind: "linked"; initiator: LinkingIdentity }
    // the address already signs in to an account, so it can't be added: `error` says so
    | { kind: "taken" };

type RecoveryEmailClient = Pick<
    OpenChat,
    | "requestEmailLinkToLink"
    | "reSignInWithCurrentWebAuthnIdentity"
    | "sessionPasskeySignIn"
    | "AuthPrincipal"
    | "getAuthenticationPrincipals"
    | "linkIdentities"
>;

/**
 * Adding an email as a way to sign in: `send` emails the link and waits for it to be followed,
 * then links it with this session's passkey sign-in. A session without one has the view sign in
 * again to confirm (`confirm`, or `confirmWithPasskey`), which links it. Nothing is linked unless
 * the link was followed and the account's own sign-in confirmed.
 */
export class RecoveryEmailLinking {
    #client: RecoveryEmailClient;
    #flow: IdentityLinking;
    #onLinked: () => void;
    #onTaken: () => void;
    #request: AbortController | undefined;

    stage = $state<RecoveryEmailStage>({ kind: "idle" });
    // why the last step didn't go through
    error = $state<ResourceKey>();
    confirming = $state(false);

    constructor(
        client: RecoveryEmailClient,
        onLinked: () => void = () => {},
        onTaken: () => void = () => {},
    ) {
        this.#client = client;
        this.#flow = new IdentityLinking(client);
        this.#onLinked = onLinked;
        this.#onTaken = onTaken;
    }

    /** Emails the link and waits for it to be followed; a request before it is given up. */
    async send(email: string): Promise<void> {
        this.cancel();
        const request = new AbortController();
        this.#request = request;
        this.stage = { kind: "sending" };
        let resp: Awaited<ReturnType<RecoveryEmailClient["requestEmailLinkToLink"]>>;
        try {
            resp = await this.#client.requestEmailLinkToLink(email.trim(), request.signal, () => {
                if (!request.signal.aborted) this.error = i18nKey("identity.failure.pollingError");
            });
        } catch (err) {
            console.warn("Unable to email the link to confirm a recovery email", err);
            resp = { kind: "failed", reason: i18nKey("loginDialog.failedToSendEmail") };
        }
        if (request.signal.aborted) return;
        if (resp.kind !== "sent") {
            this.stage = { kind: "idle" };
            if (resp.kind === "failed") this.error = resp.reason;
            return;
        }
        this.stage = { kind: "sent", code: resp.code };
        const followed = await resp.followed;
        if (followed === undefined || request.signal.aborted) return;
        this.error = undefined;
        await this.#flow.signedIn({ ...followed, provider: AuthProvider.EMAIL });
        const own = await this.#sessionPasskey();
        if (request.signal.aborted) return;
        if (own !== undefined) {
            this.stage = { kind: "linking" };
            if (await this.#link(own)) return;
            // refused in a way that needs a new link, or can't be linked at all
            if ((this.stage as RecoveryEmailStage).kind !== "linking") return;
        }
        this.stage = { kind: "confirm", passkey: own !== undefined };
    }

    async #sessionPasskey(): Promise<LinkingIdentity | undefined> {
        try {
            const own = await this.#client.sessionPasskeySignIn();
            return own && { ...own, provider: AuthProvider.PASSKEY };
        } catch (err) {
            console.warn("Unable to read this session's passkey sign-in", err);
            return undefined;
        }
    }

    /**
     * The way this session signed in, to sign in again with to confirm the address. Undefined when
     * the account's sign-ins can't be looked up (`error` says so): asking for another way than the
     * session's would only be refused.
     */
    async confirmingProvider(): Promise<AuthProvider | undefined> {
        this.error = undefined;
        try {
            const linked = await this.#client.getAuthenticationPrincipals();
            return sessionProvider(linked, selectedAuthProviderStore.value);
        } catch (err) {
            console.warn("Unable to look up how this session signed in", err);
            this.error = i18nKey("identity.failure.loginApprover");
            return undefined;
        }
    }

    /** The account's own sign-in, confirming the address: links it if it is this session's. */
    async confirm(approver: LinkingIdentity): Promise<boolean> {
        if (this.stage.kind !== "confirm") return false;
        return this.#link(approver);
    }

    async #link(approver: LinkingIdentity): Promise<boolean> {
        if (this.confirming) return false;
        this.confirming = true;
        this.error = undefined;
        try {
            await this.#flow.signedIn(approver);
            if (this.#flow.stage.kind !== "ready_to_link") {
                this.error = this.#flow.error;
                return false;
            }
            const outcome = await this.#flow.link();
            if (outcome.kind === "linked") {
                this.stage = { kind: "linked", initiator: outcome.initiator };
                this.#onLinked();
                return true;
            }
            if (outcome.reason.key === "identity.failure.alreadyLinked") {
                // asking again would get the same answer: this address is done with
                this.error = i18nKey("identity.recoveryEmail.taken");
                this.stage = { kind: "taken" };
                this.#onTaken();
                return false;
            }
            this.error = outcome.reason;
            // refused in a way that needs a new link (the linking flow started over)
            if ((this.#flow.stage as LinkStage).kind === "initiator") this.stage = { kind: "idle" };
            return false;
        } finally {
            this.confirming = false;
        }
    }

    /** Confirms with the passkey this session signed in with. A dismissed prompt can be tried again. */
    async confirmWithPasskey(): Promise<boolean> {
        if (this.stage.kind !== "confirm" || this.confirming) return false;
        let approver: LinkingIdentity;
        try {
            const [key, delegation, webAuthnKey] =
                await this.#client.reSignInWithCurrentWebAuthnIdentity();
            approver = { key, delegation, webAuthnKey, provider: AuthProvider.PASSKEY };
        } catch (err) {
            console.warn("Unable to confirm a recovery email with the passkey", err);
            this.error = i18nKey("identity.failure.loginApprover");
            return false;
        }
        return this.confirm(approver);
    }

    /** Nothing is left to do for this address: it's linked, or it can't be. */
    get done(): boolean {
        return this.stage.kind === "linked" || this.stage.kind === "taken";
    }

    /** Gives up: the link is no longer waited for, and nothing is linked. */
    cancel(): void {
        this.#request?.abort();
        this.#request = undefined;
        this.#flow.reset();
        this.stage = { kind: "idle" };
        this.error = undefined;
    }
}
