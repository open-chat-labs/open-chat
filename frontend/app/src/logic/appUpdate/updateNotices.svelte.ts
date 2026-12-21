// What the Android app says about itself beyond the bundle check (utils/version.svelte.ts): the
// "update available" notice that can be dismissed, where a newer build is fetched from, and the
// notice to an install from before the package rename. Moved out of the old mobile tree's
// NativeUpgradeBanner and LegacyInstallBanner, which use them, as v3 mobile does.

import type { Version } from "@client";
import { isAndroidTauriApp } from "@shared";
import {
    fetchRelease,
    getStoreOffer,
    noticeVersion,
    releasePath,
    shellUpdateFrom,
} from "@src/utils/shellUpdate";
import { ANDROID_APK_URL, ANDROID_PLAY_STORE_URL } from "@src/utils/urls";
import type { VersionState } from "@src/utils/version.svelte";
import { getShellVersion } from "tauri-plugin-oc-api";

/** Where a newer build is fetched from: the URL, and the i18n key of the button that opens it. */
export type UpgradeTarget = { url: string; label: string };

// A store build can only be updated through the store it came from; a
// sideloaded build has to fetch a new APK itself.
export function androidUpgrade(storeBuild: boolean): UpgradeTarget {
    return storeBuild
        ? { url: ANDROID_PLAY_STORE_URL, label: "nativeUpdate.fromPlayStore" }
        : { url: ANDROID_APK_URL, label: "nativeUpdate.downloadLatest" };
}

// Persisted, and keyed by version rather than a boolean.
//
// Persisted because review and staged rollout take days, and component
// state would put the sheet back on every cold start for the whole of it.
// Keyed by version because the poller keeps running, so a release can be
// rolled back and a different one announced later; that one should be
// shown rather than swallowed by the earlier dismissal.
const DISMISSED_KEY = "oc_dismissed_update_version";

function readDismissed(): string | undefined {
    try {
        return localStorage.getItem(DISMISSED_KEY) ?? undefined;
    } catch {
        return undefined;
    }
}

/** The one dismissible notice for both reasons a newer version may be waiting. */
export class UpdateNotice {
    #storeBuild: boolean;
    #dismissed = $state<string | undefined>(readDismissed());
    // What Play offers this store build, asked once per launch.
    #storeOffer = $state<Version | undefined>(undefined);
    // A release with different native code from the installed shell. The
    // bundle check cannot see this: a shell-only release leaves the website
    // version inside the OTA strategy, so the bundle updates silently and
    // nothing says a new APK exists.
    #newerShell = $state<string | undefined>(undefined);

    constructor(storeBuild: boolean) {
        this.#storeBuild = storeBuild;
    }

    /** Asks Play and GitHub what's on offer. Once per launch, and only in the Android app. */
    async load(): Promise<void> {
        if (!isAndroidTauriApp()) return;
        if (this.#storeBuild) this.#storeOffer = await getStoreOffer();
        const path = releasePath(this.#storeBuild, this.#storeOffer);
        if (path === undefined) return;
        // A pre-rename shell has no get_shell_version and rejects;
        // LegacyInstall owns that case.
        const shellVersion = await getShellVersion().catch(() => undefined);
        this.#newerShell = shellUpdateFrom(shellVersion, await fetchRelease(path))?.toText();
    }

    /** The version to announce for the bundle check's state, unless that one was dismissed. */
    version(state: VersionState): string | undefined {
        const version = noticeVersion(state, this.#storeOffer, this.#newerShell);
        return version === this.#dismissed ? undefined : version;
    }

    dismiss(version: string): void {
        this.#dismissed = version;
        try {
            localStorage.setItem(DISMISSED_KEY, version);
        } catch {
            // Storage unavailable just means it reappears next launch.
        }
    }
}

const LEGACY_DISMISSED_KEY = "oc_legacy_install_dismissed_at";
// Asked again rather than asked once: losing the app is severe enough to
// keep raising, and a permanent dismissal would let someone forget until
// the release that strands them. A week is often enough to be heard and
// rare enough not to become wallpaper.
const REMIND_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

// get_shell_version was added alongside the rename, so a shell old enough
// to be orphaned does not have the command registered and invoke rejects.
// A newer shell resolves, with the version or with undefined when the
// version asset is unreadable - either way it is not orphaned.
//
// This infers the package name from a missing command because no command
// on the old shell can report it directly. A rejection cannot happen on a
// shell new enough to have the command, but this would misfire if some
// future change made invoke fail for unrelated reasons.
async function isLegacyInstall(): Promise<boolean> {
    try {
        await getShellVersion();
        return false;
    } catch {
        return true;
    }
}

function dismissedRecently(): boolean {
    try {
        const at = localStorage.getItem(LEGACY_DISMISSED_KEY);
        if (at === null) return false;
        return Date.now() - Number(at) < REMIND_AFTER_MS;
    } catch {
        return false;
    }
}

// Tells users on a pre-rename install that their app is a dead end.
//
// Builds before the com.oc.app -> com.oclabs.openchat rename are, to
// Android, unrelated software: no APK will ever update them again. They
// stay usable because OC_OTA_UPDATES=major is compiled into them, so they
// keep taking web bundles - which is the only reason this notice can reach
// them at all - but the first major website bump pulls them into a bundle
// that needs a shell they can never install, and there is no way back.
//
// Nothing on those devices can be changed from here. This is a message
// riding the one channel still open to them.
export class LegacyInstall {
    #show = $state(false);

    /** Whether to tell them to reinstall. */
    get show(): boolean {
        return this.#show;
    }

    /** Asks the shell. Only in the Android app, and not within a week of a dismissal. */
    async check(): Promise<void> {
        if (!isAndroidTauriApp() || dismissedRecently()) return;
        this.#show = await isLegacyInstall();
    }

    dismiss(): void {
        this.#show = false;
        try {
            localStorage.setItem(LEGACY_DISMISSED_KEY, String(Date.now()));
        } catch {
            // Storage unavailable just means it is asked again next launch.
        }
    }
}
