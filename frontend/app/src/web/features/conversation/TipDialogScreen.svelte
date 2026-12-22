<!-- Tipping a message (5b), from its menu (starting on the token last sent) or a tip chip under it
     (starting on that chip's token, to tip again in it), as the old trees' TipBuilder: a token, then
     $0.01 / $0.10 / $1 steps (where the token has an exchange rate) or an amount typed in the token,
     what it is in dollars and the fee, the balance checked (TipForm, shared with both old dialogs).
     Sent with the PIN where the user has one: the client asks for it (the S3 PIN prompt, a small
     confirm over this dialog); given up, the tip stays here to send. The dialog closes once the tip
     has gone; a failure is toasted and the dialog stays. An empty account shows where to deposit
     (DepositScreen: the IC only, where the old desktop dialog also offered the other networks) and a
     Refresh in Send's place; with a balance, Top up shows the same, and Refresh checks it again. The token list replaces the form in place, with a back arrow. Pays from the OpenChat wallet only (#10978).
     Never in an app store build (`disableTipsFeature`), where the menu and the chips don't offer it.
     TODO(design): the design has no tip dialog; DialogShell with the library's amount card. -->
<script lang="ts">
    import { cryptoTokensSorted, formatTokens, type OpenChat } from "@client";
    import AmountCard from "@openchat/ui/src/lib/components/AmountCard.svelte";
    import Banner from "@openchat/ui/src/lib/components/Banner.svelte";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import TokenPicker from "@openchat/ui/src/lib/components/TokenPicker.svelte";
    import {
        TIP_INCREMENTS,
        TipForm,
        tipNote,
        type TipIncrement,
    } from "@src/logic/tip/tipForm.svelte";
    import { pinNumberErrorMessageStore } from "@src/stores/pinNumber";
    import { toastStore } from "@src/stores/toast";
    import { bounceMoneyMouth } from "@src/utils/moneyMouth";
    import { disableTipsFeature } from "@src/utils/features";
    import { getContext, onMount, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import type { DialogProps, LocalDialog } from "../app/dialogs";
    import { tokenRef } from "@src/logic/builders/payment";
    import DepositScreen from "../wallet/DepositScreen.svelte";
    import { tipTokenOptions } from "./tip.adapter";

    let { dialog, onClose }: DialogProps<Extract<LocalDialog, { kind: "tip_message" }>> =
        $props();

    const client = getContext<OpenChat>("client");

    const form = new TipForm(
        client,
        untrack(() => dialog.ledger),
        { onRefreshFailed: (failure) => toastStore.showFailureToast(failure) },
    );
    const tokenState = $derived(form.tokenState);

    // an app store build never tips (nothing offers it there)
    onMount(() => {
        if (disableTipsFeature) onClose();
    });

    // the token list in the form's place
    let picking = $state(false);
    // the amount as shown in the card: as typed, or the steps' total
    let amountText = $state("");
    let refreshing = $state(false);

    const pill = $derived(tokenRef(tokenState.token));
    const options = $derived(tipTokenOptions($cryptoTokensSorted, form.ledger));

    const balance = $derived(
        `${$_("cryptoAccount.shortBalanceLabel")} ${formatTokens(
            tokenState.cryptoBalance,
            tokenState.decimals,
        )} ${tokenState.symbol}`,
    );

    // under the amount: not enough, what it is in dollars and the fee, or how to pick one
    const note = $derived(tipNote(form, $_));

    function step(increment: TipIncrement): string {
        return `$${(increment / 100).toFixed(2)}`;
    }

    let steps = $state<HTMLElement>();

    function add(increment: TipIncrement, i: number) {
        const button = steps?.children[i];
        if (button) bounceMoneyMouth(button);
        form.add(increment);
        amountText = form.displayDraftAmount;
    }

    function type(e: Event & { currentTarget: HTMLInputElement }) {
        const typed = e.currentTarget.value;
        const replacement = form.typeAmount(typed);
        amountText = replacement ?? typed;
        if (replacement !== undefined) e.currentTarget.value = replacement;
    }

    // another token starts the amount again (TransferForm), and checks its balance; the one already
    // chosen keeps the amount, and so its text
    function pick(ledger: string) {
        if (ledger !== form.ledger) {
            form.ledger = ledger;
            amountText = "";
        }
        picking = false;
    }

    async function refresh() {
        refreshing = true;
        try {
            await form.refreshBalance();
        } finally {
            refreshing = false;
        }
    }

    async function send() {
        if (!form.valid || form.sending || form.depositing) return;
        const outcome = await form.tip(dialog.context, dialog.message, dialog.recipient);
        switch (outcome.kind) {
            case "tipped":
                onClose();
                return;
            case "cancelled":
                // the PIN prompt given up: the tip stays here to send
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
    <DialogShell
        title={$_("tip.title")}
        width={440}
        height="auto"
        onBack={picking ? () => (picking = false) : undefined}
        {onClose}>
        {#if picking}
            <div class="picker">
                <TokenPicker tokens={options} onSelect={pick} />
            </div>
        {:else}
            <div class="body">
                <AmountCard
                    label={$_("tokenTransfer.amount")}
                    meta={balance}
                    value={amountText}
                    {note}
                    tone={form.insufficient ? "danger" : "default"}
                    symbol={pill.symbol}
                    mark={pill.mark}
                    gradient={pill.gradient}
                    position="alone"
                    onChange={type}
                    onTokenClick={() => (picking = true)} />
                {#if form.zero}
                    <Banner
                        tone="warning"
                        text={$_("tokenTransfer.zeroBalance", {
                            values: { token: tokenState.symbol },
                        })} />
                {/if}
                {#if form.depositing}
                    {#key form.ledger}
                        <DepositScreen token={tokenState.token} />
                    {/key}
                {:else if form.exchangeRate > 0}
                    <div class="steps" bind:this={steps}>
                        {#each TIP_INCREMENTS as increment, i (increment)}
                            <Button
                                label={step(increment)}
                                variant="secondary"
                                fullWidth
                                disabled={!form.canAdd(increment)}
                                onClick={() => add(increment, i)} />
                        {/each}
                    </div>
                {/if}
                <div class="actions">
                    {#if !form.zero}
                        <span class="balance-actions">
                            {#if !form.depositing}
                                <Button
                                    label=""
                                    icon="refresh"
                                    ariaLabel={$_("refresh")}
                                    variant="ghost"
                                    busy={refreshing}
                                    disabled={refreshing}
                                    onClick={refresh} />
                            {/if}
                            <Button
                                label={$_("cryptoAccount.topUp")}
                                variant="ghost"
                                onClick={() => form.toggleTopUp()} />
                        </span>
                    {/if}
                    <Button label={$_("cancel")} variant="secondary" onClick={onClose} />
                    {#if form.depositing}
                        <Button
                            label={$_("refresh")}
                            busy={refreshing}
                            disabled={refreshing}
                            onClick={refresh} />
                    {:else}
                        <Button
                            label={$_("tokenTransfer.send")}
                            busy={form.sending}
                            disabled={!form.valid || form.sending}
                            onClick={send} />
                    {/if}
                </div>
            </div>
        {/if}
    </DialogShell>
{/if}

<style lang="scss">
    /* DialogShell's body is a grid: its item may not grow past it to fit its content */
    .body,
    .picker {
        min-width: 0;
    }

    .body {
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
    }

    .picker {
        display: flex;
        flex-direction: column;
        max-height: min(480px, 70vh);
    }

    .steps {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: var(--space-8);
    }

    .balance-actions {
        display: flex;
        margin-right: auto;
    }

    .actions {
        display: flex;
        justify-content: flex-end;
        gap: var(--space-8);
    }
</style>
