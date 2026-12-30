import { configKeys } from "@shared";

// Whether someone is signed in in this browser, as far as can be told before the stored session has
// loaded, which it can't be without waiting (it's in IndexedDB). The client records it whenever the
// identity settles. It's a hint: a session can have expired since, which only loading it shows.

export function recordSignedInHere(signedIn: boolean): void {
    try {
        localStorage.setItem(configKeys.signedInHere, String(signedIn));
    } catch (err) {
        console.warn("Couldn't record whether someone is signed in", err);
    }
}

/**
 * The last recorded answer. A session from before there was a record counts by the sign-in method it
 * left behind, which signing out doesn't clear. generateStartupScript (rollup.extras.mjs) asks the
 * same.
 */
export function signedInHere(): boolean {
    try {
        const recorded = localStorage.getItem(configKeys.signedInHere);
        return recorded === null
            ? localStorage.getItem(configKeys.selectedAuthProvider) !== null
            : recorded === "true";
    } catch {
        return false;
    }
}
