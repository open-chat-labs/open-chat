// eslint-disable-next-line @typescript-eslint/ban-ts-comment
//@ts-ignore
BigInt.prototype.toJSON = function () {
    return this.toString();
};

import "./web-components/cashTag";
import "./web-components/customEmoji";
import "./web-components/profileLink";
import "./web-components/spoiler";

import { configKeys, dimensionsWidth, isTauriApp } from "@client";
import "svelte";
import { mount } from "svelte";
import {
    clearStartupBackground,
    setNativeTheme,
    writeLayoutCssVariables,
    writeNativeCssVariables,
} from "./theme/themes";
import { linkFonts } from "./utils/fonts";
import { isLandingPagePath } from "./utils/landingPagePaths";
import {
    interfaceChoiceOf,
    isNewTree,
    layoutOverrideOf,
    selectLayout,
    STARTUP_LAYOUT_CONTEXT,
    type LayoutInputs,
    type StartupLayout,
} from "./utils/layout";

// Picks the app variant once at startup (`selectLayout`, utils/layout.ts). The native Android build
// ships OC_MOBILE_LAYOUT=v2, so phones (viewport < 768px) always mount the mobile App
// (components_mobile). That is where the native cold-start machinery lives — reliable
// notification-tap routing, pending deep-link/tap consumption in Router.svelte, and the
// listeners-before-svelteReady sequencing (utils/native/nativeApp.ts). The v1 App (components)
// only renders on >=768px viewports (desktop web, large tablets) and intentionally does not
// implement that native cold-start routing.
//
// A build with OC_WEB_LAYOUT=v3 mounts the new web UI (src/web) instead of the v1 App on >=768px
// viewports, outside the native apps: it is for desktop widths only (web plan 10b). A build with
// OC_NATIVE_LAYOUT=v4 mounts the native tree (src/native) in the native apps and on phones instead
// of the mobile App; it takes over the native cold-start machinery. Both are opt-in per build while they are being built: the flags are
// build-time constants, so without one the conditions below are constant-false and the bundler
// leaves that tree out of the build.
//
// The trees are loaded with dynamic import() so that only the selected one is downloaded and parsed.
// The decision is made synchronously before any import starts, and the native side queues
// cold-start events until the App signals svelteReady, so deferring the mount by one chunk load is
// safe.
//
// The trees never swap live. A window resized across the line between the phone layout and the
// desktop one is offered a reload instead (`LayoutSwitchBanner`, logic/layout). For that, every tree
// gets what was mounted and what it was picked from as context (STARTUP_LAYOUT_CONTEXT).
const layoutInputs: LayoutInputs = {
    mobileLayoutFlag: import.meta.env.OC_MOBILE_LAYOUT,
    webLayoutFlag: import.meta.env.OC_WEB_LAYOUT,
    nativeLayoutFlag: import.meta.env.OC_NATIVE_LAYOUT,
    width: dimensionsWidth.value,
    coarsePointer: matchesMedia("(pointer: coarse)"),
    canHover: matchesMedia("(hover: hover)"),
    nativeApp: isTauriApp(),
    override: layoutOverrideOf(stored(configKeys.layoutOverride)),
    interfaceChoice: interfaceChoiceOf(stored(configKeys.interfaceChoice)),
    websitePage: isLandingPagePath(window.location.pathname),
};
const layout = selectLayout(layoutInputs);
const startupLayout: StartupLayout = { layout, inputs: layoutInputs };

function matchesMedia(query: string): boolean {
    return window.matchMedia?.(query).matches ?? false;
}

function stored(key: string): string | null {
    try {
        return localStorage.getItem(key);
    } catch {
        // without storage nothing was picked
        return null;
    }
}

const newTree = isNewTree(layout);
linkFonts(newTree ? import.meta.env.OC_WEB_FONTS_URL : import.meta.env.OC_APP_FONTS_URL);

if (layout === "v2") {
    setNativeTheme();
} else if (newTree) {
    writeLayoutCssVariables();
} else {
    writeNativeCssVariables();
}

if (layout === "v4") {
    // the native tree draws under the system bars and pads by the safe areas (--safe-*), which
    // env(safe-area-inset-*) only reports with viewport-fit=cover
    coverViewport();
}

function coverViewport(): void {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (meta !== null && !meta.content.includes("viewport-fit")) {
        meta.content = `${meta.content}, viewport-fit=cover`;
    }
}

const app = (
    import.meta.env.OC_NATIVE_LAYOUT === "v4" && layout === "v4"
        ? import("./native/App.svelte")
        : layout === "v2"
          ? import("./components_mobile/App.svelte")
          : import.meta.env.OC_WEB_LAYOUT === "v3" && layout === "v3"
            ? import("./web/App.svelte")
            : import("./components/App.svelte")
).then(({ default: App }) => {
    const mounted = mount(App, {
        target: document.body,
        context: new Map([[STARTUP_LAYOUT_CONTEXT, startupLayout]]),
    });
    clearStartupBackground();
    return mounted;
});

export default app;
