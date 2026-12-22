<!-- A proposal's summary, as the web's ProposalSummaryDialog shows it, so the reader can see what
     they're voting on without leaving the app, then how it passes, in words, as the old details
     sheet explained it. Its payload lives on the full page on the IC
     dashboard, which the card's Proposal details opens.
     TODO(design): the design has no sheet for it. -->
<script lang="ts">
    import { proposalPassing, type ProposalContent } from "@client";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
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
    const passing = $derived(shown && proposalPassing(shown.proposal));
</script>

<BottomSheet open={content !== undefined} {onClose} title={shown?.proposal.title ?? ""}>
    {#if shown !== undefined && passing !== undefined}
        <div class="body">
            <Markdown text={shown.proposal.summary} inline={false} />
            <section class="passing">
                <p class="lead">{interpolateNewUi($_, passing.title)}</p>
                <ol>
                    {#each passing.conditions as { condition, notes } (condition.key)}
                        <li>
                            {interpolateNewUi($_, condition)}
                            {#each notes as note (note.key)}
                                <p class="note">{interpolateNewUi($_, note)}</p>
                            {/each}
                        </li>
                    {/each}
                </ol>
            </section>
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

    .passing {
        margin-top: var(--space-16);
        padding-top: var(--space-16);
        border-top: 1px solid var(--line-1);
    }

    .lead {
        margin: 0;
        font-weight: var(--weight-semibold);
    }

    ol {
        margin: 0;
        padding-inline-start: 22px;
    }

    li {
        margin-top: var(--space-12);
    }

    .note {
        margin: var(--space-4) 0 0;
        color: var(--ink-3);
    }
</style>
