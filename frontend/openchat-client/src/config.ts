import type { CommunityInvite, GroupInvite, Logger, MessageFormatter } from "@shared";

export type OpenChatConfig = {
    mobileLayout: "v1" | "v2";
    // Whether the first chat list may show before every user it names has loaded, the names
    // filling in as they arrive (`FoldUsers`). Only the new trees (src/web, src/native) set it.
    chatsBeforeUsers?: boolean;
    // Whether a message sent without a connection waits, shown as sending, and goes once the app is
    // back online (`OfflineSendQueue`), rather than failing with Retry. Only the new trees set it.
    queueOfflineSends?: boolean;
    // Whether a passkey sign-up interrupted by a reload carries on with the same passkey after it,
    // or the page says why it was signed out when it can't (#10596), rather than signing out without
    // a word. Only the new trees set it.
    resumeSignUpAfterReload?: boolean;
    icUrl?: string;
    webAuthnOrigin: string | undefined;
    iiDerivationOrigin?: string;
    openStorageIndexCanister: string;
    groupIndexCanister: string;
    notificationsCanister: string;
    identityCanister: string;
    onlineCanister: string;
    dailyPuzzleCanister: string;
    userIndexCanister: string;
    translationsCanister: string;
    registryCanister: string;
    internetIdentityUrl: string;
    internetIdentityCanister: string;
    nfidUrl: string;
    userGeekApiKey: string;
    videoBridgeUrl: string;
    translateProxyUrl: string;
    // The proxy a message's link previews are fetched through
    previewProxyUrl: string;
    meteredApiKey: string;
    enableMultiCrypto?: boolean;
    blobUrlPattern: string;
    // Where the bridges' CDN serves the avatars of the accounts they relay messages from, eg. a
    // Telegram user's photo. Empty where there's none.
    bridgeAvatarsUrl: string;
    // The pricing service, which every token price comes from. Empty where there's none, in which
    // case the prices come from ICPSwap and there are no price charts
    priceServiceUrl: string;
    // The MiniApp service, which games in messages are played through. Empty where there's none, in
    // which case their cards show only what's stored in their chats
    miniAppServiceUrl: string;
    canisterUrlPath: string;
    proposalBotCanister: string;
    signInWithEmailCanister: string;
    signInWithEthereumCanister: string;
    signInWithSolanaCanister: string;
    oneSecForwarderCanister: string;
    oneSecMinterCanister: string;
    i18nFormatter: MessageFormatter;
    logger: Logger;
    websiteVersion: string;
    rollbarApiKey: string;
    env: string;
    bitcoinMainnetEnabled: boolean;
    groupInvite?: GroupInvite;
    communityInvite?: CommunityInvite;
    vapidPublicKey: string;
    accountLinkingCodesEnabled: boolean;
    baseOrigin: string;
};
