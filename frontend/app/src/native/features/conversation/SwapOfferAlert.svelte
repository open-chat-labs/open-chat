<!-- The question before a swap offer is accepted or cancelled (logic/conversation/swapOffer), as a
     native confirmation. An accept the wallet can't cover is a notice saying what it needs, with
     nothing to confirm. -->
<script lang="ts">
    import NativeAlert from "@openchat/ui/src/native/NativeAlert.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import type { SwapQuestion } from "@src/logic/conversation/swapOffer.svelte";
    import { _ } from "svelte-i18n";

    type Props = {
        /** None keeps the alert closed. */
        question: SwapQuestion | undefined;
        onConfirm: () => void;
        onClose: () => void;
    };

    let { question, onConfirm, onClose }: Props = $props();

    // the last question stays while the alert fades away
    let lastShown: SwapQuestion | undefined;
    const shown = $derived.by(() => {
        if (question !== undefined) lastShown = question;
        return lastShown;
    });
</script>

{#if shown !== undefined}
    <NativeAlert
        open={question !== undefined}
        title={interpolateNewUi($_, shown.title)}
        message={interpolateNewUi($_, shown.message)}
        confirmLabel={shown.short ? undefined : interpolateNewUi($_, shown.confirm)}
        cancelLabel={shown.dismiss && interpolateNewUi($_, shown.dismiss)}
        confirmDisabled={!shown.canConfirm}
        {onConfirm}
        {onClose}
    />
{/if}
