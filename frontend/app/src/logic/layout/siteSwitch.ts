// "Switch to desktop site" (the native tree's You → Appearance) and "Switch to mobile site" (the
// web's settings): the choice is stored on this device (configKeys.layoutOverride), and a reload of
// the same URL lets `selectLayout` pick again with it (main.ts).

import { configKeys } from "@client";
import {
    siteSwitchOffered,
    STARTUP_LAYOUT_CONTEXT,
    type LayoutOverride,
    type StartupLayout,
} from "@src/utils/layout";
import { getContext } from "svelte";

/**
 * The site settings offer to switch to, from the startup layout main.ts put in context, or none.
 * Call it while the component initialises.
 */
export function useSiteSwitch(): LayoutOverride | undefined {
    const startup = getContext<StartupLayout | undefined>(STARTUP_LAYOUT_CONTEXT);
    return startup === undefined ? undefined : siteSwitchOffered(startup);
}

/** Stores the choice on this device and reloads. Without storage there's nothing to reload into. */
export function switchSite(to: LayoutOverride): void {
    try {
        localStorage.setItem(configKeys.layoutOverride, to);
    } catch (err) {
        console.warn("Couldn't store the layout override", err);
        return;
    }
    window.location.reload();
}
