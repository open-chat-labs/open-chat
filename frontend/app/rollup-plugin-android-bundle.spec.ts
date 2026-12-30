// @vitest-environment node
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { androidBundlePlugin, withCsp, withOcConfig } from "./rollup-plugin-android-bundle.mjs";
import { generateCspForScripts } from "./rollup.extras.mjs";

// The OTA zips are cut from the website build's index.html, so they used to carry the
// website CSP. Its connect-src has no http://asset.localhost, so tapping a recent photo in
// the message composer's attachment tray failed with "TypeError: Failed to fetch".

const SCRIPTS = [`window.OC_WEBSITE_VERSION = "2.0.0";`, `var parcelRequire;`];

const websiteCsp = () => generateCspForScripts(SCRIPTS, false, false);
const otaCsp = () => generateCspForScripts(SCRIPTS, false, true);

const indexHtml = (csp: string) =>
    `<!DOCTYPE html><html><head><meta http-equiv="Content-Security-Policy" content="${csp}" /></head><body></body></html>`;

function directives(html: string): Map<string, string[]> {
    const metas = [
        ...html.matchAll(/<meta http-equiv="Content-Security-Policy" content="([^"]*)"/g),
    ];
    expect(metas.length).toBe(1);
    const content = metas[0][1];
    return new Map(
        content
            .split(";")
            .map((d) => d.trim().split(/\s+/))
            .filter(([name]) => name)
            .map(([name, ...sources]) => [name, sources]),
    );
}

const scriptSrc = (html: string) => directives(html).get("script-src") ?? [];

describe("OTA bundle CSP", () => {
    test("invariant 1: the OTA index.html lets fetch reach the asset and ipc protocols", () => {
        const connect = directives(withCsp(indexHtml(websiteCsp()), otaCsp())).get("connect-src");
        expect(connect).toContain("http://asset.localhost");
        expect(connect).toContain("http://ipc.localhost");
    });

    test("invariant 2: the OTA index.html keeps the website's script-src, hashes included", () => {
        const website = indexHtml(websiteCsp());
        const hashes = scriptSrc(website).filter((s) => s.startsWith("'sha256-"));
        expect(hashes).toHaveLength(SCRIPTS.length);
        expect(scriptSrc(withCsp(website, otaCsp()))).toEqual(scriptSrc(website));
    });

    test("invariant 3: the website CSP stays free of the native-only sources", () => {
        const all = [...directives(indexHtml(websiteCsp())).values()].flat();
        expect(all).not.toContain("http://asset.localhost");
        expect(all).not.toContain("http://ipc.localhost");
    });

    test("invariant 4: the build fails rather than zip an index.html whose CSP it could not replace", () => {
        expect(() => withCsp("<html><head></head></html>", otaCsp())).toThrow();
        const twice = indexHtml(websiteCsp()).replace("</head>", `${indexHtml("x")}</head>`);
        expect(() => withCsp(twice, otaCsp())).toThrow();
    });

    test("invariant 5: the build fails rather than zip an index.html with an empty CSP", () => {
        const website = indexHtml(websiteCsp());
        expect(() => withCsp(website, undefined)).toThrow();
        expect(() => withCsp(website, "")).toThrow();
        expect(() => withCsp(website, "  \n  ")).toThrow();
    });

    test("invariant 6: the OTA index.html sets window.OC_CONFIG ahead of the CSP, so it runs", () => {
        for (const store of [true, false]) {
            const html = withOcConfig(withCsp(indexHtml(websiteCsp()), otaCsp()), store);
            const config = html.indexOf("<script>window.OC_CONFIG=");
            expect(config).toBeGreaterThan(-1);
            expect(config).toBeLessThan(html.indexOf('http-equiv="Content-Security-Policy"'));
        }
    });

    // The zip's value governs every install from its first OTA on, and the iOS shell,
    // like the Android store build, downloads the store zip.
    test("#10398 invariant 17: store zips take patch updates only, sideload zips take minor", () => {
        const strategy = (store: boolean) =>
            withOcConfig(indexHtml(otaCsp()), store).match(/OC_OTA_UPDATES: "(\w+)"/)?.[1];
        expect(strategy(true)).toBe("patch");
        expect(strategy(false)).toBe("minor");
    });
});

describe("what the apps ship (#11324)", () => {
    const cwd = process.cwd();
    let dir: string;

    const appFiles = ["main.js", "assets/icon.svg"];
    const maps = ["main.js.map", "nested/lazy.js.map"];
    const homePicture = "assets/screenshots/intro/chat.png";
    const pictures = ["assets/blog/post.png", "assets/screenshots/chat.png"];
    const files = [...appFiles, ...maps, homePicture, ...pictures, "out/main.d.ts"];

    beforeEach(() => {
        dir = mkdtempSync(path.join(tmpdir(), "oc-android-bundle-"));
        for (const file of files) {
            const full = path.join(dir, file.startsWith("assets/") ? "public" : "build", file);
            mkdirSync(path.dirname(full), { recursive: true });
            writeFileSync(full, "");
        }
        writeFileSync(path.join(dir, "build/index.html"), indexHtml(websiteCsp()));
        process.chdir(dir);
    });

    afterEach(() => {
        process.chdir(cwd);
        vi.unstubAllEnvs();
        rmSync(dir, { recursive: true });
    });

    async function build(appType: string | undefined, store: boolean, nativeLayout = "") {
        vi.stubEnv("OC_NATIVE_LAYOUT", nativeLayout);
        vi.stubEnv("OC_APP_TYPE", appType);
        vi.stubEnv("OC_APP_STORE", String(store));
        await androidBundlePlugin({ version: "2.0.0", csp: otaCsp }).writeBundle();
    }

    const present = (root: string) => files.filter((f) => existsSync(path.join(root, f)));

    // The folder is the other half of the URLs logging.spec.ts expects of an app's stack frames
    test.each([
        ["android", false, "android-full"],
        ["android", true, "android-store"],
        ["ios", true, "ios-store"],
    ])(
        "the %s app build (store: %s) ships no source maps or types, and keeps the maps for Rollbar",
        async (appType, store, name) => {
            await build(appType, store);
            expect(present("build")).toEqual([...appFiles, homePicture, ...pictures]);
            expect(present(path.join("app_source_maps", name))).toEqual(maps);
        },
    );

    // The old UI shows the website's pages inside the app on a tablet, and v3 mobile in a browser. The
    // old UI's first screen on a tablet is the home page, which v3 mobile's builds can still show
    test("only a build with v3 mobile goes without the website's pictures, but for the home page's", async () => {
        await build("android", true, "v4");
        expect(present("build")).toEqual([...appFiles, homePicture]);
    });

    // The deploy scripts upload the maps to Rollbar from build/, and that upload is what demangles
    // errors from the website and from apps running an OTA update
    test("invariant 3: the website build keeps its source maps, and its OTA zips leave them out", async () => {
        await build(undefined, false);
        expect(present("build")).toEqual(expect.arrayContaining(maps));

        const zipped = execFileSync("unzip", ["-Z1", "build/downloads/store-2.0.0.zip"], {
            encoding: "utf8",
        }).split("\n");
        expect(zipped).toEqual(expect.arrayContaining(appFiles));
        expect(zipped.filter((f) => f.endsWith(".map") || f.startsWith("out/"))).toEqual([]);
    });
});
