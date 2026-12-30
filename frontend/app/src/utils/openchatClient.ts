import { OpenChat, type OpenChatConfig } from "@client";

/** Where uploaded blobs (avatars, profile backgrounds …) are served from. */
export const blobUrlPattern: string = import.meta.env.OC_BLOB_URL_PATTERN!;

/** Where the bridges serve Telegram users' photos; empty without (a test environment). */
export const bridgeAvatarsUrl: string = import.meta.env.OC_BRIDGE_AVATARS_URL ?? "";

/** This build of the website. */
export const websiteVersion: string = import.meta.env.OC_WEBSITE_VERSION!;

/** A production build, as against a dev server or a test run. */
export const productionBuild: boolean = import.meta.env.OC_NODE_ENV === "production";

/** The video bridge, which the native shell tells when the user declines a call from its ring. */
export const videoBridgeUrl: string | undefined = import.meta.env.OC_VIDEO_BRIDGE_URL || undefined;

/** What only the new trees (web, native) turn on (see OpenChatConfig). */
export type NewUiBehaviour = Pick<
    OpenChatConfig,
    "chatsBeforeUsers" | "queueOfflineSends" | "resumeSignUpAfterReload"
>;

/** The new trees' behaviour: all on. */
export const NEW_UI_BEHAVIOUR: NewUiBehaviour = {
    chatsBeforeUsers: true,
    queueOfflineSends: true,
    resumeSignUpAfterReload: true,
};

// The one OpenChat client config, built from the OC_* build env. Each App tree (components,
// components_mobile, web) creates its client with this once at startup. `newUi`: only the new
// trees (web, native) pass it.
export function createOpenChatClient(
    i18nFormatter: OpenChatConfig["i18nFormatter"],
    logger: OpenChatConfig["logger"],
    newUi: NewUiBehaviour = {},
): OpenChat {
    const client = new OpenChat({
        mobileLayout: import.meta.env.OC_MOBILE_LAYOUT,
        chatsBeforeUsers: newUi.chatsBeforeUsers ?? false,
        queueOfflineSends: newUi.queueOfflineSends ?? false,
        resumeSignUpAfterReload: newUi.resumeSignUpAfterReload ?? false,
        icUrl: import.meta.env.OC_IC_URL,
        webAuthnOrigin: import.meta.env.OC_WEBAUTHN_ORIGIN,
        iiDerivationOrigin: import.meta.env.OC_II_DERIVATION_ORIGIN,
        openStorageIndexCanister: import.meta.env.OC_STORAGE_INDEX_CANISTER!,
        groupIndexCanister: import.meta.env.OC_GROUP_INDEX_CANISTER!,
        notificationsCanister: import.meta.env.OC_NOTIFICATIONS_CANISTER!,
        identityCanister: import.meta.env.OC_IDENTITY_CANISTER!,
        onlineCanister: import.meta.env.OC_ONLINE_CANISTER!,
        dailyPuzzleCanister: import.meta.env.OC_DAILY_PUZZLE_CANISTER ?? "",
        userIndexCanister: import.meta.env.OC_USER_INDEX_CANISTER!,
        translationsCanister: import.meta.env.OC_TRANSLATIONS_CANISTER!,
        registryCanister: import.meta.env.OC_REGISTRY_CANISTER!,
        internetIdentityUrl: import.meta.env.OC_INTERNET_IDENTITY_URL!,
        internetIdentityCanister: import.meta.env.OC_INTERNET_IDENTITY_CANISTER_ID!,
        nfidUrl: import.meta.env.OC_NFID_URL!,
        userGeekApiKey: import.meta.env.OC_USERGEEK_APIKEY!,
        videoBridgeUrl: import.meta.env.OC_VIDEO_BRIDGE_URL!,
        translateProxyUrl: import.meta.env.OC_TRANSLATE_PROXY_URL!,
        previewProxyUrl: import.meta.env.OC_PREVIEW_PROXY_URL,
        meteredApiKey: import.meta.env.OC_METERED_APIKEY!,
        blobUrlPattern,
        bridgeAvatarsUrl,
        priceServiceUrl: import.meta.env.OC_PRICE_SERVICE_URL ?? "",
        miniAppServiceUrl: import.meta.env.OC_MINI_APP_SERVICE_URL ?? "",
        canisterUrlPath: import.meta.env.OC_CANISTER_URL_PATH!,
        proposalBotCanister: import.meta.env.OC_PROPOSALS_BOT_CANISTER!,
        signInWithEmailCanister: import.meta.env.OC_SIGN_IN_WITH_EMAIL_CANISTER!,
        signInWithEthereumCanister: import.meta.env.OC_SIGN_IN_WITH_ETHEREUM_CANISTER!,
        signInWithSolanaCanister: import.meta.env.OC_SIGN_IN_WITH_SOLANA_CANISTER!,
        oneSecForwarderCanister: import.meta.env.OC_ONESEC_FORWARDER_CANISTER!,
        oneSecMinterCanister: import.meta.env.OC_ONESEC_MINTER_CANISTER!,
        i18nFormatter,
        logger,
        websiteVersion,
        rollbarApiKey: import.meta.env.OC_ROLLBAR_ACCESS_TOKEN!,
        env: import.meta.env.OC_BUILD_ENV!,
        bitcoinMainnetEnabled: import.meta.env.OC_BITCOIN_MAINNET_ENABLED! === "true",
        vapidPublicKey: import.meta.env.OC_VAPID_PUBLIC_KEY!,
        accountLinkingCodesEnabled: import.meta.env.OC_ACCOUNT_LINKING_CODES_ENABLED! === "true",
        baseOrigin: import.meta.env.OC_BASE_ORIGIN!,
    });
    // The e2e suite (frontend/e2e, #10550) checks what a user did through their client. Only an
    // e2e dev server sets OC_E2E; production builds fold this branch away (rollup.config.mjs).
    if (import.meta.env.OC_E2E === "true") {
        window.__ocTest = { client };
    }
    return client;
}

declare global {
    interface Window {
        __ocTest?: { client: OpenChat };
    }
}
