<!-- A public poll's who-voted list: the question, then each answer with its share of the votes, how many it has and
     who cast them, drawn as the members list draws people. The host puts it in a dialog (web) or a sheet (native).
     By hand (2026-12-13): the design has none. -->
<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import MemberRow from '../../lib/components/MemberRow.svelte';

  type MemberColor = ComponentProps<typeof MemberRow>['color'];

  interface Props {
    question?: string;
    answers: {
      label: string;
      /** Its share of the votes, 0–100. */
      percent: number;
      /** How many votes it has, as it's shown ("Total votes: 3"). */
      count: string;
      voters: { userId: string; name: string; image?: string; color?: MemberColor }[];
    }[];
  }

  let { question = '', answers }: Props = $props();
</script>

<div class="list">
  {#if question !== ''}
    <p class="question">{question}</p>
  {/if}
  {#each answers as answer, i (i)}
    <section class="answer" aria-label={answer.label}>
      <div class="line">
        <span class="label">{answer.label}</span>
        <span class="pct">{answer.percent}%</span>
      </div>
      <div class="track"><span class="bar" style:width="{answer.percent}%"></span></div>
      <span class="count">{answer.count}</span>
      {#each answer.voters as voter (voter.userId)}
        <MemberRow title={voter.name} image={voter.image} color={voter.color} showMenu={false} />
      {/each}
    </section>
  {/each}
</div>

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
