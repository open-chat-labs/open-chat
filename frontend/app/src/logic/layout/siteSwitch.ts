// "Switch to desktop site" (the native tree's You → Appearance) and "Switch to mobile site" (the
// web's settings): the choice is stored on this device (configKeys.layoutOverride), and a reload of
// the same URL lets `selectLayout` pick again with it (main.ts).

import { configKeys } from "@client";
import {
    interfaceSwitchOffered,
    siteSwitchOffered,
    STARTUP_LAYOUT_CONTEXT,
    type InterfaceChoice,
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
    if (store(configKeys.layoutOverride, to)) window.location.reload();
}

/** The interface settings offer to switch to, or none. Call it while the component initialises. */
export function useInterfaceSwitch(): InterfaceChoice | undefined {
    const startup = getContext<StartupLayout | undefined>(STARTUP_LAYOUT_CONTEXT);
    return startup === undefined ? undefined : interfaceSwitchOffered(startup);
}

/**
 * "Use the classic interface" and "Use the new interface" (#11530): stores the choice on this device
 * and loads the app again. From `/`, since the old UIs don't have all of the new ones' paths
 * (/wallet, /profile_summary), and show "not found" for them.
 *
 * The native apps load the page again too, rather than restart: Android's restart ends the process
 * at once, before the WebView has written localStorage to disk. `beforeLoad` is for what has to be
 * undone in the shell, which outlives the page.
 */
export async function switchInterface(
    to: InterfaceChoice,
    beforeLoad?: () => Promise<void>,
): Promise<void> {
    if (!store(configKeys.interfaceChoice, to)) return;
    await beforeLoad?.();
    window.location.replace("/");
}

function store(key: string, value: string): boolean {
    try {
        localStorage.setItem(key, value);
        return true;
    } catch (err) {
        console.warn("Couldn't store the layout choice", err);
        return false;
    }
}
