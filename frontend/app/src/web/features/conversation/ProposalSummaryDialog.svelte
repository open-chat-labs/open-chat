<!-- A proposal's summary, so the reader can see what they're voting on without leaving the app.
     Its payload lives on the full page on the IC dashboard, which the card's Proposal details opens.
     TODO(design): the design has no dialog for it. -->
<script lang="ts">
    import type { ProposalContent } from "@client";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import Markdown from "@src/core/Markdown.svelte";

    interface Props {
        content: ProposalContent;
        onClose: () => void;
    }

    let { content, onClose }: Props = $props();
</script>

<DialogShell title={content.proposal.title} width={600} height="min(720px,100%)" {onClose}>
    <div class="body">
        <Markdown text={content.proposal.summary} inline={false} />
    </div>
</DialogShell>

<style lang="scss">
    .body {
        min-height: 0;
        overflow-y: auto;
        overflow-wrap: anywhere;
        font: var(--weight-regular) var(--text-base) / 1.5 var(--font-sans);
        color: var(--ink);
    }
</style>
