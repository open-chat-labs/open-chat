// Tips (#10550 phase 3): tipping someone's message in a token, and the tips a message has got, in
// the old trees and the new. Who may tip in a group is a permission (permissions.mjs perm-tip), and
// the tips in the activity feed are the activity area's. The form's rules (the steps, the balance
// and fees) are logic/tip's TipForm, which both old dialogs and the web's share; who's paid and when
// Tip is offered are the client's (`tipRecipient`, `messageMenu`). Legacy refs are under
// frontend/app/src.

// the native tree shows the tips a message got but can't tip: its menu leaves Tip out
// (ConversationScreen passes no `tipRecipient`) until it has a sheet for it (GAPS.md)
const NO_NATIVE_TIP = { missing: "no tipping yet: no native tip sheet (GAPS.md)" };
const NOT_YET = { untested: "not yet" };

const TIP =
    "a tip reaches the message's author, shown on the message and in their wallet @desktop-only";

export const rows = [
    {
        id: "tip-menu",
        capability: "Tip someone else's message from its menu",
        legacy: [
            "components/home/ChatMessageMenu.svelte:533",
            "components_mobile/home/ChatMessageOptions.svelte:510",
        ],
        desktop: TIP,
        mobile: NO_NATIVE_TIP,
    },
    {
        id: "tip-chip",
        capability: "Tip a message again in a token from its tip chip",
        legacy: [
            "components/home/TipThumbnail.svelte:34",
            "components_mobile/home/message/Tips.svelte:28",
        ],
        desktop: NOT_YET,
        mobile: { missing: "the chips show the tips but don't tip (no native tip sheet)" },
    },
    {
        id: "tip-token",
        capability: "Choose the token to tip in, starting on the one last sent",
        legacy: [
            "components/home/TipBuilder.svelte:196",
            "components_mobile/home/TipBuilder.svelte:154",
        ],
        desktop: NOT_YET,
        mobile: NO_NATIVE_TIP,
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
        mobile: NO_NATIVE_TIP,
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
        mobile: NO_NATIVE_TIP,
    },
    {
        id: "tip-limit",
        capability:
            "A tip and its fees can't be more than the balance: the steps that would go over are disabled",
        legacy: [
            "components/home/TipBuilder.svelte:239",
            "components/home/TipBuilder.svelte:288",
            "components_mobile/home/TipBuilder.svelte:186",
            "components_mobile/home/TipBuilder.svelte:232",
        ],
        desktop: NOT_YET,
        mobile: NO_NATIVE_TIP,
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
            untested: "not yet (the IC address only, no network picker or QR: GAPS.md)",
        },
        mobile: NO_NATIVE_TIP,
    },
    {
        id: "tip-external-wallet",
        capability: "Pay a tip from an external wallet, approved in it first",
        legacy: [
            "components/home/TipBuilder.svelte:200",
            "components/home/TipBuilder.svelte:301",
            "components_mobile/home/TipBuilder.svelte:160",
        ],
        desktop: { missing: "the OpenChat wallet only: no design for the wallet picker (GAPS.md)" },
        mobile: NO_NATIVE_TIP,
    },
    {
        id: "tip-pin",
        capability: "Tipping asks for the PIN where the user has one; giving it up sends nothing",
        legacy: ["../../openchat-client/src/openchat.ts:12337"],
        desktop: { untested: "not yet (needs a user with a PIN)" },
        mobile: NO_NATIVE_TIP,
    },
    {
        id: "tip-shown",
        capability:
            "A tip shows on the message for everyone: a chip per token with its total, and who tipped",
        legacy: [
            "components/home/ChatMessage.svelte:874",
            "components/home/TipThumbnail.svelte:34",
            "components_mobile/home/ChatMessage.svelte:809",
        ],
        desktop: TIP,
        mobile: { untested: "not yet (the tip has to come from another tree or the client)" },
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
        mobile: NO_NATIVE_TIP,
    },
    {
        id: "tip-not-offered",
        capability:
            "Tip isn't offered on your own message, a bot's, or one that isn't sent yet or failed",
        legacy: [
            "../../openchat-client/src/utils/messageMenu.ts:148",
            "components/home/ChatMessage.svelte:444",
            "components_mobile/home/ChatMessage.svelte:375",
        ],
        desktop: NOT_YET,
        mobile: NO_NATIVE_TIP,
    },
    {
        id: "tip-relayed",
        capability: "Tipping a relayed message pays whoever linked the account it came from",
        legacy: [
            "components/home/ChatMessage.svelte:444",
            "components_mobile/home/ChatMessage.svelte:375",
        ],
        desktop: { untested: "not yet (needs a bridged account)" },
        mobile: NO_NATIVE_TIP,
    },
    {
        id: "tip-thread",
        capability: "Tip a message in a thread",
        legacy: [
            "components/home/thread/Thread.svelte:101",
            "components_mobile/home/thread/Thread.svelte:89",
        ],
        desktop: NOT_YET,
        mobile: NO_NATIVE_TIP,
    },
    {
        id: "tip-failed",
        capability: "A tip that fails is taken off the message again, and the failure shown",
        legacy: [
            "components/home/TipBuilder.svelte:164",
            "components_mobile/home/TipBuilder.svelte:122",
        ],
        desktop: { untested: "not yet (needs a tip made to fail; the dialog stays open: GAPS.md)" },
        mobile: NO_NATIVE_TIP,
    },
    {
        id: "tip-store-build",
        capability: "No tipping in an app store build; tips received still show",
        legacy: [
            "components/home/ChatMessage.svelte:486",
            "components_mobile/home/ChatMessage.svelte:505",
        ],
        desktop: { untested: "the suite doesn't run a store build" },
        mobile: { untested: "the suite doesn't run a store build (and native never tips yet)" },
    },
];
