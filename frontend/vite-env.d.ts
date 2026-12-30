/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly OC_ACCOUNT_LINKING_CODES_ENABLED: string;
    readonly OC_AIRDROP_BOT_CANISTER: string;
    readonly OC_ALCHEMY_API_KEY: string;
    // Which app build this is ("android-full", "android-store", "ios-store"), "" for the website and
    // the over-the-air updates cut from it, and undefined on a dev server. A build-time constant.
    readonly OC_APP_BUILD: string | undefined;
    readonly OC_APP_STORE: string;
    readonly OC_APP_TYPE: "android" | "ios" | "web" | undefined;
    readonly OC_MOBILE_LAYOUT: "v1" | "v2";
    // "v3" builds in the new web UI (src/web); anything else leaves it out. A build-time constant.
    readonly OC_WEB_LAYOUT: string;
    // "v4" builds in the native tree (src/native) for the apps and phones; anything else leaves it
    // out. A build-time constant.
    readonly OC_NATIVE_LAYOUT: string;
    // The font stylesheets of the existing App trees and of the new web UI (rollup.extras.mjs)
    readonly OC_APP_FONTS_URL: string;
    readonly OC_WEB_FONTS_URL: string;
    readonly OC_BITCOIN_MAINNET_ENABLED: string;
    readonly OC_BLOB_URL_PATTERN: string;
    readonly OC_BRIDGE_AVATARS_URL: string;
    readonly OC_BUILD_ENV: string;
    readonly OC_CANISTER_URL_PATH: string;
    readonly OC_DFX_NETWORK: string;
    // "true" on the e2e suite's dev server (frontend/e2e): the app exposes its client to the tests
    readonly OC_E2E: string | undefined;
    readonly OC_GROUP_INDEX_CANISTER: string;
    readonly OC_IC_URL: string;
    readonly OC_IDENTITY_CANISTER: string;
    readonly OC_II_DERIVATION_ORIGIN: string;
    readonly OC_INTERNET_IDENTITY_CANISTER_ID: string;
    readonly OC_INTERNET_IDENTITY_URL: string;
    readonly OC_METERED_APIKEY: string;
    // Base URL of the off-chain NCA reporting service; empty disables automated filing
    readonly OC_NCA_REPORTER_URL: string;
    readonly OC_NFID_URL: string;
    readonly OC_NODE_ENV: string;
    readonly OC_NOTIFICATIONS_CANISTER: string;
    readonly OC_ONE_SEC_MINTER_CANISTER: string;
    readonly OC_DAILY_PUZZLE_CANISTER: string;
    readonly OC_ONLINE_CANISTER: string;
    readonly OC_OTA_UPDATES: "none" | "major" | "minor" | "patch";
    readonly OC_PREVIEW_PROXY_URL: string;
    readonly OC_PRICE_SERVICE_URL: string;
    readonly OC_MINI_APP_SERVICE_URL: string;
    readonly OC_PROPOSALS_BOT_CANISTER: string;
    readonly OC_TRANSLATE_PROXY_URL: string;
    readonly OC_REGISTRY_CANISTER: string;
    // Port of the local replica in dev builds (defaults to 8080)
    readonly OC_REPLICA_PORT?: string;
    readonly OC_ROLLBAR_ACCESS_TOKEN: string;
    readonly OC_SERVICE_WORKER_PATH: string;
    readonly OC_SIGN_IN_WITH_EMAIL_CANISTER: string;
    readonly OC_SIGN_IN_WITH_ETHEREUM_CANISTER: string;
    readonly OC_SIGN_IN_WITH_SOLANA_CANISTER: string;
    readonly OC_STORAGE_INDEX_CANISTER: string;
    readonly OC_KLIPY_APIKEY: string;
    readonly OC_TRANSLATIONS_CANISTER: string;
    readonly OC_USER_INDEX_CANISTER: string;
    readonly OC_USERGEEK_APIKEY: string;
    readonly OC_VIDEO_BRIDGE_URL: string;
    // Where a user goes to link their Discord account, with "{code}" replaced by the code the
    // UserIndex gave them: the Discord bridge, which takes them through Discord's OAuth. Empty hides
    // the option.
    readonly OC_DISCORD_BRIDGE_LINK_URL: string;
    // Likewise for Telegram, eg. a deep link to the bridge bot: https://t.me/<bot>?start={code}
    readonly OC_TELEGRAM_BRIDGE_LINK_URL: string;
    // Likewise for Twitch: the Twitch bridge, which takes them through Twitch's OAuth
    readonly OC_TWITCH_BRIDGE_LINK_URL: string;
    readonly OC_WALLET_CONNECT_PROJECT_ID: string;
    readonly OC_WEBAUTHN_ORIGIN: string;
    readonly OC_WEBSITE_VERSION: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
