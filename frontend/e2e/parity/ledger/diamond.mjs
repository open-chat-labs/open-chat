// Diamond (#10550 phase 3): what the old trees let a user see of Diamond membership and do to buy or
// extend it, in the old trees and the new. What Diamond unlocks is tested where it's used (public
// groups, communities, translation, media limits, swaps, access gates, prize restrictions), and the
// badge on someone's profile card is profile.mjs's. The prices are the backend's, and the payment
// is logic/diamond's DiamondPayment, which both old Payment dialogs and the web's dialog share.
// Neither old tree can cancel a recurring membership once bought. Legacy refs are under
// frontend/app/src.

const NOT_YET = { untested: "not yet" };
const NEEDS_TIMED = { untested: "not yet (the pool's Diamond members are lifetime)" };

const BUY = "someone who buys Diamond with ICP becomes a Diamond member @desktop-only";
const EXTEND =
    "extending a month of Diamond charges for one month, and moves its end by one month @desktop-only";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    {
        id: "diamond-open",
        capability: "Open Diamond from the menu or the profile",
        legacy: [
            "components/home/nav/MainMenu.svelte:53",
            "components/home/profile/UserProfile.svelte:535",
            "components_mobile/home/DiamondUpgradeBox.svelte:22",
            "components_mobile/home/user_profile/UserProfileSummaryCard.svelte:213",
        ],
        ...both(NOT_YET),
    },
    {
        id: "diamond-compare",
        capability: "See what Diamond gives compared with the free plan",
        legacy: [
            "components/home/upgrade/Features.svelte:29",
            "components_mobile/home/upgrade/Features.svelte:50",
        ],
        desktop: { untested: "not yet (the library's own limits table)" },
        mobile: { missing: "#11218" },
    },
    {
        id: "diamond-status",
        capability: "See your own membership: none, until when, or lifetime",
        legacy: [
            "components/home/profile/UserProfile.svelte:533",
            "components_shared/home/upgrade/Expiry.svelte:43",
            "components_mobile/home/user_profile/UserProfileSummaryCard.svelte:211",
        ],
        desktop: BUY,
        mobile: NOT_YET,
    },
    {
        id: "diamond-buy",
        capability: "Buy one month, three months, a year or lifetime of Diamond",
        legacy: [
            "components/home/upgrade/Payment.svelte:75",
            "components/home/upgrade/Payment.svelte:126",
            "components_mobile/home/upgrade/Payment.svelte:93",
            "components_mobile/home/upgrade/Payment.svelte:180",
        ],
        desktop: BUY,
        mobile: { missing: "#10994" },
    },
    {
        id: "diamond-token",
        capability: "Pay in CHAT or ICP at the backend's price in each",
        legacy: [
            "components/home/upgrade/Upgrade.svelte:77",
            "components_mobile/home/upgrade/Payment.svelte:515",
        ],
        desktop: { untested: "not yet (the local replica has a test CHAT ledger)" },
        mobile: { missing: "#10994" },
    },
    {
        id: "diamond-auto-renew",
        capability: "Have a timed membership renew itself, or not; lifetime never renews",
        legacy: [
            "components/home/upgrade/Payment.svelte:236",
            "components_mobile/home/upgrade/Payment.svelte:321",
        ],
        desktop: NOT_YET,
        mobile: { missing: "#10994" },
    },
    {
        id: "diamond-extend",
        capability: "Extend a running membership from its end date, the new end shown first",
        legacy: [
            "components/home/profile/UserProfile.svelte:549",
            "components/home/upgrade/Payment.svelte:202",
            "components_mobile/home/upgrade/Upgrade.svelte:110",
        ],
        desktop: EXTEND,
        mobile: { missing: "#10994" },
    },
    {
        id: "diamond-to-lifetime",
        capability: "Upgrade a running membership to lifetime",
        legacy: [
            "components/home/upgrade/Payment.svelte:93",
            "components_mobile/home/upgrade/Payment.svelte:240",
        ],
        desktop: NEEDS_TIMED,
        mobile: { missing: "#10994" },
    },
    {
        id: "diamond-short",
        capability:
            "A plan the balance can't pay (with the approval fee) can't be bought; it says how to top up, with Refresh",
        legacy: [
            "components/home/upgrade/Payment.svelte:184",
            "components/home/upgrade/Payment.svelte:256",
            "components_mobile/home/upgrade/Payment.svelte:209",
            "components_mobile/home/upgrade/Payment.svelte:520",
        ],
        desktop: NOT_YET,
        mobile: { missing: "#10994" },
    },
    {
        id: "diamond-pin",
        capability: "Paying asks for the PIN where the user has one; giving it up buys nothing",
        legacy: ["../../openchat-client/src/openchat.ts:12039"],
        desktop: { untested: "not yet (needs a user with a PIN)" },
        mobile: { missing: "#10994" },
    },
    {
        id: "diamond-external-wallet",
        capability: "Pay for Diamond from an external wallet, approved in it first",
        legacy: [
            "components/home/upgrade/Upgrade.svelte:86",
            "components_mobile/home/upgrade/Payment.svelte:354",
        ],
        desktop: { missing: "#10978" },
        mobile: { missing: "#10994" },
    },
    {
        id: "diamond-at-once",
        capability: "What Diamond unlocks is there as soon as it's paid, without reloading",
        legacy: ["../../openchat-client/src/openchat.ts:12058"],
        desktop: NOT_YET,
        mobile: { missing: "#10994" },
    },
    {
        id: "diamond-badge",
        capability:
            "Others see a Diamond member's badge by their name in messages, members and chats",
        legacy: [
            "components/home/ChatMessage.svelte:634",
            "components/home/groupdetails/User.svelte:89",
            "components/home/ChatSummary.svelte:336",
            "components_mobile/home/message/MessageBubble.svelte:254",
            "components_mobile/home/User.svelte:111",
        ],
        ...both("others see a Diamond member's badge by their name in messages, members and chats"),
    },
    {
        id: "diamond-page",
        capability: "The /diamond page shows what Diamond gives, with a way to upgrade",
        legacy: [
            "components/landingpages/LandingPage.svelte:114",
            "components/landingpages/DiamondPage.svelte:9",
        ],
        desktop: { untested: "not yet (Upgrade opens the Diamond dialog)" },
        mobile: { missing: "#11013" },
    },
    {
        id: "diamond-store-build",
        capability: "No Diamond payments in an app store build",
        legacy: ["components_mobile/home/upgrade/Upgrade.svelte:103"],
        ...both({ untested: "the suite doesn't run a store build" }),
    },
    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "diamond-lifetime-gate",
        capability:
            "Diamond bought from a lifetime Diamond gate offers the lifetime plan only, with no auto-renew",
        legacy: [
            "components/home/access/DiamondGateEvaluator.svelte:83",
            "components/home/upgrade/Payment.svelte:75",
            "components/home/upgrade/Payment.svelte:236",
            "components_mobile/home/access/DiamondGateEvaluator.svelte:13",
            "components_mobile/home/upgrade/Payment.svelte:93",
        ],
        desktop: "Diamond bought from a lifetime Diamond gate offers the lifetime plan only",
        mobile: { missing: "#10994" },
    },
];
