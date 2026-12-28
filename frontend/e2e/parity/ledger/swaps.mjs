// Swaps (#10550 phase 3): what the old trees let a user do when swapping tokens, in the wallet
// through a DEX and in a chat as a P2P swap offer: making one, accepting it, cancelling it, and
// how it shows as it's taken or runs out. Which chats allow swap offers is in the permissions
// ledger. Legacy refs are under frontend/app/src.
const SWAP =
    "a swap offers what exchanges swap, takes the best quote, and won't take less than 98% of it (swap stubbed)";
const RESTRICTED =
    "where swaps are restricted, the wallet says so and asks for no quote (swap stubbed)";

const both = (entry) => ({ desktop: entry, mobile: entry });

// the exchange is stubbed: what's shown is what the app asks for, never that it arrives
const SWAP_RUN = "Swap says all of what it pays (swap stubbed) @mobile-only";
const ACCEPT =
    "a swap offer cancelled while it's being accepted says so, and one accepted completes in its open details";
const EXPIRED = "a swap offer left to run out stops offering Accept";
const OFFER_DIAMOND = "someone without Diamond who picks a swap offer is offered Diamond instead";
const CANCEL = "a swap offer says what accepting it takes, and its author can cancel it";
const OFFER =
    "a swap offer made in the builder takes what's offered, with its fees, once it's sent";

export const rows = [
    {
        id: "swap-offered",
        capability: "Swap is offered only for a token an exchange can swap",
        legacy: [
            "components/home/profile/Accounts.svelte:214",
            "components_mobile/home/wallet/TokenPage.svelte:50",
            "logic/wallet/tokenActions.ts:44",
        ],
        desktop: SWAP,
        mobile: SWAP,
    },
    {
        id: "swap-offered-enabled",
        capability: "Swap isn't offered for a disabled token",
        legacy: [
            "components/home/profile/Accounts.svelte:214",
            "components_mobile/home/wallet/TokenPage.svelte:50",
            "logic/wallet/tokenActions.ts:44",
        ],
        desktop: { covered: "app/src/logic/wallet/tokenActions.spec.ts" },
        mobile: { covered: "app/src/logic/wallet/tokenActions.spec.ts" },
    },
    {
        id: "swap-pairs",
        capability:
            "Pay with a held token an exchange swaps, for a token an exchange pools with it",
        legacy: [
            "components/home/profile/SwapCrypto.svelte:124",
            "components/home/profile/SwapCrypto.svelte:143",
            "components_mobile/home/wallet/SwapCrypto.svelte:78",
            "components_mobile/home/wallet/SwapCrypto.svelte:91",
        ],
        desktop: SWAP,
        mobile: SWAP,
    },
    {
        id: "swap-quote",
        capability: "Get a quote from every exchange for the amount, the best of them shown",
        legacy: [
            "components/home/profile/SwapCrypto.svelte:152",
            "components_mobile/home/wallet/SwapCrypto.svelte:181",
        ],
        desktop: SWAP,
        mobile: SWAP,
    },
    {
        id: "swap-limits",
        capability: "The amount is at least 10 transfer fees and at most the balance",
        legacy: [
            "components/home/profile/SwapCrypto.svelte:133",
            "components_mobile/home/wallet/SwapCrypto.svelte:166",
        ],
        desktop: {
            untested:
                "fault: an amount under the minimum isn't held back for a token shown to few decimal places",
        },
        mobile: SWAP,
    },
    {
        id: "swap-value-warning",
        capability: "Confirm a quote whose value can't be told before swapping",
        legacy: [
            "components/home/profile/SwapCrypto.svelte:200",
            "components_mobile/home/wallet/SwapCrypto.svelte:288",
        ],
        desktop: SWAP,
        mobile: SWAP_RUN,
    },
    {
        id: "swap-value-dropped",
        capability: "A quote worth under 90% of what's paid carries the same warning",
        legacy: [
            "components/home/profile/SwapCrypto.svelte:200",
            "components_mobile/home/wallet/SwapCrypto.svelte:288",
        ],
        desktop: { covered: "openchat-client/src/swap.spec.ts" },
        mobile: { covered: "openchat-client/src/swap.spec.ts" },
    },
    {
        id: "swap-run",
        capability: "Swap at the quote, to the end",
        legacy: [
            "components/home/profile/SwapCrypto.svelte:161",
            "components_mobile/home/wallet/SwapCrypto.svelte:397",
        ],
        desktop: SWAP,
        mobile: SWAP_RUN,
    },
    {
        id: "swap-steps",
        capability: "Follow a swap's steps: approve, swap, withdraw",
        legacy: [
            "components/home/profile/SwapCrypto.svelte:161",
            "components_mobile/home/wallet/SwapCrypto.svelte:397",
        ],
        desktop: { covered: "app/src/logic/wallet/swapQuote.spec.ts" },
        mobile: { covered: "app/src/logic/wallet/swapQuote.spec.ts" },
    },
    {
        id: "swap-restricted",
        capability:
            "Where swaps are restricted by location, no quote is given and the user is told",
        legacy: [
            "components/home/profile/Accounts.svelte:83",
            "components_mobile/home/wallet/SwapCrypto.svelte:332",
        ],
        desktop: RESTRICTED,
        mobile: RESTRICTED,
    },
    {
        id: "swap-offer-create",
        capability:
            "Offer a swap in a chat: a held token for any other, confirmed with what it takes from the wallet",
        legacy: [
            "components/home/P2PSwapContentBuilder.svelte:204",
            "components/home/P2PSwapContentBuilder.svelte:281",
            "components_mobile/home/P2PSwapContentBuilder.svelte:174",
        ],
        desktop: OFFER,
        mobile: OFFER,
    },
    {
        id: "swap-offer-expiry",
        capability: "An offer is open for at most 90 days",
        legacy: [
            "components/home/P2PSwapContentBuilder.svelte:204",
            "components/home/P2PSwapContentBuilder.svelte:281",
            "components_mobile/home/P2PSwapContentBuilder.svelte:174",
        ],
        desktop: { covered: "openchat-client/src/utils/swapOffer.spec.ts" },
        mobile: { covered: "openchat-client/src/utils/swapOffer.spec.ts" },
    },
    {
        id: "swap-offer-limits",
        capability:
            "An offer is at least 10 transfer fees and at most the balance less the deposit's two fees and the approval's",
        legacy: [
            "components/home/P2PSwapContentBuilder.svelte:250",
            "components_mobile/home/P2PSwapContentBuilder.svelte:216",
            "../../openchat-client/src/utils/swapOffer.ts:25",
        ],
        desktop: OFFER,
        mobile: OFFER,
    },
    {
        id: "swap-offer-diamond",
        capability: "Only a Diamond member can make an offer; anyone else is offered Diamond",
        legacy: [
            "components/home/P2PSwapContentBuilder.svelte:99",
            "components_mobile/home/P2PSwapContentBuilder.svelte:110",
        ],
        desktop: OFFER_DIAMOND,
        mobile: OFFER_DIAMOND,
    },
    {
        id: "swap-offer-external-wallet",
        capability: "Fund an offer from a linked external wallet, approved in that wallet",
        legacy: [
            "components/home/P2PSwapContentBuilder.svelte:221",
            "components_mobile/home/P2PSwapContentBuilder.svelte:215",
        ],
        desktop: { missing: "#10978" },
        mobile: { missing: "#10978" },
    },
    {
        id: "swap-offer-shown",
        capability: "An offer shows to everyone: what's offered, what's asked and the time left",
        legacy: [
            "components/home/P2PSwapContent.svelte:240",
            "components_mobile/home/P2PSwapContent.svelte:344",
        ],
        ...both(CANCEL),
    },
    {
        id: "swap-offer-accept",
        capability:
            "Accept someone's open offer (Diamond only), told what it takes with its fees, held back if the wallet can't cover it",
        legacy: [
            "components/home/P2PSwapContent.svelte:152",
            "components/home/AcceptP2PSwapModal.svelte:80",
            "components_mobile/home/P2PSwapContent.svelte:113",
            "components_mobile/home/AcceptP2PSwapModal.svelte:77",
        ],
        ...both(ACCEPT),
    },
    {
        id: "swap-offer-accept-external-wallet",
        capability: "Accept an offer paying from a linked external wallet",
        legacy: [
            "components/home/AcceptP2PSwapModal.svelte:99",
            "components_mobile/home/AcceptP2PSwapModal.svelte:96",
        ],
        ...both({ missing: "#10978" }),
    },
    {
        id: "swap-offer-cancel",
        capability: "Cancel your own open offer, once confirmed, its deposit returned",
        legacy: [
            "components/home/P2PSwapContent.svelte:160",
            "components_mobile/home/P2PSwapContent.svelte:121",
        ],
        ...both(CANCEL),
    },
    {
        id: "swap-offer-expired",
        capability: "An offer that has run out shows as expired and can't be accepted",
        legacy: [
            "components/home/P2PSwapContent.svelte:106",
            "components_mobile/home/P2PSwapContent.svelte:90",
        ],
        ...both(EXPIRED),
    },
    {
        id: "swap-offer-taken",
        capability: "An offer taken shows who took it, and its progress to completion",
        legacy: [
            "components/home/P2PSwapContent.svelte:118",
            "components_mobile/home/P2PSwapContent.svelte:249",
        ],
        ...both(ACCEPT),
    },
    {
        id: "swap-offer-details",
        capability: "Open an offer's details: the escrow transfers each side made",
        legacy: [
            "components/home/P2PSwapContent.svelte:234",
            "components_mobile/home/P2PSwapContent.svelte:202",
        ],
        ...both(ACCEPT),
    },
    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "swap-failed-step",
        capability:
            "A swap that fails keeps its reason, and the step it failed at, on screen until dismissed",
        legacy: [
            "components/home/profile/SwapProgress.svelte:38",
            "components_mobile/home/wallet/SwapProgress.svelte:59",
        ],
        desktop:
            "a swap refused for a wrong PIN says so beside the step it stopped at, until it's left (swap stubbed) @desktop-only",
        mobile: "a swap that fails says why, and on which step, until it's closed (swap stubbed) @mobile-only",
    },
    {
        id: "swap-quotes-all",
        capability: "See every exchange's quote, or that it gave none, not only the best",
        legacy: [
            "components/home/profile/SwapQuotes.svelte:21",
            "components_mobile/home/wallet/SwapQuotes.svelte:27",
        ],
        desktop: {
            difference: "the best quote shows, with how many exchanges were checked",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the best quote shows, with how many exchanges were checked",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "swap-offer-details-links",
        capability: "An offer's details link each escrow transfer to its transaction",
        legacy: [
            "components/home/P2PSwapProgress.svelte:29",
            "components_mobile/home/P2PSwapProgress.svelte:41",
        ],
        desktop: {
            difference: "the details list the same steps as plain text",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the details list the same steps as plain text",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "swap-offer-accept-top-up",
        capability:
            "Short of funds to accept an offer, see the balance and where to deposit, and refresh, without leaving",
        legacy: [
            "components/home/AcceptP2PSwapModal.svelte:97",
            "components_mobile/home/AcceptP2PSwapModal.svelte:93",
        ],
        desktop: {
            difference: "it says the balance is too low, with Accept off; the Wallet has Receive",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "an alert says the balance is too low; the Wallet has Receive",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "swap-offer-taken-by",
        capability: "An offer's card names who took it, linked to their profile",
        legacy: [
            "components/home/P2PSwapContent.svelte:132",
            "components_mobile/home/P2PSwapContent.svelte:278",
        ],
        desktop: {
            difference: "the card says finished, and the details name who took it",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the card says finished, and the details name who took it",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "swap-offer-cancel-store-build",
        capability: "In an app store build you can still cancel your own offer",
        legacy: [
            "components_mobile/home/CustomMessageTrigger.svelte:222",
            "components_mobile/home/P2PSwapContent.svelte:121",
        ],
        // store.mjs's entry for the desktop tree
        desktop: {
            difference:
                "a store build never mounts the desktop tree (utils/layout.ts selectLayout)",
            decided: "epic #10363: store builds are the apps",
        },
        mobile: {
            difference:
                "a store build shows the offer with neither Accept nor Cancel, as epic #10363 says",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "swap-offer-duration-range",
        capability: "Keep an offer open for anything from a minute to 90 days",
        legacy: [
            "components/home/P2PSwapContentBuilder.svelte:281",
            "components_mobile/home/P2PSwapContentBuilder.svelte:258",
            "components_mobile/home/DurationSelector.svelte:30",
        ],
        ...both({
            difference: "an offer stays open for one of six lengths, from 1 hour to 90 days",
            decided: "Julian 2026-12-22",
        }),
    },
];
