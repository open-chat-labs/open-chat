<!-- Why a vote on a proposal didn't go through, as the web's ProposalVoteDialog says it (#10837):
     no neuron the reader can vote with (their OpenChat principal, to add as a hotkey, with a copy
     button), or each of their neurons that couldn't vote, with why (linked to it on the IC
     dashboard). Then where to read more.
     TODO(design): the design has no sheet for either; a bottom sheet with the web dialog's
     words. -->
<script lang="ts">
    import CopyButton from "@openchat/ui/src/lib/components/CopyButton.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import type { ProposalVoteProblem } from "@src/logic/conversation/proposalVote";
    import { _ } from "svelte-i18n";

    type Props = {
        /** None keeps the sheet closed. */
        problem: ProposalVoteProblem | undefined;
        onClose: () => void;
    };

    let { problem, onClose }: Props = $props();

    // the last problem shown stays while the sheet slides away
    let lastShown: ProposalVoteProblem | undefined;
    const shown = $derived.by(() => {
        if (problem !== undefined) lastShown = problem;
        return lastShown;
    });
</script>

<BottomSheet
    open={problem !== undefined}
    {onClose}
    title={shown === undefined
        ? ""
        : $_(
              shown.kind === "no_eligible_neurons"
                  ? "proposal.noEligibleNeurons"
                  : "proposal.neuronVotesFailed",
          )}>
    {#if shown !== undefined}
        <div class="body">
            {#if shown.kind === "no_eligible_neurons"}
                <Markdown text={$_("proposal.noEligibleNeuronsPrincipalIntro")} />
                <div class="hotkey">
                    <span class="label">{$_("proposal.noEligibleNeuronsPrincipalLabel")}</span>
                    <span class="value">
                        <code>{shown.hotkey}</code>
                        <CopyButton value={shown.hotkey} label={$_("copyToClipboard")} size="md" />
                    </span>
                </div>
            {:else}
                <p>{$_("proposal.neuronVotesFailedIntro")}</p>
                <ul class="failures">
                    {#each shown.failures as failure (failure.neuronId)}
                        <li>
                            <a href={failure.url} target="_blank" rel="noreferrer"
                                >{failure.label}</a>
                            <span class="reason">{interpolateNewUi($_, failure.reason)}</span>
                        </li>
                    {/each}
                </ul>
            {/if}
            <div class="secondary">
                <Markdown text={$_("proposal.noEligibleNeuronsMoreInfo")} />
            </div>
        </div>
    {/if}
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .body {
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        padding: var(--space-4) var(--space-16) calc(var(--safe-bottom) + 16px);
        font: var(--weight-regular) text-size(14.5px) / 1.45 var(--font-sans);
        color: var(--ink);

        p {
            margin: 0;
        }

        :global(.markdown-wrapper p) {
            margin: 0;
        }
    }

    .hotkey {
        display: flex;
        flex-direction: column;
        gap: var(--space-6);
    }

    .label {
        font: var(--weight-medium) text-size(13px) / 1.3 var(--font-sans);
        color: var(--ink-3);
    }

    .value {
        display: flex;
        align-items: center;
        gap: var(--space-8);

        code {
            min-width: 0;
            overflow-wrap: anywhere;
            font: var(--weight-regular) text-size(13px) / 1.4 var(--font-mono);
        }
    }

    .failures {
        margin: 0;
        padding-inline-start: var(--space-18);
        display: flex;
        flex-direction: column;
        gap: var(--space-8);

        a {
            color: var(--accent);
        }
    }

    .reason {
        display: block;
        font-size: text-size(13px);
        color: var(--ink-3);
    }

    .secondary {
        font-size: text-size(13px);
        color: var(--ink-3);
    }
</style>
