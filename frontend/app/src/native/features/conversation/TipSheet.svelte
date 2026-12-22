<!-- Tipping a message, from its long-press menu (starting on the token last sent) or a tip chip
     under it (starting on that chip's token, to tip again in it), as the web's tip dialog: the
     token (its sheet: those held, as Send crypto's), the amount typed in the token or made up in
     $0.01 / $0.10 / $1 steps where the token has a price, and what it is in dollars and the fee
     (TipForm and tipNote, the web's). Sent with the PIN where the user has one (the shell's PIN
     sheet, its chip saying what it confirms); given up, the tip stays here to send. The sheet
     closes once the tip has gone; a failure says why in a toast and the sheet stays. Pays from the
     OpenChat wallet only (#10978). Never in an app store build, where nothing offers it.
     TODO(design): the design has no tip sheet; Send crypto's token row and amount card in a sheet,
     as the reminder sheet's, and its empty state (NoTokens) for someone who holds no tokens. -->
<script lang="ts">
    import {
        allUsersStore,
        conversionLedgers,
        cryptoLookup,
        exchangeRatesLookupStore,
        formatTokens,
        pinNumberRequiredStore,
        walletConfigStore,
        walletTokensSorted,
        type Message,
        type MessageContext,
        type OpenChat,
    } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import { TIP_INCREMENTS, TipForm, tipNote } from "@src/logic/tip/tipForm.svelte";
    import { payableLedgers, startUnlessDisabled } from "@src/logic/wallet/disabledTokens";
    import { walletCatalogue } from "@src/logic/wallet/walletCatalogue.svelte";
    import { panelSettings } from "@src/logic/wallet/walletTokens";
    import { pinNumberErrorMessageStore } from "@src/stores/pinNumber";
    import { walletCurrency } from "@src/stores/settings";
    import { toastStore } from "@src/stores/toast";
    import { disableTipsFeature } from "@src/utils/features";
    import { getContext, untrack } from "svelte";
    import { _, locale } from "svelte-i18n";
    import { softKeyboard } from "../../aboveKeyboard.svelte";
    import { pinAction } from "../../shell/pinAction.svelte";
    import { useOverlay, type Overlays } from "../../shell/overlays.svelte";
    import NoTokens from "../builders/NoTokens.svelte";
    import TokenField from "../builders/TokenField.svelte";
    import AmountCard from "../wallet/AmountCard.svelte";
    import { cleanAmount, decimalPoint, tokenFace, type QuickStep } from "../wallet/flows.adapter";
    import SupportedTokensSheet from "../wallet/SupportedTokensSheet.svelte";
    import { walletFigures } from "../wallet/wallet.adapter";

    /** A message to tip, where it is, who's paid (`tipRecipient`) and the token it starts on. */
    export type TipRequest = {
        where: MessageContext;
        message: Message;
        recipient: string;
        ledger: string;
    };

    type Props = {
        /** The tip asked for; none: the sheet is closed. */
        tip: TipRequest | undefined;
        overlays: Overlays;
        onClose: () => void;
    };

    let { tip, overlays, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");

    // the tip it was opened for, while it plays its way out; a new one starts afresh
    let last: TipRequest | undefined = untrack(() => tip);
    const shown = $derived.by(() => (tip === undefined ? last : (last = tip)));
    // read once, as the tip opens: a balance that changes later doesn't start the tip again
    const startFor = (ledger: string) =>
        untrack(() =>
            startUnlessDisabled(ledger, $cryptoLookup, payableLedgers($walletTokensSorted)),
        );
    const form = $derived(
        shown === undefined
            ? undefined
            : new TipForm(client, startFor(shown.ledger), {
                  onRefreshFailed: (failure) => toastStore.showFailureToast(failure),
              }),
    );

    let amountText = $state("");
    let picking = $state(false);
    $effect.pre(() => {
        void form;
        amountText = "";
        picking = false;
    });
    useOverlay(
        untrack(() => overlays),
        () => picking,
        () => (picking = false),
    );

    // amounts here are never veiled: they're being typed and checked
    const figures = $derived(
        walletFigures(
            walletCatalogue.tokens,
            panelSettings($walletConfigStore),
            conversionLedgers,
            $exchangeRatesLookupStore,
            { currency: $walletCurrency, veiled: false, locale: $locale ?? "en" },
        ),
    );
    const held = $derived(payableLedgers($walletTokensSorted));
    const face = $derived(tokenFace(figures, form?.ledger));
    const symbol = $derived(form?.tokenState.symbol ?? "");

    const note = $derived.by((): { text: string; warn: boolean } => {
        if (form === undefined) return { text: "", warn: false };
        if (form.zero) {
            return { text: $_("tokenTransfer.zeroBalance", { values: { token: symbol } }), warn: true };
        }
        return { text: tipNote(form, $_), warn: form.insufficient };
    });

    // the dollar steps, where the token has a price
    const steps = $derived.by((): QuickStep[] => {
        const f = form;
        if (f === undefined || f.zero || f.exchangeRate <= 0) return [];
        return TIP_INCREMENTS.map((increment) => ({
            label: `$${(increment / 100).toFixed(2)}`,
            disabled: !f.canAdd(increment),
            onClick: () => {
                f.add(increment);
                amountText = f.displayDraftAmount;
            },
        }));
    });

    function typed(e: Event & { currentTarget: HTMLInputElement }) {
        if (form === undefined) return;
        const decimals = form.tokenState.decimals;
        const clean = cleanAmount(e.currentTarget.value, decimals, decimalPoint(figures.locale));
        const text = form.typeAmount(clean) ?? clean;
        if (e.currentTarget.value !== text) e.currentTarget.value = text;
        amountText = text;
    }

    // another token starts the amount again; the one already chosen keeps it
    function pickToken(ledger: string) {
        picking = false;
        if (form === undefined || ledger === form.ledger) return;
        form.ledger = ledger;
        amountText = "";
    }

    async function send() {
        const f = form;
        const t = shown;
        if (f === undefined || t === undefined || !f.valid || f.sending) return;
        const recipient = $allUsersStore.get(t.recipient);
        const amount = `${f.displayDraftAmount} ${symbol}`;
        const chip = {
            text: $_("native.walletFlows.pinSend", {
                values: { amount, name: recipient?.displayName ?? recipient?.username ?? "" },
            }),
            amount,
            token: { symbol, mark: face?.mark ?? "", grad: face?.grad ?? "", logo: face?.logo },
        };
        const outcome = await pinAction.during(
            chip,
            () => f.tip(t.where, t.message, t.recipient),
            pinNumberRequiredStore.value !== false,
        );
        switch (outcome.kind) {
            case "tipped":
                if (tip === t) onClose();
                return;
            case "cancelled":
                // the PIN sheet given up: the tip stays here to send
                return;
            case "pin_failed":
                toastStore.showFailureToast(pinNumberErrorMessageStore);
                return;
            case "failed":
                toastStore.showFailureToast(outcome.message);
                return;
        }
    }
</script>

{#if !disableTipsFeature}
    <BottomSheet
        open={tip !== undefined}
        {onClose}
        title={$_("tip.title")}
        keyboard={softKeyboard.covering}>
        {#if form !== undefined && held.size === 0}
            <NoTokens onReceive={onClose} />
        {:else if form !== undefined}
            <div class="body">
                <TokenField
                    {face}
                    balance={formatTokens(form.tokenState.cryptoBalance, form.tokenState.decimals)}
                    onClick={() => (picking = true)} />
                <AmountCard
                    value={amountText}
                    {symbol}
                    label={$_("tokenTransfer.amount")}
                    {note}
                    onInput={typed}
                    {steps} />
            </div>
            <div class="foot">
                <Button
                    label={$_("tokenTransfer.send")}
                    size="lg"
                    fullWidth
                    busy={form.sending}
                    disabled={!form.valid || form.sending}
                    onClick={() => void send()} />
            </div>
        {/if}
    </BottomSheet>

    {#if form !== undefined}
        <SupportedTokensSheet
            open={tip !== undefined && picking}
            {figures}
            title={$_("native.walletFlows.chooseToken")}
            offered={(id) => held.has(id)}
            selected={form.ledger}
            onPick={pickToken}
            onClose={() => (picking = false)} />
    {/if}
{/if}

<style lang="scss">
    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        padding: var(--space-4) var(--space-16) var(--space-16);
    }

    .foot {
        flex: none;
        padding: var(--space-10) var(--space-16) var(--space-12);
        box-shadow: inset 0 1px 0 var(--line-1);
    }
</style>
