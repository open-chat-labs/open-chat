import { addPluginListener, type PluginListener } from "@tauri-apps/api/core";
import { getFontScale } from "tauri-plugin-oc-api";

// The phone's own text size (iOS's Dynamic Type, Android's font scale), which the native tree's
// --text-scale multiplies with the app's setting (textScaleOf). The apps report it
// (tauri-plugin-oc's getFontScale); the iOS app also sends each change. A browser, or a shell
// older than the command, reports nothing, and the scale stays 1.

const FONT_SCALE_CHANGE_EVENT = "font-scale-change";

function isScale(scale: number | undefined): scale is number {
    return scale !== undefined && Number.isFinite(scale) && scale > 0;
}

/**
 * Calls `onScale` with the app's font scale, now and on each change; never with one that isn't a
 * positive number. Only in the apps (`app`). Returns the teardown.
 */
export function followFontScale(app: boolean, onScale: (scale: number) => void): () => void {
    if (!app) return () => {};
    let following = true;
    let listener: PluginListener | undefined;
    void listen();
    return () => {
        following = false;
        void listener?.unregister();
    };

    async function listen() {
        // listening first, so a change between the two can't be missed
        try {
            const registered = await addPluginListener<{ scale?: number }>(
                "oc",
                FONT_SCALE_CHANGE_EVENT,
                ({ scale }) => {
                    if (following && isScale(scale)) onScale(scale);
                },
            );
            if (following) listener = registered;
            else void registered.unregister();
        } catch (err) {
            console.warn("Couldn't follow the font scale", err);
        }
        try {
            const scale = await getFontScale();
            if (following && isScale(scale)) onScale(scale);
        } catch {
            // an older shell: the scale stays 1
        }
    }
}
