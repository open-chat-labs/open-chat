import { isLandingPagePath } from "./landingPagePaths";

export type AppLayout = "v1" | "v2" | "v3" | "v4";

/** The device's own pick between the native tree and the desktop site, kept in this browser. */
export type LayoutOverride = "mobile" | "desktop";

/** Which UI the user picked on this device (#11530): nothing stored is the new one. */
export type InterfaceChoice = "classic" | "new";

/** What `selectLayout` decides from, all read once at load (main.ts). */
export type LayoutInputs = {
    /** OC_MOBILE_LAYOUT: "v2" mounts components_mobile on narrow viewports. */
    mobileLayoutFlag: string | undefined;
    /** OC_WEB_LAYOUT: "v3" mounts the new web UI (src/web) on wide viewports. */
    webLayoutFlag: string | undefined;
    /** OC_NATIVE_LAYOUT: "v4" mounts the native tree (src/native) in the apps and on phones. */
    nativeLayoutFlag: string | undefined;
    /** The viewport's width in CSS pixels. */
    width: number;
    /** `(pointer: coarse)`: the primary pointer is a finger. */
    coarsePointer: boolean;
    /** `(hover: hover)`: the primary pointer can hover. */
    canHover: boolean;
    /** In one of the Tauri apps. */
    nativeApp: boolean;
    /** "Switch to desktop site / mobile site", if the user picked one on this device. */
    override: LayoutOverride | undefined;
    /** "Use the classic interface", if the user picked it on this device. */
    interfaceChoice: InterfaceChoice;
    /** The URL is one of the website's own pages (Landing, Learn, the terms …: isWebsitePage). */
    websitePage: boolean;
};

// Below this a viewport is narrow (the `mobileWidth` store's line).
export const NARROW_WIDTH = 768;
// Tablet landscape: a touch-first viewport this wide or wider gets the desktop site.
export const TABLET_LANDSCAPE_WIDTH = 1024;

// Picks the app variant once at startup; resizing never swaps trees (#10366). A window resized
// across the line is offered a reload instead (`layoutSwitchAt`, web plan 10b).
//
// Without OC_NATIVE_LAYOUT (every build until the cutover, N15), as before: the native Android build
// ships OC_MOBILE_LAYOUT=v2, so phones (viewport < 768px) always get "v2" (components_mobile). A
// build with OC_WEB_LAYOUT=v3 gets the new web UI ("v3", src/web) on viewports of 768px and up. It
// is for desktop widths only (web plan 10b), so narrower viewports keep getting the old mobile UI
// ("v2" with that flag, else "v1") until the native tree takes over (N15). Nor does it handle the
// native apps' events, so the native apps (which take the web build over the air) keep getting the
// existing apps too. Everything else gets "v1" (components).
//
// With OC_NATIVE_LAYOUT=v4 the native tree ("v4", src/native) takes over from components_mobile:
// - the Tauri apps always get it;
// - a browser gets it on a phone or a tablet in portrait: a touch-first device (coarse pointer, no
//   hover) below tablet-landscape width, or any narrow viewport that isn't a desktop pointer's (so a
//   phone that claims hover still counts). A narrow desktop window (a fine pointer that hovers) stays
//   on the desktop site, as decided under #10366. Whether it should get the native tree instead, now
//   that the new web UI has no narrow layout (web plan 10b), is the user's open question;
// - "Switch to desktop site / mobile site" (`override`) beats the automatic rule in a browser,
//   except that a phone's pick of the desktop site counts for nothing: the desktop site has no
//   narrow layout, so its "Switch to mobile site" would be out of reach there (#10833);
// - the website's own pages (`websitePage`) are the desktop site's in any browser: the native tree
//   has no screen for them (the apps open them in the default browser, native/shell/onWeb), and
//   the desktop site shows them at any width. Going between them and the app in a browser that
//   gets the native tree loads the page again (`loadsAnotherTree`). "/" is one of them for someone
//   signed out, who gets the home page there (#11247), and the app's for anyone else.
// The desktop site is the new web UI in a build with it, else components.
//
// Someone who picked the classic interface (`interfaceChoice`, #11530) gets what a build without
// either new UI gives them: the two flags count as off, and so the override does nothing.
export function selectLayout(inputs: LayoutInputs): AppLayout {
    const { mobileLayoutFlag, nativeApp } = inputs;
    const classic = inputs.interfaceChoice === "classic";
    const webLayoutFlag = classic ? undefined : inputs.webLayoutFlag;
    const nativeLayoutFlag = classic ? undefined : inputs.nativeLayoutFlag;
    const narrow = inputs.width < NARROW_WIDTH;
    if (nativeLayoutFlag === "v4") {
        if (nativeApp || (!inputs.websitePage && prefersNative(inputs))) return "v4";
        return webLayoutFlag === "v3" ? "v3" : "v1";
    }
    if (mobileLayoutFlag === "v2" && narrow) return "v2";
    if (webLayoutFlag === "v3" && !narrow && !nativeApp) return "v3";
    return "v1";
}

/**
 * Whether the URL is one of the website's own pages: its paths, and "/" for someone signed out, who
 * gets the home page there (#11247). `signedIn` is known by a hint at load (signedInHere).
 */
export function isWebsitePage(pathname: string, signedIn: boolean): boolean {
    return pathname === "/" ? !signedIn : isLandingPagePath(pathname);
}

// Whether a browser gets the native tree rather than the desktop site
function prefersNative({ width, coarsePointer, canHover, override }: LayoutInputs): boolean {
    if (override === "mobile") return true;
    if (override === "desktop" && width >= NARROW_WIDTH) return false;
    const touchFirst = coarsePointer && !canHover;
    return (
        (touchFirst && width < TABLET_LANDSCAPE_WIDTH) ||
        (width < NARROW_WIDTH && !isDesktopPointer({ coarsePointer, canHover }))
    );
}

// A fine pointer that hovers: a mouse or a trackpad, so a window someone can resize
function isDesktopPointer({
    coarsePointer,
    canHover,
}: Pick<LayoutInputs, "coarsePointer" | "canHover">) {
    return !coarsePointer && canHover;
}

/** A stored layout override, or none for nothing stored or a value that isn't one. */
export function layoutOverrideOf(stored: string | null | undefined): LayoutOverride | undefined {
    return stored === "mobile" || stored === "desktop" ? stored : undefined;
}

/** The stored interface choice: the new one for nothing stored or a value that isn't one. */
export function interfaceChoiceOf(stored: string | null | undefined): InterfaceChoice {
    return stored === "classic" ? "classic" : "new";
}

/** The tree main.ts mounted and what it picked it from. Every tree gets it as context. */
export type StartupLayout = { layout: AppLayout; inputs: LayoutInputs };

/**
 * The site settings offer to switch this browser to ("Switch to desktop site / mobile site"): the
 * other one, if storing it as the override would mount another tree in the app, and that tree is a
 * new one, whose settings offer the switch back (the old desktop tree's don't). None in the apps,
 * or in a build without the native tree, where the override changes nothing.
 */
export function siteSwitchOffered({ layout, inputs }: StartupLayout): LayoutOverride | undefined {
    const other: LayoutOverride = layout === "v4" ? "desktop" : "mobile";
    // settings are the app's, wherever the page was loaded
    const next = selectLayout({ ...inputs, websitePage: false, override: other });
    return next !== layout && isNewTree(next) ? other : undefined;
}

/**
 * The interface settings offer to switch to (#11530): the classic one in a new tree, and the new
 * one in an old tree, if the classic choice is what keeps this device from it. So a build without
 * the new UIs offers neither.
 */
export function interfaceSwitchOffered({
    layout,
    inputs,
}: StartupLayout): InterfaceChoice | undefined {
    if (isNewTree(layout)) return "classic";
    const next = selectLayout({ ...inputs, websitePage: false, interfaceChoice: "new" });
    return isNewTree(next) ? "new" : undefined;
}

export const STARTUP_LAYOUT_CONTEXT = "startupLayout";

/** Which tree a reload would switch to: the phone layout or the desktop one. */
export type LayoutSwitch = "phone" | "desktop";

// What a reload at `width` would switch to, if it would mount another tree than the one loaded.
// Only switches to or from a new tree count (src/web, src/native): a build without them behaves as
// before, and the native apps never switch. Nor does anything but a desktop pointer's window: on a
// phone or a tablet the width changes when the device is turned, and a phone turned to landscape
// (844px) must not be offered the desktop layout. The tree picked at load stays there, as it did
// before 10b. The way is the way the window went: narrower is towards the phone layout.
export function layoutSwitchAt(
    { layout, inputs }: StartupLayout,
    width: number,
): LayoutSwitch | undefined {
    if (inputs.nativeApp || !isDesktopPointer(inputs)) return undefined;
    const next = selectLayout({ ...inputs, width });
    if (next === layout || !(isNewTree(next) || isNewTree(layout))) return undefined;
    return width < inputs.width ? "phone" : "desktop";
}

/**
 * Whether going to `pathname` takes a page load, because `selectLayout` gives it to another tree
 * than the one loaded: in a browser that gets the native tree, between the website's own pages
 * and the app. Anywhere else the tree loaded routes it. `signedIn`: as the next load would see it
 * (signedInHere), so the two agree.
 */
export function loadsAnotherTree(
    { layout, inputs }: StartupLayout,
    pathname: string,
    signedIn: boolean,
): boolean {
    return selectLayout({ ...inputs, websitePage: isWebsitePage(pathname, signedIn) }) !== layout;
}

/** Whether a layout is one of the new trees: the new web UI (src/web) or the native tree (src/native). */
export function isNewTree(layout: AppLayout): boolean {
    return layout === "v3" || layout === "v4";
}
