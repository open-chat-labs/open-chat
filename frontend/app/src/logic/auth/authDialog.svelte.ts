import { identityStateStore, signInOptions, type AuthProvider } from "@client";
import type { PageAuth } from "@openchat/ui/src/pages/pageAuth.svelte";
import { withoutAccount } from "./authFlow";

// The sign-in dialog's state, for every host of AuthDialog in src/web: the app's (AuthScreen, which
// opens when the client asks for a sign-in: the rail's Sign in, a guest's action, a page that needs
// an account) and the marketing pages' own (Landing, Learn, /diamond's Upgrade).

/** A way to sign in as AuthDialog names it. */
type AuthOption = NonNullable<PageAuth["methods"]>[number];
/** Someone AuthDialog shows (a referrer). */
type AuthPerson = NonNullable<PageAuth["referrer"]>;

/**
 * What AuthDialog's props are made from: its host callbacks, on the client's operations (src/web's
 * `createAuth`), and what the dialog shows.
 */
export type AuthDialogHost = Required<
    Pick<
        PageAuth,
        | "onMethod"
        | "onRecoveryPhrase"
        | "onSignup"
        | "onRequestEmailLink"
        | "onCancelEmailLink"
        | "checkUsername"
        | "searchReferrers"
        | "resolveReferrer"
    >
> & {
    wallets: NonNullable<PageAuth["wallets"]>;
    termsUrl: string;
    /** Whether this is the native app (its passkeys don't need the browser's WebAuthn). */
    native: boolean;
    /** The address a sign-in link was last sent to, to prefill the field with. */
    lastEmail: () => string;
    /** Whoever the referral link this browser came in on names, if anyone (looked up once). */
    loadReferrer: () => Promise<AuthPerson | undefined>;
    /** Each way to sign in as AuthDialog names it. */
    options: Record<AuthProvider, AuthOption>;
};

/**
 * AuthDialog's props for one host, all but `kind` and `onClose`: the same for the app's
 * AuthScreen and for Landing and Learn (their PageAuth), so the two can't drift apart. Hosts
 * call `opening` as the dialog opens.
 */
export class AuthDialogProps {
    #referrer = $state<AuthPerson | undefined>(undefined);
    #referrerAsked = false;
    // AuthDialog only reads it as it mounts, so it's read as the dialog opens
    #email = $state("");

    constructor(private readonly auth: AuthDialogHost) {}

    /**
     * The dialog is opening: reads the address a link last went to, and looks up the referral
     * link's referrer the first time (not on every visit to a page that never opens it).
     */
    opening(): void {
        this.#email = this.auth.lastEmail();
        if (this.#referrerAsked) return;
        this.#referrerAsked = true;
        void this.#lookUpReferrer();
    }

    async #lookUpReferrer(): Promise<void> {
        this.#referrer = await this.auth.loadReferrer();
    }

    /**
     * The methods `?auth=` (`restrictTo`) and the browser allow, `last` first. Hosts read `last`
     * as the dialog opens rather than live: starting a method makes it the last one used, and the
     * tiles mustn't move under the cursor.
     */
    props(restrictTo: string[], last: AuthProvider): PageAuth {
        const auth = this.auth;
        const methods = signInOptions(
            restrictTo,
            { webAuthn: "PublicKeyCredential" in window, native: auth.native },
            last,
        ).map((provider) => auth.options[provider]);
        return {
            methods,
            // sign-up's form makes a passkey: without one on offer, a new person signs in another
            // way and gets the form from there
            passkeySignup: methods.includes("passkey"),
            email: this.#email,
            referrer: this.#referrer,
            wallets: auth.wallets,
            termsUrl: auth.termsUrl,
            checkUsername: auth.checkUsername,
            searchReferrers: auth.searchReferrers,
            resolveReferrer: auth.resolveReferrer,
            onMethod: auth.onMethod,
            onRecoveryPhrase: auth.onRecoveryPhrase,
            onRequestEmailLink: auth.onRequestEmailLink,
            onCancelEmailLink: auth.onCancelEmailLink,
            onSignup: auth.onSignup,
        };
    }
}

type PageAttempts = {
    pending: number;
    signupFailed: boolean;
    // an email link the page asked for and waits on: from the request until it signs in, is
    // given up, or the dialog closes
    awaitingEmail: boolean;
};

const signingIn = ({ pending, awaitingEmail }: PageAttempts): boolean =>
    pending > 0 || awaitingEmail;

/**
 * Sign-ins and sign-ups going on in a marketing page's own dialog. While one is, "/" keeps
 * showing Landing (RouteScreen), so that dialog sees it through: otherwise the identity leaving
 * "anon" would swap the page for the app mid-flow. So does a sign-up that failed there leaving an
 * identity without an account, whose dialog says why (showsSignedOut).
 * It also holds where the page's sign-in goes on to once it's through (`destination`): the app's
 * home, unless the page asked for somewhere else (/diamond's Upgrade: the Diamond dialog). An
 * emailed link signs in from elsewhere, so that's the only way the page knows where to go then.
 */
class PageSignIns {
    // what's going on now, and the same for the views to follow. A view's teardown reads state as
    // it was before the change that destroys it, so `left` needs the plain one (#11452)
    #now: PageAttempts = { pending: 0, signupFailed: false, awaitingEmail: false };
    #shown = $state.raw<PageAttempts>(this.#now);
    // closing the dialog moves it on: what an attempt from before then comes to isn't a failure
    #dialog = 0;
    // where a sign-in from the open dialog goes on to, other than the app's home
    #continueTo: (() => string) | undefined = undefined;

    #set(change: Partial<PageAttempts>): void {
        this.#now = { ...this.#now, ...change };
        this.#shown = this.#now;
    }

    get pending(): number {
        return this.#shown.pending;
    }

    get signupFailed(): boolean {
        return this.#shown.signupFailed;
    }

    async track<T>(call: Promise<T>, { signup = false } = {}): Promise<T> {
        const dialog = this.#dialog;
        this.#set({ pending: this.#now.pending + 1 });
        this.started();
        try {
            return await call;
        } catch (err) {
            // a sign-up that failed before its passkey left nothing behind to keep Landing for
            if (dialog === this.#dialog) {
                this.#set({
                    signupFailed: signup && withoutAccount(identityStateStore.value),
                });
            }
            throw err;
        } finally {
            this.#set({ pending: this.#now.pending - 1 });
        }
    }

    /** Whether the page is seeing a sign-in through: one it waits on, or an email link. */
    get signingIn(): boolean {
        return signingIn(this.#shown);
    }

    /** A new attempt on the page: any failure is past. */
    started(): void {
        this.#set({ signupFailed: false });
    }

    /**
     * The dialog is opening: a sign-in from it goes on to the path `continueTo` gives once it's
     * through (asked then: where it is can depend on who signed in), or to the app's home without
     * one.
     */
    opened(continueTo?: () => string): void {
        this.#continueTo = continueTo;
    }

    /** Where a sign-in from the dialog goes on to now that it's through: once, then the app's home. */
    destination(): string {
        const path = this.#continueTo?.() ?? "/";
        this.#continueTo = undefined;
        return path;
    }

    /**
     * An email link asked for: a new attempt, which the page waits on from the request (an
     * identity left by a failed sign-up mustn't swap Landing for the app meanwhile). A request
     * that fails leaves the page waiting on the link before it, if there was one.
     */
    async trackEmail<T>(request: Promise<T>): Promise<T> {
        const dialog = this.#dialog;
        const before = this.#now.awaitingEmail;
        this.started();
        this.#set({ awaitingEmail: true });
        try {
            return await request;
        } catch (err) {
            if (dialog === this.#dialog) this.#set({ awaitingEmail: before });
            throw err;
        }
    }

    /** The email link signed in, or was given up: the page no longer waits on it. */
    emailDone(): void {
        this.#set({ awaitingEmail: false });
    }

    /**
     * The dialog was closed: what its attempts come to from now on isn't a failure of the page's,
     * and nothing goes on anywhere. A failed sign-up whose identity has no account still keeps
     * Landing up: closing signs it out (and the page reloads), and until then "/" mustn't show the
     * app for it.
     */
    closed(): void {
        this.#dialog++;
        this.#set({ awaitingEmail: false });
        this.#continueTo = undefined;
        if (!withoutAccount(identityStateStore.value)) this.#set({ signupFailed: false });
    }

    /**
     * The page is going: whether it leaves a sign-in going or a failed sign-up behind (which the
     * host then walks away from, as on a close).
     */
    left(): boolean {
        const leftBehind = signingIn(this.#now) || this.#now.signupFailed;
        this.closed();
        return leftBehind;
    }
}

export const pageSignIns = new PageSignIns();
