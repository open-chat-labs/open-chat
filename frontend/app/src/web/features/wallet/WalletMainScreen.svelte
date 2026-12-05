<!-- The wallet's page (region "wallet", 6a #10120): WalletMain on /wallet (All activity) and
     /wallet/:ledger (the token's page: summary, facts and its history from the index canister, a
     page at a time, WalletHistories). The URL says which: WalletMain's own moves (a row on
     All activity, Back to All activity) navigate there. All activity merges the histories of
     every token held, a page at a time (allActivityPage), and says which failed (its empty state
     when there's none). A send that names its block shows pending until the token's history
     lists it (WalletHistories.watchFor). Receive (6b) is /wallet/receive?token=<ledger>: the
     token's networks and address (ReceiveAccount), its QR, Share to chat, the balance refreshed
     every 10 s while it's open. Send (6b) is /wallet/send?token=<ledger>: to a user already DM'd,
     a transfer in their DM; to an address, a withdrawal over the ledger or, for BTC, Bitcoin's own
     network, for ckSOL Solana's, for oneSec's tokens the EVM chain picked (#10825). The client asks
     for the PIN (S3), so Send has no PIN step of its own. Recipients
     (6d) is /wallet/recipients: the address book (namedAccountsStore), saved through the client
     under the old address book's rules (logic/wallet/addressBook). Swap (6c) is
     /wallet/swap?token=<ledger>: SwapForm (every DEX's quote, the steps, the location check), at
     the fixed 2% slippage (#10827). -->
<script lang="ts">
    import {
        allUsersStore,
        BTC_SYMBOL,
        cryptoLookup,
        currentUserIdStore,
        currentUserStore,
        directChatUsers,
        enhancedCryptoLookup,
        exchangeRatesLookupStore,
        formatTokens,
        LEDGER_CANISTER_CKSOL,
        LEDGER_CANISTER_ICP,
        namedAccountsStore,
        routeForChatIdentifier,
        serverDirectChatsStore,
        SWAP_SLIPPAGE_PCT,
        swappableTokensStore,
        walletConfigStore,
        walletTokensSorted,
        type CksolMinterWithdrawalInfo,
        type EnhancedTokenDetails,
        type NamedAccount,
        type OneSecTransferFees,
        type OpenChat,
        type ResourceKey,
    } from "@client";
    import WalletMain from "@openchat/ui/src/features/components/WalletMain.svelte";
    import type { ComponentProps } from "svelte";
    import { accountTransactionUrl } from "@src/logic/wallet/accountTransactions";
    import { ReceiveAccount, type ReceiveToken } from "@src/logic/wallet/receiveAccount.svelte";
    import QRCode from "@src/core/QRCode.svelte";
    import type { ShareChat } from "@openchat/ui/src/features/components/WalletReceive.svelte";
    import type {
        SendRoute,
        WalletSendRequest,
    } from "@openchat/ui/src/features/components/WalletSend.svelte";
    import type { AddressNetwork as LibraryNetwork } from "@openchat/ui/src/lib/networks";
    import type {
        Recipient,
        RecipientDraft,
    } from "@openchat/ui/src/features/components/WalletRecipients.svelte";
    import {
        checkRecipientAddress,
        checkRecipientName,
        recipientAddressError,
        recipientToAdd,
        RECIPIENT_NAME_MAX,
    } from "@src/logic/wallet/addressBook";
    import { recipientToSave } from "@src/utils/savedRecipient";
    import { sendInDirectChat } from "@src/logic/cryptoTransfer/cryptoTransferForm.svelte";
    import {
        acceptsAddress,
        chainRoutes,
        oneSecChains,
        ownAccounts,
        sendAnswer,
        sendCost,
        sendMinimum,
        sendNetworks,
        sendPlan,
        type BtcWithdrawal,
        type Minters,
    } from "@src/logic/wallet/walletSend";
    import { CkbtcWithdrawalInfoRequests } from "@src/utils/ckbtcWithdrawalInfo";
    import type { AddressNetwork } from "@src/utils/cryptoAddress";
    import { pinNumberErrorMessageStore } from "@src/stores/pinNumber";
    import { sharedLinkText } from "../share/share.adapter";
    import { SharePicker } from "../share/sharePicker.svelte";
    import {
        hasTransactionHistory,
        tokenActions,
        tokenActionsContext,
    } from "@src/logic/wallet/tokenActions";
    import { walletHistories } from "@src/logic/wallet/walletSessionHistories";
    import { hideTokenBalances } from "@src/stores/settings";
    import { toastStore } from "@src/stores/toast";
    import { navigate } from "@src/utils/navigation";
    import { getContext, onDestroy, onMount, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { i18nKey, interpolateNewUi } from "@src/i18n/i18n";
    import type { MiddleRegion, ScreenProps } from "../app/screens";
    import {
        addressNetworkName,
        receiveNetworks,
        searchContacts,
        sendContacts,
        walletRecipients,
    } from "./wallet.adapter";
    import {
        allActivityPage,
        historyActivity,
        ledgerActivity,
        parseActivityId,
        sentTransaction,
        wholeTokens,
        walletToken,
    } from "@src/logic/wallet/walletTokens";
    import { walletCatalogue } from "@src/logic/wallet/walletCatalogue.svelte";
    import {
        SwapFailed,
        type SwapQuote as SwapQuoteView,
        type SwapRequest,
    } from "@openchat/ui/src/features/components/WalletSwap.svelte";
    import { canPayWith, SWAP_MIN_FEES, SwapForm } from "@src/logic/wallet/swapForm.svelte";
    import { TokenState } from "@src/logic/wallet/walletState.svelte";
    import { amountUnits } from "@src/logic/wallet/walletSend";
    import { swapAnswer, swapQuoteView, swapStepIndex } from "./swap.adapter";
    import QrScanDialog from "./QrScanDialog.svelte";
    import SavedAddressPicker from "./SavedAddressPicker.svelte";
    import { walletRequests } from "./walletRequests.svelte";

    type WalletMainProps = ComponentProps<typeof WalletMain>;

    let { region }: ScreenProps<Extract<MiddleRegion, { kind: "wallet" }>> = $props();

    const client = getContext<OpenChat>("client");

    // the saved account names a transaction's other side can go by (namedAccountsStore)
    onMount(() => client.loadSavedCryptoAccounts());

    // the token whose page shows: /wallet/:ledger, and for now Send / Receive / Swap's ?token
    const ledger = $derived(
        region.view === "all" || region.view === "recipients" ? undefined : region.ledger,
    );

    // the catalogue (a token you don't hold still gets its page, at zero), and the token the URL
    // names if the catalogue leaves it out (a disabled one, at zero) but the app knows it
    const tokens = $derived.by(() => {
        const catalogue = walletCatalogue.tokens;
        const extra = ledger === undefined ? undefined : $enhancedCryptoLookup.get(ledger);
        if (extra === undefined || catalogue.some((t) => t.id === extra.ledger)) return catalogue;
        const ctx = tokenActionsContext($swappableTokensStore, $walletConfigStore);
        const price = $exchangeRatesLookupStore.get(extra.ledger)?.toUSD;
        return [...catalogue, walletToken(extra, price, tokenActions(extra, ctx))];
    });

    // WalletMain follows the URL: a request each time it names another page (the panel's asks
    // share the slot); none is left behind for the next wallet page. A page WalletMain moved to
    // itself (and reported) isn't asked for again, which would reopen a flow already open
    let reported: { view: string; token: string | null } | undefined;
    $effect(() => {
        const view =
            region.view === "receive" ||
            region.view === "send" ||
            region.view === "swap" ||
            region.view === "recipients"
                ? region.view
                : ledger === undefined
                  ? "all"
                  : "token";
        const page = ledger;
        untrack(() => {
            if (reported?.view === view && reported.token === (page ?? null)) return;
            walletRequests.send(page === undefined ? { view } : { view, token: page });
        });
    });
    // a send's history, fetched again until it lists the send, stops when the wallet closes
    const closed = new AbortController();
    onDestroy(() => {
        walletRequests.clear();
        closed.abort();
    });

    // the balances of the tokens the wallet lists, asked for as the page opens (the panel asks for
    // the same: the client shares the request, or answers from a recent one); the page waits for
    // them, so it never shows the welcome, an empty list or a balance of 0 while they're coming
    let balancesKnown = $state(false);
    $effect(() => {
        const ledgers = $walletTokensSorted.map((t) => t.ledger);
        if (balancesKnown || $cryptoLookup.size === 0) return;
        untrack(async () => {
            await Promise.all(ledgers.map((l) => client.refreshAccountBalance(l, true)));
            balancesKnown = true;
        });
    });

    // the wallet's histories (WalletHistories): the shown token's, loaded when its page opens, and
    // on All activity the first page of every token held, merged by time
    const histories = walletHistories(client);
    const token = $derived(ledger === undefined ? undefined : $cryptoLookup.get(ledger));
    // only a token with an index canister has a history
    const indexed = $derived(token !== undefined && hasTransactionHistory(token));
    // its balance too: a balance that changed since its history loaded means transactions since
    const balance = $derived(
        ledger === undefined ? undefined : $enhancedCryptoLookup.get(ledger)?.balance,
    );
    $effect(() => {
        if (ledger === undefined || token === undefined || !indexed) return;
        const index = token.index;
        // before the balances are in, the lookup says 0: that isn't a balance to fetch against
        const held = balancesKnown ? balance : undefined;
        untrack(() => histories.load(ledger, index, held));
    });
    const shown = $derived(ledger === undefined ? undefined : histories.get(ledger));

    // the tokens held that have a history, with their balances, for All activity (a token at zero
    // isn't listed)
    const heldIndexed = $derived(
        [...$enhancedCryptoLookup.values()]
            .filter((t) => t.balance > 0n && hasTransactionHistory(t))
            .map((t) => `${t.ledger} ${t.index} ${t.balance}`)
            .join(","),
    );
    $effect(() => {
        if (region.view !== "all" || heldIndexed === "" || !balancesKnown) return;
        const tokens = heldIndexed.split(",").map((t) => t.split(" "));
        untrack(() => {
            for (const [ledger, index, held] of tokens) histories.load(ledger, index, BigInt(held));
        });
    });

    // every history loaded so far as activity rows: the token page lists its own, All activity all
    // of them, merged by time as far as each has loaded
    const allPage = $derived(allActivityPage(histories.all));
    const activity = $derived.by(() => {
        const ctx = {
            me: {
                userId: $currentUserStore.userId,
                cryptoAccount: $currentUserStore.cryptoAccount,
            },
            users: $allUsersStore,
            saved: $namedAccountsStore,
            unknown: $_("unknownUser"),
        };
        return region.view === "all"
            ? ledgerActivity(allPage.transactions, $cryptoLookup, $exchangeRatesLookupStore, ctx)
            : historyActivity(histories.all, $cryptoLookup, $exchangeRatesLookupStore, ctx);
    });
    // All activity waits while a held token's first page is still coming (or not yet asked for)
    const allActivityLoading = $derived(
        heldIndexed !== "" &&
            heldIndexed.split(",").some((t) => {
                const history = histories.get(t.split(" ")[0]);
                return history === undefined || history.state.kind === "loading";
            }),
    );
    const historyProp = $derived.by((): WalletMainProps["history"] => {
        if (token !== undefined && !indexed) return { state: "unavailable" };
        if (shown === undefined) return undefined;
        const state = shown.state;
        return state.kind === "loaded"
            ? { state: "loaded", more: shown.moreAvailable, loadingMore: state.loadingMore }
            : { state: state.kind };
    });

    async function loadMore(): Promise<void> {
        if ((await shown?.loadMore()) === "failed") {
            toastStore.showFailureToast(i18nKey("cryptoAccount.transactionError"));
        }
    }

    // All activity's Load older: the next page of the histories that have reached back least
    async function loadOlderActivity(): Promise<void> {
        const outcomes = await Promise.all(
            allPage.next.map((ledger) => histories.get(ledger)?.loadMore()),
        );
        if (outcomes.includes("failed")) {
            toastStore.showFailureToast(i18nKey("cryptoAccount.transactionError"));
        }
    }

    // a token's history that failed on All activity, asked for again
    function retryActivity(ledger: string): void {
        const token = $cryptoLookup.get(ledger);
        if (token !== undefined) histories.load(ledger, token.index);
    }

    // a transaction opens on the token's explorer
    function openActivity(id: string): void {
        const row = parseActivityId(id);
        if (row === undefined) return;
        const format = $cryptoLookup.get(row.ledger)?.transactionUrlFormat;
        if (format) window.open(accountTransactionUrl(format, row.blockIndex), "_blank");
    }

    // WalletMain's own moves go to their URL
    function viewChanged({ view, token: id }: { view: string; token: string | null }): void {
        // Receive opens on its token's first network each time: a network picked lasts only while
        // it stays open (WalletMain reports every page it moves to, never a network picked)
        const stillReceiving =
            view === "receive" && reported?.view === "receive" && reported.token === id;
        if (!stillReceiving) receiveAccount.selectedNetwork = undefined;
        reported = { view, token: id };
        const path =
            view === "receive" || view === "send" || view === "swap"
                ? `/wallet/${view}${id !== null ? `?token=${id}` : ""}`
                : view === "token" && id !== null
                  ? `/wallet/${id}`
                  : view === "recipients"
                    ? "/wallet/recipients"
                    : "/wallet";
        // the page is its path and ?token=: the URL's other params (a dialog's ?diamond …) stay
        // unless the page changes
        const here = window.location;
        const token = new URLSearchParams(here.search).get("token");
        const current = `${here.pathname}${token !== null ? `?token=${token}` : ""}`;
        if (path !== current) navigate(path);
    }

    // Receive: the token's networks, the address on the chosen one and what depositing costs
    const receiving = $derived(region.view === "receive" ? region.ledger : undefined);
    const NO_TOKEN: ReceiveToken = {
        ledger: "",
        symbol: "",
        decimals: 8,
        oneSecEnabled: false,
        evmContractAddresses: [],
    };
    const receiveAccount = new ReceiveAccount(
        client,
        () => (receiving === undefined ? undefined : $cryptoLookup.get(receiving)) ?? NO_TOKEN,
        () => ({
            cryptoAccount: $currentUserStore.cryptoAccount,
            userId: $currentUserIdStore,
            principal: () => client.OcIdentityPrincipal,
        }),
    );
    const receiveToken = $derived(
        receiving === undefined ? undefined : $cryptoLookup.get(receiving),
    );
    const networks = $derived(
        receiveToken === undefined
            ? undefined
            : receiveNetworks(receiveAccount, receiveToken.symbol, (key, values) =>
                  $_(key, { values }),
              ),
    );

    // deposits arrive while Receive is open: its token's balance is refreshed every 10 s
    $effect(() => {
        const ledger = receiving;
        if (ledger === undefined) return;
        const timer = setInterval(() => client.refreshAccountBalance(ledger, false), 10_000);
        return () => clearInterval(timer);
    });

    // Share to chat: the address (and the user's message) posted to any of their chats
    // svelte-ignore state_referenced_locally
    const sharePicker = new SharePicker(client, $_, () => undefined);
    // only built while Receive is open: it follows every chat and user
    const shareChats = $derived(
        receiving === undefined
            ? []
            : sharePicker.chats().map(
                  (c): ShareChat => ({
                      id: c.id,
                      name: c.name,
                      kind: c.sub,
                      grad: c.grad,
                      radius: c.radius,
                  }),
              ),
    );

    async function share({
        chatId,
        message,
        address,
    }: {
        chatId: string;
        message: string;
        address: string;
    }): Promise<void> {
        const id = sharePicker.chatId(chatId);
        if (id === undefined) throw new Error("not a chat to share to");
        const outcome = await client.sendMessage(
            { chatId: id },
            sharedLinkText(message, address),
            false,
            undefined,
        );
        if (outcome.kind !== "posted") throw new Error(`address not shared: ${outcome.kind}`);
    }

    // Send: the people are the users already DM'd (mobile's rule); the client asks for the PIN
    const sending = $derived(region.view === "send");
    const contacts = $derived(
        sendContacts(directChatUsers($serverDirectChatsStore, $allUsersStore)),
    );

    // a Bitcoin send's minter fee and minimum, asked each time Send opens while BTC is held (Send
    // may pick BTC itself when opened without a token), and again 10 s after a failure; only the
    // latest answer counts (#9638), and none from an earlier opening
    let btcWithdrawal = $state<BtcWithdrawal>();
    let btcRetry: ReturnType<typeof setTimeout> | undefined;
    const btcInfo = new CkbtcWithdrawalInfoRequests(
        (amount) => client.getCkbtcMinterWithdrawalInfo(amount),
        (info) => (btcWithdrawal = { fee: info.feeEstimate, minimum: info.minWithdrawalAmount }),
        500,
        () => {
            if (sendingBtc) btcRetry = setTimeout(() => btcInfo.now(0n), 10_000);
        },
    );
    const btcToken = $derived(
        [...$enhancedCryptoLookup.values()].find((t) => t.symbol === BTC_SYMBOL),
    );
    const sendingBtc = $derived(sending && btcToken !== undefined && btcToken.balance > 0n);
    $effect(() => {
        if (!sendingBtc) return;
        untrack(() => btcInfo.now(0n));
        return () => {
            clearTimeout(btcRetry);
            btcInfo.cancel();
            btcWithdrawal = undefined;
        };
    });
    // a Bitcoin address costs the approval on top, and the minter takes its fee from what arrives
    // (#10827). The design's other route, ckBTC to that address, can't reach it (the ledger only
    // sends to IC accounts), so Send only offers Bitcoin's own
    const btcFees = $derived.by((): WalletMainProps["btcFees"] => {
        if (btcToken === undefined || btcWithdrawal === undefined) return {};
        return { btc: wholeTokens(sendCost(btcToken, "btc"), btcToken.decimals) };
    });
    const btcDeducted = $derived.by((): WalletMainProps["btcDeducted"] => {
        if (btcToken === undefined || btcWithdrawal === undefined) return {};
        return { btc: wholeTokens(btcWithdrawal.fee, btcToken.decimals) };
    });

    // the ckSOL minter's minimum and fee, and oneSec's fees, asked each time Send opens while a
    // token that goes through them is held; an answer counts only while Send stays open
    let solWithdrawal = $state<CksolMinterWithdrawalInfo>();
    let oneSecFees = $state<OneSecTransferFees[]>();
    const sendingSol = $derived(
        sending && ($enhancedCryptoLookup.get(LEDGER_CANISTER_CKSOL)?.balance ?? 0n) > 0n,
    );
    const sendingOneSec = $derived(
        sending &&
            [...$enhancedCryptoLookup.values()].some(
                (t) => t.balance > 0n && oneSecChains(t).length > 0,
            ),
    );
    function askWhileSending<T>(
        ask: () => Promise<T>,
        answer: (value: T | undefined) => void,
    ): () => void {
        let open = true;
        untrack(async () => {
            try {
                const value = await ask();
                if (open) answer(value);
            } catch (err) {
                console.warn("Send couldn't get a minter's withdrawal fees", err);
            }
        });
        return () => {
            open = false;
            answer(undefined);
        };
    }
    $effect(() => {
        if (!sendingSol) return;
        return askWhileSending(
            () => client.getCksolMinterWithdrawalInfo(),
            (info) => (solWithdrawal = info),
        );
    });
    $effect(() => {
        if (!sendingOneSec) return;
        return askWhileSending(
            () => client.oneSecGetTransferFees(),
            (fees) => (oneSecFees = fees),
        );
    });

    // what the minters a token's send could go through have said
    function minters(token: EnhancedTokenDetails): Minters {
        return {
            btc: token.symbol === BTC_SYMBOL ? btcWithdrawal : undefined,
            sol: solWithdrawal,
            oneSec: oneSecFees,
        };
    }

    // Send's routes to a Solana or EVM address (#10825), priced in whole tokens
    const LIBRARY_NETWORKS: Partial<Record<LibraryNetwork, AddressNetwork>> = {
        SOL: "sol",
        ETH: "eth",
    };
    function sendRoutes(x: { token: string; chain: LibraryNetwork; amount: number }): SendRoute[] {
        const token = enhancedCryptoLookup.value.get(x.token);
        const network = LIBRARY_NETWORKS[x.chain];
        if (token === undefined || network === undefined) return [];
        const amount = amountUnits(x.amount.toFixed(token.decimals), token.decimals);
        const whole = (units: bigint | undefined) =>
            units === undefined ? undefined : wholeTokens(units, token.decimals);
        return chainRoutes(token, network, amount, minters(token)).map((r) => ({
            id: r.id,
            label: r.label,
            fee: whole(r.cost),
            deducted: whole(r.deducted),
        }));
    }

    // the least Send sends (#10825 invariant 1): the minimum the plan refuses anything under
    function sendMinimumFor(x: {
        token: string;
        to: string;
        person: boolean;
        network: string;
    }): number {
        const token = enhancedCryptoLookup.value.get(x.token);
        if (token === undefined) return 0;
        const request = {
            amountText: "",
            max: false,
            userId: x.person ? x.to : undefined,
            to: x.to,
            network: x.network,
        };
        const minimum = sendMinimum(request, token, minters(token));
        return minimum === undefined ? 0 : wholeTokens(minimum, token.decimals);
    }

    // the user's own wallet for a token, in each form, worked out once per token and user
    const ownWallets = $derived.by(() => {
        const owner = {
            cryptoAccount: $currentUserStore.cryptoAccount,
            userId: $currentUserIdStore,
            principal: () => client.OcIdentityPrincipal,
        };
        const bySymbol = new Map<string, string[]>();
        return (symbol: string): string[] => {
            let own = bySymbol.get(symbol);
            if (own === undefined) {
                own = ownAccounts(symbol, owner);
                bySymbol.set(symbol, own);
            }
            return own;
        };
    });

    // never the user's own wallet, nor an account of a MultiUser user id, and only on a network
    // the send can reach (the token by its ledger: two can share a symbol)
    function checkAddress(address: string, symbol: string, ledger: string): boolean {
        const token = $cryptoLookup.get(ledger);
        if (token === undefined) return false;
        return acceptsAddress(address, sendNetworks(token), {
            ownAccounts: ownWallets(symbol),
            isUserIdAccount: (a) => client.isAccountOfMultiUserCanisterUserId(a),
        });
    }

    // One send per confirm (WalletSend can't confirm again while this runs): to a person a
    // transfer in their DM, to an address a withdrawal, each through the client's PIN prompt.
    // Resolves `false` when nothing was sent and there's nothing to say; rejects on a failure,
    // which the toast explains. A send that names its block resolves with its row's id, which
    // shows pending until the token's history, fetched again until then, lists it
    async function send(
        x: WalletSendRequest,
    ): Promise<ReturnType<typeof sentTransaction> | false> {
        const token = enhancedCryptoLookup.value.get(x.token);
        if (token === undefined) throw new Error(`no token ${x.token} to send`);
        const plan = sendPlan(
            {
                amountText: x.amountText,
                max: x.max,
                userId: x.person ? x.userId : undefined,
                to: x.to,
                network: x.network,
            },
            token,
            token.balance,
            minters(token),
        );
        if (plan === undefined) throw new Error("nothing to send");
        if (plan.kind === "too_small") {
            const amount = formatTokens(plan.minimum, token.decimals);
            toastStore.showFailureToast(i18nKey("minimumAmount", { amount, symbol: token.symbol }));
            throw new Error("under the minimum");
        }
        const outcome =
            plan.kind === "transfer"
                ? await sendInDirectChat(client, token, plan.userId, plan.amount, x.memo ?? "")
                : await client.withdraw({
                      ledger: token.ledger,
                      symbol: token.symbol,
                      route: plan.route,
                      to: plan.to,
                      amount: plan.amount,
                      fee: plan.fee,
                  });
        const answer = sendAnswer(outcome);
        switch (answer.kind) {
            case "sent": {
                const blockIndex = outcome.kind === "sent" ? outcome.blockIndex : undefined;
                if (blockIndex !== undefined && hasTransactionHistory(token)) {
                    void histories.watchFor(token.ledger, token.index, blockIndex, {
                        signal: closed.signal,
                    });
                }
                return sentTransaction(token.ledger, blockIndex);
            }
            case "not_sent":
                return false;
            case "failed":
                toastStore.showFailureToast(
                    answer.reason === "pin" ? pinNumberErrorMessageStore : answer.reason,
                );
                throw new Error("send failed");
        }
    }

    // Recipients (6d): the address book, as the client keeps it (namedAccountsStore). An address is
    // checked before anything is saved (6d invariant 1); an edit only renames (6d invariant 2:
    // the canister keys a saved address by its account, so a new address would leave the old one);
    // a removal deletes by name, as the canister does
    const isUserIdAccount = (a: string): boolean => client.isAccountOfMultiUserCanisterUserId(a);
    // the tokens Send opens on for a saved address: BTC for Bitcoin, ckSOL for Solana, else ICP
    const recipientLedgers = $derived({
        icp: LEDGER_CANISTER_ICP,
        btc: btcToken?.ledger,
        sol: $cryptoLookup.has(LEDGER_CANISTER_CKSOL) ? LEDGER_CANISTER_CKSOL : undefined,
    });

    function checkRecipient(
        address: string,
        id: string | null,
    ): { network: string } | { error: string } {
        const check = checkRecipientAddress(
            address,
            $namedAccountsStore,
            isUserIdAccount,
            id ?? undefined,
        );
        if (check.kind === "valid") return { network: addressNetworkName(check.network) };
        const error = recipientAddressError(check);
        return { error: error === undefined ? "" : $_(error.key, { values: error.params }) };
    }

    function checkName(name: string, id: string | null): string | null {
        const check = checkRecipientName(name, $namedAccountsStore, id ?? undefined);
        return check.kind === "taken" ? $_("addressBook.nameTaken") : null;
    }

    // also Send's "Save address" for one just sent to: saved as it was sent to (#10825 invariant 3)
    async function addRecipient(draft: RecipientDraft): Promise<Recipient> {
        const account = recipientToAdd(draft, $namedAccountsStore, isUserIdAccount);
        if (account === undefined) throw new Error("not a recipient to save");
        await saveAccount(account);
        return { id: account.account, name: account.name, address: account.account };
    }

    async function renameRecipient(recipient: Recipient): Promise<void> {
        const editing = $namedAccountsStore.find((a) => a.account === recipient.id);
        const name = recipient.name.trim();
        if (editing === undefined) throw new Error("no such recipient");
        if (checkRecipientName(name, $namedAccountsStore, editing.account).kind !== "valid") {
            throw new Error("name taken");
        }
        await saveAccount(recipientToSave(editing, name, recipient.address));
    }

    async function saveAccount(account: NamedAccount): Promise<void> {
        const resp = await client.saveCryptoAccount(account);
        if (resp.kind !== "success") throw new Error(`recipient not saved: ${resp.kind}`);
    }

    async function removeRecipient(id: string): Promise<void> {
        const account = $namedAccountsStore.find((a) => a.account === id);
        if (account === undefined) return;
        const resp = await client.deleteCryptoAccount(account.name);
        if (resp.kind !== "success") throw new Error(`recipient not removed: ${resp.kind}`);
    }

    // Send's Saved and Scan QR: the address book's entries the token can reach (as the old Send
    // offers them, #10013), and the camera. Each opens its dialog and answers with the address
    // picked or scanned, or nothing when it's closed
    let picking = $state<{ token: string; resolve: (address: string | undefined) => void }>();
    let scanning = $state<(address: string | undefined) => void>();

    function pickSaved(token: string): Promise<string | undefined> {
        picking?.resolve(undefined);
        return new Promise((resolve) => (picking = { token, resolve }));
    }

    function picked(address: string | undefined): void {
        picking?.resolve(address);
        picking = undefined;
    }

    // the saved recipients the token being sent can reach
    const pickable = $derived.by(() => {
        const token = picking === undefined ? undefined : $cryptoLookup.get(picking.token);
        if (token === undefined) return [];
        return walletRecipients($namedAccountsStore, recipientLedgers).filter((r) =>
            checkAddress(r.address, token.symbol, token.ledger),
        );
    });

    function scanQr(): Promise<string | undefined> {
        scanning?.(undefined);
        return new Promise((resolve) => (scanning = resolve));
    }

    function scanned(address: string | undefined): void {
        scanning?.(address);
        scanning = undefined;
    }

    // Swap (6c): SwapForm (the shared form: every DEX's quote, the swap's steps, the location check)
    // drives it. It's made when Swap first opens, for the token paid with, and kept while the
    // wallet is
    let swapForm = $state<SwapForm>();

    // WalletSwap reports the token paid with from an effect, which ends when Swap closes. The form
    // and the token states it makes outlive Swap, so they're made and changed outside it (in a
    // microtask), where they belong to no effect
    function payWith(id: string): void {
        queueMicrotask(() => {
            const token = enhancedCryptoLookup.value.get(id);
            if (token === undefined) return;
            if (swapForm === undefined) {
                swapForm = new SwapForm(client, new TokenState(token, "usd"));
            } else if (swapForm.inToken.ledger !== id) swapForm.selectIn(token);
        });
    }

    // a reason Swap shows in place of its own (SwapFailed's message); without one, Swap's own
    const swapFailure = (key: ResourceKey | undefined): Error =>
        key === undefined ? new Error("nothing to say") : new SwapFailed(interpolateNewUi($_, key));

    // pay with a held, swappable token; buy one a DEX has a pool for with it (null while loading)
    const swapPayable = $derived(
        [...$enhancedCryptoLookup.values()]
            .filter((t) => canPayWith(t, $swappableTokensStore, undefined))
            .map((t) => t.ledger),
    );
    const swapTargets = $derived.by((): string[] | null => {
        const form = swapForm;
        if (form === undefined || form.swapsFor !== form.inToken.ledger) return null;
        // never the input itself (6c invariant 5)
        return Object.keys(form.swaps).filter((ledger) => ledger !== form.inToken.ledger);
    });

    // the amount as the user typed it, in the input's units exactly (6c invariant 4), quoted by
    // every DEX, the best of them shown
    async function quoteSwap(request: SwapRequest): Promise<SwapQuoteView> {
        const form = swapForm;
        const tokenIn = enhancedCryptoLookup.value.get(request.from);
        const tokenOut = enhancedCryptoLookup.value.get(request.to);
        if (form === undefined || tokenIn === undefined || tokenOut === undefined) {
            throw swapFailure(undefined);
        }
        // none is asked for until the location check is in (6c invariant 1); then a quote still
        // coming (from an earlier visit, or a request made while the check ran) is dropped, after
        // the wait, so the newest request is the last to drop the one before it
        if (await form.whenChecked()) throw swapFailure(i18nKey("restricted.swap"));
        form.backToQuote();
        if (form.inToken.ledger !== tokenIn.ledger) form.selectIn(tokenIn);
        if (form.outToken?.ledger !== tokenOut.ledger) form.selectOut(tokenOut);
        form.inToken.draftAmount = amountUnits(request.amountText, tokenIn.decimals);
        form.validAmount = form.inToken.draftAmount > 0n;
        await form.getQuote();
        if (form.quote !== undefined) {
            return swapQuoteView(form.quote, form.quotes, tokenOut.decimals, (key, values) =>
                $_(key, { values }),
            );
        }
        throw swapFailure(form.error);
    }

    // the swap at the fixed slippage, each step passed on; a dismissed PIN prompt goes
    // back to the quote, a refusal says why (in Swap's error line)
    async function runSwap({
        request,
        onStep,
        warningConfirmed,
    }: {
        request: SwapRequest;
        onStep: (step: number) => void;
        warningConfirmed: boolean;
    }): Promise<{ out: number } | false> {
        const form = swapForm;
        const tokenOut = enhancedCryptoLookup.value.get(request.to);
        if (form === undefined || tokenOut === undefined) throw swapFailure(undefined);
        form.warningConfirmed = warningConfirmed;
        await form.swap((step) => onStep(swapStepIndex(step)));
        if (form.stage === "confirm") return false;
        const answer = swapAnswer(form.outcome, tokenOut.decimals);
        switch (answer.kind) {
            case "swapped":
                return { out: answer.out };
            case "not_sent":
                return false;
            case "failed":
                throw swapFailure(answer.message);
        }
    }

    // "View in chat": the DM the tokens went to
    function openDm({ userId }: { userId: string }): void {
        navigate(routeForChatIdentifier("chats", { kind: "direct_chat", userId }));
    }
</script>

<WalletMain
    {tokens}
    request={walletRequests.current}
    tokensLoading={$cryptoLookup.size === 0 || !balancesKnown}
    {activity}
    balanceHidden={$hideTokenBalances}
    history={historyProp}
    onMoreHistory={loadMore}
    onRetryHistory={() => shown?.load()}
    allHistory={{ more: allPage.more, loadingMore: allPage.loadingMore, failed: allPage.failed }}
    onMoreAllActivity={loadOlderActivity}
    onRetryAllActivity={retryActivity}
    onActivity={openActivity}
    onViewChange={viewChanged}
    onBalanceHiddenChange={(hidden) => hideTokenBalances.set(hidden)}
    handle={$currentUserStore.username ? `@${$currentUserStore.username}` : undefined}
    flows={["send", "receive", "swap"]}
    onQuote={quoteSwap}
    onSwap={runSwap}
    swapOptions={{
        payable: swapPayable,
        targets: swapTargets,
        onPay: payWith,
        restricted: swapForm?.restricted === true,
        slippagePct: SWAP_SLIPPAGE_PCT,
        minFees: SWAP_MIN_FEES,
    }}
    {contacts}
    {btcFees}
    {btcDeducted}
    btcRoutes={["btc"]}
    sendHostPin
    {checkAddress}
    chainRoutes={sendRoutes}
    sendMinimum={sendMinimumFor}
    sendAddressMemo={false}
    onSent={send}
    onMessage={openDm}
    onSearchUsers={async (query) => searchContacts(contacts, query)}
    onPickSaved={pickSaved}
    onScanQr={scanQr}
    recipients={walletRecipients($namedAccountsStore, recipientLedgers)}
    onAddRecipient={addRecipient}
    onUpdateRecipient={renameRecipient}
    onRemoveRecipient={removeRecipient}
    recipientOptions={{
        checkAddress: checkRecipient,
        checkName: checkName,
        editAddress: false,
        tokenLocks: false,
        lastSent: false,
        maxNameLength: RECIPIENT_NAME_MAX,
    }}
    receiveNetworks={networks}
    receiveNetwork={receiveAccount.selectedNetwork}
    onReceiveNetwork={(id) => (receiveAccount.selectedNetwork = id)}
    chats={shareChats}
    onShare={share}
    {qr}
    {allActivityLoading} />

{#if picking !== undefined}
    <SavedAddressPicker
        recipients={pickable}
        anySaved={$namedAccountsStore.length > 0}
        symbol={$cryptoLookup.get(picking.token)?.symbol ?? ""}
        onPick={picked}
        onClose={() => picked(undefined)} />
{/if}
{#if scanning !== undefined}
    <QrScanDialog onScan={scanned} onClose={() => scanned(undefined)} />
{/if}

{#snippet qr(address: string)}
    <QRCode text={address} logo={receiveToken?.logo || undefined} />
{/snippet}
