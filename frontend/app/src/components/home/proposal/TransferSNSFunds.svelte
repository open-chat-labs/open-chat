<script lang="ts">
    import type { TransferSnsFundsForm } from "@src/logic/proposal/transferSnsFunds.svelte";
    import { i18nKey } from "../../../i18n/i18n";
    import Legend from "../../Legend.svelte";
    import Radio from "../../Radio.svelte";
    import Input from "../../Input.svelte";

    interface Props {
        fields: TransferSnsFundsForm;
    }

    let { fields }: Props = $props();

    let symbol = $derived(fields.treasuries[0].symbol);
    let token = $derived(fields.token);
</script>

<div>
    <section>
        <Legend label={i18nKey("proposal.maker.treasury")} required />
        <Radio
            id="chat_treasury"
            group="treasury"
            value={symbol}
            label={i18nKey(symbol)}
            checked={fields.treasury === "SNS"}
            onChange={() => (fields.treasury = "SNS")} />
        <Radio
            id="icp_treasury"
            group="treasury"
            value="ICP"
            label={i18nKey("ICP")}
            checked={fields.treasury === "ICP"}
            onChange={() => (fields.treasury = "ICP")} />
    </section>
    <section>
        <Legend label={i18nKey("proposal.maker.recipientOwner")} required />
        <Input
            invalid={fields.recipientOwner.length > 0 && !fields.recipientOwnerValid}
            maxlength={63}
            bind:value={fields.recipientOwner}
            placeholder={i18nKey("proposal.maker.enterRecipientOwner")} />
    </section>
    <section>
        <Legend
            label={i18nKey("proposal.maker.recipientSubaccount")}
            rules={i18nKey("proposal.maker.recipientSubaccountRules")} />
        <Input
            invalid={!fields.recipientSubaccountValid}
            maxlength={64}
            bind:value={fields.recipientSubaccount}
            placeholder={i18nKey("proposal.maker.enterRecipientSubaccount")} />
    </section>
    <section>
        <Legend
            label={i18nKey("proposal.maker.amount")}
            rules={i18nKey("proposal.maker.amountRules", { token })}
            required />
        <Input
            invalid={fields.amountText.length > 0 && !fields.amountValid}
            minlength={1}
            maxlength={20}
            bind:value={fields.amountText}
            placeholder={i18nKey("proposal.maker.enterAmount", {
                token,
            })} />
    </section>
</div>
