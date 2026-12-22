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
