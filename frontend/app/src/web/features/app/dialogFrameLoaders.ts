// The claim history's library dialog, for its frame (DialogFrame, #10705): ClaimHistoryDialog and
// its calendar would add too much to the eager chunk, so it's loaded as the dialog opens, on its
// own and ahead of its screen (which also brings the client's CHIT flows). Kept once loaded. (The
// CHIT dialog's, ChitDialog, is in the eager chunk: a deep link opens it as the app starts.)

import type ClaimHistoryDialog from "@openchat/ui/src/features/components/ClaimHistoryDialog.svelte";
import { LazyModule } from "../../lazyModule.svelte";
import type { FrameLibrary } from "./dialogFrame";

type ClaimHistoryDialogModule = { default: typeof ClaimHistoryDialog };

let claimHistoryFrame: LazyModule<ClaimHistoryDialogModule> | undefined;

export function claimHistoryFrameLoader(): LazyModule<ClaimHistoryDialogModule> {
    return (claimHistoryFrame ??= new LazyModule(
        () => import("@openchat/ui/src/features/components/ClaimHistoryDialog.svelte"),
    ));
}

/**
 * Starts loading a framed dialog's library dialog as the dialog opens, ahead of its screen, so its
 * few modules aren't queued behind the screen's many. Nothing for the other kinds.
 */
export function wantFrameLibrary(kind: string): void {
    if (kind === "claim_history") claimHistoryFrameLoader().want();
}

/** Where a framed dialog's library dialog is (reactive: LazyModule's state). */
export function frameLibrary(kind: string): FrameLibrary {
    if (kind !== "claim_history") return "none";
    const loader = claimHistoryFrameLoader();
    return loader.module !== undefined || loader.failed ? "ready" : "loading";
}
