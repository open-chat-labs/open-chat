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

/** The framed dialogs whose frame is only a shell: their code is loaded right after startup. */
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
