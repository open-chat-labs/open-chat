import { androidUpgrade, type UpgradeTarget } from "@src/logic/appUpdate/updateNotices.svelte";
import { openChatFriendlyUrl } from "@src/utils/urls";
import type { VersionState } from "@src/utils/version.svelte";

// Which of the app's update sheets shows (#11198): the bundle check's state
// (utils/version.svelte.ts), the dismissible notice and the pre-rename install
// (logic/appUpdate) as the one view AppUpdateSheet lays out. One at a time, the one that stops the
// app first. An update over the air has no sheet: it's the row above the tab bar (#10566,
// logic/appUpdate's BundleUpdate).

export type UpdateView =
    | { kind: "none" }
    // a major bump this shell can't run: it stays until the app is updated from the store
    | { kind: "required"; version: string }
    // an Android install from before the package rename
    | { kind: "reinstall" }
    // a newer build to fetch, which can wait
    | { kind: "available"; version: string };

export type UpdateInputs = {
    state: VersionState;
    /** The version the dismissible notice announces, if any (UpdateNotice.version). */
    notice: string | undefined;
    /** An install from before the package rename, not dismissed lately (LegacyInstall.show). */
    legacyInstall: boolean;
};

export function updateView({ state, notice, legacyInstall }: UpdateInputs): UpdateView {
    if (state.kind === "incompatible") {
        return { kind: "required", version: state.available.toText() };
    }
    if (legacyInstall) return { kind: "reinstall" };
    if (notice !== undefined) return { kind: "available", version: notice };
    return { kind: "none" };
}

/**
 * Whether the user can close it. Not an update the app can't go on without: the veil, a drag, Esc
 * and all three backs (a browser's, Android's, iOS's edge swipe) leave that open.
 */
export function closable(view: UpdateView): boolean {
    return view.kind !== "required";
}

/**
 * The button of the update required sheet, which nothing closes, so there's always one. Android's
 * goes to the newer build. The repo has no App Store link for the iOS app yet (#11277), so there
 * it's the website, where OpenChat works in the meantime.
 */
export function requiredWayOut(android: boolean, storeBuild: boolean): UpgradeTarget {
    return android
        ? androidUpgrade(storeBuild)
        : { url: openChatFriendlyUrl, label: "native.start.link.openApp" };
}
