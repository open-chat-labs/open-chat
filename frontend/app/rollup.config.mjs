/* eslint-disable no-undef */
import alias from "@rollup/plugin-alias";
import commonjs from "@rollup/plugin-commonjs";
import html from "@rollup/plugin-html";
import json from "@rollup/plugin-json";
import resolve from "@rollup/plugin-node-resolve";
import replace from "@rollup/plugin-replace";
import terser from "@rollup/plugin-terser";
import typescript from "@rollup/plugin-typescript";
import autoprefixer from "autoprefixer";
import { execFileSync } from "node:child_process";
import fs from "fs-extra";
import path from "path";
import { rimrafSync } from "rimraf";
import copy from "rollup-plugin-copy";
import inject from "rollup-plugin-inject";
import execute from "rollup-plugin-shell";
import svelte from "rollup-plugin-svelte";
import { visualizer } from "rollup-plugin-visualizer";
import styles from "rollup-styles";
import svelteConfig from "./svelte.config.js";
import { sourcemapNewline } from "../sourcemapNewline.mjs";
import { androidBundlePlugin, appBuildName } from "./rollup-plugin-android-bundle.mjs";
import { ocPackageAliases } from "./oc-package-aliases.mjs";
import {
    __dirname,
    APP_FONTS_URL,
    copyFile,
    generateCspForScripts,
    generateStartupScript,
    initEnv,
    manualChunks,
    maybeStringify,
    nativeLayoutFlag,
    PROFILE_LINK_TEMPLATE,
    resetManualChunksCache,
    WEB_FONTS_URL,
    webLayoutFlag,
} from "./rollup.extras.mjs";

// this is a bit ridiculous but there we are ...
function clean() {
    return {
        name: "clean-build",
        renderStart() {
            console.log("cleaning up the build directory");
            rimrafSync(path.join(__dirname, "build"));
            fs.mkdirSync("build");
            fs.mkdirSync("build/.well-known");
            if (version) {
                fs.writeFileSync("build/version", JSON.stringify({ version }));
            }
            const customDomains = process.env.OC_CUSTOM_DOMAINS;
            if (customDomains !== undefined) {
                const origins = customDomains.split(",").map((d) => `https://${d}`);
                fs.writeFileSync(
                    "build/.well-known/ii-alternative-origins",
                    JSON.stringify({
                        alternativeOrigins: origins,
                    }),
                );
                fs.writeFileSync(
                    "build/.well-known/ic-domains",
                    customDomains.split(",").join("\n"),
                );
                fs.writeFileSync("build/.well-known/webauthn", JSON.stringify({ origins }));
            }
            copyFile(".", "build", ".ic-assets.json5");
            copyFile(".", "build/.well-known", "assetlinks.json");
            // iOS counterpart of assetlinks.json, required for native passkeys.
            copyFile(".", "build/.well-known", "apple-app-site-association");
        },
    };
}

const { version, production } = initEnv();

// The interactive canister map (architecture/canister_map) is regenerated from the backend
// source on every build, so it always describes the code it was built with, and served from
// the website canister under a name carrying the website version, so that it can be cached as
// immutable (see .ic-assets.json5) and still change with each release. The Architecture page
// frames it (CanisterMapFrame.svelte) at the path the app is told here. Prod and prod test
// builds also fetch the headline counts (users, groups, files) from the prod canisters'
// /metrics, except in CI. The native shells open the page in a browser, so their builds don't
// carry it.
const isNativeBuild = process.env.OC_APP_TYPE === "android" || process.env.OC_APP_TYPE === "ios";
const canisterMapFileName = `canister-map-${version}.html`;
function canisterMap() {
    return {
        name: "canister-map",
        // closeBundle runs once every writeBundle has finished, so the OTA zips that
        // androidBundlePlugin cuts from build/ in its writeBundle never pick the page up
        closeBundle() {
            if (isNativeBuild) return;
            const args = [
                "../../architecture/canister_map/extract.py",
                "--out",
                `build/${canisterMapFileName}`,
            ];
            if (["production", "prod_test"].includes(process.env.OC_BUILD_ENV) && !process.env.CI) {
                args.push("--live");
            }
            // Synchronous and checked: a missing python3 or a generator error fails the build
            // rather than shipping a release without the page
            execFileSync("python3", args, { stdio: "inherit" });
        },
    };
}

const override = (key, val) => `(window.OC_CONFIG?.${key} ?? ${val})`;

// The OTA zips are cut from this build's index.html but run inside the native shell,
// so they need the native CSP (asset: and ipc: sources) with the same script hashes.
let otaCsp;

export default {
    input: `./src/main.ts`,
    output: {
        sourcemap: true,
        format: "es",
        name: "app",
        dir: "build",
        entryFileNames: "[name]-[hash].js",
        manualChunks,
        // a module manualChunks leaves out stays out, rather than joining the first group that imports it
        onlyExplicitManualChunks: true,
    },
    onwarn: (warning, warn) => {
        // whichever of the two ran first would find the other's exports missing
        if (warning.code === "CIRCULAR_CHUNK") throw new Error(warning.message);
        warn(warning);
    },
    plugins: [
        resetManualChunksCache(),
        clean(),
        // ahead of svelte(), which resolves packages with a "svelte" field (component-lib) itself
        alias({
            entries: [
                // Resolve the former sub-packages from TypeScript source (see
                // ./oc-package-aliases.mjs).
                ...ocPackageAliases,
                // The Tauri plugin's guest JS is likewise resolved from source
                // (guest-js/) rather than its built dist-js output.
                {
                    find: /^tauri-plugin-oc-api\/(.*)$/,
                    replacement: `${path.resolve(__dirname, "../tauri-plugin-oc/guest-js")}/$1`,
                },
                {
                    find: /^tauri-plugin-oc-api$/,
                    replacement: path.resolve(__dirname, "../tauri-plugin-oc/guest-js/index.ts"),
                },
                // As is component-lib, whole or just its theme, so that each of its modules is loaded
                // from one path however it's imported.
                {
                    find: /^component-lib\/theme$/,
                    replacement: path.resolve(__dirname, "../component-lib/src/theme/index.ts"),
                },
                {
                    find: /^component-lib$/,
                    replacement: path.resolve(__dirname, "../component-lib/src/index.ts"),
                },
                { find: "@dfinity/agent", replacement: "@icp-sdk/core/agent" },
                { find: "@dfinity/auth-client", replacement: "@icp-sdk/auth/client" },
                { find: "@src", replacement: path.resolve(__dirname, "src") },
                { find: "@actions", replacement: path.resolve(__dirname, "src/actions") },
                { find: "@i18n", replacement: path.resolve(__dirname, "src/i18n") },
                { find: "@stores", replacement: path.resolve(__dirname, "src/stores") },
                { find: "@theme", replacement: path.resolve(__dirname, "src/theme") },
                { find: "@utils", replacement: path.resolve(__dirname, "src/utils") },
                { find: "@styles", replacement: path.resolve(__dirname, "src/styles") },
                {
                    find: "@shared_components",
                    replacement: path.resolve(__dirname, "src/components_shared"),
                },
            ],
        }),

        svelte({
            // the same as Vite's and vitest's: the legacy trees' scss with the app's mixins, the new UI's with the library's
            preprocess: svelteConfig.preprocess,
            compilerOptions: {
                // runes: true,
            },
            onwarn: (warning, handler) => {
                if (warning.code.startsWith("a11y-")) return;
                handler(warning);
            },
        }),

        styles({ mode: "inject", plugins: [autoprefixer()] }),

        resolve({
            preferBuiltins: false,
            browser: true,
            dedupe: ["svelte"],
        }),
        commonjs(),
        typescript({
            tsconfig: "./tsconfig.build.json",
            include: [
                "./src/**/*",
                "../vite-env.d.ts",
                "../component-lib/src/**/*.ts",
                // The former sub-packages are now compiled from source.
                "../openchat-shared/src/**/*",
                "../openchat-client/src/**/*",
                "../openchat-agent/src/**/*",
                "../openchat-worker/src/**/*",
                "../tauri-plugin-oc/guest-js/**/*",
                "../openchat-ui/src/**/*",
            ],
        }),
        inject({
            Buffer: ["buffer", "Buffer"],
            process: "process/browser",
        }),
        json(),

        replace({
            preventAssignment: true,
            "import.meta.env.OC_APP_STORE": override(
                "OC_APP_STORE",
                JSON.stringify(process.env.OC_APP_STORE),
            ),
            "import.meta.env.OC_MOBILE_LAYOUT": override(
                "OC_MOBILE_LAYOUT",
                JSON.stringify(process.env.OC_MOBILE_LAYOUT),
            ),
            // A build-time constant, not overridable at runtime: a build without the flag (or a
            // native build) leaves the new web UI (src/web, @openchat/ui) out of the bundle.
            "import.meta.env.OC_WEB_LAYOUT": JSON.stringify(webLayoutFlag()),
            // The same for the native tree (src/native): a build without it leaves it out.
            "import.meta.env.OC_NATIVE_LAYOUT": JSON.stringify(nativeLayoutFlag()),
            "import.meta.env.OC_CANISTER_MAP_PATH": JSON.stringify(`/${canisterMapFileName}`),
            "import.meta.env.OC_APP_FONTS_URL": JSON.stringify(APP_FONTS_URL),
            "import.meta.env.OC_WEB_FONTS_URL": JSON.stringify(WEB_FONTS_URL),
            "import.meta.env.OC_OTA_UPDATES": override(
                "OC_OTA_UPDATES",
                JSON.stringify(process.env.OC_OTA_UPDATES),
            ),
            "import.meta.env.OC_APP_BUILD": JSON.stringify(appBuildName()),
            "import.meta.env.OC_BUILD_ENV": JSON.stringify(process.env.OC_BUILD_ENV),
            // Only the e2e suite's dev server exposes the client (#10550): never a built bundle
            "import.meta.env.OC_E2E": JSON.stringify("false"),
            "import.meta.env.OC_WEBAUTHN_ORIGIN": JSON.stringify(process.env.OC_WEBAUTHN_ORIGIN),
            "import.meta.env.OC_INTERNET_IDENTITY_URL": JSON.stringify(
                process.env.OC_INTERNET_IDENTITY_URL,
            ),
            "import.meta.env.OC_INTERNET_IDENTITY_CANISTER_ID": JSON.stringify(
                process.env.OC_INTERNET_IDENTITY_CANISTER_ID,
            ),
            "import.meta.env.OC_NFID_URL": JSON.stringify(process.env.OC_NFID_URL),
            "import.meta.env.OC_DFX_NETWORK": JSON.stringify(process.env.OC_DFX_NETWORK),
            "import.meta.env.OC_NODE_ENV": JSON.stringify(process.env.NODE_ENV ?? "production"),
            "import.meta.env.OC_WEBSITE_VERSION": JSON.stringify(process.env.OC_WEBSITE_VERSION),
            "import.meta.env.OC_ROLLBAR_ACCESS_TOKEN": JSON.stringify(
                process.env.OC_ROLLBAR_ACCESS_TOKEN,
            ),
            "import.meta.env.OC_IC_URL": maybeStringify(process.env.OC_IC_URL),
            "import.meta.env.OC_REPLICA_PORT": maybeStringify(process.env.OC_REPLICA_PORT),
            "import.meta.env.OC_II_DERIVATION_ORIGIN": maybeStringify(
                process.env.OC_II_DERIVATION_ORIGIN,
            ),
            "import.meta.env.OC_USER_INDEX_CANISTER": JSON.stringify(
                process.env.OC_USER_INDEX_CANISTER,
            ),
            "import.meta.env.OC_TRANSLATIONS_CANISTER": JSON.stringify(
                process.env.OC_TRANSLATIONS_CANISTER,
            ),
            "import.meta.env.OC_GROUP_INDEX_CANISTER": JSON.stringify(
                process.env.OC_GROUP_INDEX_CANISTER,
            ),
            "import.meta.env.OC_NOTIFICATIONS_CANISTER": JSON.stringify(
                process.env.OC_NOTIFICATIONS_CANISTER,
            ),
            "import.meta.env.OC_IDENTITY_CANISTER": JSON.stringify(
                process.env.OC_IDENTITY_CANISTER,
            ),
            "import.meta.env.OC_ONLINE_CANISTER": JSON.stringify(process.env.OC_ONLINE_CANISTER),
            "import.meta.env.OC_DAILY_PUZZLE_CANISTER": JSON.stringify(
                process.env.OC_DAILY_PUZZLE_CANISTER ?? "",
            ),
            "import.meta.env.OC_PROPOSALS_BOT_CANISTER": JSON.stringify(
                process.env.OC_PROPOSALS_BOT_CANISTER,
            ),
            "import.meta.env.OC_AIRDROP_BOT_CANISTER": JSON.stringify(
                process.env.OC_AIRDROP_BOT_CANISTER,
            ),
            "import.meta.env.OC_STORAGE_INDEX_CANISTER": JSON.stringify(
                process.env.OC_STORAGE_INDEX_CANISTER,
            ),
            "import.meta.env.OC_REGISTRY_CANISTER": JSON.stringify(
                process.env.OC_REGISTRY_CANISTER,
            ),
            "import.meta.env.OC_SIGN_IN_WITH_EMAIL_CANISTER": JSON.stringify(
                process.env.OC_SIGN_IN_WITH_EMAIL_CANISTER,
            ),
            "import.meta.env.OC_SIGN_IN_WITH_ETHEREUM_CANISTER": JSON.stringify(
                process.env.OC_SIGN_IN_WITH_ETHEREUM_CANISTER,
            ),
            "import.meta.env.OC_SIGN_IN_WITH_SOLANA_CANISTER": JSON.stringify(
                process.env.OC_SIGN_IN_WITH_SOLANA_CANISTER,
            ),
            "import.meta.env.OC_ONESEC_FORWARDER_CANISTER": JSON.stringify(
                process.env.OC_ONESEC_FORWARDER_CANISTER,
            ),
            "import.meta.env.OC_ONESEC_MINTER_CANISTER": JSON.stringify(
                process.env.OC_ONESEC_MINTER_CANISTER,
            ),
            "import.meta.env.OC_BLOB_URL_PATTERN": JSON.stringify(process.env.OC_BLOB_URL_PATTERN),
            "import.meta.env.OC_BRIDGE_AVATARS_URL": JSON.stringify(
                process.env.OC_BRIDGE_AVATARS_URL ?? "",
            ),
            "import.meta.env.OC_PRICE_SERVICE_URL": JSON.stringify(
                process.env.OC_PRICE_SERVICE_URL ?? "",
            ),
            "import.meta.env.OC_MINI_APP_SERVICE_URL": JSON.stringify(
                process.env.OC_MINI_APP_SERVICE_URL ?? "",
            ),
            "import.meta.env.OC_CANISTER_URL_PATH": JSON.stringify(
                process.env.OC_CANISTER_URL_PATH,
            ),
            "import.meta.env.OC_USERGEEK_APIKEY": JSON.stringify(process.env.OC_USERGEEK_APIKEY),
            "import.meta.env.OC_VIDEO_BRIDGE_URL": JSON.stringify(process.env.OC_VIDEO_BRIDGE_URL),
            "import.meta.env.OC_DISCORD_BRIDGE_LINK_URL": JSON.stringify(
                process.env.OC_DISCORD_BRIDGE_LINK_URL ?? "",
            ),
            "import.meta.env.OC_TELEGRAM_BRIDGE_LINK_URL": JSON.stringify(
                process.env.OC_TELEGRAM_BRIDGE_LINK_URL ?? "",
            ),
            "import.meta.env.OC_TWITCH_BRIDGE_LINK_URL": JSON.stringify(
                process.env.OC_TWITCH_BRIDGE_LINK_URL ?? "",
            ),
            "import.meta.env.OC_NCA_REPORTER_URL": JSON.stringify(process.env.OC_NCA_REPORTER_URL),
            "import.meta.env.OC_PREVIEW_PROXY_URL": JSON.stringify(
                process.env.OC_PREVIEW_PROXY_URL,
            ),
            "import.meta.env.OC_TRANSLATE_PROXY_URL": JSON.stringify(
                process.env.OC_TRANSLATE_PROXY_URL,
            ),
            "import.meta.env.OC_METERED_APIKEY": JSON.stringify(process.env.OC_METERED_APIKEY),
            "import.meta.env.OC_KLIPY_APIKEY": JSON.stringify(process.env.OC_KLIPY_APIKEY),
            "import.meta.env.OC_CORS_APIKEY": JSON.stringify(process.env.OC_CORS_APIKEY),
            "import.meta.env.OC_WALLET_CONNECT_PROJECT_ID": JSON.stringify(
                process.env.OC_WALLET_CONNECT_PROJECT_ID,
            ),
            "import.meta.env.OC_SERVICE_WORKER_PATH": JSON.stringify(
                process.env.OC_SERVICE_WORKER_PATH,
            ),
            "import.meta.env.OC_BITCOIN_MAINNET_ENABLED": JSON.stringify(
                process.env.OC_BITCOIN_MAINNET_ENABLED,
            ),
            "import.meta.env.OC_VAPID_PUBLIC_KEY": JSON.stringify(process.env.OC_VAPID_PUBLIC_KEY),
            "import.meta.env.OC_ACCOUNT_LINKING_CODES_ENABLED": JSON.stringify(
                process.env.OC_ACCOUNT_LINKING_CODES_ENABLED,
            ),
            "import.meta.env.OC_ALCHEMY_API_KEY": JSON.stringify(process.env.OC_ALCHEMY_API_KEY),
            "import.meta.env.OC_BASE_ORIGIN": JSON.stringify(process.env.OC_BASE_ORIGIN),
        }),

        html({
            template: ({ files }) => {
                const jsEntry = files.js.find((f) => f.isEntry);
                const jsEntryFile = jsEntry.fileName;
                // The entry is a tiny facade that statically imports the real
                // main-*.js and vendor-*.js chunks; preload them so the browser
                // doesn't spend a round trip discovering them from the facade.
                const modulePreloads = jsEntry.imports
                    .map((f) => `<link rel="modulepreload" href="/${f}" />`)
                    .join("");
                // Google Analytics is disabled: GA4 sets cookies which would
                // require a consent banner under PECR, and cookieless consent
                // mode yields almost no usable data. To re-enable, set
                // gaEnabled to true AND add https://www.googletagmanager.com/
                // back to script-src in rollup.extras.mjs, then revisit the
                // analytics wording in the privacy policy (PrivacyContent.svelte
                // sections 4 and 6) and the cookie-consent question.
                const gaEnabled = false;
                // Google Tag Manager + gtag is production-only: gated on the build
                // env, never included otherwise. gtag stays defined as a no-op
                // dataLayer push in non-production builds so page-view calls
                // elsewhere in the app don't throw. This goes through `inlineScripts`
                // so its body is sha256-hashed into the CSP `script-src`: the prod
                // page is governed by this meta CSP (the canister only sets a
                // `frame-ancestors` header), which has no `'unsafe-inline'`, so an
                // un-hashed inline script would be blocked.
                const analyticsBody =
                    production && gaEnabled
                        ? `window.dataLayer = window.dataLayer || [];
                    function gtag(){dataLayer.push(arguments);}
                    gtag('js', new Date());
                    gtag('config', 'G-7P9R6CJLNR');
                    var gtagScript = document.createElement('script');
                    gtagScript.async = true;
                    gtagScript.src = 'https://www.googletagmanager.com/gtag/js?id=G-7P9R6CJLNR';
                    document.head.appendChild(gtagScript);
                    (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
                    new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
                    j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
                    'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
                    })(window,document,'script','dataLayer','GTM-WQD48GK2');`
                        : `window.dataLayer = window.dataLayer || [];
                    function gtag(){dataLayer.push(arguments);}`;

                // Goes behind the entry's preloads in the <head>, so that what has to run first is
                // asked for first. No stylesheet may be linked ahead of it, or of the entry: a
                // script does not run until every stylesheet linked before it has loaded. In
                // WebKit that goes for one a script adds too (see the fonts in rollup.extras.mjs).
                const webLayout = webLayoutFlag() === "v3";
                const nativeLayout = nativeLayoutFlag() === "v4";
                const startupScript = generateStartupScript({
                    chunks: files.js.filter((f) => f.type === "chunk"),
                    version,
                    mobileLayout: override(
                        "OC_MOBILE_LAYOUT",
                        JSON.stringify(process.env.OC_MOBILE_LAYOUT),
                    ),
                    webLayout,
                    nativeLayout,
                });
                const inlineScripts = [
                    `window.OC_WEBSITE_VERSION = "${version}";`,
                    `var parcelRequire;`,
                    analyticsBody,
                ];
                const csp = generateCspForScripts([startupScript, ...inlineScripts]);
                otaCsp = generateCspForScripts([startupScript, ...inlineScripts], false, true);

                const analyticsNoscript =
                    production && gaEnabled
                        ? `<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-WQD48GK2" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>`
                        : "";

                // TODO this is a duplicate of the index.html file, we should
                // have only one source for our index html.
                return `
                        <!DOCTYPE html>
                        <html lang="en">
                            <head>
                                <meta name="theme-color" media="(prefers-color-scheme: light)" content="#22A7F2" />
                                <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#1B1C21" />
                                <meta name="description" content="OpenChat is a fully featured chat application running end-to-end on the Internet Computer blockchain." />
                                <meta property="og:title" content="OpenChat">
                                <meta property="og:type" content="website" />
                                <meta property="og:description" content="OpenChat is a fully featured chat application running end-to-end on the Internet Computer blockchain.">
                                <meta property="og:image" content="https://oc.app/assets/share-oc-light.png">
                                <meta name="twitter:image" content="https://oc.app/assets/share-oc-light.png">
                                <meta property="og:url" content="https://oc.app">
                                <meta name="twitter:card" content="summary_large_image">
                                <meta property="og:site_name" content="OpenChat">
                                <meta name="twitter:image:alt" content="OpenChat is a fully featured chat application running end-to-end on the Internet Computer blockchain.">
                                <meta http-equiv="Content-Security-Policy" content="${csp}" />
                                <meta charset="utf-8" />
                                <meta name="viewport" content="width=device-width, initial-scale=1">
                                <meta name="apple-mobile-web-app-title" content="OpenChat" />
                                <link rel="canonical" href="/">
                                <title>OpenChat</title>
                                <link rel="manifest" href="/openchat.webmanifest" />
                                <link rel="apple-touch-startup-image" href="/_/raw/apple-touch-icon.png" />
                                <link rel="apple-touch-icon" href="/_/raw/apple-touch-icon.png" />
                                <link rel="icon" type="image/png" href="/icon.png" />
                                ${modulePreloads}
                                <link rel="preconnect" href="https://fonts.googleapis.com" />
                                <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
                                <script>${startupScript}</script>
                                <script type="module" defer src="/${jsEntryFile}"></script>
                                ${inlineScripts.map((s) => `<script>${s}</script>`).join("")}
                            </head>
                            ${PROFILE_LINK_TEMPLATE}
                            <body>
                                ${analyticsNoscript}
                            </body>
                        </html>
                    `;
            },
        }),

        ...(process.env.ANALYZE
            ? [
                  visualizer({
                      filename: "bundle_stats.html",
                      open: false,
                      gzipSize: true,
                      brotliSize: true,
                  }),
              ]
            : []),

        // We're building for production (npm run build
        // instead of npm run dev), minify
        terser(),

        // Pull in the worker and service worker
        copy({
            targets: [
                {
                    src: "../openchat-worker/lib/*",
                    dest: "build",
                },
                {
                    src: "../openchat-service-worker/lib/*",
                    dest: "build",
                },
            ],
            hook: "generateBundle",
        }),
        sourcemapNewline(),
        execute({
            commands: [
                `../../scripts/get-public-key.sh ${process.env.OC_DFX_NETWORK} > ./public/public-key`,
                // Build the worker + service worker from source into their lib/
                // dirs before the copy step above pulls them into build/.
                `node ./build-workers.mjs`,
                // Daily's call machine, served from our own origin, pinned (#10124)
                `node ./fetch-daily-call-machine.mjs`,
            ],
            hook: "buildStart",
        }),
        canisterMap(),
        androidBundlePlugin({ version, csp: () => otaCsp }),
    ],
    watch: {
        clearScreen: false,
    },
};
