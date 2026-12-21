import { ANON_USER_ID, CURRENT_TERMS_VERSION, type CreatedUser, type OpenChat } from "@client";

// Asking a signed-in user to accept the terms again once they have changed, for every tree
// (#11196): who is asked, for which version, and the accept call with its failure. The trees only
// show it, each as a prompt that can't be dismissed: the acceptance, recorded with its version
// against the user's record, is the one way past.

export type TermsUser = Pick<
    CreatedUser,
    "userId" | "acceptedTermsVersion" | "currentTermsVersion"
>;

/**
 * The terms version to ask this user to accept, or undefined when there's nothing to ask.
 *
 * It's the version the canister reports, and the frontend's own only until the canister has said.
 * The canister records no more than its own version, so accepting the frontend's while the
 * canister is ahead would leave the user behind, and the prompt up for good.
 *
 * Nobody signed out is asked, and nobody while `suspended`. The v3 trees pass whether the user is
 * suspended. The old trees pass whether their suspension notice is showing, and ask once it's
 * closed.
 */
export function termsToAccept(user: TermsUser, suspended: boolean): number | undefined {
    if (suspended || user.userId === ANON_USER_ID) return undefined;
    const current = user.currentTermsVersion ?? CURRENT_TERMS_VERSION;
    return (user.acceptedTermsVersion ?? 0) < current ? current : undefined;
}

/**
 * The prompt's accept. Once the acceptance is recorded the client patches the current user, so
 * `termsToAccept` has nothing left to ask and the prompt goes. A call that failed says so
 * (`failed`) and leaves the prompt up to try again: closing on a failure would leave the app in
 * use with no acceptance on record.
 */
export class TermsAcceptance {
    #client: Pick<OpenChat, "acceptTerms">;
    busy = $state(false);
    failed = $state(false);

    constructor(client: Pick<OpenChat, "acceptTerms">) {
        this.#client = client;
    }

    /** Accepts `version`, the one `termsToAccept` gave. */
    async accept(version: number): Promise<void> {
        if (this.busy) return;
        this.busy = true;
        this.failed = false;
        try {
            this.failed = !(await this.#client.acceptTerms(version));
        } finally {
            this.busy = false;
        }
    }
}
