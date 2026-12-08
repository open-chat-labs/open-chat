// A dialog's first frame while its code loads (#10705): for the dialogs whose screens show a
// loading state of their own (the CHIT dialog, the claim history, the daily puzzle, sharing a
// result), DialogScreen draws that state's chrome and shapes from the eager chunk (DialogFrame)
// in place of a spinner, and the screen takes its place without entering again. Every other
// dialog keeps the spinner.

import type { AppDialog } from "./dialogs";

export type DialogFrameKind = "chit" | "claim_history" | "puzzle" | "puzzle_share";

const FRAMED: ReadonlySet<string> = new Set<DialogFrameKind>([
    "chit",
    "claim_history",
    "puzzle",
    "puzzle_share",
]);

export function dialogFrame(kind: AppDialog["kind"]): DialogFrameKind | undefined {
    return FRAMED.has(kind) ? (kind as DialogFrameKind) : undefined;
}

/** The framed dialogs whose screens are big (the CHIT flows, the puzzles): loaded ahead, once idle. */
export const PRELOADED_DIALOGS = ["chit", "claim_history"] as const satisfies DialogFrameKind[];

/**
 * Whether to load the CHIT dialogs' code ahead (PRELOADED_DIALOGS): once the first route's screens
 * and data are in (the chat list's first load), not for a guest (no CHIT to show) or with CHIT
 * turned off, and not offline. DialogHost then does it when the browser is idle, so it never
 * competes with the first paint.
 */
export function shouldPreloadChitDialogs(state: {
    guest: boolean;
    chitOff: boolean;
    online: boolean;
    firstLoadDone: boolean;
}): boolean {
    return state.firstLoadDone && state.online && !state.guest && !state.chitOff;
}

/** Where a framed dialog's library dialog is (dialogFrameLoaders): none for the other kinds. */
export type FrameLibrary = "none" | "loading" | "ready";

/**
 * Whether a dialog's screen may start loading: for the CHIT dialog and the claim history, only once
 * their frame's library dialog is in (or has failed: "ready"), so its few modules aren't queued
 * behind the screen's many and the frame shows the dialog's loading state, not an empty shell, for
 * most of the wait. In a build they share a chunk, so the screen loses next to nothing.
 */
export function screenMayLoad(library: FrameLibrary): boolean {
    return library !== "loading";
}
