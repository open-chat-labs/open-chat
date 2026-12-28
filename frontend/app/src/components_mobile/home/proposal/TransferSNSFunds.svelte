<script lang="ts">
    import { Column, Input, Radio } from "component-lib";
    import type { TransferSnsFundsForm } from "@src/logic/proposal/transferSnsFunds.svelte";
    import { _ } from "svelte-i18n";
    import { i18nKey, interpolate } from "../../../i18n/i18n";
    import Legend from "../../Legend.svelte";
    import Translatable from "@shared_components/Translatable.svelte";

    interface Props {
        fields: TransferSnsFundsForm;
    }

    let { fields }: Props = $props();

    let symbol = $derived(fields.treasuries[0].symbol);
    let token = $derived(fields.token);
</script>

<Column gap={"xl"}>
    <Column>
        <Legend
            padding={["zero", "zero", "xs", "zero"]}
            label={i18nKey("proposal.maker.treasury")}
            required />
        <Column gap={"sm"}>
            <Radio
                id="chat_treasury"
                group="treasury"
                value={symbol}
                checked={fields.treasury === "SNS"}
                onChange={() => (fields.treasury = "SNS")}>
                <Translatable resourceKey={i18nKey(symbol)} />
            </Radio>
            <Radio
                id="icp_treasury"
                group="treasury"
                value="ICP"
                checked={fields.treasury === "ICP"}
                onChange={() => (fields.treasury = "ICP")}>
                <Translatable resourceKey={i18nKey("ICP")} />
            </Radio>
        </Column>
    </Column>
    <Column>
        <Legend label={i18nKey("proposal.maker.recipientOwner")} required />
        <Input
            error={fields.recipientOwner.length > 0 && !fields.recipientOwnerValid}
            maxlength={63}
            bind:value={fields.recipientOwner}
            placeholder={interpolate($_, i18nKey("proposal.maker.enterRecipientOwner"))} />
    </Column>
    <Column>
        <Legend
            label={i18nKey("proposal.maker.recipientSubaccount")}
            rules={i18nKey("proposal.maker.recipientSubaccountRules")} />
        <Input
            error={!fields.recipientSubaccountValid}
            maxlength={64}
            bind:value={fields.recipientSubaccount}
            placeholder={interpolate($_, i18nKey("proposal.maker.enterRecipientSubaccount"))} />
    </Column>
    <Column>
        <Legend
            label={i18nKey("proposal.maker.amount")}
            rules={i18nKey("proposal.maker.amountRules", { token })}
            required />
        <Input
            error={fields.amountText.length > 0 && !fields.amountValid}
            minlength={1}
            maxlength={20}
            bind:value={fields.amountText}
            placeholder={interpolate(
                $_,
                i18nKey("proposal.maker.enterAmount", {
                    token,
                }),
            )} />
    </Column>
</Column>
