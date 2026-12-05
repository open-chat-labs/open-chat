<!-- A public poll's who-voted list, as the old mobile tree's PollPublicVotes: the question, then
     each answer with its share of the votes, how many it has and who cast them, drawn as the
     members list draws people.
     TODO(design): the design has no who-voted list; built from DialogShell and MemberRow. -->
<script lang="ts">
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import MemberRow from "@openchat/ui/src/lib/components/MemberRow.svelte";
    import type { PollVotesList } from "@src/logic/conversation/pollVote";
    import { _ } from "svelte-i18n";

    interface Props {
        votes: PollVotesList;
        onClose: () => void;
    }

    let { votes, onClose }: Props = $props();
</script>

<DialogShell title={$_("poll.app.viewPollVotesTitle")} width={440} flush {onClose}>
    <div class="list">
        {#if votes.question !== ""}
            <p class="question">{votes.question}</p>
        {/if}
        {#each votes.answers as answer, i (i)}
            <section class="answer">
                <div class="line">
                    <span class="label">{answer.label}</span>
                    <span class="pct">{answer.percent}%</span>
                </div>
                <div class="track"><span class="bar" style:width="{answer.percent}%"></span></div>
                <span class="count">
                    {$_("poll.totalVotes", { values: { total: answer.votes.toString() } })}
                </span>
                {#each answer.voters as voter (voter.userId)}
                    <MemberRow
                        title={voter.name}
                        image={voter.image}
                        color={voter.color}
                        showMenu={false} />
                {/each}
            </section>
        {/each}
    </div>
</DialogShell>

<style lang="scss">
    .list {
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
        padding: var(--space-16) var(--space-10);
        overflow-y: auto;
    }

    .question {
        margin: 0;
        padding: 0 var(--space-6);
        font: var(--weight-semibold) var(--text-base) / 1.4 var(--font-sans);
        color: var(--ink);
    }

    .answer {
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
    }

    .line,
    .track,
    .count {
        margin: 0 var(--space-6);
    }

    .line {
        display: flex;
        justify-content: space-between;
        gap: var(--space-8);
        font: var(--weight-medium) var(--text-sm) / 1.4 var(--font-sans);
        color: var(--ink);
    }

    .pct,
    .count {
        font: var(--weight-regular) var(--text-xs) / 1.4 var(--font-sans);
        color: var(--ink-3);
    }

    .track {
        height: 4px;
        border-radius: 2px;
        background: var(--overlay-1);
    }

    .bar {
        display: block;
        height: 100%;
        border-radius: inherit;
        background: var(--accent);
    }
</style>
