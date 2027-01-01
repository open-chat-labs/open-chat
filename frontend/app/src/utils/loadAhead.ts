import { offline } from "@shared";

// long enough for the first chat's messages and the composer to come in over a slow network
const LOAD_AHEAD_AFTER_MS = 3000;

/**
 * Loads the code of the screens and dialogs the app hasn't shown yet, so that one shows at once when
 * it's opened: a while after the chats are in. Not when the browser is idle: it's idle as soon as it
 * has nothing to do but wait for the app's first downloads, which these would then compete with.
 *
 * For an $effect: returns its cleanup.
 */
export function loadAhead(chatsInitialised: boolean, load: () => void): (() => void) | undefined {
    if (!chatsInitialised) return undefined;
    const timer = setTimeout(() => {
        // a failed import() stays failed for the page's lifetime
        if (!offline()) load();
    }, LOAD_AHEAD_AFTER_MS);
    return () => clearTimeout(timer);
}
