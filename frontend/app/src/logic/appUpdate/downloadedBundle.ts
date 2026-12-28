// The over-the-air bundle that's downloaded and waiting for a restart, for as long as the web view
// lives (#11441). The page forgets it when it reloads, and then the shell only says there's nothing
// to download. sessionStorage lasts as long as it's true: a page reload keeps it, and so does the
// bundle being served, while a new process starts on the new bundle and without it.

import { Version } from "@client";
import type { DownloadedBundle } from "@src/utils/version.svelte";

const KEY = "openchat_downloaded_bundle";

// Storage that can't be used only means that the row doesn't come back after a page reload
function attempt<T>(use: () => T): T | undefined {
    try {
        return use();
    } catch (err) {
        console.warn("Couldn't use sessionStorage for the downloaded bundle", err);
        return undefined;
    }
}

export const downloadedBundle: DownloadedBundle = {
    get(): Version | undefined {
        const version = attempt(() => sessionStorage.getItem(KEY));
        return version ? Version.parse(version) : undefined;
    },
    set(version: Version): void {
        attempt(() => sessionStorage.setItem(KEY, version.toText()));
    },
    clear(): void {
        attempt(() => sessionStorage.removeItem(KEY));
    },
};
