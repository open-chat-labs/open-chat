import type { PluginListener } from "@tauri-apps/api/core";
import { isAndroidTauriApp, isIosTauriApp } from "@client";
import {
    setStatusAndNavBarSizesForNativeApp,
    updateAndroidInterfaceSizes,
} from "@stores/androidInterfaceSizes";
import { followWindowInsets, type WindowInsetChange } from "@utils/native/notification_channels";
import { followThemeInSystemBars } from "@utils/native/systemBarsStyle";
import { softKeyboard } from "./aboveKeyboard.svelte";
import type { NativeOs } from "./platform";

// The safe areas in the Android app. Its edge-to-edge WebView doesn't report
// env(safe-area-inset-*) reliably, so the shell reports the status and navigation bars' heights
// itself (the window-inset event), which the app keeps in androidInterfaceSizes and writes to
// --device-status-bar-height / --device-nav-height on <html>, as components_mobile does. The native
// tree's --safe-top / --safe-bottom take the larger of the two readings. The same event brings the
// soft keyboard's height (softKeyboard, for aboveKeyboard). The iOS app sends the same event, from
// the keyboard's frame; there only the keyboard's height is taken, since env(safe-area-inset-*)
// already gives the safe areas.

/** The Tauri app this is, if it's one. */
export function tauriApp(): NativeOs | undefined {
    return isIosTauriApp() ? "ios" : isAndroidTauriApp() ? "android" : undefined;
}

/** Whether the app reports the soft keyboard's height (window-inset-change): both apps do. */
export function reportsKeyboard(app: NativeOs | undefined): boolean {
    return app !== undefined;
}

/**
 * Follows what the app reports about its window on `root`: the system bars and the keyboard in
 * the Android app, the keyboard in the iOS app, nothing in a browser. Returns the teardown.
 */
export function followSystemInsets(root: HTMLElement, app: NativeOs | undefined): () => void {
    if (app === "android") return followAndroidSystemBars(root);
    if (reportsKeyboard(app)) return followInsets((data) => followKeyboard(data));
    return () => {};
}

export const ANDROID_SAFE_TOP =
    "max(env(safe-area-inset-top, 0px), var(--device-status-bar-height, 0px))";
export const ANDROID_SAFE_BOTTOM =
    "max(env(safe-area-inset-bottom, 0px), var(--device-nav-height, 0px))";

/** Follows the Android app's system bars into the safe areas on `root`. Returns the teardown. */
function followAndroidSystemBars(root: HTMLElement): () => void {
    // the last sizes reported, in case the WebView was reloaded without an inset change
    setStatusAndNavBarSizesForNativeApp();
    root.style.setProperty("--safe-top", ANDROID_SAFE_TOP);
    root.style.setProperty("--safe-bottom", ANDROID_SAFE_BOTTOM);
    // their icons, dark over the light theme
    const stopFollowingTheme = followThemeInSystemBars();

    const stopFollowingInsets = followInsets((data) => {
        updateAndroidInterfaceSizes(data.statusBarHeightDp, data.navHeightDp);
        followKeyboard(data);
    });

    return () => {
        stopFollowingInsets();
        stopFollowingTheme();
        root.style.removeProperty("--safe-top");
        root.style.removeProperty("--safe-bottom");
    };
}

function followKeyboard(data: WindowInsetChange): void {
    softKeyboard.follow(data.isKeyboardOpen, data.keyboardHeightDp);
}

/** Calls `handler` with the app's window insets, now and on each change. Returns the teardown. */
function followInsets(handler: (data: WindowInsetChange) => void): () => void {
    let listener: PluginListener | undefined;
    let following = true;
    void listen();
    return () => {
        following = false;
        void listener?.unregister();
    };

    async function listen() {
        try {
            const registered = await followWindowInsets(handler);
            if (following) listener = registered;
            else void registered.unregister();
        } catch (err) {
            console.error("Couldn't follow the window insets", err);
        }
    }
}
