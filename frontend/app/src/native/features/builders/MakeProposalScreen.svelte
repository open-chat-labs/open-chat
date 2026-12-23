<!-- Making a proposal (#11199), pushed from a proposals chat's menu, as the old trees'
     MakeProposalModal: the type, title, link and summary (with its preview), on the form every
     tree shares (ProposalForm). Pinned at the bottom, what it costs by
     the wallet's balance, over the button. A wallet that can't cover it gets a way to Receive, and
     Refresh in the button's place. A proposal that fails says why and stays here, as it was. One
     that may have been made says so, and the button warns that it may pay twice before it sends it
     again (#11294). Next
     goes on to the fields a type has of its own (ProposalTypeFields). Verification is left to build
     (#11199). Never in an app store build.
     TODO(design): the design has no proposal screen; a builder's frame with the library's fields. -->
<script lang="ts">
    import { formatTokens, pinNumberRequiredStore, type OpenChat } from "@client";
    import Banner from "@openchat/ui/src/lib/components/Banner.svelte";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import SelectInput from "@openchat/ui/src/lib/components/SelectInput.svelte";
    import TextArea from "@openchat/ui/src/lib/components/TextArea.svelte";
    import TextInput from "@openchat/ui/src/lib/components/TextInput.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import ProposalTypeFields from "@src/core/proposal/ProposalTypeFields.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { tokenRef } from "@src/logic/builders/payment";
    import {
        MAX_SUMMARY_LENGTH,
        MAX_TITLE_LENGTH,
        MAX_URL_LENGTH,
        ProposalForm,
    } from "@src/logic/proposal/proposalForm.svelte";
    import { pinNumberErrorMessageStore } from "@src/stores/pinNumber";
    import { proposalTypeLabel, v3ProposalTypesFor } from "@src/utils/proposalTypes";
    import { getContext, onMount, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { aboveKeyboard } from "../../aboveKeyboard.svelte";
    import { receiveScreen, type NativeScreen } from "../../router/locations";
    import { useOverlay } from "../../shell/overlays.svelte";
    import { pinAction, type PinChip } from "../../shell/pinAction.svelte";
    import type { ScreenProps } from "../app/screens";

    let { screen, context }: ScreenProps<Extract<NativeScreen, { kind: "make_proposal" }>> =
        $props();

    const client = getContext<OpenChat>("client");
    const { chat, nervousSystem } = untrack(() => screen);
    const { decimals, symbol } = nervousSystem.token;

    const form = new ProposalForm(client, chat, nervousSystem);
    onMount(() => void form.refreshBalance());

    let preview = $state(false);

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

    // what the PIN sheet says the PIN confirms
    function pinChip(): PinChip {
        const { mark, gradient } = tokenRef(nervousSystem.token);
        const amount = `${form.approved} ${symbol}`;
        return {
            text: `${$_("proposal.makeProposal")}: ${amount}`,
            amount,
            token: { symbol, mark, grad: gradient },
        };
    }

    // Back, the header's or the system's, goes from a type's fields to the title and summary, from there
    // to how to top up when the wallet has run short since it was checked, and nowhere while the proposal is on its way: its outcome has to be seen
    const sending = $derived(form.submitting && pinAction.pastPin);
    useOverlay(
        untrack(() => context.overlays),
        () => form.canGoBack || sending,
        () => form.back(),
        () => sending,
    );

    function back() {
        if (sending) return;
        if (form.canGoBack) form.back();
        else context.back?.();
    }

    async function primary() {
        if (form.needsRefresh) return form.refreshBalance();
        if (!form.canSubmit) return form.next();
        const outcome = await pinAction.during(
            pinChip(),
            () => form.submit(),
            pinNumberRequiredStore.value !== false,
        );
        // the user can have gone elsewhere while it was on its way (a notification tapped)
        if (outcome.kind === "submitted" && context.onTop()) context.back?.();
        if (
            (outcome.kind === "failed" || outcome.kind === "unconfirmed") &&
            !context.onTop()
        ) {
            context.toast(interpolateNewUi($_, outcome.message));
        }
    }
</script>

<div class="builder" role="region" aria-label={$_("proposal.maker.header")}>
    <NativePageHeader title={$_("proposal.maker.header")} onBack={back} />

    <div class="scroll" {@attach aboveKeyboard()}>
        {#if form.step === "deposit"}
            <Button
                label={$_("native.builders.receive")}
                variant="secondary"
                size="lg"
                fullWidth
                onClick={() => void context.push(receiveScreen(form.ledger))} />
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
            {$_("native.walletFlows.balance", {
                values: { amount: `${formatTokens(form.balance, decimals)} ${symbol}` },
            })}
        </p>
        {#if form.balanceError !== undefined}
            <Banner tone="warning" text={interpolateNewUi($_, form.balanceError)} />
        {/if}
        {#if error !== undefined}
            <Banner tone="danger" text={interpolateNewUi($_, error)} />
        {/if}
        <Button
            label={interpolateNewUi($_, form.primaryLabel)}
            size="lg"
            fullWidth
            busy={form.busy || form.refreshingBalance}
            disabled={!form.primaryEnabled}
            onClick={() => void primary()} />
    </div>
</div>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .builder {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
        --field: var(--overlay-1);
    }

    .scroll {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
        padding: var(--space-10) var(--space-16) var(--space-16);
    }

    .summary {
        flex: none;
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
        font: var(--weight-regular) text-size(16px) / 1.5 var(--font-sans);
    }

    .foot {
        flex: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-10);
        padding: var(--space-12) var(--space-16) calc(var(--safe-bottom) + var(--space-16));
    }

    .note {
        margin: 0;
        font: var(--weight-regular) text-size(12.5px) / 1.45 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;

        &.short {
            color: var(--status-danger);
        }
    }
</style>
