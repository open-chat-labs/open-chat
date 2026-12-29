// The wallet (#10550 phase 3): what the old trees let a user do in their wallet: see what they
// hold, refresh it, receive, send to an address or a person, the token history, the address book,
// which tokens show, and the PIN asked before payments. Crypto in a chat is in the transfers
// ledger, swaps (the wallet's DEX swap and P2P offers) in the swaps ledger. Neither old tree buys
// crypto or adds a token by its ledger id (a token joins the registry by proposal). Legacy refs
// are under frontend/app/src.

const BALANCE = "ICP sent to someone's wallet shows in it";

const REFRESH =
    "Refresh in the wallet brings in ICP that's arrived since, for every token or just one";
const SAVE_ADDRESS = "an address just sent to can be saved by name, as it was sent to";

// the withdrawal is stubbed: what's shown is what the app asks for, never that it arrives
const SEND_SOL = "SOL to a Solana address asks for that address and amount (withdrawal stubbed)";
const SEND_EVM =
    "USDC to an EVM address asks for that address, amount and the chain picked (withdrawal stubbed)";

const SEND_ADDRESS =
    "ICP sent to an address charges the amount and one fee, and a wrong address or too much is refused";
const SEND_PIN = "a send from the wallet needs the PIN, and a wrong one sends nothing";
const SEND_USER =
    "ICP sent from the wallet to a person reaches their wallet and your chat, for two fees and no less than ten";
const SEND_SAVED =
    "Send offers only the saved addresses its token can go to, and pays the one picked";
const HIDE = "a token hidden from the wallet is still held, and comes back with its balance";
const RECEIVE = "what's sent to the address Receive shows arrives, for ICP and for CHAT";
const TOTAL =
    "the wallet's total shows in the currency picked, and the balances hide and show again";
const QR = "ICP's QR code says its address, and a camera pointed at it fills in Send";
const SHOWN =
    "a wallet's tokens are searched to send one, and show above a minimum value or as picked by hand";
const PIN =
    "a PIN is set, changed, reset by signing in again and turned off, and each is what a send asks for";
const RECIPIENTS =
    "Recipients adds, renames and removes a saved address, and takes only a new one it knows";
const HISTORY =
    "a token's history says what each transaction was, a page at a time, and opens it on the explorer (history stubbed)";
const NETWORKS =
    "BTC, SOL and USDC are received on their own networks, each at its address, or on the IC (addresses stubbed)";
const SEND_BTC =
    "BTC to a Bitcoin address asks for that address and amount, over the minter's minimum (withdrawal stubbed)";
const SWAP =
    "a swap offers what exchanges swap, takes the best quote, and won't take less than 98% of it (swap stubbed)";

const both = (entry) => ({ desktop: entry, mobile: entry });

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
        capability: "See the wallet's total in USD or ICP, and switch between them",
        legacy: [
            "components/home/profile/Accounts.svelte:140",
            "components_mobile/home/wallet/OverallBalance.svelte:33",
        ],
        ...both(TOTAL),
    },
    {
        id: "wallet-total-btc-eth",
        capability: "The total's currencies include BTC and ETH, where they have a price",
        legacy: [
            "components/home/profile/Accounts.svelte:140",
            "components_mobile/home/wallet/OverallBalance.svelte:33",
        ],
        desktop: { covered: "openchat-ui/src/lib/wallet.spec.ts" },
        mobile: { covered: "openchat-ui/src/lib/wallet.spec.ts" },
    },
    {
        id: "wallet-hide-balances",
        capability: "Hide the balances, and show them again",
        legacy: [
            "components/home/profile/AccountsModal.svelte:55",
            "components_mobile/home/wallet/OverallBalance.svelte:46",
        ],
        ...both(TOTAL),
    },
    {
        id: "wallet-refresh",
        capability: "Refresh a token's balance, or every balance",
        legacy: [
            "components/home/BalanceWithRefresh.svelte:109",
            "components_mobile/home/wallet/WalletToken.svelte:108",
            "components_mobile/home/wallet/OverallBalance.svelte:64",
        ],
        ...both(REFRESH),
    },
    {
        id: "wallet-token-page",
        capability: "Open a token's page: its balance, value, price and what it offers",
        legacy: ["components_mobile/home/wallet/TokenPage.svelte:31"],
        ...both(TOTAL),
    },
    {
        id: "wallet-history",
        capability: "See a token's transactions, a page at a time",
        legacy: [
            "components/home/profile/AccountTransactions.svelte:50",
            "components_mobile/home/wallet/Transactions.svelte:161",
        ],
        ...both(HISTORY),
    },
    {
        id: "wallet-history-explorer",
        capability: "Open a transaction on the token's explorer",
        legacy: [
            "components/home/profile/AccountTransactions.svelte:57",
            "components_mobile/home/wallet/Transactions.svelte:60",
        ],
        desktop: HISTORY,
        mobile: HISTORY,
    },
    {
        id: "wallet-receive",
        capability:
            "Receive a token at the address shown: an account id for ICP, an ICRC account for the rest",
        legacy: [
            "components/home/profile/Accounts.svelte:197",
            "components/home/AccountInfo.svelte:77",
            "components_mobile/home/wallet/BalanceActions.svelte:111",
            "components_mobile/home/AccountInfo.svelte:92",
        ],
        ...both(RECEIVE),
    },
    {
        id: "wallet-receive-qr",
        capability: "Receive a token by its address's QR code",
        legacy: [
            "components/home/profile/Accounts.svelte:197",
            "components/home/AccountInfo.svelte:77",
            "components_mobile/home/wallet/BalanceActions.svelte:111",
            "components_mobile/home/AccountInfo.svelte:92",
        ],
        desktop: QR,
        mobile: QR,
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
        desktop: NETWORKS,
        mobile: NETWORKS,
    },
    {
        id: "wallet-send-address",
        capability:
            "Send a token to an IC address, never your own wallet, nor more than you hold after the fee",
        legacy: [
            "components/home/profile/SendCrypto.svelte:174",
            "components/home/profile/SendCrypto.svelte:186",
            "components_mobile/home/wallet/SendToAddress.svelte:111",
        ],
        ...both(SEND_ADDRESS),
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
        desktop: SEND_BTC,
        mobile: SEND_BTC,
    },
    {
        id: "wallet-send-sol",
        capability: "Send SOL to a Solana address, with the minter's minimum and fee",
        legacy: [
            "components/home/profile/SendCrypto.svelte:161",
            "components_mobile/home/wallet/SendToAddress.svelte:102",
            "logic/wallet/withdrawForm.svelte.ts:98",
        ],
        ...both(SEND_SOL),
    },
    {
        id: "wallet-send-evm",
        capability: "Send a oneSec token to an address on an EVM chain",
        legacy: [
            "components/home/profile/SendCrypto.svelte:161",
            "components_mobile/home/wallet/SendToAddress.svelte:102",
            "logic/wallet/withdrawForm.svelte.ts:101",
        ],
        ...both(SEND_EVM),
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
        ...both(SEND_USER),
    },
    {
        id: "wallet-send-scan",
        capability: "Scan an address's QR code into Send",
        legacy: [
            "components/home/profile/SendCrypto.svelte:181",
            "components_mobile/home/wallet/SendToAddress.svelte:99",
        ],
        desktop: QR,
        mobile: { missing: "#10996" },
    },
    {
        id: "wallet-send-saved",
        capability: "Pick a saved address in Send, only those the send can reach",
        legacy: [
            "components/home/profile/SendCrypto.svelte:196",
            "components_mobile/home/wallet/SendToAddress.svelte:153",
        ],
        ...both(SEND_SAVED),
    },
    {
        id: "wallet-send-save-address",
        capability: "Save a new address by name after sending to it",
        legacy: [
            "components/home/profile/SendCrypto.svelte:101",
            "components_mobile/home/wallet/SendToAddress.svelte:264",
        ],
        ...both(SAVE_ADDRESS),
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
        desktop: RECIPIENTS,
        mobile: { missing: "#10996" },
    },
    {
        id: "wallet-remove-token",
        capability: "Remove a token from a hand-picked wallet",
        legacy: [
            "components/home/profile/Accounts.svelte:246",
            "components_mobile/home/wallet/WalletToken.svelte:116",
        ],
        ...both(HIDE),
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
        desktop: SHOWN,
        mobile: { missing: "#10995" },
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
        desktop: PIN,
        mobile: { missing: "#10998" },
    },
    {
        id: "wallet-pin-prompt",
        capability:
            "With a PIN set, a send from the wallet asks for it first, and a wrong one says so and sends nothing",
        legacy: [
            "components/home/PinNumberModal.svelte:28",
            "components_mobile/home/PinNumberModal.svelte:27",
        ],
        ...both(SEND_PIN),
    },
    {
        id: "wallet-pin-forgot",
        capability: "Forgotten the PIN: sign in again and choose a new one",
        legacy: [
            "components/home/ForgotPinLabel.svelte:14",
            "components_mobile/home/ForgotPinLabel.svelte:14",
        ],
        desktop: PIN,
        mobile: { missing: "#10998" },
    },
    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "wallet-pin-swap-wrong",
        capability:
            "A wrong PIN on a wallet swap says the PIN was wrong, or that the attempts have run out",
        legacy: [
            "components/home/profile/SwapCrypto.svelte:73",
            "components_mobile/home/wallet/SwapCrypto.svelte:60",
        ],
        desktop:
            "a swap refused for a wrong PIN says so beside the step it stopped at, until it's left (swap stubbed) @desktop-only",
        mobile: "a swap that fails says why, and on which step, until it's closed (swap stubbed) @mobile-only",
    },
    {
        id: "wallet-pin-paste",
        capability: "Paste the PIN in",
        legacy: [
            "components/pincode/Pincode.svelte:90",
            "components_mobile/pincode/Pincode.svelte:95",
        ],
        desktop: PIN,
        mobile: {
            difference: "the PIN is typed on the keypad",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "wallet-history-purpose",
        capability:
            "A token's history says what each transaction was for: a message, a send, a tip, a prize, its claim or refund, or streak insurance",
        legacy: [
            "components/home/profile/AccountTransactions.svelte:135",
            "components_mobile/home/wallet/Transactions.svelte:70",
            "logic/wallet/accountTransactions.ts:99",
        ],
        desktop: HISTORY,
        mobile: HISTORY,
    },
    {
        id: "wallet-send-user-id-refused",
        capability:
            "A user id given as a send address is refused saying why: anything sent there is lost, so send in a chat instead",
        legacy: [
            "components/home/profile/SendCrypto.svelte:187",
            "components_mobile/home/wallet/SendToAddress.svelte:133",
        ],
        desktop: "a user's id is refused as an address to send to, saying why @desktop-only",
        mobile: {
            difference: "it is refused as an address the token can't be sent to, with no reason",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "wallet-send-saved-network",
        capability: "A saved address in Send shows which network it's on",
        legacy: [
            "components/home/profile/AccountSelector.svelte:57",
            "components_mobile/home/wallet/AccountSelector.svelte:95",
        ],
        desktop: SEND_SAVED,
        mobile: {
            difference: "the name and a shortened address show, without the network",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "wallet-token-search",
        capability: "Search the tokens when picking one to swap",
        legacy: [
            "components/home/CryptoSelector.svelte:24",
            "components_mobile/home/wallet/TokenSelector.svelte:64",
        ],
        desktop: SWAP,
        mobile: {
            difference: "the lists of held tokens to send or pay with have no search",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "wallet-token-search-send",
        capability: "Search the tokens when picking one to send",
        legacy: [
            "components/home/CryptoSelector.svelte:24",
            "components_mobile/home/wallet/TokenSelector.svelte:64",
        ],
        desktop: SHOWN,
        mobile: {
            difference: "the lists of held tokens to send or pay with have no search",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "wallet-disabled-tokens",
        capability:
            "A disabled token still held isn't offered to receive, swap, tip, give as a prize, send in a chat or offer in a swap",
        legacy: [
            "components/home/CryptoSelector.svelte:23",
            "components_mobile/home/wallet/TokenSelector.svelte:36",
        ],
        desktop: { covered: "app/src/logic/wallet/disabledTokens.spec.ts" },
        mobile: { covered: "app/src/logic/wallet/disabledTokens.spec.ts" },
    },
    {
        id: "wallet-hide-balances-pickers",
        capability: "With balances hidden, Send, Swap and the payment builders hide them too",
        legacy: [
            "components_mobile/home/wallet/SelectTokenItem.svelte:38",
            "components_mobile/home/wallet/TokenCard.svelte:36",
            "components_mobile/home/CryptoSelector.svelte:81",
        ],
        desktop: {
            difference: "the old desktop UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
        mobile: {
            difference: "payment forms and pickers still show balances",
            decided: "Julian 2026-12-22",
        },
    },
];
