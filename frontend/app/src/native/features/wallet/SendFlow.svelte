<!-- Send (native design notes §3.9 Flows; the plan's 13), in two steps. 1: the token (its sheet:
     the tokens held, opened from its field, which says "Choose a token" until one is chosen), who
     it goes to (the recipient sheet), the amount with its value and quick picks, a message for a person's chat,
     and the fee and total; the pinned button says exactly what it sends, or what's missing. 2: the
     PIN (the client asks, through the shell's PIN sheet, with the chip saying what it confirms),
     then the receipt, "Sending…" then sent, with View in chat for a person and Done, which lands
     on the token's page. The send is the web's (logic/wallet/walletSendFlow: to a person a
     transfer in their DM, to an address a withdrawal, over Bitcoin's own network for BTC to a
     Bitcoin address, Solana's for SOL to a Solana address, or the EVM chain picked for a oneSec
     token to an EVM address, the minter taking its fee from what arrives); its amounts are exact
     ledger units (6b invariants). An EVM address the token can reach on several chains has a
     Network choice under it, the first picked, as on the web (TODO(design): it isn't designed). The receipt of a send to an address
     that isn't saved offers Save address, as the web's toast does (SaveAddressSheet;
     TODO(design): it isn't designed). A dismissed PIN goes back to the form; a failure says why in a toast. -->
<script lang="ts">
    import {
        allUsersStore,
        BTC_SYMBOL,
        currentUserIdStore,
        currentUserStore,
        directChatUsers,
        enhancedCryptoLookup,
        formatExactTokens,
        formatTokens,
        LEDGER_CANISTER_CKSOL,
        LEDGER_CANISTER_ICP,
        namedAccountsLoadedStore,
        namedAccountsStore,
        pinNumberFailureStore,
        pinNumberRequiredStore,
        routeForChatIdentifier,
        serverDirectChatsStore,
        type EvmChain,
        type OpenChat,
        type ResourceKey,
    } from "@client";
    import Avatar from "@openchat/ui/src/lib/components/Avatar.svelte";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import ListSectionLabel from "@openchat/ui/src/lib/components/ListSectionLabel.svelte";
    import SegmentedTabs from "@openchat/ui/src/lib/components/SegmentedTabs.svelte";
    import TokenAvatar from "@openchat/ui/src/lib/components/TokenAvatar.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import { i18nKey, interpolateNewUi } from "@src/i18n/i18n";
    import { swatchFor } from "@src/logic/swatch";
    import { BtcWithdrawalFees } from "@src/logic/wallet/btcWithdrawalFees.svelte";
    import { MinterAnswer } from "@src/logic/wallet/minterAnswer.svelte";
    import { userIdAddressRefusal } from "@src/logic/wallet/userIdAddress";
    import { sendContacts, walletRecipients } from "@src/logic/wallet/walletFlows";
    import { oneSecChains, type Minters } from "@src/logic/wallet/walletSend";
    import { sendFromWallet, walletAddressCheck } from "@src/logic/wallet/walletSendFlow";
    import { pinNumberErrorMessage } from "@src/stores/pinNumber";
    import { navigate } from "@src/utils/navigation";
    import { getContext, onMount, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { aboveKeyboard } from "../../aboveKeyboard.svelte";
    import { useOverlay } from "../../shell/overlays.svelte";
    import { pinAction } from "../../shell/pinAction.svelte";
    import type { ScreenContext } from "../app/screens";
    import AmountCard from "./AmountCard.svelte";
    import FlowPicker from "./FlowPicker.svelte";
    import FlowResult from "./FlowResult.svelte";
    import {
        cleanAmount,
        decimalPoint,
        displayValue,
        offersSave,
        quickAmount,
        receiptLine,
        sendAvailable,
        sendCheck,
        sendCtaLabel,
        sendChain,
        sendNetworkName,
        sendRequest,
        sendRoute,
        shortAddress,
        tokenFace,
        type QuickPick,
        type SendFlowToken,
        type SendRoute,
        type SendTo,
    } from "./flows.adapter";
    import RecipientSheet from "./RecipientSheet.svelte";
    import SaveAddressSheet from "./SaveAddressSheet.svelte";
    import SummaryRows, { type SummaryRow } from "./SummaryRows.svelte";
    import SupportedTokensSheet from "./SupportedTokensSheet.svelte";
    import { tokenUrl, type WalletFigures } from "./wallet.adapter";

    type Props = { ledger: string | undefined; context: ScreenContext; figures: WalletFigures };

    let { ledger, context, figures }: Props = $props();

    const client = getContext<OpenChat>("client");
    const overlays = untrack(() => context.overlays);

    onMount(() => client.loadSavedCryptoAccounts());

    // ---- the form

    let chosen = $state(untrack(() => ledger));
    let to = $state<SendTo>();
    let amountText = $state("");
    // Max picked: what's left after the fee, exactly, whatever the field shows
    let max = $state(false);
    let memo = $state("");

    const face = $derived(tokenFace(figures, chosen));
    const details = $derived(chosen === undefined ? undefined : $enhancedCryptoLookup.get(chosen));
    const token = $derived<SendFlowToken | undefined>(details);

    // a Bitcoin send's minter fee and minimum, while BTC is the token
    const btcFees = new BtcWithdrawalFees((amount) => client.getCkbtcMinterWithdrawalInfo(amount));
    const sendingBtc = $derived(details?.symbol === BTC_SYMBOL);
    $effect(() => {
        if (!sendingBtc) return;
        untrack(() => btcFees.start());
        return () => btcFees.stop();
    });

    // the ckSOL minter's minimum and fee, and oneSec's fees, while the token is one that goes
    // through them
    const solFees = new MinterAnswer(() => client.getCksolMinterWithdrawalInfo());
    const sendingSol = $derived(details?.ledger === LEDGER_CANISTER_CKSOL);
    $effect(() => {
        if (!sendingSol) return;
        untrack(() => solFees.start());
        return () => solFees.stop();
    });
    const oneSecFees = new MinterAnswer(() => client.oneSecGetTransferFees());
    const chains = $derived(details === undefined ? [] : oneSecChains(details));
    const sendingOneSec = $derived(chains.length > 0);
    $effect(() => {
        if (!sendingOneSec) return;
        untrack(() => oneSecFees.start());
        return () => oneSecFees.stop();
    });

    const minters = $derived<Minters>({
        btc: btcFees.current,
        sol: solFees.current,
        oneSec: oneSecFees.current,
    });

    const route = $derived(token === undefined || to === undefined ? undefined : sendRoute(token, to));
    let pickedChain = $state<EvmChain>();
    const chain = $derived(details === undefined ? undefined : sendChain(details, pickedChain));
    const networkName = $derived(route === undefined ? undefined : sendNetworkName(route, chain));
    const check = $derived(sendCheck({ token, to, pickedChain, amountText, max, minters }));

    // all of an amount's figures: it's what's being agreed to and sent (#11073)
    const amountOf = (units: bigint) =>
        token === undefined ? "" : formatExactTokens(units, token);

    // the amount's line: its value, or what's wrong with it
    const note = $derived.by((): { text: string; warn: boolean } => {
        if (face === undefined || token === undefined) {
            return { text: $_("native.walletFlows.chooseTokenFirst"), warn: false };
        }
        switch (check.cta.kind) {
            case "over_balance":
                return { text: $_("native.walletFlows.overBalance"), warn: true };
            case "too_small":
                return {
                    text: $_("native.walletFlows.atLeast", { values: { amount: amountOf(check.cta.minimum) } }),
                    warn: true,
                };
            case "too_large":
                return {
                    text: $_("native.walletFlows.atMost", { values: { amount: amountOf(check.cta.maximum) } }),
                    warn: true,
                };
            default: {
                const units = check.cta.kind === "send" ? check.cta.amount : 0n;
                const value = (Number(units) / 10 ** token.decimals) * face.price;
                return { text: `≈ ${displayValue(figures, value)}`, warn: false };
            }
        }
    });

    const toName = $derived(
        to === undefined
            ? ""
            : to.kind === "person"
              ? to.name
              : (to.name ?? $_("native.walletFlows.anAddress")),
    );

    const cta = $derived.by((): string => {
        const label = sendCtaLabel(check.cta, {
            symbol: token?.symbol ?? "",
            toName,
            unnamedAddress: to?.kind === "address" && to.name === undefined,
            amountOf,
        });
        return $_(label.key, { values: label.values });
    });

    const networkRow = (name: string | undefined): SummaryRow[] =>
        name === undefined ? [] : [{ label: $_("native.walletFlows.network"), value: name }];

    const rows = $derived.by((): SummaryRow[] => [
        ...networkRow(networkName),
        {
            label: $_("native.walletFlows.networkFee"),
            value: check.fee === undefined ? "—" : amountOf(check.fee),
        },
        {
            label: $_("native.walletFlows.total"),
            value: check.total === undefined ? "—" : amountOf(check.total),
            warn: check.cta.kind === "over_balance",
        },
    ]);

    function typed(e: Event & { currentTarget: HTMLInputElement }) {
        const clean = cleanAmount(e.currentTarget.value, token?.decimals ?? 8, decimalPoint(figures.locale));
        if (e.currentTarget.value !== clean) e.currentTarget.value = clean;
        amountText = clean;
        max = false;
    }

    function quick(pick: QuickPick) {
        if (token === undefined || route === undefined) return;
        if (check.cta.kind === "waiting_fee") return;
        amountText = quickAmount(sendAvailable(token, route), pick, token.decimals);
        max = pick === 100;
    }

    // ---- the sheets: the token and who it goes to, each opened from its field, and the receipt's
    // Save address

    let sheet = $state<"token" | "recipient" | "save" | undefined>();
    useOverlay(
        overlays,
        () => sheet !== undefined,
        () => (sheet = undefined),
    );

    const checkAddress = $derived(
        walletAddressCheck(
            {
                cryptoAccount: $currentUserStore.cryptoAccount,
                userId: $currentUserIdStore,
                principal: () => client.OcIdentityPrincipal,
            },
            (a) => client.isAccountOfMultiUserCanisterUserId(a),
        ),
    );
    const refusal = (address: string) =>
        userIdAddressRefusal(address, (a) => client.isAccountOfMultiUserCanisterUserId(a));
    const takesAddress = (address: string) => details !== undefined && checkAddress(address, details);

    const contacts = $derived(sendContacts(directChatUsers($serverDirectChatsStore, $allUsersStore)));
    const btcLedger = $derived(
        [...$enhancedCryptoLookup.values()].find((t) => t.symbol === BTC_SYMBOL)?.ledger,
    );
    const saved = $derived(
        token === undefined
            ? []
            : walletRecipients($namedAccountsStore, {
                  icp: LEDGER_CANISTER_ICP,
                  btc: btcLedger,
                  sol: $enhancedCryptoLookup.has(LEDGER_CANISTER_CKSOL) ? LEDGER_CANISTER_CKSOL : undefined,
              }).filter((r) => takesAddress(r.address)),
    );

    function pickToken(id: string) {
        sheet = undefined;
        if (id === chosen) return;
        chosen = id;
        pickedChain = undefined;
        amountText = "";
        max = false;
        // an address the new token can't reach is dropped
        const details = $enhancedCryptoLookup.get(id);
        if (to?.kind === "address" && (details === undefined || !checkAddress(to.address, details))) {
            to = undefined;
        }
    }

    function pickRecipient(next: SendTo) {
        sheet = undefined;
        to = next;
        max = false;
    }

    // ---- sending

    type Step = "form" | "sending" | "sent";
    let step = $state<Step>("form");
    let busy = $state(false);
    // the receipt's figures, as they were sent
    let receipt = $state<{
        amount: string;
        fee: string;
        to: string;
        route: SendRoute;
        network: string | undefined;
        memo: string;
        sentTo: SendTo;
    }>();

    const failure = (reason: ResourceKey | "pin"): string => {
        const key = reason === "pin" ? pinNumberErrorMessage(pinNumberFailureStore.value) : reason;
        return key === undefined ? $_("native.walletFlows.sendFailed") : interpolateNewUi($_, key);
    };

    async function send() {
        const cta = check.cta;
        if (busy || cta.kind !== "send" || details === undefined || to === undefined || route === undefined || face === undefined) {
            return;
        }
        const recipient = to;
        const amount = amountOf(cta.amount);
        const person = recipient.kind === "person";
        receipt = {
            amount,
            fee: check.fee === undefined ? "" : amountOf(check.fee),
            to: person ? recipient.name : (recipient.name ?? shortAddress(recipient.address)),
            route,
            network: networkName,
            memo: person ? memo.trim() : "",
            sentTo: recipient,
        };
        busy = true;
        step = "sending";
        // a withdrawal refused for its PIN fails like any other (the client's withdrawResult), but
        // the client records why: a new PIN failure says so
        const pinFailureBefore = pinNumberFailureStore.value;
        const chip = {
            text: person
                ? $_("native.walletFlows.pinSend", { values: { amount, name: recipient.name } })
                : $_("native.walletFlows.pinSendAddress", { values: { amount } }),
            amount,
            token: { symbol: face.symbol, mark: face.mark, grad: face.grad, logo: face.logo },
        };
        const outcome = await pinAction.during(chip, () =>
            sendFromWallet(
                client,
                details,
                details.balance,
                sendRequest({ token: details, to: recipient, pickedChain, amountText, max, memo }),
                minters,
            ),
            pinNumberRequiredStore.value !== false,
        );
        busy = false;
        switch (outcome.kind) {
            case "sent":
                step = "sent";
                void client.refreshAccountBalance(details.ledger, false);
                return;
            case "not_sent":
            case "nothing":
                step = "form";
                return;
            case "too_small":
                step = "form";
                context.toast(
                    interpolateNewUi(
                        $_,
                        i18nKey("minimumAmount", {
                            amount: formatTokens(outcome.minimum, details.decimals),
                            symbol: details.symbol,
                        }),
                    ),
                );
                return;
            case "too_large":
                step = "form";
                context.toast(
                    $_("native.walletFlows.atMost", { values: { amount: amountOf(outcome.maximum) } }),
                );
                return;
            case "failed":
                step = "form";
                context.toast(
                    failure(
                        pinNumberFailureStore.value !== undefined &&
                            pinNumberFailureStore.value !== pinFailureBefore
                            ? "pin"
                            : outcome.reason,
                    ),
                );
                return;
        }
    }

    // the receipt shows once the PIN's in: until then the form stays (under the PIN sheet, and
    // while the client gets ready to ask, as a send to a person loads the chat first), its button busy
    const showReceipt = $derived(step === "sent" || (step === "sending" && pinAction.pastPin));

    // what the receipt's send went to, as it was sent, and whether it can still be saved
    const sentAddress = $derived(
        receipt?.sentTo.kind === "address" ? receipt.sentTo.address : undefined,
    );
    const canSave = $derived(
        receipt !== undefined &&
            offersSave(
                receipt.sentTo,
                $namedAccountsLoadedStore ? $namedAccountsStore : undefined,
                (a) => client.isAccountOfMultiUserCanisterUserId(a),
            ),
    );

    function addressSaved() {
        sheet = undefined;
        context.toast($_("native.walletFlows.addressSaved"));
    }

    function done() {
        if (chosen !== undefined) navigate(tokenUrl(chosen));
    }

    function viewChat() {
        if (to?.kind !== "person") return;
        // the send is over: the Wallet tab opens under it, not on it, once the chat shows; and the
        // DM takes the send's place in the history ("auto": a replace), so a browser's Back from
        // it goes to where Send was opened (the wallet or the token's page), never to a new Send
        context.finished();
        navigate(routeForChatIdentifier("chats", { kind: "direct_chat", userId: to.userId }), "auto");
    }

    const receiptSub = $derived.by((): string => {
        if (receipt === undefined) return "";
        const line = receiptLine(receipt.route, step === "sent", receipt.to);
        return line === undefined ? "" : $_(line.key, { values: line.values });
    });

    const receiptRows = $derived.by((): SummaryRow[] => {
        if (receipt === undefined) return [];
        const rows: SummaryRow[] = [
            { label: $_("native.walletFlows.to"), value: receipt.to },
            ...networkRow(receipt.network),
            { label: $_("native.walletFlows.amount"), value: receipt.amount },
            { label: $_("native.walletFlows.networkFee"), value: receipt.fee },
        ];
        if (receipt.memo !== "") rows.push({ label: $_("native.walletFlows.message"), value: receipt.memo });
        return rows;
    });

    const title = $derived(
        face === undefined
            ? $_("native.walletFlows.send")
            : $_("native.wallet.sendSymbol", { values: { symbol: face.symbol } }),
    );
</script>

<div class="flow">
    <NativePageHeader {title} onBack={context.back}>
        <span class="step">
            {$_("native.walletFlows.stepOf", { values: { step: showReceipt ? 2 : 1, steps: 2 } })}
        </span>
    </NativePageHeader>

    {#if !showReceipt}
        <div class="scroll" {@attach aboveKeyboard()}>
            <section>
                <div class="label"><ListSectionLabel label={$_("native.walletFlows.token")} /></div>
                <FlowPicker
                    placeholder={$_("native.walletFlows.chooseToken")}
                    icon="wallet"
                    chosen={face !== undefined}
                    onClick={() => (sheet = "token")}>
                    {#if face !== undefined}
                        <TokenAvatar size={40} symbol={face.symbol} mark={face.mark} gradient={face.grad} logo={face.logo} />
                        <span class="names">
                            <span class="name">{face.symbol}</span>
                            <span class="meta">
                                {$_("native.walletFlows.balance", {
                                    values: { amount: token === undefined ? "" : formatTokens(token.balance, token.decimals) },
                                })}
                            </span>
                        </span>
                    {/if}
                </FlowPicker>
            </section>

            <section>
                <div class="label"><ListSectionLabel label={$_("native.walletFlows.to")} /></div>
                <FlowPicker
                    placeholder={$_("native.walletFlows.chooseRecipient")}
                    icon="user"
                    chosen={to !== undefined}
                    onClick={() => (sheet = "recipient")}>
                    {#if to !== undefined}
                        {#if to.kind === "person"}
                            <Avatar size={40} color={swatchFor(to.userId)} url={$allUsersStore.get(to.userId)?.blobUrl} />
                        {:else}
                            <span class="circle"><span class="wallet-icon"></span></span>
                        {/if}
                        <span class="names">
                            <span class="name">{toName}</span>
                            <span class="meta mono">{to.kind === "person" ? to.handle : to.address}</span>
                        </span>
                    {/if}
                </FlowPicker>
            </section>

            {#if route === "one_sec" && chains.length > 1}
                <section role="group" aria-label={$_("native.walletFlows.network")}>
                    <div class="label"><ListSectionLabel label={$_("native.walletFlows.network")} /></div>
                    <SegmentedTabs
                        labels={chains}
                        selectedIndex={chains.findIndex((c) => c === chain)}
                        dotOnLast={false}
                        onSelect={(i) => (pickedChain = chains[i])} />
                </section>
            {/if}

            <section>
                <div class="label"><ListSectionLabel label={$_("native.walletFlows.amount")} /></div>
                <AmountCard
                    value={amountText}
                    symbol={face?.symbol ?? ""}
                    label={$_("native.walletFlows.amount")}
                    {note}
                    onInput={typed}
                    onPick={quick}
                    disabled={token === undefined}
                    picksDisabled={token === undefined || to === undefined} />
            </section>

            {#if to?.kind === "person"}
                <section>
                    <div class="label"><ListSectionLabel label={$_("native.walletFlows.messageOptional")} /></div>
                    <textarea
                        class="message"
                        rows="2"
                        bind:value={memo}
                        placeholder={$_("native.walletFlows.messagePlaceholder")}
                        aria-label={$_("native.walletFlows.message")}></textarea>
                </section>
            {/if}

            <SummaryRows {rows} />
        </div>
        <div class="foot">
            <Button
                label={cta}
                icon="send"
                size="lg"
                fullWidth
                busy={busy}
                disabled={check.cta.kind !== "send"}
                onClick={send} />
        </div>
    {:else if receipt !== undefined}
        <div class="receipt">
            <FlowResult
                done={step === "sent"}
                title={step === "sent"
                    ? $_("native.walletFlows.sent", { values: { amount: receipt.amount } })
                    : $_("native.walletFlows.sending")}
                sub={receiptSub}
                busyLabel={$_("native.walletFlows.sending")} />
            <div class="receipt-rows"><SummaryRows rows={receiptRows} /></div>
        </div>
        <div class="foot receipt-foot" class:two={receipt.sentTo.kind === "person" || canSave} class:shown={step === "sent"} inert={step !== "sent"}>
            {#if receipt.sentTo.kind === "person"}
                <Button label={$_("native.walletFlows.viewInChat")} variant="secondary" size="lg" fullWidth onClick={viewChat} />
            {:else if canSave}
                <Button label={$_("native.walletFlows.saveAddress")} variant="secondary" size="lg" fullWidth onClick={() => (sheet = "save")} />
            {/if}
            <Button label={$_("native.walletFlows.done")} size="lg" fullWidth onClick={done} />
        </div>
    {/if}
</div>

<SupportedTokensSheet
    open={sheet === "token"}
    {figures}
    title={$_("native.walletFlows.chooseToken")}
    offered={(id) => ($enhancedCryptoLookup.get(id)?.balance ?? 0n) > 0n}
    selected={chosen}
    onClose={() => (sheet = undefined)}
    onPick={pickToken} />

<RecipientSheet
    open={sheet === "recipient"}
    symbol={token?.symbol ?? ""}
    {contacts}
    {saved}
    {takesAddress}
    {refusal}
    selected={to}
    onPick={pickRecipient}
    onRefused={(message) => context.toast(message)}
    onClose={() => (sheet = undefined)} />

{#if sentAddress !== undefined}
    <SaveAddressSheet
        open={sheet === "save"}
        address={sentAddress}
        onSaved={addressSaved}
        onClose={() => (sheet = undefined)} />
{/if}

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .flow {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    .step {
        padding-inline-end: 10px;
        font: var(--weight-semibold) text-size(12px) / 1 var(--font-mono);
        color: var(--ink-3);
    }

    .scroll {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-22);
        padding: var(--space-8) var(--space-16) var(--space-16);
    }

    section {
        flex: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
    }

    .label {
        padding-inline-start: var(--space-4);
    }

    .names {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 5px;
    }

    .name {
        font: var(--weight-bold) text-size(15.5px) / 1.1 var(--font-sans);
        @include truncate;
    }

    .meta {
        font: var(--weight-medium) text-size(12.5px) / 1 var(--font-sans);
        color: var(--ink-3);
        @include truncate;

        &.mono {
            font-family: var(--font-mono);
        }
    }

    .circle {
        flex: none;
        width: 40px;
        height: 40px;
        border-radius: 50%;
        background: var(--overlay-2);
        @include flex-center;
    }

    .wallet-icon {
        width: 18px;
        height: 18px;
        background: var(--ink-2);
        mask: var(--icon-wallet) center / contain no-repeat;
    }

    .message {
        display: block;
        width: 100%;
        min-height: 72px;
        box-sizing: border-box;
        padding: 14px var(--space-16);
        border: 0;
        outline: 0;
        resize: none;
        field-sizing: content;
        border-radius: 14px;
        background: var(--overlay-1);
        color: var(--ink);
        font: var(--weight-medium) text-size(16px) / 1.45 var(--font-sans);

        &::placeholder {
            color: var(--ink-4);
        }
    }

    .foot {
        flex: none;
        padding: var(--space-12) var(--space-16) calc(var(--safe-bottom) + var(--space-16));
    }

    .receipt {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 20px;
        padding: var(--space-8) var(--space-16);
    }

    .receipt-rows {
        align-self: stretch;
    }

    // Done (and View in chat or Save address) only once it's sent
    .receipt-foot {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-8);
        opacity: 0;
        transition: opacity 0.2s;

        &.two {
            grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        }

        &.shown {
            opacity: 1;
        }
    }

    @include reduced-motion {
        .receipt-foot {
            transition: none;
        }
    }
</style>
