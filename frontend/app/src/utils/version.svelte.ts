/**
 * This a class that will perform version checks and handle the state of and native downloads
 * Note that this will only do anything for native. The update mechanism is different for web.
 */

import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { otaStrategy, Poller, Version, type OTAUpdateStrategy } from "@client";
import { isAndroidTauriApp, isIosTauriApp } from "@shared";

const VERSION_INTERVAL = 60 * 1000;

export type VersionState =
    | { kind: "unknown" }
    | { kind: "up_to_date" }
    | { kind: "failed_update"; available: Version; error: unknown }
    // A newer version exists but the OTA strategy refuses it. Two different
    // situations, and conflating them walls users out of a working app:
    //
    // "incompatible" - a major bump. This shell genuinely cannot run the new
    // bundle, and per the release-train runbook the store update is already
    // live by the time the website announces a major, so sending the user
    // there works.
    //
    // "store_update_available" - a minor bump on a store build. Any shell can
    // run it; it is held back only so Play reviews the feature. The Play
    // listing may show nothing for days while review and staged rollout run,
    // so this must not block anything.
    | { kind: "incompatible"; available: Version }
    | { kind: "store_update_available"; available: Version }
    | { kind: "out_of_date"; available: Version; downloadProgress: number };

/** The bundle downloaded over the air and not reloaded into yet, kept across a page reload. */
export type DownloadedBundle = {
    get(): Version | undefined;
    set(version: Version): void;
    clear(): void;
};

export class VersionChecker {
    #clientVersion = Version.parse(import.meta.env.OC_WEBSITE_VERSION);
    #versionState = $state<VersionState>({ kind: "unknown" });
    #downloaded = $state(false);
    #strategy: OTAUpdateStrategy = otaStrategy(import.meta.env.OC_OTA_UPDATES);
    // stop() can land while download_update is still awaiting, and the finally
    // below would then start a fresh poller that nothing is left to stop.
    #stopped = false;
    #downloadedBundle: DownloadedBundle | undefined;
    #poller: Poller | undefined;

    /**
     * With `downloadedBundle`, a page that reloads after a download finds it finished (#11441).
     * Without it, that page takes the shell's answer for a failed download.
     */
    constructor(downloadedBundle?: DownloadedBundle) {
        this.#downloadedBundle = downloadedBundle;
        this.#poller = this.#startPoller(true);
    }

    get versionState() {
        return this.#versionState;
    }

    /**
     * Whether the update is on disk, for a restart to apply. A downloadProgress of 100 isn't that:
     * the shell sends it with the last of the zip, then unpacks it, which can still fail.
     */
    get downloaded(): boolean {
        return this.#downloaded;
    }

    #startPoller(immediate: boolean) {
        if (this.#stopped) return;
        // this should only operate in the native apps and when the ota strategy is not set to none
        if (!(isAndroidTauriApp() || isIosTauriApp()) || this.#strategy === "none") {
            this.#versionState = { kind: "up_to_date" };
            return;
        }
        return new Poller(() => this.#checkVersion(), VERSION_INTERVAL, undefined, immediate);
    }

    #checkVersion() {
        return this.#getServerVersion().then(async (sv) => {
            // stop() can land while the shell is asked for the server's version. A stopped
            // checker downloads nothing: its owner is gone.
            if (sv === undefined || this.#stopped) return;

            if (this.#clientVersion.canUpdateTo(sv, this.#strategy)) {
                this.#poller?.stop();

                this.#versionState = {
                    kind: "out_of_date",
                    available: sv,
                    downloadProgress: 0,
                };

                let unsubscribe: UnlistenFn | undefined;
                let downloaded = false;

                try {
                    // listen out for download progress
                    unsubscribe = await listen<{ progress: number }>("update-progress", (event) => {
                        if (this.#versionState.kind === "out_of_date") {
                            this.#versionState.downloadProgress = event.payload.progress;
                        }
                    });

                    console.log("About to tell the native shell to update itself");
                    const updated = await invoke?.("plugin:oc|download_update");
                    if (updated) this.#downloadedBundle?.set(sv);
                    if (!updated && !this.#waitingForReload()) {
                        this.#versionState = {
                            kind: "failed_update",
                            available: sv,
                            error: "tauri shell did not download the update",
                        };
                        console.log("Native update failed or was not needed");
                    } else {
                        downloaded = true;
                        this.#downloaded = true;
                        if (this.#versionState.kind === "out_of_date") {
                            this.#versionState.downloadProgress = 100;
                        }
                    }
                } catch (e) {
                    this.#versionState = { kind: "failed_update", available: sv, error: e };
                    console.error("Failed to download native update", e);
                    return;
                } finally {
                    unsubscribe?.();
                    // Only resume polling if there is still something polling
                    // could achieve. Once the bundle is on disk the user has to
                    // restart, and nothing the poller learns changes that: the
                    // running JS still reports the old client version, so the
                    // next tick would re-enter this branch, reset the progress
                    // bar to zero, call download_update again, and get back
                    // false because the cache already matches the server -
                    // which this code reads as failure. A finished download and
                    // its restart prompt would turn into "update failed" 60
                    // seconds later.
                    //
                    // A failure does resume, so a transient one retries.
                    //
                    // Must reassign: #poller still points at the instance
                    // stopped above, so dropping the result would leave the
                    // live poller unreachable - stop() and onDestroy would both
                    // act on the dead one while it kept firing.
                    if (!downloaded) {
                        this.#poller = this.#startPoller(false);
                    }
                    // #startPoller returns undefined once stopped, so a
                    // component destroyed mid-download leaves nothing running.
                }
            } else if (sv.isGreaterThan(this.#clientVersion)) {
                // Newer, but across a boundary the strategy will not cross.
                //
                // Whether this shell could have run the bundle is a separate
                // question from whether the strategy allowed it: "minor" is
                // exactly the test for "same major", i.e. no new native code
                // needed.
                //
                // The poller deliberately keeps running. A bad release can be
                // rolled back, and that is the case this state must recover
                // from: stopping here would leave the app showing an update
                // prompt for a version that no longer exists until the user
                // killed and relaunched it.
                const runnable = this.#clientVersion.canUpdateTo(sv, "minor");
                this.#versionState = runnable
                    ? { kind: "store_update_available", available: sv }
                    : { kind: "incompatible", available: sv };
                console.log(
                    `Server version (${sv.toText()}) cannot be applied over the air to client version (${this.#clientVersion.toText()}) under strategy "${this.#strategy}" (runnable by this shell: ${runnable})`,
                );
            } else {
                this.#versionState = { kind: "up_to_date" };
                console.log(
                    `Server version (${sv.toText()}) is not greater than client version (${this.#clientVersion.toText()})`,
                );
            }
        });
    }

    #getServerVersion(): Promise<Version> {
        return invoke<string>?.("plugin:oc|get_server_version").then((v) => Version.parse(v));
    }

    // The shell had nothing to download: is that because an earlier page got it all? The bundle on
    // disk is at least the one remembered, so if that's newer than this page, a reload applies it.
    #waitingForReload(): boolean {
        return this.#downloadedBundle?.get()?.isGreaterThan(this.#clientVersion) ?? false;
    }

    reload() {
        // Forgotten first: should the restart come back on the old bundle, the row mustn't offer
        // the same Reload again. On iOS a restart is a page reload, which would remember it.
        this.#downloadedBundle?.clear();
        invoke?.("plugin:oc|restart_app");
    }

    stop() {
        this.#stopped = true;
        this.#poller?.stop();
    }
}
