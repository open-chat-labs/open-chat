import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { signedInHere } from "@client/utils/signedInHere";
import { linkFonts } from "./fonts";
import { interfaceChoiceOf, isWebsitePage, selectLayout, type LayoutInputs } from "./layout";

// vitest resolves with the "browser" condition, which maps the bare "url" import in
// rollup.extras.mjs to a polyfill without fileURLToPath.
vi.mock("url", () => import("node:url"));

import {
    APP_FONTS_URL,
    generateStartupScript,
    groupStartupModules,
    nativeLayoutFlag,
    WEB_FONTS_URL,
    webLayoutFlag,
} from "../../rollup.extras.mjs";

// jsdom has no matchMedia, which the startup script reads as it runs
const osPrefersDark = { dark: false };
// the primary pointer: a mouse unless a test says otherwise
const pointer = { coarse: false, hover: true };
window.matchMedia = ((query: string) =>
    ({
        matches:
            (query === "(prefers-color-scheme: dark)" && osPrefersDark.dark) ||
            (query === "(pointer: coarse)" && pointer.coarse) ||
            (query === "(hover: hover)" && pointer.hover),
    }) as MediaQueryList) as typeof window.matchMedia;

type Chunk = { fileName: string; moduleIds: string[]; imports: string[]; isEntry: boolean };

function chunk(fileName: string, moduleIds: string[], imports: string[] = []): Chunk {
    return { fileName, moduleIds, imports, isEntry: false };
}

const root = "/repo/frontend/app";
const chunks: Chunk[] = [
    { ...chunk("entry.js", [], ["main.js", "vendor.js"]), isEntry: true },
    chunk("main.js", [`${root}/src/main.ts`], ["vendor.js"]),
    chunk("vendor.js", []),
    chunk("desktop.js", [`${root}/src/components/App.svelte`], ["vendor.js", "shared.js"]),
    chunk("mobile.js", [`${root}/src/components_mobile/App.svelte`], ["main.js", "shared.js"]),
    chunk("web.js", [`${root}/src/web/App.svelte`], ["vendor.js", "deep.js"]),
    chunk("native.js", [`${root}/src/native/App.svelte`], ["vendor.js", "deep.js"]),
    chunk(
        "web-chats.js",
        [
            `${root}/src/web/features/chats/ChatsScreen.svelte`,
            `${root}/src/web/features/conversation/ConversationScreen.svelte`,
            `${root}/src/web/features/app/skeletons/ChatsSkeleton.svelte`,
            `${root}/src/web/features/app/skeletons/ConversationRegionSkeleton.svelte`,
            `${root}/src/web/features/app/skeletons/ThreadRegionSkeleton.svelte`,
        ],
        ["web.js", "message.js"],
    ),
    chunk("message.js", [`${root}/src/core/Markdown.svelte`]),
    chunk("web-landing.js", [`${root}/src/web/features/marketing/MarketingScreen.svelte`]),
    chunk(
        "native-chats.js",
        [
            `${root}/src/native/features/chats/ChatsScreen.svelte`,
            `${root}/src/native/features/conversation/ConversationScreen.svelte`,
        ],
        ["message.js"],
    ),
    chunk("shared.js", [`${root}/src/utils/urls.ts`], ["vendor.js", "deep.js"]),
    chunk("deep.js", [`${root}/src/utils/share.ts`]),
    chunk("lazy.js", [`${root}/src/components/Admin.svelte`], ["desktop.js"]),
    chunk("en.js", [`${root}/src/i18n/en.json`]),
    chunk("fr.js", [`${root}/src/i18n/fr.json`]),
    chunk("cn.js", [`${root}/src/i18n/cn.json`]),
    chunk("ui-en.js", ["/repo/frontend/openchat-ui/src/lib/i18n/en.json"]),
    chunk("ui-fr.js", ["/repo/frontend/openchat-ui/src/lib/i18n/fr.json"]),
];

// What rollup.config.mjs passes for a web build
const mobileLayout = `(window.OC_CONFIG?.OC_MOBILE_LAYOUT ?? "v1")`;

class FakeWorker {
    constructor(
        public url: string,
        public options: WorkerOptions,
    ) {}
}

// `webLayout`: whether the build has the new web UI (OC_WEB_LAYOUT=v3, a build-time flag)
function run(
    script = generateStartupScript({ chunks, version: "1.2.3", mobileLayout, webLayout: false }),
): string[] {
    new Function(script)();
    return [...document.head.querySelectorAll("link[rel=modulepreload]")].map(
        (l) => l.getAttribute("href")!,
    );
}

function configure(flag: string | undefined, width: number, native = false) {
    vi.stubGlobal("OC_CONFIG", flag === undefined ? undefined : { OC_MOBILE_LAYOUT: flag });
    vi.stubGlobal("innerWidth", width);
    // What isTauriApp looks for
    if (native) vi.stubGlobal("__TAURI_INTERNALS__", {});
    else delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
}

const withWebLayout = () =>
    generateStartupScript({ chunks, version: "1.2.3", mobileLayout, webLayout: true });

const withLayouts = (webLayout: boolean, nativeLayout: boolean) =>
    generateStartupScript({ chunks, version: "1.2.3", mobileLayout, webLayout, nativeLayout });

// What selectLayout gets in main.ts for what configure() and `pointer` set up
function layoutInputs(
    flag: string | undefined,
    web: boolean,
    native: boolean,
    width: number,
    nativeApp: boolean,
    override?: LayoutInputs["override"],
    interfaceChoice: LayoutInputs["interfaceChoice"] = "new",
): LayoutInputs {
    return {
        mobileLayoutFlag: flag,
        webLayoutFlag: web ? "v3" : "",
        nativeLayoutFlag: native ? "v4" : "",
        width,
        coarsePointer: pointer.coarse,
        canHover: pointer.hover,
        nativeApp,
        override,
        interfaceChoice,
        websitePage: isWebsitePage(location.pathname, signedInHere()),
    };
}

describe("the startup script in index.html", () => {
    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        vi.spyOn(navigator, "language", "get").mockReturnValue("en-GB");
        configure(undefined, 1200);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        document.head.innerHTML = "";
        document.documentElement.style.removeProperty("background-color");
        osPrefersDark.dark = false;
        pointer.coarse = false;
        pointer.hover = true;
        localStorage.clear();
        history.replaceState(null, "", "/");
        window.OC_PRESTARTED_WORKER = undefined;
    });

    function startupBackground(): string {
        run();
        return document.documentElement.style.backgroundColor;
    }

    test("paints the page dark when the theme last used was a dark one", () => {
        localStorage.setItem("openchat_startup_theme_mode", "dark");
        expect(startupBackground()).not.toBe("");
    });

    test("leaves the page alone when the theme last used was a light one, whatever the OS prefers", () => {
        localStorage.setItem("openchat_startup_theme_mode", "light");
        osPrefersDark.dark = true;
        expect(startupBackground()).toBe("");
    });

    test("goes by the OS preference on a first visit", () => {
        expect(startupBackground()).toBe("");
        osPrefersDark.dark = true;
        expect(startupBackground()).not.toBe("");
    });

    test("paints the mobile layout dark on a first visit, as that is its default theme", () => {
        configure("v2", 400);
        expect(startupBackground()).not.toBe("");
    });

    test("preloads the desktop App chunk and everything it statically imports", () => {
        expect(run()).toEqual(["/desktop.js", "/shared.js", "/deep.js", "/en.js"]);
    });

    test("preloads the mobile App chunk for the v2 layout on a narrow viewport", () => {
        configure("v2", 400);
        expect(run()).toEqual(["/mobile.js", "/shared.js", "/deep.js", "/en.js"]);
    });

    const WEB_CHATS = ["/web.js", "/deep.js", "/web-chats.js", "/message.js", "/en.js"];

    test("preloads the new web App and the chats with it for someone who has signed in here", () => {
        localStorage.setItem("openchat_selected_auth_provider", "passkey");
        expect(run(withWebLayout())).toEqual(WEB_CHATS);
    });

    test("preloads the website's pages instead for a visitor, but not on a link to a chat", () => {
        expect(run(withWebLayout())).toEqual(["/web.js", "/deep.js", "/web-landing.js", "/en.js"]);
        document.head.innerHTML = "";
        history.replaceState(null, "", "/community/abc/channel/123");
        expect(run(withWebLayout())).toEqual(WEB_CHATS);
    });

    test("preloads the native App chunk in a v4 build in the apps and on a phone", () => {
        configure("v2", 1200, true);
        expect(run(withLayouts(true, true))).toEqual(["/native.js", "/deep.js", "/en.js"]);
        document.head.innerHTML = "";
        localStorage.setItem("openchat_selected_auth_provider", "passkey");
        expect(run(withLayouts(true, true))).toEqual([
            "/native.js",
            "/deep.js",
            "/native-chats.js",
            "/message.js",
            "/en.js",
        ]);
        document.head.innerHTML = "";
        configure("v2", 390);
        pointer.coarse = true;
        pointer.hover = false;
        expect(run(withLayouts(true, true))[0]).toBe("/native.js");
    });

    test("preloads the App tree which selectLayout goes on to pick", () => {
        const trees = { v1: "desktop", v2: "mobile", v3: "web", v4: "native" };
        const pointers = [
            { coarse: false, hover: true },
            { coarse: true, hover: false },
            { coarse: true, hover: true },
        ];
        for (const web of [false, true]) {
            for (const nativeLayout of [false, true]) {
                for (const flag of ["v2", undefined]) {
                    for (const width of [767, 768, 1024]) {
                        for (const nativeApp of [false, true]) {
                            for (const p of pointers) {
                                document.head.innerHTML = "";
                                configure(flag, width, nativeApp);
                                Object.assign(pointer, p);
                                const inputs = layoutInputs(
                                    flag,
                                    web,
                                    nativeLayout,
                                    width,
                                    nativeApp,
                                );
                                const app = trees[selectLayout(inputs)];
                                expect(
                                    run(withLayouts(web, nativeLayout))[0],
                                    JSON.stringify(inputs),
                                ).toBe(`/${app}.js`);
                            }
                        }
                    }
                }
            }
        }
    });

    // signed out, by the record or for want of a sign-in method kept, "/" is the home page's
    test("#11247 invariant 3: asks for a phone's app at '/' signed in, and the home page signed out", () => {
        configure("v1", 390);
        pointer.coarse = true;
        pointer.hover = false;
        const at = (recorded: string | null, provider: string | null) => {
            document.head.innerHTML = "";
            localStorage.clear();
            if (recorded !== null) localStorage.setItem("openchat_signed_in", recorded);
            if (provider !== null)
                localStorage.setItem("openchat_selected_auth_provider", provider);
            const asked = run(withLayouts(true, true));
            // main.ts goes by the client's reading of the same
            expect(asked[0]).toBe(signedInHere() ? "/native.js" : "/web.js");
            return asked;
        };
        expect(at("true", "passkey")).toContain("/native-chats.js");
        expect(at(null, "passkey")).toContain("/native-chats.js");
        expect(at("false", "passkey")).toContain("/web-landing.js");
        expect(at(null, null)).toContain("/web-landing.js");
    });

    test("goes by the stored layout override, as selectLayout does", () => {
        const trees = { v1: "desktop", v2: "mobile", v3: "web", v4: "native" };
        for (const override of ["mobile", "desktop"] as const) {
            for (const width of [390, 1200]) {
                document.head.innerHTML = "";
                localStorage.setItem("openchat_layout_override", override);
                configure(undefined, width);
                const app =
                    trees[
                        selectLayout(layoutInputs(undefined, true, true, width, false, override))
                    ];
                expect(run(withLayouts(true, true))[0], `${override}, ${width}px`).toBe(
                    `/${app}.js`,
                );
            }
        }
    });

    // the classic interface gets the old UI alone: neither new one is asked for
    test("#11530 invariant 5: goes by the stored interface choice, as selectLayout does", () => {
        const trees = { v1: "desktop", v2: "mobile", v3: "web", v4: "native" };
        for (const stored of ["classic", "anything else"]) {
            for (const [flag, width, nativeApp] of [
                ["v1", 1200, false],
                ["v1", 390, false],
                ["v2", 390, true],
            ] as const) {
                document.head.innerHTML = "";
                localStorage.setItem("openchat_interface", stored);
                configure(flag, width, nativeApp);
                pointer.coarse = width === 390;
                pointer.hover = width !== 390;
                const app =
                    trees[
                        selectLayout(
                            layoutInputs(
                                flag,
                                true,
                                true,
                                width,
                                nativeApp,
                                undefined,
                                interfaceChoiceOf(stored),
                            ),
                        )
                    ];
                const asked = run(withLayouts(true, true));
                expect(asked[0], `${stored}, ${width}px`).toBe(`/${app}.js`);
                for (const other of Object.values(trees)) {
                    if (other !== app) expect(asked).not.toContain(`/${other}.js`);
                }
            }
        }
    });

    test("doesn't need a web App chunk in a build without the new web UI", () => {
        const withoutWeb = chunks.filter((c) => c.fileName !== "web.js");
        const script = generateStartupScript({
            chunks: withoutWeb,
            version: "1.2.3",
            mobileLayout,
        });
        expect(run(script)).toEqual(["/desktop.js", "/shared.js", "/deep.js", "/en.js"]);
    });

    // English is only the fallback of a language with no translations (i18n.ts's fallbackLocale),
    // so it isn't downloaded beside one that has them
    test("preloads the stored locale and not English as well", () => {
        localStorage.setItem("openchat_locale", "fr");
        expect(run()).toEqual(["/desktop.js", "/shared.js", "/deep.js", "/fr.js"]);
    });

    test("falls back to the browser's language, ignoring its region", () => {
        vi.spyOn(navigator, "language", "get").mockReturnValue("fr-CA");
        expect(run()).toEqual(["/desktop.js", "/shared.js", "/deep.js", "/fr.js"]);
    });

    test("preloads English for a language there are no translations for", () => {
        localStorage.setItem("openchat_locale", "sv");
        expect(run()).toEqual(["/desktop.js", "/shared.js", "/deep.js", "/en.js"]);
        document.head.innerHTML = "";
        localStorage.clear();
        vi.spyOn(navigator, "language", "get").mockReturnValue("sv-SE");
        expect(run()).toEqual(["/desktop.js", "/shared.js", "/deep.js", "/en.js"]);
    });

    // every object has a "constructor" and a "__proto__", which aren't the files of a locale
    test("preloads English for a stored locale that's a property of every object", () => {
        for (const stored of ["constructor", "__proto__", "toString"]) {
            document.head.innerHTML = "";
            localStorage.setItem("openchat_locale", stored);
            expect(run(), stored).toEqual(["/desktop.js", "/shared.js", "/deep.js", "/en.js"]);
            document.head.innerHTML = "";
            expect(run(withWebLayout()).slice(-1), stored).toEqual(["/en.js"]);
        }
    });

    // #10797: a UI that doesn't use @openchat/ui (the legacy desktop and v2 mobile trees) never
    // downloads its strings
    test("preloads @openchat/ui's strings in the stored locale for a v3 tree only", () => {
        localStorage.setItem("openchat_locale", "fr");
        expect(run(withWebLayout()).slice(-2)).toEqual(["/fr.js", "/ui-fr.js"]);
        document.head.innerHTML = "";
        configure("v2", 1200, true);
        expect(run(withLayouts(true, true)).slice(-2)).toEqual(["/fr.js", "/ui-fr.js"]);
        document.head.innerHTML = "";
        configure("v2", 400);
        expect(run()).not.toContain("/ui-fr.js");
        document.head.innerHTML = "";
        configure(undefined, 1200);
        expect(run()).not.toContain("/ui-fr.js");
    });

    test("still preloads when localStorage is unavailable", () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("denied");
        });
        expect(run()).toEqual(["/desktop.js", "/shared.js", "/deep.js", "/en.js"]);
    });

    test("starts this version's worker for WorkerAgent to pick up", () => {
        run();
        const worker = window.OC_PRESTARTED_WORKER as unknown as FakeWorker;
        expect(worker.url).toBe("/worker.js?v=1.2.3");
        expect(worker.options).toEqual({ type: "module" });
    });

    test("still preloads when the worker cannot be started", () => {
        vi.stubGlobal("Worker", undefined);
        expect(run()).toEqual(["/desktop.js", "/shared.js", "/deep.js", "/en.js"]);
        expect(window.OC_PRESTARTED_WORKER).toBeUndefined();
    });

    test("fails the build when an App chunk or the English locale cannot be found", () => {
        const without = (fileName: string) => ({
            chunks: chunks.filter((c) => c.fileName !== fileName),
            version: "1.2.3",
            mobileLayout,
            webLayout: true,
        });
        expect(() => generateStartupScript(without("desktop.js"))).toThrow(/App\.svelte/);
        expect(() => generateStartupScript(without("mobile.js"))).toThrow(/App\.svelte/);
        expect(() => generateStartupScript(without("web.js"))).toThrow(/App\.svelte/);
        expect(() =>
            generateStartupScript({ ...without("native.js"), nativeLayout: true }),
        ).toThrow(/App\.svelte/);
        expect(() => generateStartupScript(without("web-chats.js"))).toThrow(/ChatsScreen/);
        expect(() => generateStartupScript(without("en.js"))).toThrow(/en locale/);
    });
});

// that no two chunks import each other is checked by the build itself (rollup.config.mjs, onwarn)
describe("the chunks of what the App trees start with", () => {
    type Module = { imports?: string[]; lazy?: string[]; entry?: boolean };

    // `modules`: what each one imports, by path
    function group(
        modules: Record<string, Module>,
        built = ["desktop", "mobile", "web", "native"],
    ) {
        const lazilyImportedBy = (id: string) =>
            Object.keys(modules).filter((from) => modules[from].lazy?.includes(id));
        return groupStartupModules(
            Object.keys(modules),
            (id: string) => ({
                isEntry: modules[id].entry ?? false,
                importedIds: modules[id].imports ?? [],
                dynamicallyImportedIds: modules[id].lazy ?? [],
                dynamicImporters: lazilyImportedBy(id),
            }),
            built,
        );
    }

    const DESKTOP = "/src/components/App.svelte";
    const WEB = "/src/web/App.svelte";
    const WEB_CHATS = "/src/web/features/chats/ChatsScreen.svelte";
    const NATIVE = "/src/native/App.svelte";

    const modules: Record<string, Module> = {
        "/src/main.ts": { entry: true, imports: ["/src/client.ts"], lazy: [DESKTOP, WEB, NATIVE] },
        "/src/client.ts": {},
        [DESKTOP]: { imports: ["/src/client.ts", "/src/legacy.ts", "/src/wallet.ts"] },
        "/src/legacy.ts": {},
        [WEB]: {
            imports: ["/src/client.ts", "/src/ui.ts", "/node_modules/lib.js"],
            lazy: [WEB_CHATS, "/src/web/A.svelte", "/src/web/B.svelte"],
        },
        [WEB_CHATS]: { imports: ["/src/ui.ts", "/src/row.ts"] },
        [NATIVE]: { imports: ["/src/ui.ts"] },
        "/src/ui.ts": {},
        "/src/row.ts": {},
        "/node_modules/lib.js": {},
        "/src/web/A.svelte": { imports: ["/src/wallet.ts", "/src/form.ts"] },
        "/src/web/B.svelte": { imports: ["/src/form.ts"] },
        "/src/wallet.ts": {},
        "/src/form.ts": {},
    };
    const chunkOf = group(modules);

    test("put apart what one tree, or one of its starts, needs and another doesn't", () => {
        expect(chunkOf.get("/src/client.ts")).toBe("main");
        const chunks = [DESKTOP, WEB, WEB_CHATS, "/src/ui.ts"].map((id) => chunkOf.get(id));
        expect(chunks).not.toContain(undefined);
        expect(new Set(chunks).size).toBe(chunks.length);
        expect(chunkOf.get("/src/legacy.ts")).toBe(chunkOf.get(DESKTOP));
        expect(chunkOf.get("/src/row.ts")).toBe(chunkOf.get(WEB_CHATS));
    });

    test("keep dependencies apart from the app's own code", () => {
        expect(chunkOf.get("/node_modules/lib.js")).toBe(`vendor-${chunkOf.get(WEB)}`);
    });

    test("leave what a legacy tree starts with out of the new trees' screens", () => {
        expect(chunkOf.get("/src/wallet.ts")).toBeUndefined();
    });

    test("put together what the new trees' later screens share, and leave the screens alone", () => {
        expect(chunkOf.get("/src/form.ts")).toBe("screens-web");
        expect(chunkOf.get("/src/web/A.svelte")).toBeUndefined();
    });

    // they're still among the modules
    test("aren't split for trees the build leaves out", () => {
        const legacyOnly = group(modules, ["desktop", "mobile"]);
        expect(legacyOnly.get("/src/wallet.ts")).toBe(legacyOnly.get(DESKTOP));
        expect(legacyOnly.get("/src/form.ts")).toBeUndefined();
    });
});

describe("the font stylesheet", () => {
    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        document.head.innerHTML = "";
        pointer.coarse = false;
        pointer.hover = true;
    });

    function stylesheets(script: string): string[] {
        new Function(script)();
        return [...document.head.querySelectorAll("link[rel=stylesheet]")].map(
            (l) => l.getAttribute("href")!,
        );
    }

    // #11372: in WebKit a stylesheet that applies to the screen holds back every script after it
    // until it has loaded, the entry included, even when it was a script that added it
    test("is for print, so that it holds no script back, until it has loaded", () => {
        configure(undefined, 1200);
        new Function(generateStartupScript({ chunks, version: "1.2.3", mobileLayout }))();
        const fonts = document.head.querySelector<HTMLLinkElement>("link[rel=stylesheet]")!;
        expect(fonts.media).toBe("print");

        fonts.dispatchEvent(new Event("load"));

        expect(fonts.media).toBe("all");
        // linkFonts finds it either way, and adds no second link
        linkFonts(APP_FONTS_URL);
        expect(document.head.querySelectorAll("link[rel=stylesheet]")).toHaveLength(1);
    });

    // where the parser would find it, and hold the entry back until it had loaded
    test("is never linked from the html", () => {
        const pages = import.meta.glob<string>(["../../index.html", "../../rollup.config.mjs"], {
            query: "?raw",
            import: "default",
            eager: true,
        });
        expect(Object.keys(pages)).toHaveLength(2);
        for (const [file, text] of Object.entries(pages)) {
            expect(text, file).not.toMatch(/rel=["']?stylesheet/);
        }
    });

    // the startup script asks for the stylesheet, so the hints only come first if they're above it
    test("is asked for after the page's hints to connect to the fonts' hosts", () => {
        const [template] = Object.values(
            import.meta.glob<string>("../../rollup.config.mjs", {
                query: "?raw",
                import: "default",
                eager: true,
            }),
        );
        const startupScript = template.indexOf("<script>${startupScript}</script>");
        expect(startupScript).toBeGreaterThan(-1);
        for (const host of ["https://fonts.googleapis.com", "https://fonts.gstatic.com"]) {
            const hint = template.indexOf(`<link rel="preconnect" href="${host}"`);
            expect(hint, host).toBeGreaterThan(-1);
            expect(hint, host).toBeLessThan(startupScript);
        }
    });

    test("is asked for by the startup script in a build without the new web UI", () => {
        for (const width of [767, 768]) {
            document.head.innerHTML = "";
            configure(undefined, width);
            expect(
                stylesheets(generateStartupScript({ chunks, version: "1.2.3", mobileLayout })),
                `${width}px`,
            ).toEqual([APP_FONTS_URL]);
        }
    });

    test("is asked for by the startup script in a build with the new web UI", () => {
        for (const width of [767, 768]) {
            for (const native of [false, true]) {
                document.head.innerHTML = "";
                configure(undefined, width, native);
                const web =
                    selectLayout(layoutInputs(undefined, true, false, width, native)) === "v3";
                expect(stylesheets(withWebLayout()), `${width}px, native ${native}`).toEqual([
                    web ? WEB_FONTS_URL : APP_FONTS_URL,
                ]);
            }
        }
    });

    test("is the web fonts for the native tree too", () => {
        // a phone, where "/" signed out is the desktop site's
        history.replaceState(null, "", "/chats");
        pointer.coarse = true;
        pointer.hover = false;
        for (const nativeApp of [false, true]) {
            document.head.innerHTML = "";
            configure(undefined, 390, nativeApp);
            expect(stylesheets(withLayouts(false, true)), `native app ${nativeApp}`).toEqual([
                WEB_FONTS_URL,
            ]);
        }
    });
});

describe("the OC_WEB_LAYOUT a build sees", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    test("is the flag in a web build", () => {
        vi.stubEnv("OC_APP_TYPE", "");
        vi.stubEnv("OC_WEB_LAYOUT", "v3");
        expect(webLayoutFlag()).toBe("v3");
    });

    test("leaves the new web UI out of a native build whatever the flag says", () => {
        vi.stubEnv("OC_WEB_LAYOUT", "v3");
        for (const appType of ["android", "ios"]) {
            vi.stubEnv("OC_APP_TYPE", appType);
            expect(webLayoutFlag(), appType).toBe("");
        }
    });
});

describe("the OC_NATIVE_LAYOUT a build sees", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    test("is the flag, in a web build and a native one alike", () => {
        vi.stubEnv("OC_NATIVE_LAYOUT", "v4");
        for (const appType of ["", "android", "ios"]) {
            vi.stubEnv("OC_APP_TYPE", appType);
            expect(nativeLayoutFlag(), appType).toBe("v4");
        }
    });
});
