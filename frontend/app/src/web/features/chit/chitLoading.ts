// What a CHIT dialog (the CHIT dialog, the claim history) shows (#10705): the user's CHIT once the
// first sync has it; before that its loading state, or, offline, that it can't load (the sync
// only starts again once back online, and the loading state would otherwise never end).

export type ChitView = "ready" | "loading" | "offline";

export function chitView(known: boolean, offline: boolean): ChitView {
    if (known) return "ready";
    return offline ? "offline" : "loading";
}

/**
 * The claim history's back arrow, named for the dialog it returns to (the profile's CHIT section
 * or the CHIT dialog): the same for the screen and its first frame (DialogFrame).
 */
export function claimHistoryBackLabel(behindKind: string | undefined): string {
    return behindKind === "profile"
        ? "ui.claimHistoryDialog.backToProfile"
        : "ui.claimHistoryDialog.backToChit";
}
