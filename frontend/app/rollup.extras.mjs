//* Extra functionality provided to Rollup and Vite for prod/test/dev builds!
import dotenv from "dotenv";
import fs from "fs-extra";
import { sha256 } from "js-sha256";
import path, { dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
export const __dirname = dirname(__filename);

// Sass relevant files & directives
export const mixins = path.join(__dirname, "src", "styles", "mixins.scss");
export const sassModulesAndMixins = `@use 'sass:math'; @use 'sass:map'; @use '${mixins}' as *;`;

// Generates content security policy (CSP) hash for the provided entry
function generateCspHashValue(text) {
    const hash = sha256.update(text).arrayBuffer();
    const base64 = Buffer.from(hash).toString("base64");
    return `'sha256-${base64}'`;
}

// frame-src is scheme-only rather than an origin list because external content channels
// (ExternalContent.svelte) frame whatever https url a community owner sets. Known framed
// origins: openchat.daily.co (video calls), maker.memefighter.app (MemeBuilder),
// www.youtube.com and docs.google.com (blog/whitepaper embeds), player.twitch.tv and
// clips.twitch.tv (TwitchPlayer, a Twitch link's player in a message), www.googletagmanager.com
// (noscript GTM). `https:` still blocks javascript:, data:, blob: and http frames. `'self'` is
// for the Architecture page, which frames the canister map served beside the app at /canisters
// (CanisterMapFrame.svelte), on local http builds too. Development builds also allow http frames
// from this machine, for a bot's mini app run locally (utils/miniApp.ts).
// img-src, media-src and the native-only connect-src `asset: *` are out of scope of #9338.
// `isNative` is passed explicitly for the OTA bundles, which are built by the website build.
export function generateCspForScripts(
    inlineScripts,
    development,
    isNative = process.env.OC_APP_TYPE === "android" || process.env.OC_APP_TYPE === "ios",
) {
    const cspHashValues = inlineScripts.map(generateCspHashValue);
    const production = !development;
    const csp = `
        default-src 'self';
        img-src * 'self' data: blob:${isNative && development ? ` ${process.env.OC_IC_URL}` : ""}${isNative ? " asset: http://asset.localhost content: *" : ""};
        media-src * 'self' data: blob:${isNative && development ? ` ${process.env.OC_IC_URL}` : ""}${isNative ? " asset: http://asset.localhost content: *" : ""};
        style-src 'self' 'unsafe-inline' https://fonts.googleapis.com/ https://cdnjs.cloudflare.com/;
        style-src-elem 'self' 'unsafe-inline' https://fonts.googleapis.com/ https://cdnjs.cloudflare.com/;
        font-src 'self' https://fonts.gstatic.com/ data:;
        frame-src 'self' https:${development ? " http://localhost:* http://127.0.0.1:* http://*.localhost:*" : ""};
        object-src 'none';
        base-uri 'self';
        form-action 'self';${production ? "\nupgrade-insecure-requests;" : ""}
        script-src 'self' https://www.instagram.com https://scripts.wobbl3.com/ https://api.rollbar.com/api/ ${cspHashValues.join(" ")} ${development ? "http://localhost:* http://127.0.0.1:*" : ""};
        connect-src 'self'${development ? " ws: http: https://*.daily.co wss://*.daily.co" : ""}${production || isNative ? " wss: https:" : ""}${isNative ? " ipc: http://ipc.localhost http://asset.localhost asset: *" : ""};`;

    return csp;
}

// Set up environment
export function initEnv() {
    dotenv.config({ path: path.join(__dirname, "../.env") });

    const dfxNetwork = process.env.OC_DFX_NETWORK;

    if (dfxNetwork) {
        const dfxJsonPath = path.join(__dirname, "../..", "dfx.json");
        const dfxJson = JSON.parse(fs.readFileSync(dfxJsonPath));
        // OC_CANISTER_IDS_PATH: another replica's canisters, such as the e2e suite's (frontend/e2e)
        const canisterPath =
            process.env.OC_CANISTER_IDS_PATH ??
            (dfxJson["networks"][dfxNetwork]["type"] === "persistent"
                ? path.join(__dirname, "../..", "canister_ids.json")
                : path.join(__dirname, "../..", ".dfx", dfxNetwork, "canister_ids.json"));

        if (fs.existsSync(canisterPath)) {
            const canisters = JSON.parse(fs.readFileSync(canisterPath));
            process.env.OC_TRANSLATIONS_CANISTER = canisters.translations[dfxNetwork];
            process.env.OC_USER_INDEX_CANISTER = canisters.user_index[dfxNetwork];
            process.env.OC_GROUP_INDEX_CANISTER = canisters.group_index[dfxNetwork];
            process.env.OC_NOTIFICATIONS_CANISTER = canisters.notifications_index[dfxNetwork];
            process.env.OC_IDENTITY_CANISTER = canisters.identity[dfxNetwork];
            process.env.OC_ONLINE_CANISTER = canisters.online_users[dfxNetwork];
            process.env.OC_DAILY_PUZZLE_CANISTER = canisters.daily_puzzle?.[dfxNetwork] ?? "";
            process.env.OC_PROPOSALS_BOT_CANISTER = canisters.proposals_bot[dfxNetwork];
            process.env.OC_AIRDROP_BOT_CANISTER = canisters.airdrop_bot?.[dfxNetwork] ?? "";
            process.env.OC_STORAGE_INDEX_CANISTER = canisters.storage_index[dfxNetwork];
            process.env.OC_REGISTRY_CANISTER = canisters.registry[dfxNetwork];
            process.env.OC_SIGN_IN_WITH_EMAIL_CANISTER = canisters.sign_in_with_email[dfxNetwork];
            process.env.OC_SIGN_IN_WITH_ETHEREUM_CANISTER =
                canisters.sign_in_with_ethereum[dfxNetwork];
            process.env.OC_SIGN_IN_WITH_SOLANA_CANISTER = canisters.sign_in_with_solana[dfxNetwork];
            process.env.OC_ONESEC_FORWARDER_CANISTER = "lsoct-pyaaa-aaaar-boahq-cai";
            process.env.OC_ONESEC_MINTER_CANISTER = "5okwm-giaaa-aaaar-qbn6a-cai";

            console.log("TranslationsCanisterId: ", process.env.OC_TRANSLATIONS_CANISTER);
            console.log("UserIndexCanisterId: ", process.env.OC_USER_INDEX_CANISTER);
            console.log("GroupIndexCanisterId: ", process.env.OC_GROUP_INDEX_CANISTER);
            console.log("NotificationsCanisterId: ", process.env.OC_NOTIFICATIONS_CANISTER);
            console.log("IdentityCanisterId: ", process.env.OC_IDENTITY_CANISTER);
            console.log("OnlineCanisterId: ", process.env.OC_ONLINE_CANISTER);
            console.log("ProposalsBotCanisterId: ", process.env.OC_PROPOSALS_BOT_CANISTER);
            console.log("AirdropBotCanisterId: ", process.env.OC_AIRDROP_BOT_CANISTER);
            console.log("StorageIndex: ", process.env.OC_STORAGE_INDEX_CANISTER);
            console.log("Registry: ", process.env.OC_REGISTRY_CANISTER);
            console.log("SignInWithEmail: ", process.env.OC_SIGN_IN_WITH_EMAIL_CANISTER);
            console.log("SignInWithEthereum: ", process.env.OC_SIGN_IN_WITH_ETHEREUM_CANISTER);
            console.log("SignInWithSolana: ", process.env.OC_SIGN_IN_WITH_SOLANA_CANISTER);
            console.log("OneSecForwarder: ", process.env.OC_ONESEC_FORWARDER_CANISTER);
            console.log("OneSecMinter: ", process.env.OC_ONESEC_MINTER_CANISTER);
        } else {
            console.log(
                "Couldn't find canisters JSON at: ",
                canisterPath,
                ". Falling back to original env vars.",
            );
        }
    } else {
        console.log(
            "OC_DFX_NETWORK env var not set, cannot load correct canisterIds, falling back to original env vars.",
        );
    }

    const build_env = process.env.OC_BUILD_ENV;
    const production = build_env === "production";
    const development = build_env === "development";
    const env = process.env.NODE_ENV ?? (development ? "development" : "production");
    const version = process.env.OC_WEBSITE_VERSION;

    if (!development && !version) {
        throw Error("OC_WEBSITE_VERSION environment variable not set");
    }
    if (production && !process.env.OC_ROLLBAR_ACCESS_TOKEN) {
        throw Error("OC_ROLLBAR_ACCESS_TOKEN environment variable not set");
    }
    if (production && !process.env.OC_USERGEEK_APIKEY) {
        throw Error("OC_USERGEEK_APIKEY environment variable not set");
    }
    if (production && !process.env.OC_METERED_APIKEY) {
        throw Error("OC_METERED_APIKEY environment variable not set");
    }
    if (production && !process.env.OC_VAPID_PUBLIC_KEY) {
        throw Error("OC_VAPID_PUBLIC_KEY environment variable not set");
    }

    process.env.OC_SERVICE_WORKER_PATH = `/service_worker.js?v=${version}`;

    console.log("BUILD_ENV", build_env);
    console.log("ENV", env);
    console.log("OC_INTERNET IDENTITY URL", process.env.OC_INTERNET_IDENTITY_URL);
    console.log("OC_INTERNET IDENTITY CANISTER", process.env.OC_INTERNET_IDENTITY_CANISTER_ID);
    console.log("OC_NFID URL", process.env.OC_NFID_URL);
    console.log("OC_VERSION", version ?? "undefined");
    console.log("OC_SERVICE WORKER PATH", process.env.OC_SERVICE_WORKER_PATH);

    return {
        env,
        build_env,
        production,
        development,
        version,
        dfxNetwork,
    };
}

const DESKTOP_APP_ROOT = "/src/components/App.svelte";
const MOBILE_APP_ROOT = "/src/components_mobile/App.svelte";
const WEB_APP_ROOT = "/src/web/App.svelte";
const NATIVE_APP_ROOT = "/src/native/App.svelte";

// The ways the app can start, and the modules each one starts from: main.ts picks a tree and loads
// its App, which in the new trees then loads its first screens. For a user those are nearly always
// the chat list and a conversation, with the skeletons that stand in for them; for a visitor who
// has never signed in, the website's pages, or the native tree's start screen (App has it). The
// legacy trees' App imports its screens itself.
const STARTS = {
    desktop: { tree: "desktop", roots: [DESKTOP_APP_ROOT] },
    mobile: { tree: "mobile", roots: [MOBILE_APP_ROOT] },
    webUser: {
        tree: "web",
        roots: [
            WEB_APP_ROOT,
            "/src/web/features/chats/ChatsScreen.svelte",
            "/src/web/features/conversation/ConversationScreen.svelte",
            "/src/web/features/app/skeletons/ChatsSkeleton.svelte",
            "/src/web/features/app/skeletons/ConversationRegionSkeleton.svelte",
            "/src/web/features/app/skeletons/ThreadRegionSkeleton.svelte",
        ],
    },
    webVisitor: {
        tree: "web",
        roots: [WEB_APP_ROOT, "/src/web/features/marketing/MarketingScreen.svelte"],
    },
    nativeUser: {
        tree: "native",
        roots: [
            NATIVE_APP_ROOT,
            "/src/native/features/chats/ChatsScreen.svelte",
            "/src/native/features/conversation/ConversationScreen.svelte",
        ],
    },
    nativeVisitor: { tree: "native", roots: [NATIVE_APP_ROOT] },
};

const LEGACY_TREES = new Set(["desktop", "mobile"]);

// The chunk of each module some start needs, worked out once per build. Reset by
// resetManualChunksCache below, so that watch-mode rebuilds start again.
let startupChunks = undefined;

const isDependency = (id) => /node_modules|\/component-lib\/|^\0/.test(id);

// Groups the modules the starts need by exactly which of them need each one: what only the web
// tree's user needs is one chunk, what they share with the native tree's is another, and so on. So
// each start downloads all it needs and nothing it doesn't, in a few chunks the startup script can
// ask for at once. Left to itself Rollup makes a chunk for every combination of lazy screens that
// share a module, which was 130 requests before a chat showed.
//
// A module's imports are needed by at least the starts it is, so these chunks can't import each
// other in a circle. Dependencies are kept apart from the app's own code, which changes with every
// release, so that they stay cached from one to the next.
//
// A module some other tree uses too, but not to start, is grouped apart, or one of that tree's
// screens would bring the whole of the group with it. What only the legacy trees start with is too
// much to bring even so, and is left to Rollup.
//
// `built` is the trees the build has. The others' modules are still in Rollup's graph, which drops
// them only once the chunks are made.
export function groupStartupModules(moduleIds, getModuleInfo, built) {
    const ids = [...moduleIds];
    const reachable = (roots, lazily) => {
        const seen = new Set();
        const queue = [...roots];
        while (queue.length > 0) {
            const id = queue.pop();
            if (seen.has(id)) continue;
            seen.add(id);
            const info = getModuleInfo(id);
            queue.push(...(info?.importedIds ?? []));
            if (lazily) queue.push(...(info?.dynamicallyImportedIds ?? []));
        }
        return seen;
    };
    const starts = Object.entries(STARTS)
        .filter(([, { tree }]) => built.includes(tree))
        .map(([name, { tree, roots: paths }]) => {
            const roots = ids.filter((id) => paths.some((path) => id.endsWith(path)));
            return { name, tree, roots, needs: reachable(roots, false) };
        });
    const trees = [...new Set(starts.map((s) => s.tree))].map((tree) => {
        const roots = starts.filter((s) => s.tree === tree).flatMap((s) => s.roots);
        return { tree, uses: reachable(roots, true) };
    });
    const chunks = new Map();
    const assign = (id, group) => chunks.set(id, isDependency(id) ? `vendor-${group}` : group);

    // every start has what main.ts needs
    const entries = ids.filter((id) => getModuleInfo(id)?.isEntry);
    for (const id of reachable(entries, false)) assign(id, "main");

    for (const id of new Set(starts.flatMap((s) => [...s.needs]))) {
        if (chunks.has(id)) continue;
        const neededBy = starts.filter((s) => s.needs.has(id));
        const startsIn = new Set(neededBy.map((s) => s.tree));
        // the trees which use it, but only on a screen opened later
        const later = trees.filter((t) => !startsIn.has(t.tree) && t.uses.has(id));
        if (later.length > 0 && [...startsIn].every((tree) => LEGACY_TREES.has(tree))) continue;
        const names = [...neededBy.map((s) => s.name), ...later.map((t) => `${t.tree}Later`)];
        assign(id, names.join("-"));
    }

    // What more than one of the new trees' later screens and dialogs share
    const shared = new Map();
    for (const entry of ids.filter((id) => getModuleInfo(id)?.dynamicImporters.length > 0)) {
        for (const id of reachable([entry], false)) shared.set(id, shared.has(id));
    }
    for (const [id, isShared] of shared) {
        if (!isShared || chunks.has(id) || isDependency(id)) continue;
        const usedBy = trees.filter((t) => t.uses.has(id)).map((t) => t.tree);
        if (usedBy.length > 0 && !usedBy.some((tree) => LEGACY_TREES.has(tree))) {
            assign(id, `screens-${usedBy.join("-")}`);
        }
    }
    return chunks;
}

function builtTrees() {
    return [
        ...LEGACY_TREES,
        ...(webLayoutFlag() === "v3" ? ["web"] : []),
        ...(nativeLayoutFlag() === "v4" ? ["native"] : []),
    ];
}

// The other modules are left to Rollup, which puts them with the lazy chunks that import them
export function manualChunks(id, { getModuleIds, getModuleInfo }) {
    startupChunks ??= groupStartupModules(getModuleIds(), getModuleInfo, builtTrees());
    return startupChunks.get(id);
}

// Rollup plugin that clears the manualChunks cache before every build.  Add it to the
// plugins array in rollup.config.mjs so watch-mode rebuilds start with a fresh cache.
export function resetManualChunksCache() {
    return {
        name: "reset-manual-chunks-cache",
        buildStart() {
            startupChunks = undefined;
        },
    };
}

// Every chunk which `chunk` statically imports, directly or transitively: what the browser has to
// fetch before it can run `chunk`, which it otherwise only discovers one level at a time.
function staticImports(chunk, chunksByFileName, found = new Set()) {
    for (const fileName of chunk.imports) {
        const imported = chunksByFileName.get(fileName);
        if (imported !== undefined && !found.has(fileName)) {
            found.add(fileName);
            staticImports(imported, chunksByFileName, found);
        }
    }
    return found;
}

// Whether the page is in one of the native apps (isTauriApp in openchat-shared's utils/tauri.ts),
// which take the web build over the air and don't get the new web UI
const IS_NATIVE_APP = `("__TAURI_INTERNALS__" in window || location.protocol === "tauri:")`;

// Whether a build with the new web UI mounts it (`selectLayout` in utils/layout.ts). Only a guess:
// the width can change before main.ts reads it, and an Android webview may not have its Tauri
// globals yet. A wrong guess costs a wasted download, since main.ts goes by its own reading.
const MOUNTS_WEB_LAYOUT = `(window.innerWidth >= 768 && !${IS_NATIVE_APP})`;

// Whether a build with the native tree mounts it (`selectLayout` in utils/layout.ts, the v4 branch):
// always in the apps, then the user's stored "desktop site / mobile site", then a touch-first viewport
// below tablet-landscape width or a narrow one that isn't a desktop pointer's. Like the web layout's,
// only a guess: main.ts goes by its own reading.
const MOUNTS_NATIVE_LAYOUT = `(function () {
        if (${IS_NATIVE_APP}) return true;
        var override;
        try {
            override = localStorage.getItem("openchat_layout_override");
        } catch (e) {}
        if (override === "mobile" || override === "desktop") return override === "mobile";
        var media = function (query) {
            return !!(window.matchMedia && window.matchMedia(query).matches);
        };
        var coarse = media("(pointer: coarse)");
        var hover = media("(hover: hover)");
        var width = window.innerWidth;
        return (coarse && !hover && width < 1024) || (width < 768 && !(!coarse && hover));
    })()`;

// Whether the page is the website's home page: "/" for someone signed out (`isWebsitePage` in
// utils/layout.ts), which a browser shows in the desktop site. `signedIn` is the script's.
const HOME_PAGE = `(!signedIn && location.pathname === "/" && !${IS_NATIVE_APP})`;

// Whether the user picked the classic interface (`interfaceChoiceOf` in utils/layout.ts), which counts
// both new UIs as left out of the build
const PICKED_CLASSIC = `(function () {
        try {
            return localStorage.getItem("openchat_interface") === "classic";
        } catch (e) {
            return false;
        }
    })()`;

// The fonts of the existing App trees and of the new web UI (src/web). Built in as
// import.meta.env.OC_APP_FONTS_URL / OC_WEB_FONTS_URL for main.ts.
export const APP_FONTS_URL =
    "https://fonts.googleapis.com/css2?family=Press+Start+2P&family=Manrope:wght@400;500;700&family=Roboto:wght@200;300;400;700&display=swap";
export const WEB_FONTS_URL =
    "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap";

// Neither is linked from index.html. A stylesheet the parser finds in the <head> holds back every
// script after it, the entry module included, until it has loaded, so the app could not start
// before Google had answered, even with all of its own files cached. The startup script asks for
// the fonts instead, as a stylesheet for print until it has loaded: one a script adds holds
// nothing back in Chromium, but in WebKit (Safari, every browser on iOS, the iOS app) any
// stylesheet that applies to the screen does. main.ts makes sure of the fonts of the tree it
// mounts (utils/fonts.ts). Both new trees use the web fonts.

// The template <profile-link> (web-components/profileLink.ts) copies its inline style from: one
// copy for both builds' HTML (index.html through vite, the production page in rollup.config.mjs).
// Its weight is --msg-link-weight, which only the new UIs set (semibold, as their message links);
// the old UIs don't, so their mentions stay bold (700).
export const PROFILE_LINK_TEMPLATE = `<template id="profile-link-template" style="cursor: pointer; font-weight: var(--msg-link-weight, 700); text-decoration: underline;"></template>`;

// OC_WEB_LAYOUT as the build sees it. Native builds leave the new web UI out whatever it says: the
// new UI doesn't handle the native apps' events yet (it never signals `svelteReady`).
export function webLayoutFlag() {
    const nativeBuild = process.env.OC_APP_TYPE === "android" || process.env.OC_APP_TYPE === "ios";
    return nativeBuild ? "" : (process.env.OC_WEB_LAYOUT ?? "");
}

// OC_NATIVE_LAYOUT as the build sees it: "v4" builds in the native tree (src/native), for the apps
// (native builds and the web build they take over the air) and phones' browsers alike.
export function nativeLayoutFlag() {
    return process.env.OC_NATIVE_LAYOUT ?? "";
}

// What index.html paints behind a dark theme until the app's own styles arrive: the background of
// the default dark theme (theme/defaultDark.ts), which is near enough to every dark theme's.
export const STARTUP_DARK_BACKGROUND = "#1b1c21";

// The inline script which gets the rest of the startup path downloading while the entry chunks are
// still in flight. Left to itself the browser discovers that path one round trip at a time: the
// entry chunks import the App chunk, which imports its shared chunks, and running that asks for
// the locale and only then starts the worker.
//
// First it paints the page dark if the theme last used was a dark one (themes.ts records it).
// On a first visit it goes by what the app will default to: dark on the mobile layout, and the
// OS preference otherwise. Without this the page stays white until the app's styles have been
// downloaded and run.
//
// It has to be a script rather than <link> tags because which App tree and which locale get loaded
// is only known in the browser. Both choices mirror what the app goes on to do (`selectLayout` in
// utils/layout.ts and `getStoredLocale` in i18n/i18n.ts); if they ever disagree the cost is a
// wasted download, not a broken page.
// `webLayout` is whether the build has the new web UI (OC_WEB_LAYOUT=v3) and `nativeLayout` whether
// it has the native tree (OC_NATIVE_LAYOUT=v4); without them there is no such chunk to preload.
export function generateStartupScript({
    chunks,
    version,
    mobileLayout,
    webLayout = false,
    nativeLayout = false,
}) {
    const chunksByFileName = new Map(chunks.map((c) => [c.fileName, c]));
    const entry = chunks.find((c) => c.isEntry);
    // The entry's own imports are preloaded by <link> tags, which the preload scanner can see
    const alreadyPreloaded = staticImports(entry, chunksByFileName);

    const startChunks = (start) => {
        const files = new Set();
        for (const root of STARTS[start].roots) {
            const chunk = chunks.find((c) => c.moduleIds.some((id) => id.endsWith(root)));
            if (chunk === undefined) {
                throw new Error(`No chunk found for ${root}, so it cannot be preloaded`);
            }
            files.add(chunk.fileName);
            staticImports(chunk, chunksByFileName, files);
        }
        return JSON.stringify([...files].filter((f) => !alreadyPreloaded.has(f)));
    };

    const localeChunks = (pattern) =>
        Object.fromEntries(
            chunks.flatMap((c) =>
                c.moduleIds.flatMap((id) => {
                    const locale = id.match(pattern)?.[1];
                    return locale !== undefined ? [[locale, c.fileName]] : [];
                }),
            ),
        );
    const locales = localeChunks(/\/src\/i18n\/(\w+)\.json$/);
    // @openchat/ui's strings for a locale, loaded with the app's by the v3 trees (its English is
    // bundled)
    const uiLocales = localeChunks(/\/openchat-ui\/src\/lib\/i18n\/(\w+)\.json$/);
    if (locales.en === undefined) {
        throw new Error("No chunk found for the en locale, so it cannot be preloaded");
    }

    // A head <link> for the fonts of the tree the build is likely to mount, so they're asked for
    // while the entry chunks are still in flight. main.ts links the right ones anyway.
    // For print until it has loaded: WebKit holds every later script back, the entry included, for
    // a stylesheet that applies to the screen, whoever added it.
    const fontsHint = `var fonts = document.createElement("link");
    fonts.rel = "stylesheet";
    fonts.media = "print";
    fonts.onload = function () {
        fonts.onload = null;
        fonts.media = "all";
    };
    fonts.href = web || native ? ${JSON.stringify(WEB_FONTS_URL)} : ${JSON.stringify(APP_FONTS_URL)};
    document.head.appendChild(fonts);`;

    // The trees as selectLayout picks them: with the native tree in the build, a browser that doesn't
    // get it gets the desktop site (the new web UI if the build has it), whatever its width
    const mobile = `${mobileLayout} === "v2" && narrow`;
    const mounts = nativeLayout
        ? {
              native: `!classic && !${HOME_PAGE} && ${MOUNTS_NATIVE_LAYOUT}`,
              mobile: `classic && ${mobile}`,
              web: `!classic && !native && ${webLayout}`,
          }
        : {
              native: "false",
              mobile,
              web: webLayout ? `!classic && ${MOUNTS_WEB_LAYOUT}` : "false",
          };

    const web = webLayout
        ? `visitor ? ${startChunks("webVisitor")} : ${startChunks("webUser")}`
        : "[]";
    const native = nativeLayout
        ? `visitor ? ${startChunks("nativeVisitor")} : ${startChunks("nativeUser")}`
        : "[]";

    return `(function () {
    var narrow = window.innerWidth < 768;
    // whether someone is signed in here, as signedInHere in openchat-client goes by it
    var signedIn = false;
    try {
        var recorded = localStorage.getItem("openchat_signed_in");
        signedIn = recorded === null
            ? localStorage.getItem("openchat_selected_auth_provider") !== null
            : recorded === "true";
    } catch (e) {}
    var classic = ${webLayout || nativeLayout ? PICKED_CLASSIC : "false"};
    var native = ${mounts.native};
    var mobile = ${mounts.mobile};
    var web = ${mounts.web};
    var mode;
    try {
        mode = localStorage.getItem("openchat_startup_theme_mode");
    } catch (e) {}
    if (mode ? mode === "dark" : mobile || window.matchMedia("(prefers-color-scheme: dark)").matches) {
        document.documentElement.style.backgroundColor = "${STARTUP_DARK_BACKGROUND}";
    }
    function preload(file) {
        var link = document.createElement("link");
        link.rel = "modulepreload";
        link.href = "/" + file;
        document.head.appendChild(link);
    }
    // someone who isn't signed in here, unless they followed a link to a chat
    var visitor = !signedIn && location.pathname.split("/").filter(Boolean).length < 2;
    (native ? (${native}) : mobile ? ${startChunks("mobile")} : web ? (${web}) : ${startChunks("desktop")}).forEach(preload);
    var locales = ${JSON.stringify(locales)};
    var uiLocales = ${JSON.stringify(uiLocales)};
    var locale;
    try {
        locale = localStorage.getItem("openchat_locale");
    } catch (e) {}
    locale = (locale || navigator.language || "en").split("-")[0];
    // a locale's file, if it has one: a stored locale can be anything, "constructor" included
    function fileOf(files) {
        return Object.prototype.hasOwnProperty.call(files, locale) ? files[locale] : undefined;
    }
    // English is only loaded for a language with no translations of its own (i18n.ts's fallbackLocale)
    preload(fileOf(locales) || locales.en);
    if ((native || web) && locale !== "en" && fileOf(uiLocales)) preload(fileOf(uiLocales));
    ${fontsHint}
    try {
        window.OC_PRESTARTED_WORKER = new Worker(${JSON.stringify(`/worker.js?v=${version}`)}, { type: "module" });
    } catch (e) {}
})();`;
}

export function copyFile(fromPath, toPath, file) {
    const from = path.join(__dirname, fromPath, file);
    const to = path.join(__dirname, toPath, file);
    if (fs.existsSync(from)) {
        console.log("Copying file -> : ", from, to);
        fs.copySync(from, to, {
            recursive: true,
        });
    }
}

export function maybeStringify(value) {
    return value !== undefined ? JSON.stringify(value) : undefined;
}
