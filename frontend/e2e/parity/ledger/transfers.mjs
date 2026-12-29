// Crypto in a chat (#10550 phase 3): what the old trees let a user do when sending a token in a
// message, and how a transfer shows to both sides. The wallet's own Send (to an address, or to a
// person through their DM) is in the wallet ledger; tips, prizes and swap offers have ledgers of
// their own. Which message types a member may send is in the permissions ledger. Legacy refs are
// under frontend/app/src.

const DM = "ICP sent in a direct chat reaches the other person's wallet";
const THREAD =
    "CHAT sent to a group member from a thread reaches them, with its caption, once it's confirmed";
const LIMITS =
    "Send crypto won't attach more than the wallet holds after the fees, and Max is all of that";
const EMPTY =
    "someone holding nothing is shown where to receive tokens, from a tip and from Send crypto";

const both = (entry) => ({ desktop: entry, mobile: entry });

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
        capability: "Send a token to a member of a group",
        legacy: [
            "components/home/CryptoTransferBuilder.svelte:176",
            "components_mobile/home/CryptoTransferBuilder.svelte:77",
            "logic/cryptoTransfer/cryptoTransferForm.svelte.ts:21",
        ],
        desktop: THREAD,
        mobile: THREAD,
    },
    {
        id: "transfer-recipient",
        capability:
            "A group's transfer goes to the one replied to unless another is picked, and never to yourself or a bot",
        legacy: [
            "components/home/CryptoTransferBuilder.svelte:176",
            "components_mobile/home/CryptoTransferBuilder.svelte:77",
            "logic/cryptoTransfer/cryptoTransferForm.svelte.ts:21",
        ],
        desktop: { covered: "app/src/logic/cryptoTransfer/cryptoTransferForm.svelte.spec.ts" },
        mobile: { covered: "app/src/logic/cryptoTransfer/cryptoTransferForm.svelte.spec.ts" },
    },
    {
        id: "transfer-token",
        capability: "Choose the token, starting from the one last sent (else ICP)",
        legacy: [
            "components/home/CryptoTransferBuilder.svelte:134",
            "components_mobile/home/CryptoTransferBuilder.svelte:64",
            "components/home/CurrentChat.svelte:198",
        ],
        desktop: THREAD,
        mobile: THREAD,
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
        desktop: LIMITS,
        mobile: LIMITS,
    },
    {
        id: "transfer-warning",
        capability: "Warned that a transfer can't be reversed before it's sent",
        legacy: ["components/home/CryptoTransferBuilder.svelte:211"],
        desktop: THREAD,
        mobile: THREAD,
    },
    {
        id: "transfer-caption",
        capability: "Add a message to the transfer",
        legacy: ["components/home/CryptoTransferBuilder.svelte:195"],
        desktop: THREAD,
        mobile: THREAD,
    },
    {
        id: "transfer-top-up",
        capability: "Holding none of the token, Send crypto shows where to deposit it",
        legacy: ["components/home/CryptoTransferBuilder.svelte:162"],
        desktop: {
            difference:
                "only tokens held are offered; holding none at all, it links to the wallet's Receive, which has the deposit address",
            decided: "Julian 2026-12-23",
        },
        mobile: {
            difference:
                "only tokens held are offered; holding none at all, it links to the wallet's Receive, which has the deposit address",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "transfer-empty",
        capability: "Holding no tokens at all, Send crypto leads to where to receive them",
        legacy: ["components/home/CryptoTransferBuilder.svelte:162"],
        desktop: EMPTY,
        mobile: EMPTY,
    },
    {
        id: "transfer-external-wallet",
        capability: "Pay from a linked external wallet, approved in that wallet",
        legacy: [
            "components/home/CryptoTransferBuilder.svelte:140",
            "components_mobile/home/CryptoTransferBuilder.svelte:73",
        ],
        desktop: { missing: "#10978" },
        mobile: { missing: "#10978" },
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
        ...both(THREAD),
    },
    {
        id: "transfer-failed",
        capability: "A transfer that fails isn't posted, and says why (a wrong PIN says so)",
        legacy: [
            "components/home/CryptoTransferBuilder.svelte:100",
            "components_mobile/home/CryptoTransferBuilder.svelte:101",
        ],
        ...both(
            "a transfer refused for a wrong PIN says so, and stays in the composer to send again",
        ),
    },
    {
        id: "transfer-crypto-command",
        capability: "/crypto opens Send crypto with the token and amount typed after it",
        legacy: [
            "components/home/CurrentChat.svelte:196",
            "components_mobile/home/CurrentChat.svelte:144",
        ],
        ...both({ missing: "#11013" }),
    },
    {
        id: "transfer-thread",
        capability: "Send a token in a thread",
        legacy: [
            "components/home/thread/Thread.svelte:128",
            "components_mobile/home/thread/Thread.svelte:306",
        ],
        desktop: THREAD,
        mobile: THREAD,
    },
];
