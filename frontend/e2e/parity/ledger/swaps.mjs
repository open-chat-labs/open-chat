// Swaps (#10550 phase 3): what the old trees let a user do when swapping tokens, in the wallet
// through a DEX and in a chat as a P2P swap offer: making one, accepting it, cancelling it, and
// how it shows as it's taken or runs out. Which chats allow swap offers is in the permissions
// ledger. Legacy refs are under frontend/app/src.

const both = (entry) => ({ desktop: entry, mobile: entry });

const SWAP_FLOW = { untested: "built: native/features/wallet/SwapFlow.svelte (SwapForm)" };
// the exchange is stubbed: what's shown is what the app asks for, never that it arrives
const SWAP_RUN = "Swap says all of what it pays (swap stubbed) @mobile-only";
const OFFER_BUILDER = {
    untested: "built: native/features/builders/SwapOfferBuilder.svelte (SwapOfferForm)",
};
// a real accept needs a second token with a balance on the suite's replica, which only has ICP
const ACCEPT = {
    untested:
        "built: logic/conversation/swapOffer.svelte.ts (specced; e2e covers an accept the wallet can't cover)",
};
const CANCEL = "a swap offer says what accepting it takes, and its author can cancel it";
const OFFER =
    "a swap offer made in the builder takes what's offered, with its fees, once it's sent";

export const rows = [
    {
        id: "swap-offered",
        capability: "Swap is offered only for an enabled token an exchange can swap",
        legacy: [
            "components/home/profile/Accounts.svelte:214",
            "components_mobile/home/wallet/TokenPage.svelte:50",
            "logic/wallet/tokenActions.ts:44",
        ],
        desktop: { untested: "the local replica has no exchanges" },
        mobile: {
            untested: "the local replica has no exchanges; the button's flow is a placeholder",
        },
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
        desktop: { untested: "the local replica has no exchanges" },
        mobile: SWAP_FLOW,
    },
    {
        id: "swap-quote",
        capability: "Get a quote from every exchange for the amount, the best of them shown",
        legacy: [
            "components/home/profile/SwapCrypto.svelte:152",
            "components_mobile/home/wallet/SwapCrypto.svelte:181",
        ],
        desktop: {
            untested: "the local replica has no exchanges (only the best quote shows)",
        },
        mobile: SWAP_FLOW,
    },
    {
        id: "swap-limits",
        capability: "The amount is at least 10 transfer fees and at most the balance",
        legacy: [
            "components/home/profile/SwapCrypto.svelte:133",
            "components_mobile/home/wallet/SwapCrypto.svelte:166",
        ],
        desktop: { untested: "built: logic/wallet/swapForm.svelte.ts (SWAP_MIN_FEES = 10)" },
        mobile: SWAP_FLOW,
    },
    {
        id: "swap-value-warning",
        capability: "Confirm a quote whose value has dropped, or can't be told, before swapping",
        legacy: [
            "components/home/profile/SwapCrypto.svelte:200",
            "components_mobile/home/wallet/SwapCrypto.svelte:288",
        ],
        desktop: { untested: "the local replica has no exchanges" },
        mobile: SWAP_RUN,
    },
    {
        id: "swap-run",
        capability: "Swap at the quote, following its steps (approve, swap, withdraw) to the end",
        legacy: [
            "components/home/profile/SwapCrypto.svelte:161",
            "components_mobile/home/wallet/SwapCrypto.svelte:397",
        ],
        desktop: { untested: "the local replica has no exchanges" },
        mobile: SWAP_RUN,
    },
    {
        id: "swap-restricted",
        capability:
            "Where swaps are restricted by location, no quote is given and the user is told",
        legacy: [
            "components/home/profile/Accounts.svelte:83",
            "components_mobile/home/wallet/SwapCrypto.svelte:332",
        ],
        desktop: { untested: "not yet (needs the location check to say restricted)" },
        mobile: SWAP_FLOW,
    },
    {
        id: "swap-offer-create",
        capability:
            "Offer a swap in a chat: a held token for any other, open for at most 90 days, confirmed with what it takes from the wallet",
        legacy: [
            "components/home/P2PSwapContentBuilder.svelte:204",
            "components/home/P2PSwapContentBuilder.svelte:281",
            "components_mobile/home/P2PSwapContentBuilder.svelte:174",
        ],
        desktop: { untested: "not yet" },
        mobile: OFFER,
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
        desktop: { untested: "not yet" },
        mobile: OFFER_BUILDER,
    },
    {
        id: "swap-offer-diamond",
        capability: "Only a Diamond member can make an offer; anyone else is offered Diamond",
        legacy: [
            "components/home/P2PSwapContentBuilder.svelte:99",
            "components_mobile/home/P2PSwapContentBuilder.svelte:110",
        ],
        desktop: { untested: "not yet" },
        mobile: {
            untested:
                "built: native/features/conversation/ConversationScreen.svelte (swapOfferStep: anyone else gets Diamond)",
        },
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
        ...both({ untested: "not yet" }),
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
        ...both({ untested: "not yet (needs an offer left to run out)" }),
    },
    {
        id: "swap-offer-taken",
        capability: "An offer taken shows who took it, and its progress to completion",
        legacy: [
            "components/home/P2PSwapContent.svelte:118",
            "components_mobile/home/P2PSwapContent.svelte:249",
        ],
        ...both({
            untested:
                "built: logic/conversation/swapProgress.ts (the web's SwapDetailsDialog, native's SwapDetailsSheet)",
        }),
    },
    {
        id: "swap-offer-details",
        capability: "Open an offer's details: the escrow transfers each side made",
        legacy: [
            "components/home/P2PSwapContent.svelte:234",
            "components_mobile/home/P2PSwapContent.svelte:202",
        ],
        ...both({
            untested:
                "built: logic/conversation/swapProgress.ts (e2e opens the details of an offer not taken yet, without its transfers)",
        }),
    },
];
