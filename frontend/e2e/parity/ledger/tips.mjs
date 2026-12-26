// Tips (#10550 phase 3): tipping someone's message in a token, and the tips a message has got, in
// the old trees and the new. Who may tip in a group is a permission (permissions.mjs perm-tip), and
// the tips in the activity feed are the activity area's. The form's rules (the steps, the balance
// and fees) are logic/tip's TipForm, which both old dialogs and the web's share; who's paid and when
// Tip is offered are the client's (`tipRecipient`, `messageMenu`). Legacy refs are under
// frontend/app/src.

const NOT_YET = { untested: "not yet" };

const TIP = "a tip reaches the message's author, shown on the message and in their wallet";
const TIP_LIMITS =
    "a tip needs the money and the PIN, and pays exactly what was typed once it has both";

export const rows = [
    {
        id: "tip-menu",
        capability: "Tip someone else's message from its menu",
        legacy: [
            "components/home/ChatMessageMenu.svelte:533",
            "components_mobile/home/ChatMessageOptions.svelte:510",
        ],
        desktop: TIP,
        mobile: TIP,
    },
    {
        id: "tip-chip",
        capability: "Tip a message again in a token from its tip chip",
        legacy: [
            "components/home/TipThumbnail.svelte:34",
            "components_mobile/home/message/Tips.svelte:28",
        ],
        desktop: NOT_YET,
        mobile: {
            untested:
                "built: native/features/conversation/ConversationScreen.svelte (a chip's onTip opens TipSheet on its token)",
        },
    },
    {
        id: "tip-token",
        capability: "Choose the token to tip in, starting on the one last sent",
        legacy: [
            "components/home/TipBuilder.svelte:196",
            "components_mobile/home/TipBuilder.svelte:154",
        ],
        desktop: NOT_YET,
        mobile: {
            untested:
                "built: native/features/conversation/TipSheet.svelte (from the token last sent; the tokens held, as Send crypto's)",
        },
    },
    {
        id: "tip-amount",
        capability:
            "Make the tip up in $0.01, $0.10 and $1 steps where the token has a price, or type an amount in the token",
        legacy: [
            "components/home/TipBuilder.svelte:235",
            "components/home/TipBuilder.svelte:284",
            "components_mobile/home/TipBuilder.svelte:182",
            "components_mobile/home/TipBuilder.svelte:228",
        ],
        desktop: TIP,
        mobile: TIP,
    },
    {
        id: "tip-cost",
        capability: "See what the tip is in dollars, the fee on top, and the balance",
        legacy: [
            "components/home/TipBuilder.svelte:204",
            "components/home/TipBuilder.svelte:245",
            "components_mobile/home/TipBuilder.svelte:192",
        ],
        desktop: NOT_YET,
        mobile: {
            untested:
                "built: native/features/conversation/TipSheet.svelte (logic/tip tipNote, the web's)",
        },
    },
    {
        id: "tip-limit",
        capability: "A tip and its fees can't be more than the balance",
        legacy: [
            "components/home/TipBuilder.svelte:239",
            "components/home/TipBuilder.svelte:288",
            "components_mobile/home/TipBuilder.svelte:186",
            "components_mobile/home/TipBuilder.svelte:232",
        ],
        desktop: TIP_LIMITS,
        mobile: TIP_LIMITS,
    },
    {
        id: "tip-empty",
        capability: "An empty account shows where to deposit the token, with Refresh",
        legacy: [
            "components/home/TipBuilder.svelte:222",
            "components/home/TipBuilder.svelte:318",
            "components_mobile/home/TipBuilder.svelte:162",
        ],
        desktop: {
            untested: "not yet (the IC address only, no network picker or QR)",
        },
        mobile: {
            untested:
                "built: native/features/conversation/TipSheet.svelte (as the native builders: NoTokens' Receive, no address in the sheet)",
        },
    },
    {
        id: "tip-external-wallet",
        capability: "Pay a tip from an external wallet, approved in it first",
        legacy: [
            "components/home/TipBuilder.svelte:200",
            "components/home/TipBuilder.svelte:301",
            "components_mobile/home/TipBuilder.svelte:160",
        ],
        desktop: { missing: "#10978" },
        mobile: { missing: "#10978" },
    },
    {
        id: "tip-pin",
        capability:
            "Tipping asks for the PIN where the user has one, and a wrong one sends nothing",
        legacy: ["../../openchat-client/src/openchat.ts:12337"],
        desktop: TIP_LIMITS,
        mobile: TIP_LIMITS,
    },
    {
        id: "tip-pin-given-up",
        capability: "Closing the PIN prompt sends no tip",
        legacy: ["../../openchat-client/src/openchat.ts:12337"],
        desktop: { untested: "not yet" },
        mobile: { untested: "not yet" },
    },
    {
        id: "tip-shown",
        capability: "A tip shows on the message for everyone: a chip per token with its total",
        legacy: [
            "components/home/ChatMessage.svelte:872",
            "components/home/TipThumbnail.svelte:34",
            "components_mobile/home/ChatMessage.svelte:807",
        ],
        desktop: TIP,
        mobile: TIP,
    },
    {
        id: "tip-paid",
        capability:
            "The person tipped is paid: the tipper's balance goes down by the tip and its fee",
        legacy: [
            "components/home/TipBuilder.svelte:156",
            "components_mobile/home/TipBuilder.svelte:122",
        ],
        desktop: TIP,
        mobile: TIP,
    },
    {
        id: "tip-not-offered",
        capability:
            "Tip isn't offered on your own message, a bot's, or one that isn't sent yet or failed",
        legacy: [
            "../../openchat-client/src/utils/messageMenu.ts:148",
            "components/home/ChatMessage.svelte:442",
            "components_mobile/home/ChatMessage.svelte:373",
        ],
        desktop: NOT_YET,
        mobile: {
            untested:
                "built: native via logic/conversation/messageOffer (messageMenu.adapter.spec)",
        },
    },
    {
        id: "tip-relayed",
        capability: "Tipping a relayed message pays whoever linked the account it came from",
        legacy: [
            "components/home/ChatMessage.svelte:442",
            "components_mobile/home/ChatMessage.svelte:373",
        ],
        desktop: { untested: "not yet (needs a bridged account)" },
        mobile: { untested: "not yet (needs a bridged account)" },
    },
    {
        id: "tip-thread",
        capability: "Tip a message in a thread",
        legacy: [
            "components/home/thread/Thread.svelte:101",
            "components_mobile/home/thread/Thread.svelte:89",
        ],
        desktop: NOT_YET,
        mobile: {
            untested:
                "built: native/features/conversation/ConversationScreen.svelte (a thread's rows)",
        },
    },
    {
        id: "tip-failed",
        capability: "A tip that fails is taken off the message again, and the failure shown",
        legacy: [
            "components/home/TipBuilder.svelte:164",
            "components_mobile/home/TipBuilder.svelte:122",
        ],
        desktop: { untested: "not yet (needs a tip made to fail; the dialog stays open)" },
        mobile: { untested: "not yet (needs a tip made to fail; the sheet stays open)" },
    },
    {
        id: "tip-store-build",
        capability: "No tipping in an app store build; tips received still show",
        legacy: [
            "components/home/ChatMessage.svelte:484",
            "components_mobile/home/ChatMessage.svelte:503",
        ],
        desktop: { untested: "the suite doesn't run a store build" },
        mobile: { untested: "the suite doesn't run a store build" },
    },
    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "tip-tippers",
        capability: "See who tipped a message, and how much each gave",
        legacy: [
            "components/home/TipThumbnail.svelte:40",
            "components_mobile/home/message/Tip.svelte:47",
        ],
        desktop: { untested: "built: logic/conversation/messageRow.ts tippers" },
        mobile: {
            untested:
                "built: native/features/conversation/MessageInfoScreen.svelte (messageInfo.adapter.ts tipRows)",
        },
    },
    {
        id: "tip-balance-refresh",
        capability:
            "Refresh the balance from the tip dialog, and see where to deposit while there's still a balance",
        legacy: [
            "components/home/TipBuilder.svelte:204",
            "components/home/TipBuilder.svelte:221",
            "components/home/BalanceWithRefresh.svelte:108",
            "components_mobile/home/TipBuilder.svelte:154",
            "components_mobile/home/CryptoSelector.svelte:89",
        ],
        desktop: {
            difference: "Refresh and the deposit address show only when the balance is zero",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the tip screen has no refresh button",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "tip-empty-deposit-view",
        capability: "An empty account's deposit view has a QR code and a network picker",
        legacy: [
            "components/home/TipBuilder.svelte:221",
            "components/home/AccountInfo.svelte:60",
            "components_mobile/home/TipBuilder.svelte:162",
        ],
        desktop: {
            difference:
                "one Internet Computer address, with Copy and Refresh; the Wallet's Receive has the rest",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            untested:
                "built: holding nothing, NoTokens' Receive opens native/features/wallet/ReceiveFlow.svelte (QR code, networks)",
        },
    },
    {
        id: "tip-money-mouth",
        capability: "Adding to a tip sends a money-mouth face bouncing up from the button",
        legacy: [
            "components/home/TipBuilder.svelte:108",
            "components_mobile/home/TipBuilder.svelte:74",
        ],
        desktop: {
            difference: "no animation",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "no animation",
            decided: "Julian 2026-12-22",
        },
    },
];
