<!-- A swap offer's details in a sheet, as the web's SwapDetailsDialog: how far it got, step by step
     (who took it, the escrow's transfers in and out, each linked to its transaction, #11216), and
     how it ended.
     TODO(design): the design has no swap details. -->
<script lang="ts">
    import ProgressTimeline from "@openchat/ui/src/lib/components/ProgressTimeline.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import type { SwapOfferDetails } from "@src/logic/conversation/swapProgress";

    type Props = {
        /** None keeps the sheet closed. */
        details: SwapOfferDetails | undefined;
        onClose: () => void;
    };

    let { details, onClose }: Props = $props();

    // the last details shown stay while the sheet slides away
    let lastShown: SwapOfferDetails | undefined;
    const shown = $derived.by(() => {
        if (details !== undefined) lastShown = details;
        return lastShown;
    });
</script>

<BottomSheet open={details !== undefined} {onClose} title={shown?.title ?? ""}>
    {#if shown !== undefined}
        <div class="body">
            <ProgressTimeline steps={shown.steps} showBar={false} density="compact" />
        </div>
    {/if}
</BottomSheet>

<style lang="scss">
    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: var(--space-4) var(--space-16) calc(var(--safe-bottom) + 16px);
    }
</style>
