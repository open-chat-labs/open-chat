<!-- Making a proposal (#11199), from a proposals chat's menu, as the old trees' MakeProposalModal: the
     type, title, link and summary (with its preview), on the form every tree shares (ProposalForm). What it costs shows all along, by the wallet's balance; a wallet
     that can't cover it shows where to deposit, with Refresh in place of the form. A proposal that
     fails says why and stays here, as it was. One that may have been made says so, and the button
     warns that it may pay twice before it sends it again (#11294). Next goes on to the fields a type
     has of its own (ProposalTypeFields). Verification is left to build (#11199).
     TODO(design): the design has no proposal dialog; DialogShell with the library's fields. -->
<script lang="ts">
    import {
        currentUserIdStore,
        currentUserStore,
        enhancedCryptoLookup,
        formatTokens,
        type OpenChat,
    } from "@client";
    import Banner from "@openchat/ui/src/lib/components/Banner.svelte";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import CopyButton from "@openchat/ui/src/lib/components/CopyButton.svelte";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import SelectInput from "@openchat/ui/src/lib/components/SelectInput.svelte";
    import TextArea from "@openchat/ui/src/lib/components/TextArea.svelte";
    import TextInput from "@openchat/ui/src/lib/components/TextInput.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import ProposalTypeFields from "@src/core/proposal/ProposalTypeFields.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import {
        MAX_SUMMARY_LENGTH,
        MAX_TITLE_LENGTH,
        MAX_URL_LENGTH,
        ProposalForm,
    } from "@src/logic/proposal/proposalForm.svelte";
    import { ReceiveAccount } from "@src/logic/wallet/receiveAccount.svelte";
    import { icNetwork } from "@src/logic/wallet/receiveAddress";
    import { pinNumberErrorMessageStore } from "@src/stores/pinNumber";
    import { toastStore } from "@src/stores/toast";
    import { proposalTypeLabel, v3ProposalTypesFor } from "@src/utils/proposalTypes";
    import { getContext, onDestroy, onMount, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import type { DialogProps, LocalDialog } from "../app/dialogs";

    let { dialog, onClose }: DialogProps<Extract<LocalDialog, { kind: "make_proposal" }>> =
        $props();

    const client = getContext<OpenChat>("client");
    const { chat, nervousSystem } = untrack(() => dialog);
    const { decimals, symbol } = nervousSystem.token;

    const form = new ProposalForm(client, chat, nervousSystem);
    onMount(() => void form.refreshBalance());

    let preview = $state(false);
    let closed = false;
    onDestroy(() => (closed = true));

    // where the token is deposited: its own account on the IC, as TipDialogScreen's
    const receive = new ReceiveAccount(
        client,
        () => $enhancedCryptoLookup.get(form.ledger) ?? nervousSystem.token,
        () => ({
            cryptoAccount: $currentUserStore.cryptoAccount,
            userId: $currentUserIdStore,
            principal: () => client.OcIdentityPrincipal,
        }),
    );
    receive.selectedNetwork = icNetwork(receive.networks);

    const types = v3ProposalTypesFor(symbol);
    const typeOptions = $derived([
        // the placeholder, until a type is picked
        ...(form.type === undefined
            ? [{ value: "", label: $_("proposal.maker.selectType") }]
            : []),
        ...types.map((value) => ({
            value,
            label: interpolateNewUi($_, proposalTypeLabel(value)),
        })),
    ]);
    const [summaryLabel, summaryPlaceholder] = $derived(form.summaryLabels);
    // a PIN refused says why itself
    const error = $derived(
        form.error === undefined ? undefined : ($pinNumberErrorMessageStore ?? form.error),
    );

    const count = (text: string, max: number) => `${text.length}/${max}`;

    // nothing closes it while the proposal is on its way: its outcome has to be seen
    function close() {
        if (!form.submitting) onClose();
    }

    async function primary() {
        if (form.needsRefresh) return form.refreshBalance();
        if (!form.canSubmit) return form.next();
        const outcome = await form.submit();
        if (outcome.kind === "submitted" && !closed) onClose();
        // Back can still take the dialog away
        if ((outcome.kind === "failed" || outcome.kind === "unconfirmed") && closed) {
            toastStore.showFailureToast(outcome.message);
        }
    }
</script>

<DialogShell
    title={$_("proposal.maker.header")}
    width={560}
    height="auto"
    onBack={form.canGoBack && !form.busy ? () => form.back() : undefined}
    onClose={form.submitting ? undefined : close}>
    <div class="form">
        <div class="fields">
            {#if form.step === "deposit"}
                {#if receive.address !== undefined}
                    <div class="address">
                        <span class="account">{receive.address}</span>
                        <CopyButton value={receive.address} variant="soft" />
                    </div>
                {:else}
                    <p class="note">
                        {receive.failed
                            ? $_("cryptoAccount.failedToGenerateAddress")
                            : $_("generating")}
                    </p>
                {/if}
                <p class="note">{$_("tokenTransfer.makeDeposit")}</p>
            {:else if form.step === "action"}
                <ProposalTypeFields {form} />
            {:else}
                <SelectInput
                    label={$_("proposal.maker.type")}
                    value={form.type ?? ""}
                    options={typeOptions}
                    onChange={(v) => (form.type = types.find((t) => t === v))} />
                <TextInput
                    label={$_("proposal.maker.title")}
                    aside={count(form.title, MAX_TITLE_LENGTH)}
                    placeholder={$_("proposal.maker.enterTitle")}
                    value={form.title}
                    error={form.title.length > MAX_TITLE_LENGTH
                        ? count(form.title, MAX_TITLE_LENGTH)
                        : ""}
                    onInput={(v) => (form.title = v)} />
                <TextInput
                    label={$_("proposal.maker.url")}
                    placeholder={$_("proposal.maker.enterUrl")}
                    help={$_("proposal.maker.urlRules")}
                    value={form.url}
                    error={form.urlValid ? "" : count(form.url, MAX_URL_LENGTH)}
                    onInput={(v) => (form.url = v)} />
                <div class="summary">
                    <div class="summary-head">
                        <span class="label">{interpolateNewUi($_, summaryLabel)}</span>
                        <Button
                            label={$_(preview ? "edit" : "preview")}
                            variant="ghost"
                            icon={preview ? "edit" : "eye"}
                            onClick={() => (preview = !preview)} />
                    </div>
                    {#if preview}
                        <div class="preview">
                            <Markdown inline={false} text={form.summaryPreview} />
                        </div>
                    {:else}
                        <TextArea
                            value={form.summary}
                            placeholder={interpolateNewUi($_, summaryPlaceholder)}
                            help={$_("proposal.maker.summaryRules")}
                            maxLength={MAX_SUMMARY_LENGTH}
                            minHeight={160}
                            onInput={(e) => (form.summary = e.currentTarget.value)} />
                    {/if}
                </div>
            {/if}
        </div>
        <div class="foot">
            {#if form.paymentMessage !== undefined}
                <p class="note" class:short={form.insufficientFundsForPayment}>
                    {interpolateNewUi($_, form.paymentMessage)}
                </p>
            {/if}
            <p class="note" class:short={form.insufficientFunds}>
                {interpolateNewUi($_, form.costMessage)}
                {$_("cryptoAccount.shortBalanceLabel")}
                {formatTokens(form.balance, decimals)}
                {symbol}
            </p>
            {#if form.balanceError !== undefined}
                <Banner tone="warning" text={interpolateNewUi($_, form.balanceError)} />
            {/if}
            {#if error !== undefined}
                <Banner tone="danger" text={interpolateNewUi($_, error)} />
            {/if}
            <div class="actions">
                <Button
                    label={$_("cancel")}
                    variant="secondary"
                    disabled={form.submitting}
                    onClick={close} />
                <Button
                    label={interpolateNewUi($_, form.primaryLabel)}
                    busy={form.busy || form.refreshingBalance}
                    disabled={!form.primaryEnabled}
                    onClick={() => void primary()} />
            </div>
        </div>
    </div>
</DialogShell>

<style lang="scss">
    .form {
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
        min-width: 0;
        min-height: 0;
    }

    .fields {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
    }

    .summary,
    .foot {
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
    }

    .summary-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
    }

    .label {
        font: var(--weight-semibold) var(--text-md) / 1.2 var(--font-sans);
        color: var(--ink-2);
    }

    .preview {
        min-height: 160px;
        padding: var(--space-14) var(--space-16);
        box-sizing: border-box;
        overflow-wrap: anywhere;
        border-radius: var(--radius-lg);
        background: var(--overlay-1);
        font: var(--weight-regular) var(--text-md) / 1.65 var(--font-sans);
    }

    .address {
        display: flex;
        align-items: center;
        gap: var(--space-8);
        padding: var(--space-12);
        border-radius: var(--radius-md);
        background: var(--overlay-1);
    }

    .account {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
        font: var(--weight-regular) var(--text-sm) / 1.4 var(--font-mono);
        color: var(--ink-2);
    }

    .foot {
        flex: none;
        gap: var(--space-12);
    }

    .note {
        margin: 0;
        font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
        color: var(--ink-3);

        &.short {
            color: var(--status-danger);
        }
    }

    .actions {
        display: flex;
        justify-content: flex-end;
        gap: var(--space-8);
    }
</style>
