// An over-the-air update of the web bundle, as the row above the tab bar shows it (#10566): the
// download's progress, then Reload. The check and the download are VersionChecker's
// (utils/version.svelte.ts); this only says when there's something to show, and what.

import type { UpdateRowState } from "@openchat/ui/src/native/types";
import { VersionChecker, type VersionState } from "@src/utils/version.svelte";
import { onDestroy } from "svelte";
import { downloadedBundle } from "./downloadedBundle";

// How long a download has to take before the row shows it, so a quick one goes straight to Reload
// rather than flashing its progress
export const SHOW_DOWNLOAD_AFTER_MS = 1000;

/**
 * The app's one bundle check, for the component that shows it, checking until that component goes.
 * Call it while the component initialises.
 */
export function useBundleUpdate(): BundleUpdate {
    const update = new BundleUpdate(new VersionChecker(downloadedBundle));
    $effect.pre(() => update.stateChanged(update.state.kind));
    onDestroy(() => update.stop());
    return update;
}

export class BundleUpdate {
    #checker: Pick<VersionChecker, "versionState" | "reload" | "stop">;
    #showAfterMs: number;
    // the download on its way has taken long enough to show
    #slow = $state(false);
    // A download failed, and none has been all here since. The check tries again by itself every
    // minute, and one that fails every time (a missing zip, a full disk) would otherwise open and
    // close the row each minute: the tries after a failure stay quiet, until one is all here
    #failed = $state(false);
    #timer: ReturnType<typeof setTimeout> | undefined;

    constructor(
        checker: Pick<VersionChecker, "versionState" | "reload" | "stop">,
        showAfterMs = SHOW_DOWNLOAD_AFTER_MS,
    ) {
        this.#checker = checker;
        this.#showAfterMs = showAfterMs;
    }

    get state(): VersionState {
        return this.#checker.versionState;
    }

    /** What the row shows; undefined, no row. */
    get row(): UpdateRowState | undefined {
        const state = this.state;
        if (state.kind !== "out_of_date") return undefined;
        if (state.downloadProgress >= 100) return { kind: "ready" };
        if (!this.#slow || this.#failed) return undefined;
        // rounded down, so it never says 100% before it's all here
        return { kind: "downloading", percent: Math.max(0, Math.floor(state.downloadProgress)) };
    }

    /** The check went into another state (`state.kind`). */
    stateChanged(kind: VersionState["kind"]): void {
        clearTimeout(this.#timer);
        this.#slow = false;
        if (kind === "failed_update") this.#failed = true;
        if (kind === "out_of_date") {
            this.#timer = setTimeout(() => (this.#slow = true), this.#showAfterMs);
        }
    }

    /** Restarts the app on the new bundle. */
    reload(): void {
        this.#checker.reload();
    }

    stop(): void {
        clearTimeout(this.#timer);
        this.#checker.stop();
    }
}
