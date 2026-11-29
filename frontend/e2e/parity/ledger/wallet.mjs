// The wallet (#10550 phase 3): what the old trees let a user do in their wallet: see what they
// hold, refresh it, receive, send to an address or a person, the token history, the address book,
// which tokens show, and the PIN asked before payments. Crypto in a chat is in the transfers
// ledger, swaps (the wallet's DEX swap and P2P offers) in the swaps ledger. Neither old tree buys
// crypto or adds a token by its ledger id (a token joins the registry by proposal). Legacy refs
// are under frontend/app/src.

const BALANCE = "ICP sent to someone's wallet shows in it";

const both = (entry) => ({ desktop: entry, mobile: entry });

// native N10b builds Send, Receive and Swap; until then their URLs show a placeholder (screens.ts)
const NO_FLOWS = "Send, Receive and Swap are a placeholder until N10b (GAPS.md)";
const NO_PIN_SHEET = "no PIN sheet until N10b (GAPS.md)";

export const rows = [
    {
        id: "wallet-tokens",
        capability: "Open the wallet and see each token it shows, with its balance",
        legacy: [
            "components/home/profile/Accounts.svelte:144",
            "components_mobile/home/wallet/Accounts.svelte:76",
        ],
        ...both(BALANCE),
    },
    {
        id: "wallet-total",
        capability: "See the wallet's total in USD, ICP, BTC or ETH, and switch between them",
        legacy: [
            "components/home/profile/Accounts.svelte:140",
            "components_mobile/home/wallet/OverallBalance.svelte:33",
        ],
        ...both({ untested: "not yet (local ledgers have no prices)" }),
    },
    {
        id: "wallet-hide-balances",
        capability: "Hide the balances, and show them again",
        legacy: [
            "components/home/profile/AccountsModal.svelte:55",
            "components_mobile/home/wallet/OverallBalance.svelte:46",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "wallet-refresh",
        capability: "Refresh a token's balance, or every balance",
        legacy: [
            "components/home/BalanceWithRefresh.svelte:109",
            "components_mobile/home/wallet/WalletToken.svelte:108",
            "components_mobile/home/wallet/OverallBalance.svelte:64",
        ],
        desktop: { untested: "not yet" },
        mobile: { missing: "no Refresh: balances refresh only as the wallet or a token opens" },
    },
    {
        id: "wallet-token-page",
        capability: "Open a token's page: its balance, value, price and what it offers",
        legacy: ["components_mobile/home/wallet/TokenPage.svelte:31"],
        ...both({ untested: "not yet" }),
    },
    {
        id: "wallet-history",
        capability: "See a token's transactions, a page at a time",
        legacy: [
            "components/home/profile/AccountTransactions.svelte:50",
            "components_mobile/home/wallet/Transactions.svelte:161",
        ],
        ...both({ untested: "not yet (the local index canisters failed to load, GAPS.md)" }),
    },
    {
        id: "wallet-history-explorer",
        capability: "Open a transaction on the token's explorer",
        legacy: [
            "components/home/profile/AccountTransactions.svelte:57",
            "components_mobile/home/wallet/Transactions.svelte:60",
        ],
        desktop: { untested: "not yet" },
        mobile: { missing: "a history row opens nothing (GAPS.md)" },
    },
    {
        id: "wallet-receive",
        capability:
            "Receive a token: its address and QR code (an account id for ICP, an ICRC account for the rest)",
        legacy: [
            "components/home/profile/Accounts.svelte:197",
            "components/home/AccountInfo.svelte:77",
            "components_mobile/home/wallet/BalanceActions.svelte:111",
            "components_mobile/home/AccountInfo.svelte:92",
        ],
        desktop: { untested: "not yet" },
        mobile: { missing: NO_FLOWS },
    },
    {
        id: "wallet-receive-networks",
        capability:
            "Receive BTC or SOL on its own network (a deposit address, with the network fee or minimum) or on the IC, and oneSec tokens from an EVM chain",
        legacy: [
            "components/home/AccountInfo.svelte:61",
            "components/home/AccountInfo.svelte:97",
            "components_mobile/home/AccountInfo.svelte:102",
            "components_mobile/home/AccountInfo.svelte:109",
        ],
        desktop: { untested: "not yet (no ckBTC, ckSOL or oneSec locally)" },
        mobile: { missing: NO_FLOWS },
    },
    {
        id: "wallet-send-address",
        capability:
            "Send a token to an IC address (an ICRC account, or an account id for ICP), never your own wallet or a user id's account",
        legacy: [
            "components/home/profile/SendCrypto.svelte:174",
            "components/home/profile/SendCrypto.svelte:186",
            "components_mobile/home/wallet/SendToAddress.svelte:111",
        ],
        desktop: { untested: "not yet" },
        mobile: { missing: NO_FLOWS },
    },
    {
        id: "wallet-send-btc",
        capability:
            "Send BTC to a Bitcoin address over Bitcoin's network, with the minter's minimum and fee",
        legacy: [
            "components/home/profile/SendCrypto.svelte:161",
            "components_mobile/home/wallet/SendToAddress.svelte:102",
            "logic/wallet/withdrawForm.svelte.ts:94",
        ],
        desktop: {
            untested:
                "not yet (no ckBTC locally); the minter's fee is sent on top, where the old trees take it out of the amount",
        },
        mobile: { missing: NO_FLOWS },
    },
    {
        id: "wallet-send-sol",
        capability: "Send SOL to a Solana address, with the minter's minimum and fee",
        legacy: [
            "components/home/profile/SendCrypto.svelte:161",
            "components_mobile/home/wallet/SendToAddress.svelte:102",
            "logic/wallet/withdrawForm.svelte.ts:98",
        ],
        desktop: { missing: "Send refuses a Solana address (GAPS.md)" },
        mobile: { missing: NO_FLOWS },
    },
    {
        id: "wallet-send-evm",
        capability: "Send a oneSec token to an address on an EVM chain",
        legacy: [
            "components/home/profile/SendCrypto.svelte:161",
            "components_mobile/home/wallet/SendToAddress.svelte:102",
            "logic/wallet/withdrawForm.svelte.ts:101",
        ],
        desktop: { missing: "Send refuses an EVM address (GAPS.md)" },
        mobile: { missing: NO_FLOWS },
    },
    {
        id: "wallet-send-user",
        capability:
            "Send a token to someone you've DM'd, with a message, as a transfer in your DM (at least 10 fees)",
        legacy: [
            "components_mobile/home/wallet/SendCrypto.svelte:55",
            "components_mobile/home/wallet/SendToUser.svelte:81",
            "components_mobile/home/wallet/SendToUser.svelte:92",
        ],
        desktop: {
            untested: "not yet (under 10 fees is refused by a toast after Confirm, GAPS.md)",
        },
        mobile: { missing: NO_FLOWS },
    },
    {
        id: "wallet-send-scan",
        capability: "Scan an address's QR code into Send",
        legacy: [
            "components/home/profile/SendCrypto.svelte:181",
            "components_mobile/home/wallet/SendToAddress.svelte:99",
        ],
        desktop: { untested: "needs a fake camera" },
        mobile: { missing: NO_FLOWS },
    },
    {
        id: "wallet-send-saved",
        capability: "Pick a saved address in Send, only those the send can reach",
        legacy: [
            "components/home/profile/SendCrypto.svelte:196",
            "components_mobile/home/wallet/SendToAddress.svelte:153",
        ],
        desktop: { untested: "not yet" },
        mobile: { missing: NO_FLOWS },
    },
    {
        id: "wallet-send-save-address",
        capability: "Save a new address by name after sending to it",
        legacy: [
            "components/home/profile/SendCrypto.svelte:101",
            "components_mobile/home/wallet/SendToAddress.svelte:264",
        ],
        desktop: { missing: "the design has no screen for it (GAPS.md)" },
        mobile: { missing: NO_FLOWS },
    },
    {
        id: "wallet-recipients",
        capability:
            "Keep an address book: add, rename and remove saved addresses (a name once, a recognised address)",
        legacy: [
            "components/home/profile/AddressBook.svelte:111",
            "components/home/profile/AddressBook.svelte:124",
            "components/home/profile/AddressBook.svelte:141",
            "components_mobile/home/wallet/ManageRecipients.svelte:35",
            "components_mobile/home/wallet/EditRecipient.svelte:56",
        ],
        desktop: { untested: "not yet" },
        mobile: { missing: "the recipients screen waits for N10b (screens.ts)" },
    },
    {
        id: "wallet-remove-token",
        capability: "Remove a token from a hand-picked wallet",
        legacy: [
            "components/home/profile/Accounts.svelte:246",
            "components_mobile/home/wallet/WalletToken.svelte:116",
        ],
        desktop: { untested: "not yet" },
        mobile: { missing: "no row menu in the design (GAPS.md)" },
    },
    {
        id: "wallet-settings",
        capability:
            "Choose which tokens show: automatically, above a minimum value, or picked by hand",
        legacy: [
            "components/home/profile/ManageAccounts.svelte:98",
            "components/home/profile/ManageAccounts.svelte:156",
            "components_mobile/home/wallet/WalletSettings.svelte:105",
            "components_mobile/home/wallet/WalletSettings.svelte:148",
        ],
        desktop: {
            untested: "not yet (picking by hand offers only tokens with a balance, GAPS.md)",
        },
        mobile: { missing: "no wallet settings on native (TODO(design), GAPS.md)" },
    },
    {
        id: "wallet-pin-set",
        capability: "Set a six-digit PIN, change it, or turn it off",
        legacy: [
            "components/home/profile/AccountsModal.svelte:74",
            "components/home/profile/AccountsModal.svelte:88",
            "components/home/profile/AccountsModal.svelte:101",
            "components_mobile/home/wallet/WalletSettings.svelte:64",
            "components_mobile/home/wallet/WalletSettings.svelte:91",
        ],
        desktop: { untested: "not yet" },
        mobile: { missing: "no wallet settings on native (GAPS.md)" },
    },
    {
        id: "wallet-pin-prompt",
        capability:
            "With a PIN set, every payment asks for it first; a wrong one is refused, saying why",
        legacy: [
            "components/home/PinNumberModal.svelte:28",
            "components_mobile/home/PinNumberModal.svelte:27",
        ],
        desktop: { untested: "not yet" },
        mobile: { missing: NO_PIN_SHEET },
    },
    {
        id: "wallet-pin-forgot",
        capability: "Forgotten the PIN: sign in again and choose a new one",
        legacy: [
            "components/home/ForgotPinLabel.svelte:14",
            "components_mobile/home/ForgotPinLabel.svelte:14",
        ],
        desktop: { untested: "not yet" },
        mobile: { missing: NO_PIN_SHEET },
    },
];
