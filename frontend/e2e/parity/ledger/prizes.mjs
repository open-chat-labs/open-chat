// Prizes (#10550 phase 3): making a prize in a group or channel, who can claim it, claiming it and
// what everyone sees of it, in the old trees and the new. Who may post one is a permission
// (permissions.mjs: the message types offered). What a prize costs, its limits and how its fund is
// split are the client's (`prizeCosts`, `prizeMaximum`, `newPrizeContent`), its settings logic/prize's
// PrizeForm, and who may claim it the client's `prizeView`: every tree uses them. Unique-person
// gating is suspended, so no tree offers it. Legacy refs are under frontend/app/src.

const BUILDER = { untested: "built: native/features/builders/PrizeBuilder.svelte (PrizeForm)" };
const NOT_YET = { untested: "not yet" };

const PRIZE = "a prize made in the builder can be claimed by the group's member";
const SPLIT = "a prize split equally pays each winner their share, once each";
const REFUSED =
    "a prize for Diamond members refuses someone who isn't one, and someone its host excluded";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    {
        id: "prize-create",
        capability: "Create a prize from the composer and post it to a group or channel",
        legacy: [
            "components/home/MessageActions.svelte:263",
            "components/home/PrizeContentBuilder.svelte:215",
            "components_mobile/home/CustomMessageTrigger.svelte:232",
            "components_mobile/home/PrizeContentBuilder.svelte:118",
        ],
        desktop: PRIZE,
        mobile: PRIZE,
    },
    {
        id: "prize-token",
        capability: "Choose the token the prize is paid in, starting on the one last sent",
        legacy: [
            "components/home/PrizeContentBuilder.svelte:295",
            "components_mobile/home/PrizeContentBuilder.svelte:170",
        ],
        desktop: { untested: "not yet (only tokens held are listed)" },
        mobile: BUILDER,
    },
    {
        id: "prize-amount",
        capability:
            "The fund is at least 100 transfer fees a winner and at most the balance less the fees, which are shown",
        legacy: [
            "components/home/PrizeContentBuilder.svelte:131",
            "components/home/PrizeContentBuilder.svelte:332",
            "components_mobile/home/PrizeContentBuilder.svelte:89",
            "components_mobile/home/PrizeContentBuilder.svelte:182",
        ],
        desktop: PRIZE,
        mobile: PRIZE,
    },
    {
        id: "prize-winners",
        capability: "Choose 1 to 1,000 winners",
        legacy: [
            "components/home/PrizeContentBuilder.svelte:356",
            "components_mobile/home/PrizeContentBuilder.svelte:208",
        ],
        desktop: PRIZE,
        mobile: PRIZE,
    },
    {
        id: "prize-split",
        capability: "Split the fund equally or at random between the winners",
        legacy: [
            "components/home/PrizeContentBuilder.svelte:373",
            "components_mobile/home/PrizeContentBuilder.svelte:247",
        ],
        desktop: SPLIT,
        mobile: SPLIT,
    },
    {
        id: "prize-duration",
        capability: "Choose how long the prize runs",
        legacy: [
            "components/home/PrizeContentBuilder.svelte:401",
            "components_mobile/home/PrizeContentBuilder.svelte:235",
        ],
        desktop: { untested: "not yet (six lengths, 1 hour to 90 days)" },
        mobile: BUILDER,
    },
    {
        id: "prize-gate-diamond",
        capability: "Only Diamond members can claim",
        legacy: [
            "components/home/PrizeContentBuilder.svelte:419",
            "components_mobile/home/PrizeContentBuilder.svelte:267",
        ],
        desktop: REFUSED,
        mobile: REFUSED,
    },
    {
        id: "prize-gate-lifetime-diamond",
        capability: "Only lifetime Diamond members can claim",
        legacy: [
            "components/home/PrizeContentBuilder.svelte:419",
            "components_mobile/home/PrizeContentBuilder.svelte:267",
        ],
        desktop: { untested: "not yet" },
        mobile: { untested: "not yet" },
    },
    {
        id: "prize-gate-streak",
        capability: "Only users with a streak of at least so many days can claim",
        legacy: [
            "components/home/PrizeContentBuilder.svelte:441",
            "components_mobile/home/PrizeContentBuilder.svelte:300",
        ],
        desktop: NOT_YET,
        mobile: BUILDER,
    },
    {
        id: "prize-gate-chit",
        capability: "Only users who have earned at least so much CHIT can claim",
        legacy: [
            "components/home/PrizeContentBuilder.svelte:463",
            "components_mobile/home/PrizeContentBuilder.svelte:286",
        ],
        desktop: NOT_YET,
        mobile: BUILDER,
    },
    {
        id: "prize-gate-age",
        capability: "Only accounts at least so old can claim",
        legacy: [
            "components/home/PrizeContentBuilder.svelte:484",
            "components_mobile/home/PrizeContentBuilder.svelte:312",
        ],
        desktop: { untested: "not yet (7 to 365 days from a list, or a typed number of days)" },
        mobile: BUILDER,
    },
    {
        id: "prize-exclude",
        capability: "Exclude up to 50 users from claiming, unseen by anyone else",
        legacy: [
            "components/home/PrizeContentBuilder.svelte:491",
            "components_mobile/home/PrizeContentBuilder.svelte:330",
        ],
        desktop: REFUSED,
        mobile: REFUSED,
    },
    {
        id: "prize-remember",
        capability: "A new prize starts from the split, duration and restrictions last used",
        legacy: [
            "components/home/PrizeContentBuilder.svelte:84",
            "components_mobile/home/PrizeContentBuilder.svelte:64",
        ],
        desktop: NOT_YET,
        mobile: BUILDER,
    },
    {
        id: "prize-message",
        capability: "Send a message with the prize",
        legacy: [
            "components/home/PrizeContentBuilder.svelte:344",
            "components_mobile/home/PrizeContentBuilder.svelte:118",
        ],
        desktop: { untested: "not yet (the composer's text is its caption)" },
        mobile: {
            untested: "built: the composer's text is its caption (logic/composer sendComposed)",
        },
    },
    {
        id: "prize-external-wallet",
        capability: "Fund a prize from an external wallet, approved in it first",
        legacy: [
            "components/home/PrizeContentBuilder.svelte:299",
            "components_mobile/home/PrizeContentBuilder.svelte:176",
        ],
        desktop: { missing: "#10978" },
        mobile: { missing: "#10978" },
    },
    {
        id: "prize-pin",
        capability: "Sending a prize asks for the PIN where the user has one",
        legacy: ["../../openchat-client/src/openchat.ts:6870"],
        desktop: { untested: "not yet (needs a user with a PIN)" },
        mobile: {
            untested:
                "built: native/shell/PinSheet.svelte, asked as Send funds it (ConversationComposer)",
        },
    },
    {
        id: "prize-shown",
        capability:
            "Everyone sees the prize: its token, winners, how many are claimed, the time left and what it takes to claim, met or not",
        legacy: [
            "components/home/PrizeContent.svelte:145",
            "components/home/PrizeContent.svelte:236",
            "components_mobile/home/PrizeContent.svelte:119",
            "components_mobile/home/PrizeContent.svelte:289",
        ],
        ...both(NOT_YET),
    },
    {
        id: "prize-claim",
        capability: "Claim a prize: the winner is paid their share and the prize says they won",
        legacy: [
            "components/home/PrizeContent.svelte:58",
            "components_mobile/home/PrizeContent.svelte:106",
        ],
        desktop: PRIZE,
        mobile: SPLIT,
    },
    {
        id: "prize-claim-offered",
        capability:
            "Claim isn't offered to the prize's sender, a previewer, once it has ended or is all claimed or won, or to someone who misses a requirement",
        legacy: [
            "components/home/PrizeContent.svelte:81",
            "components_mobile/home/PrizeContent.svelte:133",
        ],
        ...both(REFUSED),
    },
    {
        id: "prize-claim-refused",
        capability:
            "An excluded or ineligible claimant is told only that they don't meet the requirements",
        legacy: [
            "components/home/PrizeContent.svelte:61",
            "components_mobile/home/PrizeContent.svelte:110",
        ],
        ...both(REFUSED),
    },
    {
        id: "prize-gate-links",
        capability:
            "A prize's Diamond requirement opens Diamond, and its streak requirement the daily claim",
        legacy: [
            "components/home/PrizeContent.svelte:64",
            "components/home/PrizeContent.svelte:68",
        ],
        desktop: { missing: "#11013" },
        mobile: { missing: "#11013" },
    },
    {
        id: "prize-winner-shown",
        capability: "Each winner is announced in the prize's thread with what they won",
        legacy: [
            "components/home/ChatMessageContent.svelte:154",
            "components_mobile/home/ChatMessageContent.svelte:183",
            "components_shared/home/PrizeWinnerContent.svelte:1",
        ],
        ...both({ untested: "not yet (shown as a transfer's card)" }),
    },
    {
        id: "prize-end",
        capability:
            "A prize ends at its time: Claim goes, it shows as finished, and what's unclaimed goes back to its sender",
        legacy: [
            "components/home/PrizeContent.svelte:101",
            "components/home/PrizeContent.svelte:225",
            "components_mobile/home/PrizeContent.svelte:155",
        ],
        ...both({ untested: "not yet (the shortest prize runs an hour)" }),
    },
    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "prize-duration-range",
        capability: "Run a prize for anything from a minute to a year",
        legacy: [
            "components_mobile/home/PrizeContentBuilder.svelte:235",
            "components_mobile/home/DurationSelector.svelte:30",
        ],
        ...both({
            difference: "a prize runs for one of six lengths, from 1 hour to 90 days",
            decided: "Julian 2026-12-22",
        }),
    },
    {
        id: "prize-gate-age-day",
        capability: "Ask for an account as little as a day old",
        legacy: [
            "components/home/PrizeContentBuilder.svelte:481",
            "components_mobile/home/PrizeContentBuilder.svelte:322",
            "components_mobile/home/DurationSelector.svelte:30",
        ],
        desktop: {
            untested:
                "built: openchat-ui/src/features/components/PrizeBuilderDialog.svelte (a typed age)",
        },
        mobile: {
            difference: "the youngest account a prize can ask for is 7 days old",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "prize-claim-automation",
        capability:
            "Claim is refused in an automated browser, and with a mouse when the click comes within 10 ms of its last move",
        legacy: [
            "components/SecureButton.svelte:31",
            "components/home/PrizeContent.svelte:250",
            "components_mobile/SecureButton.svelte:30",
            "components_mobile/home/PrizeContent.svelte:348",
        ],
        desktop: {
            difference: "only a click made by a script is refused",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "only a click made by a script is refused",
            decided: "Julian 2026-12-22",
        },
    },
];
