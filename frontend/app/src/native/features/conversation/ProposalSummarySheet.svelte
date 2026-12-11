<!-- A proposal's summary, and its payload where it says anything (proposalPayload), as the web's
     ProposalSummaryDialog shows them: so the reader can see what they're voting on without leaving
     the app. The card's Proposal details still opens its full page on the IC dashboard.
     TODO(design): the design has no sheet for it. -->
<script lang="ts">
    import type { ProposalContent } from "@client";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import { proposalPayload } from "@src/logic/conversation/proposalVote";
    import { _ } from "svelte-i18n";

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
    const payload = $derived(shown === undefined ? undefined : proposalPayload(shown));
</script>

<BottomSheet open={content !== undefined} {onClose} title={shown?.proposal.title ?? ""}>
    {#if shown !== undefined}
        <div class="body">
            <Markdown text={shown.proposal.summary} inline={false} />
            {#if payload !== undefined}
                <h4>{$_("proposal.details")}</h4>
                <div class="payload">
                    <Markdown text={payload} inline={false} />
                </div>
            {/if}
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

        h4 {
            margin: var(--space-18) 0 var(--space-8);
            padding-top: var(--space-14);
            border-top: 1px solid var(--line-1);
            font: var(--weight-semibold) text-size(14.5px) / 1.3 var(--font-sans);
        }
    }

    .payload {
        color: var(--ink-2);
    }
</style>
