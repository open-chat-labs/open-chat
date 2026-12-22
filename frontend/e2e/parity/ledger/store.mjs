// App store builds (#10550 phase 3, the store rules of epic #10363): what a store build
// (OC_APP_STORE=true, utils/features.ts) hides or turns off, one row per rule as the user meets it.
// A store build is one of the apps (Play, App Store), so the rows are about src/native, tested in
// the store build's own project (v3-store, OC_E2E_STORE=true). Content restriction is the client's
// (openchat-client/src/utils/restrictedContent.ts), so every tree gets the filtering; the rows are
// about what the tree shows for it. Legacy refs, under frontend/app/src, are where v2 (and v1,
// where it does) honours the flag; for a rule v2 left open, which the epic closes, where v2 offers
// what a store build mustn't. tip-store-build (tips.mjs) and diamond-store-build (diamond.mjs) are
// store-tip and store-diamond-buy here.

export const projects = { desktop: "v3-desktop", mobile: "v3-store" };

// the apps always mount src/native, and a browser never runs a store build (utils/layout.ts
// selectLayout: the desktop tree needs !nativeApp), so no store rule reaches src/web
const DESKTOP = {
    difference: "a store build never mounts the desktop tree (utils/layout.ts selectLayout)",
    decided: "epic #10363: store builds are the apps",
};
const NOT_YET = { untested: "not yet" };

const COMPOSER = "a store build's composer offers no prize, crypto transfer or swap";
const WALLET = "a store build has no wallet";
const DIAMOND = "a store build's Diamond screen offers no purchase";
const GATE = "a store build can't pay a payment gate";

export const rows = [
    {
        id: "store-composer",
        capability: "In a store build the composer's + offers no Send crypto, Prize or Swap",
        legacy: [
            "components_mobile/home/CustomMessageTrigger.svelte:215",
            "components_mobile/home/CustomMessageTrigger.svelte:222",
            "components_mobile/home/CustomMessageTrigger.svelte:232",
        ],
        desktop: DESKTOP,
        mobile: COMPOSER,
    },
    {
        // v2 opens the transfer builder; native has no slash commands yet, so nothing opens
        id: "store-crypto-command",
        capability: "In a store build /crypto opens no transfer (v2 left it open)",
        legacy: ["components_mobile/home/CurrentChat.svelte:144"],
        desktop: DESKTOP,
        mobile: NOT_YET,
    },
    {
        // the native menu leaves Tip out in every build until it has a tip sheet (tips.mjs)
        id: "store-tip",
        capability: "In a store build no message offers Tip; tips received still show",
        legacy: [
            "components/home/ChatMessage.svelte:486",
            "components_mobile/home/ChatMessage.svelte:505",
        ],
        desktop: DESKTOP,
        mobile: NOT_YET,
    },
    {
        id: "store-prize-claim",
        capability: "In a store build a prize offers no Claim; the card still shows",
        legacy: ["components_mobile/home/PrizeContent.svelte:347"],
        desktop: DESKTOP,
        mobile: {
            untested:
                "built: logic/conversation/messageRow.ts (canClaim off with disableClaimPrizeFeature)",
        },
    },
    {
        // a v2 Diamond member can accept (v2 hides only the builder); native's card has no Cancel
        // there either
        id: "store-swap-accept",
        capability: "In a store build a swap offer can't be accepted; the card still shows",
        legacy: ["components_mobile/home/P2PSwapContent.svelte:111"],
        desktop: DESKTOP,
        mobile: {
            untested:
                "built: native/features/conversation/ConversationScreen.svelte (no Accept or Cancel with disableP2PSwapFeature)",
        },
    },
    {
        // v2's bottom-bar swipe still reaches the wallet, without Send, Receive or Swap
        id: "store-wallet",
        capability:
            "In a store build there's no Wallet tab and no way to the wallet, its Send, Receive or Swap",
        legacy: [
            "components_mobile/home/bottom_bar/BottomBar.svelte:75",
            "components_mobile/home/bottom_bar/BottomBar.svelte:207",
            "components_mobile/home/wallet/BalanceActions.svelte:101",
        ],
        desktop: DESKTOP,
        mobile: WALLET,
    },
    {
        // native has no Make proposal in any build yet
        id: "store-proposals",
        capability: "In a store build a proposals group offers no Make proposal",
        legacy: ["components_mobile/home/CurrentChatMenu.svelte:52"],
        desktop: DESKTOP,
        mobile: NOT_YET,
    },
    {
        id: "store-diamond-buy",
        capability:
            "In a store build Diamond can't be bought or extended; the screen still explains it",
        legacy: [
            "components_mobile/home/upgrade/Upgrade.svelte:103",
            "components_mobile/home/upgrade/Upgrade.svelte:110",
        ],
        desktop: DESKTOP,
        mobile: DIAMOND,
    },
    {
        id: "store-diamond-upsell",
        capability: "In a store build an upsell says Explore Diamond, never Get Diamond",
        legacy: ["components_mobile/home/DiamondUpgradeBox.svelte:21"],
        desktop: DESKTOP,
        mobile: {
            untested:
                "#10846: the gates page and translate's alert say Explore Diamond; Create community's upsell has no button, as decided (Julian 2026-12-22)",
        },
    },
    {
        id: "store-streak-insurance",
        capability:
            "In a store build streak insurance isn't offered: it's paid in CHAT (v2 left it open)",
        legacy: [
            "components_mobile/home/user_profile/ChitSummary.svelte:176",
            "components_mobile/home/user_profile/ChitRewards.svelte:113",
        ],
        desktop: DESKTOP,
        mobile: NOT_YET,
    },
    {
        id: "store-gate-payment",
        capability:
            "In a store build a payment gate can't be paid, and a Diamond gate offers no way to get it",
        legacy: [
            "components_mobile/home/access/AccessGateSummary.svelte:121",
            "components_mobile/home/access/AccessGateSummary.svelte:229",
            "components_mobile/home/access/AccessGateSummary.svelte:238",
        ],
        desktop: DESKTOP,
        mobile: GATE,
    },
    {
        id: "store-restricted-explore",
        capability:
            "In a store build Explore leaves out offensive and adult communities and groups",
        legacy: ["components_mobile/home/communities/explore/Explore.svelte:113"],
        desktop: DESKTOP,
        mobile: NOT_YET,
    },
    {
        id: "store-restricted-setting",
        capability: "In a store build settings has no switches to show restricted content",
        legacy: ["components_mobile/home/user_profile/ChatsAndVideo.svelte:119"],
        desktop: DESKTOP,
        mobile: NOT_YET,
    },
    {
        id: "store-restricted-lists",
        capability:
            "In a store build a restricted group or community you're in lists as not available",
        legacy: [
            "components_mobile/home/ChatList.svelte:141",
            "components_mobile/home/communities_sheet/CommunitiesList.svelte:65",
            "components_mobile/home/communities_sheet/CommunitiesScroller.svelte:55",
        ],
        desktop: DESKTOP,
        mobile: {
            difference: "left out of the lists, not listed as not available",
            decided: "#10846 invariant 2: a store build never shows a restricted chat or community",
        },
    },
    {
        id: "store-restricted-notice",
        capability: "In a store build opening restricted content says Content not available",
        legacy: ["components/home/Home.svelte:842", "components_mobile/home/Home.svelte:514"],
        desktop: DESKTOP,
        mobile: { untested: "#10846: the shell shows it for the client's restrictedContent" },
    },
    {
        id: "store-restricted-message",
        capability: "In a store build a flagged message shows as not available",
        legacy: ["components_mobile/home/ChatMessageContent.svelte:104"],
        desktop: DESKTOP,
        mobile: {
            untested:
                "built: logic/conversation/messageRow.ts (restricted_content reads appStore.messageNotAvailable)",
        },
    },
    {
        id: "store-update",
        capability: "In a store build the update notice sends you to the store listing",
        legacy: [
            "components_mobile/NativeUpgradeBanner.svelte:23",
            "logic/appUpdate/updateNotices.svelte.ts:24",
        ],
        desktop: DESKTOP,
        mobile: {
            untested:
                "built: native/shell/AppUpdateSheet.svelte (androidUpgrade: the Play Store listing in a store build)",
        },
    },
];
