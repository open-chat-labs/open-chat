// Crypto in a chat (#10550 phase 3): what the old trees let a user do when sending a token in a
// message, and how a transfer shows to both sides. The wallet's own Send (to an address, or to a
// person through their DM) is in the wallet ledger; tips, prizes and swap offers have ledgers of
// their own. Which message types a member may send is in the permissions ledger. Legacy refs are
// under frontend/app/src.

const DM = "ICP sent in a direct chat reaches the other person's wallet";
const THREAD =
    "ICP sent to a group member from a thread reaches their wallet, in the thread @mobile-only";

const both = (entry) => ({ desktop: entry, mobile: entry });

const BUILDER = { untested: "built: native/features/builders/SendCryptoBuilder.svelte" };

export const rows = [
    {
        id: "transfer-open",
        capability: "Open Send crypto from the composer, where the chat lets you send crypto",
        legacy: [
            "components/home/MessageActions.svelte:232",
            "components_mobile/home/CustomMessageTrigger.svelte:215",
        ],
        desktop: DM,
        mobile: DM,
    },
    {
        id: "transfer-dm",
        capability: "Send a token in a DM: it goes to the other person",
        legacy: [
            "components/home/CryptoTransferBuilder.svelte:89",
            "components_mobile/home/CryptoTransferBuilder.svelte:41",
        ],
        desktop: DM,
        mobile: DM,
    },
    {
        id: "transfer-group",
        capability:
            "Send a token to a member of a group, the one replied to picked first, never yourself or a bot",
        legacy: [
            "components/home/CryptoTransferBuilder.svelte:176",
            "components_mobile/home/CryptoTransferBuilder.svelte:77",
            "logic/cryptoTransfer/cryptoTransferForm.svelte.ts:21",
        ],
        desktop: { untested: "not yet" },
        mobile: THREAD,
    },
    {
        id: "transfer-token",
        capability: "Choose the token, starting from the one last sent (else ICP)",
        legacy: [
            "components/home/CryptoTransferBuilder.svelte:134",
            "components_mobile/home/CryptoTransferBuilder.svelte:64",
            "components/home/CurrentChat.svelte:198",
        ],
        desktop: { untested: "not yet (offers only tokens held, one per symbol, #10813, #10812)" },
        mobile: BUILDER,
    },
    {
        id: "transfer-limits",
        capability:
            "The amount is at least 10 transfer fees and at most the balance less the transfer and approval fees, which are shown",
        legacy: [
            "components/home/CryptoTransferBuilder.svelte:185",
            "components_mobile/home/CryptoTransferBuilder.svelte:84",
            "logic/wallet/transferForm.svelte.ts:108",
        ],
        desktop: { untested: "not yet" },
        mobile: BUILDER,
    },
    {
        id: "transfer-warning",
        capability: "Warned that a transfer can't be reversed before it's sent",
        legacy: ["components/home/CryptoTransferBuilder.svelte:211"],
        desktop: {
            untested:
                "not yet (a note in the dialog, no Confirm step: the old desktop asked to confirm)",
        },
        mobile: BUILDER,
    },
    {
        id: "transfer-caption",
        capability: "Add a message to the transfer",
        legacy: ["components/home/CryptoTransferBuilder.svelte:195"],
        desktop: { untested: "not yet" },
        mobile: {
            untested: "built: the composer's text is its caption (logic/composer sendComposed)",
        },
    },
    {
        id: "transfer-top-up",
        capability: "Holding none of the token, Send crypto shows where to deposit it",
        legacy: ["components/home/CryptoTransferBuilder.svelte:162"],
        desktop: { untested: "built: web/features/builders/NoTokensDialog.svelte (Receive)" },
        mobile: { untested: "built: native/features/builders/NoTokens.svelte (Receive)" },
    },
    {
        id: "transfer-external-wallet",
        capability: "Pay from a linked external wallet, approved in that wallet",
        legacy: [
            "components/home/CryptoTransferBuilder.svelte:140",
            "components_mobile/home/CryptoTransferBuilder.svelte:73",
        ],
        desktop: { missing: "pays from the OpenChat wallet only; no design (GAPS.md)" },
        mobile: { missing: "pays from the OpenChat wallet only (GAPS.md)" },
    },
    {
        id: "transfer-shown",
        capability:
            "A transfer shows to both sides: amount, token, who got it, and a link to the transaction",
        legacy: [
            "components/home/CryptoContent.svelte:25",
            "components_mobile/home/CryptoContent.svelte:115",
            "components_mobile/home/CryptoContent.svelte:134",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "transfer-failed",
        capability: "A transfer that fails isn't posted, and says why (a wrong PIN says so)",
        legacy: [
            "components/home/CryptoTransferBuilder.svelte:100",
            "components_mobile/home/CryptoTransferBuilder.svelte:101",
        ],
        desktop: { untested: "not yet (needs a send made to fail)" },
        mobile: {
            missing:
                "not posted, but the composer says only that it couldn't send, not why (no wrong-PIN message)",
        },
    },
    {
        id: "transfer-crypto-command",
        capability: "/crypto opens Send crypto with the token and amount typed after it",
        legacy: [
            "components/home/CurrentChat.svelte:196",
            "components_mobile/home/CurrentChat.svelte:144",
        ],
        desktop: {
            missing: "/crypto opens the dialog empty (decided 2026-11-19; difference to record)",
        },
        mobile: { missing: "no command picker in the composer, so no /crypto" },
    },
    {
        id: "transfer-thread",
        capability: "Send a token in a thread",
        legacy: [
            "components/home/thread/Thread.svelte:128",
            "components_mobile/home/thread/Thread.svelte:306",
        ],
        desktop: { untested: "not yet" },
        mobile: THREAD,
    },
];
