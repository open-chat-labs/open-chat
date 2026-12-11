<!-- A proposal's summary, as the web's ProposalSummaryDialog shows it, so the reader can see what
     they're voting on without leaving the app. Its payload lives on the full page on the IC
     dashboard, which the card's Proposal details opens.
     TODO(design): the design has no sheet for it. -->
<script lang="ts">
    import type { ProposalContent } from "@client";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import Markdown from "@src/core/Markdown.svelte";

    type Props = {
        /** None keeps the sheet closed. */
        content: ProposalContent | undefined;
        onClose: () => void;
    };

    let { content, onClose }: Props = $props();

    // the last proposal shown stays while the sheet slides away
    let lastShown: ProposalContent | undefined;
    const shown = $derived.by(() => {
        if (content !== undefined) lastShown = content;
        return lastShown;
    });
</script>

<BottomSheet open={content !== undefined} {onClose} title={shown?.proposal.title ?? ""}>
    {#if shown !== undefined}
        <div class="body">
            <Markdown text={shown.proposal.summary} inline={false} />
        </div>
    {/if}
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overflow-wrap: anywhere;
        padding: var(--space-4) var(--space-16) calc(var(--safe-bottom) + 16px);
        font: var(--weight-regular) text-size(14.5px) / 1.5 var(--font-sans);
        color: var(--ink);
    }
</style>
