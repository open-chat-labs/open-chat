import replace from "@rollup/plugin-replace";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import chokidar from "chokidar";
import fs from "fs";
import { execFileSync } from "node:child_process";
import path from "path";
import execute from "rollup-plugin-shell";
import { build, defineConfig, type Connect, type Plugin, type PluginOption } from "vite";
import { createHtmlPlugin } from "vite-plugin-html";
import dfxJson from "../../dfx.json";
import {
    __dirname,
    APP_FONTS_URL,
    fontsLink,
    generateCspForScripts,
    initEnv,
    sassModulesAndMixins,
    nativeLayoutFlag,
    PROFILE_LINK_TEMPLATE,
    WEB_FONTS_URL,
    webLayoutFlag,
} from "./rollup.extras.mjs";
import { ocPackageAliases } from "./oc-package-aliases.mjs";

const version = `1000.0.${Date.now()}`;
const inlineScripts = [`window.OC_WEBSITE_VERSION = "${version}";`];
process.env.OC_WEBSITE_VERSION = version;

initEnv();

const webLayout = webLayoutFlag() === "v3";
const nativeLayout = nativeLayoutFlag() === "v4";

const isNativeIos = process.env.OC_APP_TYPE === "ios";
const isNativeAndroid = process.env.OC_APP_TYPE === "android";
const isNativeApp = isNativeIos || isNativeAndroid;
// Dev server port — shared by web and native (Android/iOS) dev. Overridable
// (OC_DEV_PORT) so e.g. the iOS dev flow can run alongside another dev server;
// the hmr websocket below must follow it, not just the --port CLI flag.
const port = Number(process.env.OC_DEV_PORT ?? 5001);

// The former workspace sub-packages (@shared/@client/@agent/@worker) resolve
// directly from their TypeScript source via `ocPackageAliases` — see
// ./oc-package-aliases.mjs, the single source shared with build-workers.mjs.

// Directory (gitignored, under node_modules) where the dev worker bundles are
// emitted before being served at /worker.js, /transcode_worker.js and
// /service_worker.js.
// The e2e suite's server (frontend/e2e) keeps its caches apart from a developer's running one.
const cacheDir = process.env.OC_VITE_CACHE_DIR;
const workerBuildDir = path.resolve(__dirname, cacheDir ?? "node_modules", ".oc-worker");
const workerEntries: Record<string, string> = {
    "worker.js": path.resolve(__dirname, "../openchat-worker/src/worker.ts"),
    "transcode_worker.js": path.resolve(__dirname, "../openchat-worker/src/transcodeWorker.ts"),
    // Push notifications need the service worker. The production rollup build
    // copies it from openchat-service-worker/lib; the dev server builds it here
    // the same way as the web worker, so web push works under `npm run dev`.
    "service_worker.js": path.resolve(
        __dirname,
        "../openchat-service-worker/src/service_worker.ts",
    ),
};
// Registered from the site root, so the worker's scope covers the whole app
const serviceWorkerPath = "/service_worker.js";
// Where the dev server serves the canister map (the production build names it by version)
const canisterMapPath = "/canister-map-dev.html";

// The canister map (architecture/canister_map), which the production build writes under the
// website version's name and the Architecture page frames at the path in OC_CANISTER_MAP_PATH.
// Generated once at start. Its own "pre" plugin, listed before vite-plugin-html, whose history
// fallback (also "pre") would otherwise answer the frame's HTML request with the app itself.
function ocCanisterMapPlugin(): Plugin {
    return {
        name: "oc-canister-map",
        enforce: "pre",
        configureServer(server) {
            const mapPath = path.join(workerBuildDir, "canister-map.html");
            // this runs before the workers are first built there
            fs.mkdirSync(workerBuildDir, { recursive: true });
            try {
                execFileSync(
                    "python3",
                    [
                        path.resolve(__dirname, "../../architecture/canister_map/extract.py"),
                        "--out",
                        mapPath,
                    ],
                    { stdio: "inherit" },
                );
            } catch (err) {
                server.config.logger.error(`[oc-canister-map] generation failed: ${err}`);
            }
            server.middlewares.use((req, res, next) => {
                const pathname = (req.url ?? "").split("?")[0];
                if (pathname === canisterMapPath && fs.existsSync(mapPath)) {
                    res.setHeader("Content-Type", "text/html; charset=utf-8");
                    fs.createReadStream(mapPath).pipe(res);
                    return;
                }
                next();
            });
        },
    };
}

// Builds the workers from TypeScript source — reusing the sub-package
// aliases so they pull agent/shared from source too — and serves them at
// /worker.js etc, rebuilding and triggering a full reload when worker/agent/shared
// source changes. Replaces serving the Turbo-compiled
// openchat-worker/lib/worker.js together with the chokidar poll that waited for
// those lib files to appear.
function ocWorkerPlugin(): Plugin {
    async function buildWorker() {
        for (const [fileName, entry] of Object.entries(workerEntries)) {
            await build({
                configFile: false,
                logLevel: "warn",
                resolve: { alias: ocPackageAliases },
                define: { "process.env.NODE_ENV": JSON.stringify("development") },
                build: {
                    outDir: workerBuildDir,
                    emptyOutDir: false,
                    // as the production build of them (build-workers.mjs)
                    target: "es2022",
                    minify: false,
                    sourcemap: true,
                    lib: {
                        entry,
                        formats: ["es"],
                        fileName: () => fileName,
                    },
                },
            });
        }
    }

    // Serve the built workers (and their sourcemaps) regardless of the
    // ?v= cache-busting query string the client appends.
    function serveWorkers(middlewares: Connect.Server) {
        middlewares.use((req, res, next) => {
            const fileName = path.basename((req.url ?? "").split("?")[0]);
            const filePath = path.join(workerBuildDir, fileName);
            if (fileName.replace(/\.map$/, "") in workerEntries && fs.existsSync(filePath)) {
                res.setHeader(
                    "Content-Type",
                    fileName.endsWith(".map") ? "application/json" : "text/javascript",
                );
                fs.createReadStream(filePath).pipe(res);
                return;
            }
            next();
        });
    }

    return {
        name: "oc-worker",
        // `vite preview` serves a `vite build` of the app, which the e2e suite runs against
        // (build_dev.sh, OC_E2E_BUNDLE); the workers aren't part of that build.
        async configurePreviewServer(server) {
            await buildWorker();
            serveWorkers(server.middlewares);
        },
        async configureServer(server) {
            await buildWorker();
            serveWorkers(server.middlewares);

            // Rebuild the worker when its source (or the agent/shared code it
            // bundles) changes, then full-reload the page.
            const watchDirs = [
                "../openchat-worker/src",
                "../openchat-service-worker/src",
                "../openchat-agent/src",
                "../openchat-shared/src",
            ].map((d) => path.resolve(__dirname, d));

            let timer: ReturnType<typeof setTimeout> | undefined;
            const watcher = chokidar.watch(watchDirs, {
                ignoreInitial: true,
                awaitWriteFinish: true,
            });
            const rebuild = () => {
                clearTimeout(timer);
                timer = setTimeout(() => {
                    buildWorker()
                        .then(() => server.ws.send({ type: "full-reload" }))
                        .catch((err) =>
                            server.config.logger.error(`[oc-worker] rebuild failed: ${err}`),
                        );
                }, 150);
            };
            watcher.on("change", rebuild).on("add", rebuild).on("unlink", rebuild);
            server.httpServer?.on("close", () => void watcher.close());
        },
    };
}

// TODO use vite for prod build!
// https://vite.dev/config/
export default defineConfig({
    cacheDir,
    // index.html has no module script (createHtmlPlugin injects main.ts), so Vite's start-up scan
    // finds no dependencies and bundles each one when a page first imports it, reloading every open
    // page as it does. The e2e suite's pages are mid-test then, and a reload in the middle of
    // sign-up logs the user out (#10580), so its server scans from main.ts and bundles them all first.
    // The scan skips Svelte libraries; svelte-qrcode-image is one that has to be bundled anyway.
    optimizeDeps:
        process.env.OC_E2E === "true"
            ? { entries: ["src/main.ts"], include: ["svelte-qrcode-image"] }
            : undefined,
    envPrefix: "OC_",
    define: {
        "import.meta.env.OC_AIRDROP_BOT_CANISTER": JSON.stringify(
            "this-is-not-the-value-youre-looking-for",
        ),
        "import.meta.env.OC_WEBSITE_VERSION": JSON.stringify(version),
        "import.meta.env.OC_SERVICE_WORKER_PATH": JSON.stringify(serviceWorkerPath),
        // A build-time constant (see rollup.config.mjs)
        "import.meta.env.OC_WEB_LAYOUT": JSON.stringify(webLayoutFlag()),
        "import.meta.env.OC_NATIVE_LAYOUT": JSON.stringify(nativeLayoutFlag()),
        "import.meta.env.OC_APP_FONTS_URL": JSON.stringify(APP_FONTS_URL),
        "import.meta.env.OC_WEB_FONTS_URL": JSON.stringify(WEB_FONTS_URL),
        "import.meta.env.OC_CANISTER_MAP_PATH": JSON.stringify(canisterMapPath),
    },
    server: {
        allowedHosts: ["host.docker.internal"],
        host: true,
        cors: true,
        port,
        strictPort: true,
        hmr: {
            protocol: "ws",
            port,
            clientPort: port,
        },
        proxy: isNativeApp
            ? undefined
            : {
                  "/api": process.env.OC_REPLICA_PORT
                      ? `http://127.0.0.1:${process.env.OC_REPLICA_PORT}`
                      : `http://${dfxJson.networks.local.bind}`,
              },
        headers: {
            "Cache-Control": "no-store",
        },
    },
    build: isNativeApp
        ? {
              // Tauri uses Chromium on Windows and WebKit on macOS and Linux
              target: "safari13",
              //   process.env.TAURI_ENV_PLATFORM == 'windows'
              //     ? 'chrome105'
              //     : 'safari13',
              // don't minify for debug builds
              minify: !process.env.TAURI_ENV_DEBUG ? "esbuild" : false,
              // produce sourcemaps for debug builds
              sourcemap: !!process.env.TAURI_ENV_DEBUG,
          }
        : process.env.OC_E2E === "true"
          ? // The e2e suite's build (build_dev.sh, OC_E2E_BUNDLE). Minified, the ternary of imports
            // that picks a UI tree in main.ts becomes one import with the last tree's preload list,
            // and the other trees load without their CSS.
            { minify: false }
          : undefined,
    plugins: [
        svelte() as PluginOption,
        replace({
            "process.env": "import.meta.env",
            preventAssignment: true,
        }) as PluginOption,
        ocWorkerPlugin(),
        ocCanisterMapPlugin(),
        createHtmlPlugin({
            minify: true,
            entry: "./src/main.ts",
            inject: {
                data: {
                    fonts: fontsLink(webLayout || nativeLayout),
                    profileLinkTemplate: PROFILE_LINK_TEMPLATE,
                    injectScript: inlineScripts.map((s) => `<script>${s}</script>`).join(""),
                    csp: `<meta http-equiv="Content-Security-Policy" content="${generateCspForScripts(
                        inlineScripts,
                        true,
                    )}" />\n`,
                },
            },
        }),
        execute({
            commands: [
                `../../scripts/get-public-key.sh ${process.env.OC_DFX_NETWORK} > ./public/public-key`,
            ],
            hook: "buildStart",
        }),
    ],
    resolve: {
        // @openchat/ui is compiled from source; a local install of its own (openchat-ui/node_modules)
        // must not bring in a second copy of the svelte runtime.
        dedupe: ["svelte"],
        alias: [
            ...ocPackageAliases,
            // The Tauri plugin's guest JS is resolved from source (guest-js/)
            // rather than its built dist-js output, like the sub-packages above.
            {
                find: /^tauri-plugin-oc-api\/(.*)$/,
                replacement: path.join(
                    path.resolve(__dirname, "../tauri-plugin-oc/guest-js"),
                    "$1",
                ),
            },
            {
                find: /^tauri-plugin-oc-api$/,
                replacement: path.resolve(__dirname, "../tauri-plugin-oc/guest-js/index.ts"),
            },
            { find: "@dfinity/agent", replacement: "@icp-sdk/core/agent" },
            { find: "@dfinity/auth-client", replacement: "@icp-sdk/auth/client" },
            { find: "@src", replacement: path.resolve(__dirname, "./src") },
            { find: "@actions", replacement: path.resolve(__dirname, "./src/actions") },
            { find: "@i18n", replacement: path.resolve(__dirname, "./src/i18n") },
            {
                find: "@shared_components",
                replacement: path.resolve(__dirname, "./src/components_shared"),
            },
            { find: "@stores", replacement: path.resolve(__dirname, "./src/stores") },
            { find: "@theme", replacement: path.resolve(__dirname, "./src/theme") },
            { find: "@utils", replacement: path.resolve(__dirname, "./src/utils") },
            { find: "@styles", replacement: path.resolve(__dirname, "./src/styles") },
        ],
    },
    css: {
        preprocessorOptions: {
            scss: {
                additionalData: sassModulesAndMixins,
            },
        },
    },
});
