import type { IdentityState } from "@client";
import { withoutAccount } from "@src/logic/auth/authFlow";

/**
 * What the app's routes show: a spinner, an error with Retry, an error without one for a browser
 * OpenChat can't run in, or the app.
 */
export type AppGate = "loading" | "failed" | "unsupported" | "app";

/**
 * A spinner while the user loads and their chats arrive, as the existing trees do, except for an
 * identity without an account (sign-up goes on); in its place an error with Retry when loading the
 * identity failed (`loadFailed`, #10562), at start-up or after a sign-in; then the app. A browser
 * with no storage for the sign-in (`storageUnavailable`, #11148) gets only the error.
 */
export function appGate(
    state: IdentityState,
    chatsInitialised: boolean,
    loadFailed: boolean,
    storageUnavailable = false,
): AppGate {
    if (storageUnavailable) return "unsupported";
    if (withoutAccount(state)) return "app";
    if (!chatsInitialised || state.kind === "loading_user") {
        return loadFailed ? "failed" : "loading";
    }
    return "app";
}
