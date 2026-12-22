import { androidUpgrade, type UpgradeTarget } from "@src/logic/appUpdate/updateNotices.svelte";
import { openChatFriendlyUrl } from "@src/utils/urls";
import type { VersionState } from "@src/utils/version.svelte";

// Which of the app's update sheets shows (#11198): the bundle check's state
// (utils/version.svelte.ts), the dismissible notice and the pre-rename install
// (logic/appUpdate) as the one view AppUpdateSheet lays out. One at a time, the one that stops the
// app first.

export type UpdateView =
    | { kind: "none" }
    // a major bump this shell can't run: it stays until the app is updated from the store
    | { kind: "required"; version: string }
    // the new bundle on its way, then Reload once it's all here (`ready`)
    | { kind: "downloading"; version: string; percent: number; ready: boolean }
    // an Android install from before the package rename
    | { kind: "reinstall" }
    // the download failed; the bundle check tries again by itself
    | { kind: "failed" }
    // a newer build to fetch, which can wait
    | { kind: "available"; version: string };

export type UpdateInputs = {
    state: VersionState;
    /** The version the dismissible notice announces, if any (UpdateNotice.version). */
    notice: string | undefined;
    /** An install from before the package rename, not dismissed lately (LegacyInstall.show). */
    legacyInstall: boolean;
    /** A failure's sheet was closed, and no download has succeeded since (failureStaysClosed). */
    failureClosed: boolean;
};

/**
 * Whether a failure sheet the user closed is still closed, now the bundle check is in `state`. The
 * check tries again by itself every minute, and a download that fails every time (a missing zip, a
 * full disk) would otherwise put the sheet back each minute for the user to close again. So it
 * stays closed through every later try and failure, until a download is all here. The old mobile
 * app showed nothing for a failure at all.
 */
export function failureStaysClosed(closed: boolean, state: VersionState): boolean {
    return closed && !downloaded(state);
}

function downloaded(state: VersionState): boolean {
    return state.kind === "out_of_date" && state.downloadProgress >= 100;
}

export function updateView({
    state,
    notice,
    legacyInstall,
    failureClosed,
}: UpdateInputs): UpdateView {
    if (state.kind === "incompatible") {
        return { kind: "required", version: state.available.toText() };
    }
    if (state.kind === "out_of_date") {
        return {
            kind: "downloading",
            version: state.available.toText(),
            percent: Math.min(100, Math.max(0, Math.round(state.downloadProgress))),
            ready: downloaded(state),
        };
    }
    if (legacyInstall) return { kind: "reinstall" };
    if (state.kind === "failed_update" && !failureClosed) return { kind: "failed" };
    if (notice !== undefined) return { kind: "available", version: notice };
    return { kind: "none" };
}

/**
 * Whether the user can close it. Not an update the app can't go on without, nor one on its way:
 * the veil, a drag, Esc and all three backs (a browser's, Android's, iOS's edge swipe) leave those
 * open.
 */
export function closable(view: UpdateView): boolean {
    return view.kind !== "required" && view.kind !== "downloading";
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
