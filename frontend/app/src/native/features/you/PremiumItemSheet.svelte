<!-- Paying CHIT for a premium item (a profile cover before the first one, a custom emoji pack), as
     the web's PremiumItemDialog and the old UI's PremiumItemPayment (logic/premium): the price
     against the balance, and Pay. Once paid, the item is used from a button of its own where
     there's a `useLabel` (Edit profile's Choose image), so the OS still lets it open the picker
     after the payment's round trip; without one (an emoji picked), it's used as soon as it's paid.
     A payment on its way can't be walked away from. -->
<script lang="ts">
    import { chitStateStore, type OpenChat, type PremiumItem } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { PremiumItemPayment } from "@src/logic/premium/premiumItemPayment.svelte";
    import { getContext, untrack } from "svelte";
    import { _, locale } from "svelte-i18n";

    type Props = {
        /** What's being paid for; none, the sheet's closed. */
        item: PremiumItem | undefined;
        /** What using it is called, translated: a tap of its own once it's paid. Without it, it's
         *  used as soon as it's paid. */
        useLabel?: string;
        onUse: () => void;
        /** Why paying failed, translated. */
        onFailed: (reason: string) => void;
        onClose: () => void;
    };

    let { item, useLabel, onUse, onFailed, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");

    // the item it was opened for, while it plays its way out
    let last: PremiumItem | undefined = untrack(() => item);
    const shown = $derived.by(() => (item === undefined ? last : (last = item)));

    const payment = $derived(
        shown === undefined
            ? undefined
            : new PremiumItemPayment(client, shown, () => $chitStateStore.chitBalance),
    );
    let paid = $state(false);

    const amounts = $derived({
        price: payment?.price.toLocaleString($locale ?? "en") ?? "",
        balance: payment?.balance.toLocaleString($locale ?? "en") ?? "",
    });

    async function pay() {
        if (payment === undefined) return;
        const outcome = await payment.pay();
        if (outcome.kind !== "paid") onFailed(interpolateNewUi($_, outcome.reason));
        else if (useLabel === undefined) onUse();
        else paid = true;
    }

    function close() {
        if (!payment?.paying) onClose();
    }
</script>

<BottomSheet
    open={item !== undefined}
    onClose={close}
    title={payment === undefined ? "" : interpolateNewUi($_, payment.label)}>
    {#if payment !== undefined}
        <div class="body">
            <p class="text">
                {#if paid}
                    {$_("premiumItem.paid")}
                {:else if payment.insufficient}
                    {$_("premiumItem.insufficientChit", { values: amounts })}
                {:else}
                    {$_("premiumItem.priceMessage", { values: amounts })}
                {/if}
            </p>
            {#if paid && useLabel !== undefined}
                <Button label={useLabel} size="lg" fullWidth onClick={onUse} />
            {:else}
                <Button
                    label={$_("premiumItem.pay")}
                    icon="zap"
                    size="lg"
                    fullWidth
                    disabled={!payment.canPay}
                    onClick={() => void pay()} />
            {/if}
        </div>
    {/if}
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .body {
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
        padding: var(--space-4) var(--space-16) var(--space-16);
    }

    .text {
        margin: 0;
        padding: 0 4px;
        font: var(--weight-regular) text-size(14.5px) / 1.5 var(--font-sans);
        color: var(--ink-2);
        text-wrap: pretty;
    }
</style>
