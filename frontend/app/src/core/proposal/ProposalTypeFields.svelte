<!-- The fields a proposal's type has of its own (#11199), after its title and summary: a transfer of SNS
     funds, a token to add or update, an external achievement, a verification, a bot. The values and what makes them valid are the
     form every tree shares (ProposalForm). Both new trees' forms hold it (the web's
     MakeProposalDialogScreen, native's MakeProposalScreen), which space the fields out.
     TODO(design): the design has no proposal form; the library's fields, one under the other. -->
<script lang="ts">
    import { i18nKey, type ResourceKey } from "@client";
    import SelectInput from "@openchat/ui/src/lib/components/SelectInput.svelte";
    import TextInput from "@openchat/ui/src/lib/components/TextInput.svelte";
    import { durationMs } from "@openchat/ui/src/lib/durations";
    import { durationText, useT } from "@openchat/ui/src/lib/i18n";
    import { isPrincipalValid } from "@shared";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import {
        MAX_ACHIEVEMENT_NAME_LENGTH,
        MAX_ACHIEVEMENT_URL_LENGTH,
        MAX_CHIT_REWARD,
        MAX_TOKEN_INFO_URL_LENGTH,
        MAX_TRANSACTION_URL_FORMAT_LENGTH,
        MIN_AWARDS,
        MIN_CHIT_REWARD,
        type ProposalForm,
    } from "@src/logic/proposal/proposalForm.svelte";
    import { _ } from "svelte-i18n";
    import BotFields from "./BotFields.svelte";
    import VerificationFields from "./VerificationFields.svelte";

    interface Props {
        form: ProposalForm;
    }

    let { form }: Props = $props();

    const t = useT();
    const transfer = $derived(form.transfer);

    const EXPIRIES = ["1 week", "1 month", "3 months", "1 year"];
    const expiry = $derived(
        EXPIRIES.find((id) => BigInt(durationMs(id)) === form.achievementExpiry) ?? "",
    );

    const text = (key: ResourceKey) => interpolateNewUi($_, key);
    const count = (value: string, max: number) => `${value.length}/${max}`;
    const tooLong = (value: string, max: number) => (value.length > max ? count(value, max) : "");
    const optional = (key: string, isOptional = true) =>
        isOptional ? `${$_(key)} (${$_("reminders.optional")})` : $_(key);

    // why what's typed can't be used; nothing is said of a field still empty
    const principalError = (value: string) =>
        value.length > 0 && !isPrincipalValid(value) ? $_("proposal.maker.invalidPrincipal") : "";
</script>

{#if form.verification !== undefined}
    <VerificationFields fields={form.verification} disabled={form.busy} />
{:else if form.type === "publish_bot" || form.type === "remove_bot"}
    <BotFields {form} />
{:else if form.type === "transfer_sns_funds"}
    <SelectInput
        label={$_("proposal.maker.treasury")}
        value={transfer.treasury}
        options={transfer.treasuries.map(({ value, symbol }) => ({ value, label: symbol }))}
        disabled={form.busy}
        onChange={(v) => (transfer.treasury = v === "ICP" ? "ICP" : "SNS")} />
    <TextInput
        label={$_("proposal.maker.recipientOwner")}
        placeholder={$_("proposal.maker.enterRecipientOwner")}
        mono
        paste
        value={transfer.recipientOwner}
        error={transfer.recipientOwnerError === undefined
            ? ""
            : text(transfer.recipientOwnerError)}
        disabled={form.busy}
        onInput={(v) => (transfer.recipientOwner = v)} />
    <TextInput
        label={optional("proposal.maker.recipientSubaccount")}
        placeholder={$_("proposal.maker.enterRecipientSubaccount")}
        mono
        paste
        value={transfer.recipientSubaccount}
        help={$_("proposal.maker.recipientSubaccountRules")}
        error={transfer.recipientSubaccountValid
            ? ""
            : $_("proposal.maker.recipientSubaccountRules")}
        disabled={form.busy}
        onInput={(v) => (transfer.recipientSubaccount = v)} />
    <TextInput
        label={$_("proposal.maker.amount")}
        placeholder={text(i18nKey("proposal.maker.enterAmount", { token: transfer.token }))}
        inputmode="decimal"
        unit={transfer.token}
        value={transfer.amountText}
        note={transfer.amountSent}
        error={transfer.amountText.length > 0 && !transfer.amountValid
            ? text(transfer.amountRule)
            : ""}
        disabled={form.busy}
        onInput={(v) => (transfer.amountText = v)} />
{:else if form.type === "add_token" || form.type === "update_token"}
    <TextInput
        label={$_("proposal.maker.ledgerCanisterId")}
        placeholder="2ouva-viaaa-aaaaq-aaamq-cai"
        mono
        paste
        value={form.tokenLedgerCanisterId}
        error={principalError(form.tokenLedgerCanisterId)}
        disabled={form.busy}
        onInput={(v) => (form.tokenLedgerCanisterId = v)} />
    <TextInput
        label={optional("proposal.maker.tokenInfoUrl", form.type === "update_token")}
        placeholder="https://token.com/info"
        value={form.tokenInfoUrl}
        error={tooLong(form.tokenInfoUrl, MAX_TOKEN_INFO_URL_LENGTH)}
        disabled={form.busy}
        onInput={(v) => (form.tokenInfoUrl = v)} />
    <TextInput
        label={optional("proposal.maker.transactionUrlFormat", form.type === "update_token")}
        placeholder={"https://token.com/transactions/{transaction_index}"}
        value={form.tokenTransactionUrlFormat}
        error={tooLong(form.tokenTransactionUrlFormat, MAX_TRANSACTION_URL_FORMAT_LENGTH)}
        disabled={form.busy}
        onInput={(v) => (form.tokenTransactionUrlFormat = v)} />
{:else if form.type === "register_external_achievement"}
    <TextInput
        label={$_("proposal.maker.achievementName")}
        aside={count(form.achievementName, MAX_ACHIEVEMENT_NAME_LENGTH)}
        placeholder={$_("proposal.maker.enterAchievementName")}
        value={form.achievementName}
        error={tooLong(form.achievementName, MAX_ACHIEVEMENT_NAME_LENGTH)}
        disabled={form.busy}
        onInput={(v) => (form.achievementName = v)} />
    <TextInput
        label={$_("proposal.maker.achievementUrl")}
        placeholder="https://myapp.xyz/register"
        value={form.achievementUrl}
        error={tooLong(form.achievementUrl, MAX_ACHIEVEMENT_URL_LENGTH)}
        disabled={form.busy}
        onInput={(v) => (form.achievementUrl = v)} />
    <TextInput
        label={optional("proposal.maker.achievementLogo")}
        placeholder="data:image/svg+xml;base64,PHN2ZyB3aW..."
        value={form.achievementLogo}
        error={form.logoValid ? "" : $_("proposal.maker.invalidUrl")}
        disabled={form.busy}
        onInput={(v) => (form.achievementLogo = v)} />
    <TextInput
        label={$_("proposal.maker.awardingAchievementCanisterId")}
        placeholder="2ouva-viaaa-aaaaq-aaamq-cai"
        help={$_("proposal.maker.awardingAchievementCanisterIdRules")}
        mono
        paste
        value={form.awardingAchievementCanisterId}
        error={principalError(form.awardingAchievementCanisterId)}
        disabled={form.busy}
        onInput={(v) => (form.awardingAchievementCanisterId = v)} />
    <TextInput
        label={$_("proposal.maker.chitReward")}
        placeholder={$_("proposal.maker.enterChitReward")}
        help={text(i18nKey("proposal.maker.chitRewardRules", { value: MIN_CHIT_REWARD }))}
        inputmode="numeric"
        value={form.chitRewardText}
        error={form.chitRewardText.length > 0 && !form.chitRewardValid
            ? `${MIN_CHIT_REWARD} - ${MAX_CHIT_REWARD}`
            : ""}
        disabled={form.busy}
        onInput={(v) => (form.chitRewardText = v)} />
    <TextInput
        label={$_("proposal.maker.maxAwards")}
        placeholder={$_("proposal.maker.enterMaxAwards")}
        help={text(i18nKey("proposal.maker.maxAwardsRules", { value: MIN_AWARDS }))}
        inputmode="numeric"
        value={form.maxAwardsText}
        error={form.maxAwardsText.length > 0 && !form.maxAwardsValid
            ? `${MIN_AWARDS} - ${form.maxAwardsLimit}`
            : ""}
        disabled={form.busy}
        onInput={(v) => (form.maxAwardsText = v)} />
    <SelectInput
        label={$_("proposal.maker.achievementExpiry")}
        value={expiry}
        options={EXPIRIES.map((id) => ({ value: id, label: durationText(t, id) }))}
        disabled={form.busy}
        onChange={(id) => (form.achievementExpiry = BigInt(durationMs(id)))} />
{/if}
