<!-- A proposal's summary, and its payload where it says anything (proposalPayload), as the old trees'
     card showed them: so the reader can see what they're voting on without leaving the app. The
     card's Proposal details still opens its full page on the IC dashboard.
     TODO(design): the design has no dialog for it. -->
<script lang="ts">
    import type { ProposalContent } from "@client";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import { proposalPayload } from "@src/logic/conversation/proposalVote";
    import { _ } from "svelte-i18n";

    interface Props {
        content: ProposalContent;
        onClose: () => void;
    }

    let { content, onClose }: Props = $props();

    const payload = $derived(proposalPayload(content));
</script>

<DialogShell title={content.proposal.title} width={600} height="min(720px,100%)" {onClose}>
    <div class="body">
        <Markdown text={content.proposal.summary} inline={false} />
        {#if payload !== undefined}
            <h4>{$_("proposal.details")}</h4>
            <div class="payload">
                <Markdown text={payload} inline={false} />
            </div>
        {/if}
    </div>
</DialogShell>

<style lang="scss">
    .body {
        min-height: 0;
        overflow-y: auto;
        overflow-wrap: anywhere;
        font: var(--weight-regular) var(--text-base) / 1.5 var(--font-sans);
        color: var(--ink);

        h4 {
            margin: var(--space-18) 0 var(--space-8);
            padding-top: var(--space-14);
            border-top: 1px solid var(--line-1);
            font: var(--weight-semibold) var(--text-base) / 1.3 var(--font-sans);
        }
    }

    .payload {
        color: var(--ink-2);
    }
</style>
