// eslint.config.mjs

import { FlatCompat } from "@eslint/eslintrc";
import js from "@eslint/js";
import typescriptEslint from "@typescript-eslint/eslint-plugin";
import tsParser from "@typescript-eslint/parser";
import prettier from "eslint-plugin-prettier";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import { dirname } from "path";
import { fileURLToPath } from "url";
import noPagejsDirect from "./eslint-rules/no-pagejs-direct.mjs";
import noRestrictedDynamicImports from "./eslint-rules/no-restricted-dynamic-imports.mjs";

// __dirname equivalent
const __dirname = dirname(fileURLToPath(import.meta.url));

// Load the ESM-only Svelte plugin via dynamic import
const svelte = await import("eslint-plugin-svelte").then((mod) => mod.default ?? mod);
const svelteParser = await import("svelte-eslint-parser").then((mod) => mod.default ?? mod);

// What app code may not import. The same patterns cover static imports and re-exports
// (no-restricted-imports) and dynamic import() (local/no-restricted-dynamic-imports).
const agentOrWorker = {
    regex: "^@(agent|worker)($|[/?])|(^|/)openchat-(agent|worker)/",
    message: "The app talks to the agent and worker only through @client.",
};
const insideClient = {
    regex: "^@client[/?]|(^|/)openchat-client/",
    message: "Import from @client, not from a path inside it.",
};

function restrictAppImports(...patterns) {
    return {
        "no-restricted-imports": ["error", { patterns }],
        "local/no-restricted-dynamic-imports": ["error", { patterns }],
    };
}

// app/src/logic holds view-agnostic flow state shared by every tree (see frontend/CLAUDE.md).
// Components are PascalCase .svelte files; the rune modules are imported as "x.svelte". The native
// tree is matched by its own paths only, as utils/native (the Tauri bridges) is shared.
const logicMessage =
    "app/src/logic is view-agnostic: return an outcome and let the view navigate, toast or publish.";
const logicViews = {
    regex: "(^|/)[A-Z][^/]*\\.svelte$|^@shared_components/|(^|/)(components|components_mobile|components_shared|web)/|^@src/native/|(^|/)\\.\\./native/",
    message: "app/src/logic must not import components or the view trees.",
};
const logicSideEffects = [
    { regex: "(^|/)stores/toast$", message: logicMessage },
    { regex: "(^|/)utils/navigation$", importNames: ["navigate"], message: logicMessage },
    { regex: "^@(client|shared)$", importNames: ["publish"], message: logicMessage },
];

// The new UIs name groups, channels and communities with a whole phrase per level, levelText.*
// (interpolateNewUi, and the timeline's ...NewUi functions); the old trees' interpolate and timeline
// text put level.* in a {level}, whose words are wrong in some languages. Static imports only: a
// dynamic import() hands over the whole module, so it can't be restricted by name.
const oldLevelWords = [
    {
        regex: "(^|[/@])i18n/i18n$",
        importNames: ["interpolate"],
        message: "The new UIs use interpolateNewUi: it names the level with levelText.*.",
    },
    {
        regex: "(^|/)logic/conversation/timelineEventText$",
        importNames: ["timelineEventText", "aggregateEventText"],
        message:
            "The new UIs use timelineEventTextNewUi / aggregateEventTextNewUi: they name the level with levelText.*.",
    },
];
// app/src/logic modules only the new UIs use that word a {level}: they get oldLevelWords too.
const newUiOnlyLogic = ["app/src/logic/conversation/messageRow.ts"];

const svelteStoreMessage =
    "Use runes or the custom stores in openchat-client/src/utils/stores.ts (see frontend/CLAUDE.md).";

const compat = new FlatCompat({
    baseDirectory: __dirname,
    recommendedConfig: js.configs.recommended,
    allConfig: js.configs.all,
});

export default defineConfig([
    {
        languageOptions: {
            parser: tsParser,
            parserOptions: {
                ecmaVersion: "latest",
                sourceType: "module",
            },
        },
        plugins: {
            "@typescript-eslint": typescriptEslint,
            prettier,
            svelte,
            local: {
                rules: {
                    "no-pagejs-direct": noPagejsDirect,
                    "no-restricted-dynamic-imports": noRestrictedDynamicImports,
                },
            },
        },
        extends: compat.extends(
            "eslint:recommended",
            "plugin:@typescript-eslint/recommended",
            "prettier",
        ),
        rules: {
            "@typescript-eslint/no-explicit-any": ["error"],
            "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
            "local/no-pagejs-direct": "error",
            // New state uses runes or the custom stores in openchat-client/src/utils/stores.ts.
            // Type-only imports stay allowed: the custom stores implement svelte/store's contract.
            "@typescript-eslint/no-restricted-imports": [
                "error",
                {
                    paths: [{ name: "svelte/store", allowTypeImports: true, message: svelteStoreMessage }],
                },
            ],
            "no-restricted-syntax": [
                "error",
                { selector: "ImportExpression[source.value='svelte/store']", message: svelteStoreMessage },
            ],
        },
    },
    // The app reaches the worker and agent only through the client, and the client only through its entry point.
    {
        files: ["app/src/**/*.ts", "app/src/**/*.js", "app/src/**/*.svelte"],
        rules: restrictAppImports(agentOrWorker, insideClient),
    },
    // Tests may reach inside the client to build its internal state; the agent and worker stay off limits.
    {
        files: ["app/src/**/*.spec.ts", "app/src/**/*.test.ts"],
        rules: restrictAppImports(agentOrWorker),
    },
    // The new UIs' {level} words: interpolateNewUi and the timeline's ...NewUi (oldLevelWords).
    {
        files: [
            "app/src/web/**/*.ts",
            "app/src/web/**/*.svelte",
            "app/src/native/**/*.ts",
            "app/src/native/**/*.svelte",
        ],
        ignores: ["app/src/**/*.spec.ts", "app/src/**/*.test.ts"],
        rules: {
            "no-restricted-imports": [
                "error",
                {
                    patterns: [
                        agentOrWorker,
                        insideClient,
                        ...oldLevelWords,
                    ],
                },
            ],
        },
    },
    // app/src/logic stays view-agnostic. Its specs may reach inside the client like the others.
    {
        files: ["app/src/logic/**/*.ts"],
        ignores: ["app/src/logic/**/*.spec.ts", "app/src/logic/**/*.test.ts"],
        rules: {
            "no-restricted-imports": [
                "error",
                {
                    patterns: [
                        agentOrWorker,
                        insideClient,
                        { ...logicViews, caseSensitive: true },
                        ...logicSideEffects,
                    ],
                },
            ],
            "local/no-restricted-dynamic-imports": [
                "error",
                { patterns: [agentOrWorker, insideClient, logicViews, logicSideEffects[0]] },
            ],
        },
    },
    // The logic only the new UIs use words a {level} as they do: the logic rules plus oldLevelWords.
    {
        files: newUiOnlyLogic,
        rules: {
            "no-restricted-imports": [
                "error",
                {
                    patterns: [
                        agentOrWorker,
                        insideClient,
                        { ...logicViews, caseSensitive: true },
                        ...logicSideEffects,
                        ...oldLevelWords,
                    ],
                },
            ],
        },
    },
    // Files that used svelte/store before the rule. Move each to runes or the custom stores when you touch it,
    // then take it off this list. Never add to it.
    {
        files: [
            "app/src/actions/longpress.ts",
            "app/src/actions/translatable.ts",
            "app/src/components/home/ExternalContent.spec.ts",
            "app/src/components/home/MemeBuilder.spec.ts",
            "app/src/components_shared/calendar/weekdays.ts",
            "app/src/i18n/i18n.ts",
            "app/src/i18n/localeFallback.spec.ts",
            "app/src/i18n/storedLocale.spec.ts",
            "app/src/stores/androidInterfaceSizes.ts",
            "app/src/stores/automation.ts",
            "app/src/stores/chatListView.ts",
            "app/src/stores/chatShortcuts.ts",
            "app/src/stores/messageToForward.ts",
            "app/src/stores/pendingShare.ts",
            "app/src/stores/pinNumber.ts",
            "app/src/stores/proposalSections.ts",
            "app/src/stores/quickReactions.ts",
            "app/src/stores/rtl.ts",
            "app/src/stores/search.svelte.ts",
            "app/src/stores/snow.ts",
            "app/src/stores/solana/walletStore.ts",
            "app/src/stores/time.ts",
            "app/src/stores/toast.ts",
            "app/src/stores/video.call.spec.ts",
            "app/src/stores/video.spec.ts",
            "app/src/stores/video.ts",
            "app/src/stores/xframe.ts",
            "app/src/theme/themeV2.ts",
            "app/src/theme/themes.ts",
            "app/src/utils/access.ts",
            "app/src/utils/native/call_bridge.spec.ts",
            "app/src/utils/native/share_target.ts",
            "app/src/utils/navigation.ts",
            "app/src/utils/share.ts",
            "app/src/utils/store.ts",
            "app/src/utils/user.ts",
            "openchat-client/src/openchat.ts",
            "openchat-client/src/state/app/appStores.spec.ts",
            "openchat-client/src/stores/background.ts",
            "openchat-client/src/stores/i18n.spec.ts",
            "openchat-client/src/stores/lastOnlineDates.ts",
            "openchat-client/src/stores/mapStore.spec.ts",
            "openchat-client/src/stores/minutesOnline.ts",
            "openchat-client/src/stores/network.ts",
            "openchat-client/src/stores/profiling.ts",
            "openchat-client/src/stores/rules.ts",
            "openchat-client/src/stores/throttling.ts",
            "openchat-client/src/stores/typing.ts",
            "openchat-client/src/utils/cryptoFormatter.ts",
            "openchat-client/src/utils/poller.ts",
            "openchat-client/src/utils/rtc.ts",
            "openchat-client/src/utils/stores.spec.ts",
            "openchat-client/src/utils/user.spec.ts",
        ],
        rules: {
            "@typescript-eslint/no-restricted-imports": "off",
            "no-restricted-syntax": "off",
        },
    },
    // Explicit exceptions: files that are permitted to import page.js directly.
    // navigation.ts owns the routing API; the others bootstrap or register page.js routes,
    // and SlidingModals does a URL-sync replace inside a popstate handler.
    // The Svelte files also need svelte-eslint-parser so tsParser doesn't choke on Svelte syntax.
    {
        files: [
            "app/src/utils/navigation.ts",
            "openchat-client/src/state/path/stores.ts",
            // for specs: resolves URLs with the route table (src/web, src/native) as page.js does
            "app/src/utils/routeTable.testing.ts",
            // runs the router for real: what it checks is the history page.js and it both write
            "app/src/native/shell/backEntries.spec.ts",
        ],
        rules: {
            "local/no-pagejs-direct": "off",
        },
    },
    // The library is app-agnostic: the app passes in what it needs (frontend/CLAUDE.md).
    {
        files: [
            "openchat-ui/src/lib/**/*.ts",
            "openchat-ui/src/lib/**/*.svelte",
            "openchat-ui/src/native/**/*.ts",
            "openchat-ui/src/native/**/*.svelte",
        ],
        rules: restrictAppImports({
            regex: "^@(src|client|shared|agent|worker|utils|stores|i18n|actions|theme|styles|shared_components|webcomponents)($|[/?])|(^|/)(app|openchat-client|openchat-shared|openchat-agent|openchat-worker)/",
            message: "@openchat/ui is app-agnostic: take what it needs as props.",
        }),
    },
    // openchat-ui's plain-JS behaviours (a11y.js, tooltip.js) run in the browser.
    {
        files: ["openchat-ui/src/**/*.js"],
        languageOptions: {
            globals: {
                ...globals.browser,
            },
        },
    },
    // Lint every Svelte component with the same rules as the .ts files.
    {
        files: ["**/*.svelte"],
        languageOptions: {
            parser: svelteParser,
            parserOptions: {
                parser: tsParser,
                extraFileExtensions: [".svelte"],
            },
            globals: {
                ...globals.browser,
            },
        },
        rules: {
            // TypeScript already reports undefined names, and no-undef doesn't know the DOM types
            // (NodeListOf, CanvasImageSource). typescript-eslint turns it off for .ts files for the same reason.
            "no-undef": "off",
            // typescript-eslint switches these on for .ts files only; components get them too.
            "no-var": "error",
            "prefer-rest-params": "error",
            "prefer-spread": "error",
            // The core prefer-const flags `let { ... } = $props()` and `let x = $derived(...)`, which Svelte writes
            // with `let`. eslint-plugin-svelte's version understands runes.
            // `destructuring: "all"`: a destructuring that mixes reassigned and fixed names stays `let`.
            "svelte/prefer-const": ["error", { destructuring: "all" }],
        },
    },
    {
        files: [
            "app/src/components/Router.svelte",
            "app/src/components_mobile/Router.svelte",
            "app/src/web/router/Router.svelte",
            "app/src/native/router/Router.svelte",
            "app/src/components_mobile/home/SlidingModals.svelte",
        ],
        languageOptions: {
            parser: svelteParser,
            parserOptions: {
                parser: tsParser,
            },
            globals: {
                ...globals.browser,
                gtag: "readonly",
                PageJS: "readonly",
            },
        },
        rules: {
            "local/no-pagejs-direct": "off",
            // PageJS types and callback signatures use `any`; pre-existing in these files.
            "@typescript-eslint/no-explicit-any": "off",
        },
    },
    // The e2e suite's scripts (#10550) run in Node.
    {
        files: ["e2e/**/*.mjs"],
        languageOptions: { globals: globals.node },
    },
    globalIgnores([
        "**/candid/*.ts",
        "**/candid/*.js",
        // Compiled/bundled output — never lint build artifacts (the sub-packages' top-level lib/;
        // openchat-ui/src/lib is library source and is linted).
        "*/lib/**",
        "**/build/**",
        "**/dist/**",
        "**/dist-js/**",
        // Standalone sub-packages with their own tooling and tsconfig. These were
        // not covered by the pre-consolidation per-package lint, so keep them out
        // of the single root lint too.
        "component-lib/**",
        "component-test/**",
        "tauri-plugin-oc/**",
        // Node-side build & tooling scripts (rollup/vite/vitest/svelte configs,
        // codegen, dependency-cruiser, the eslint config itself). These live
        // outside the app source and use Node globals; the old per-package
        // `eslint ./src` never linted them.
        "**/*.config.js",
        "**/*.config.cjs",
        "**/*.config.mjs",
        "**/*.config.ts",
        "**/*.cjs",
        "**/rollup.extras.mjs",
        "**/rollup-plugin-*.mjs",
        "**/build-workers.mjs",
        "**/fetch-daily-call-machine.mjs",
        "**/scripts/*.mjs",
        "**/svelte.config.js",
        "**/.dependency-cruiser.js",
        "eslint.config.mjs",
        "eslint-rules/**",
    ]),
]);
