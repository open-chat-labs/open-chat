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
