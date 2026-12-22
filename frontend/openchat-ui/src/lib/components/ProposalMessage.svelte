<!-- Governance proposal. Outcome pill in the header (Open, Passing, Adopted, You voted to adopt/reject, Rejected, Expired) coloured by state.
     Native's two-threshold bar: ▾ softThreshold = passes when voting ends, ▼ hardThreshold = adopted immediately. Adopt/Reject only while you can vote.
     Without myVote it remembers the vote cast here; a host that passes myVote (null for none) owns it.
     By hand (web 5a): its type is `topic` (it was `kind`, which a message's kind in MessageGroup takes), and a decided
     proposal can also be adopted (not yet executed) or failed (adopted, but its execution failed).
     By hand (2026-12-03, #10803): the stamp is MessageStamp, with a revealed deleted message's bin (`revealed`, `deletedBy`,
     `deletedAt`). No tick: a proposal is never the viewer's own (it has no `side`).
     By hand (#10809): `collapsed` folds it to one line (its outcome and title), which `onExpand` opens again.
     By hand (2026-12-11): `onSummary` adds Read summary just above Proposal details, styled as it is but with a chevron,
     so the reader can read what they're voting on without leaving the app.
     By hand (#11204): voting follows the host's `canVote`, not the state, so a proposal decided before its deadline can
     still be voted on. A decided one you voted on says which way in a pill beside its outcome (`lib/proposalCard.ts`).
     By hand (#11212): the title opens the proposal's own link (`onTitle`) and the proposer their neuron (`onProposer`),
     and the byline ends with the proposal's number (`number`), which opens its details. Without a handler each is text.
     By hand (#11278): no Adopt and Reject for a host that passes `myVote` but no `onVote`: they wouldn't vote. -->
<script lang="ts">
  import { useT } from '../i18n';
  import MessageStamp from './MessageStamp.svelte';
  import Translate from './Translate.svelte';
  import ThresholdBar from './ThresholdBar.svelte';
  import { offersVote, takesVotes, voteShownIn, type ProposalVote as Vote } from '../proposalCard';

  interface Props {
    title: string;
    /** Proposal type, e.g. "Transfer SNS treasury funds". */
    topic: string;
    proposer: string;
    /** The proposal's number, shown as "#1234" after the proposer; pressed, it opens the details as Proposal details does. */
    number?: string;
    /** Critical proposals use 20% / 67% thresholds by default. */
    critical?: boolean;
    state?: 'open' | 'rejected' | 'expired' | 'adopted' | 'executed' | 'failed';
    /** Percent of voting power. */
    adopt: number;
    reject: number;
    softThreshold?: number;
    hardThreshold?: number;
    /** e.g. "Voting ends in 2d 4h"; closed proposals default to "Voting ended". Resource key (or literal text). */
    when?: string;
    /** The viewer's vote, null for none: the host's. Left out, the card remembers a vote cast here. */
    myVote?: Vote | null;
    /** Whether the viewer can vote now: the host's, which knows the deadline. Left out, an open proposal can be voted on. */
    canVote?: boolean;
    time: string;
    /** A deleted message revealed: a bin beside its time, with who deleted it and when. */
    revealed?: boolean;
    /** Who deleted it, the bin's popover's first line as the host words it ("Deleted by Alice"). */
    deletedBy?: string;
    /** When it was deleted ("Today at 14:32"), the popover's second line. */
    deletedAt?: string;
    lastInGroup?: boolean;
    /** Folded to one line, its outcome and title (a proposals chat's filters, or the reader collapsed it). */
    collapsed?: boolean;
    /** The folded card's accessible name and tooltip ("Expand"). Resource key (or literal text). */
    expandLabel?: string;
    onVote?: (side: Vote) => void;
    onDetails?: () => void;
    /** The title pressed: open the proposal's own link. None leaves the title as text. */
    onTitle?: () => void;
    /** The proposer pressed: open their neuron. None leaves the name as text. */
    onProposer?: () => void;
    /** Read summary pressed: the host shows the proposal's summary. None leaves the card without it. */
    onSummary?: () => void;
    /** The folded card pressed: open it. */
    onExpand?: () => void;
  }

  let {
    title,
    topic,
    proposer,
    number,
    critical = false,
    state: status = 'open',
    adopt,
    reject,
    softThreshold,
    hardThreshold,
    when,
    myVote,
    canVote,
    time,
    revealed = false,
    deletedBy = '',
    deletedAt = '',
    lastInGroup = true,
    collapsed = false,
    expandLabel,
    onVote,
    onDetails,
    onTitle,
    onProposer,
    onSummary,
    onExpand,
  }: Props = $props();
  const t = useT();

  let castHere = $state<Vote | null>(null);

  const open = $derived(status === 'open');
  const mine = $derived(myVote ?? castHere);
  const votable = $derived(offersVote(status, mine, canVote, takesVotes(myVote, onVote)));
  const voteIn = $derived(voteShownIn(status, mine));
  const voteTone = $derived(mine === 'adopt' ? 'good' : 'bad');
  const voteLabel = $derived(mine === 'adopt' ? 'ui.proposalMessage.votedAdopt' : 'ui.proposalMessage.votedReject');
  const soft = $derived(softThreshold ?? (critical ? 20 : 3));
  const hard = $derived(hardThreshold ?? (critical ? 67 : 50));
  const passing = $derived(adopt >= soft);
  const adopted = $derived(adopt >= hard);
  const softLabel = $derived(t('ui.proposalMessage.passesWhenEnds', { percent: soft }));
  const hardLabel = $derived(t('ui.proposalMessage.passesImmediately', { percent: hard }));

  const tone = $derived(
    voteIn === 'outcome'
      ? voteTone
      : status === 'rejected' || status === 'failed'
        ? 'bad'
        : status === 'expired'
          ? 'muted'
          : adopted || passing || status === 'adopted' || status === 'executed'
            ? 'good'
            : 'info',
  );
  const outcome = $derived(
    t(
      open
        ? voteIn === 'outcome'
          ? voteLabel
          : adopted ? 'ui.proposalMessage.adopted' : passing ? 'ui.proposalMessage.passing' : 'ui.proposalMessage.open'
        : status === 'rejected'
          ? 'ui.proposalMessage.rejected'
          : status === 'executed'
            ? 'ui.proposalMessage.executed'
            : status === 'adopted'
              ? 'ui.proposalMessage.adopted'
              : status === 'failed'
                ? 'ui.proposalMessage.failed'
                : 'ui.proposalMessage.expired',
    ),
  );
  const icon = $derived(
    voteIn === 'outcome' || status === 'executed' || status === 'adopted' ? 'check' : status === 'rejected' || status === 'failed' ? 'close' : status === 'expired' ? 'clock' : 'dot',
  );

  function cast(side: Vote) {
    if (!votable) return;
    if (myVote === undefined) castHere = side;
    onVote?.(side);
  }

  // Enter and Space press a role="button" span, as on a button
  const keys = (press: () => void) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      press();
    }
  };
</script>

{#if collapsed}
<div class="shell folded" class:last={lastInGroup} class:expired={status === 'expired'}>
  <div
    class="fold"
    onclick={() => onExpand?.()}
    onkeydown={keys(() => onExpand?.())}
    role="button"
    tabindex="0"
    aria-label={expandLabel ? `${t(expandLabel)}: ${title}` : undefined}
    title={expandLabel ? t(expandLabel) : undefined}
  >
    <span class="pill outcome {tone}"><span class="pill-icon" style:mask="var(--icon-{icon}) center/contain no-repeat"></span>{outcome}</span>
    <span class="fold-title">{title}</span>
    <span class="chevron"></span>
  </div>
  <div class="time">{time}</div>
</div>
{:else}
<div class="shell" class:last={lastInGroup} class:expired={status === 'expired'}>
  <div class="stack">
    <div class="head">
      <div class="pills">
        <span class="pill outcome {tone}"><span class="pill-icon" style:mask="var(--icon-{icon}) center/contain no-repeat"></span>{outcome}</span>
        {#if voteIn === 'pill'}<span class="pill {voteTone}"><span class="pill-icon" style:mask="var(--icon-check) center/contain no-repeat"></span>{t(voteLabel)}</span>{/if}
        {#if critical}<span class="pill critical"><span class="shield"></span>{t('ui.proposalMessage.critical')}</span>{/if}
      </div>
      {#snippet link(text: string, open: () => void)}<span class="link" onclick={open} onkeydown={keys(open)} role="link" tabindex="0">{text}</span>{/snippet}
      <span class="title">{#if onTitle}{@render link(title, onTitle)} <span class="external"></span>{:else}{title}{/if}</span>
      {#snippet proposerName()}<span class="proposer">{#if onProposer}{@render link(proposer, onProposer)}{:else}{proposer}{/if}</span>{/snippet}
      <span class="byline"><Translate key="ui.proposalMessage.byline" params={{ kind: topic }} proposer={proposerName} />{#if number}{' · '}{#if onDetails}{@render link(`#${number}`, onDetails)}{:else}#{number}{/if}{/if}</span>
    </div>
    <div class="tally">
      <ThresholdBar
        yes={adopt / 100}
        no={reject / 100}
        thresholds={[
          { at: soft / 100, label: softLabel },
          { at: hard / 100, label: hardLabel, strong: true },
        ]}
        label={t('ui.proposalMessage.tally', { adopt: adopt.toFixed(2), reject: reject.toFixed(2) })}
      />
      <div class="figures">
        <span class="figure yes">{adopt.toFixed(2)}%<span class="figure-label after">{t('ui.proposalMessage.adoptShort')}</span></span>
        <span class="figure no"><span class="figure-label before">{t('ui.proposalMessage.rejectShort')}</span>{reject.toFixed(2)}%</span>
      </div>
      <div class="legend"><span class="key"><span class="soft-mark"></span>{softLabel}</span><span class="key"><span class="hard-mark"></span>{hardLabel}</span></div>
      <span class="when" class:open><span class="clock"></span>{t(when ?? (open ? '' : 'ui.proposalMessage.votingEnded'))}</span>
    </div>
    {#if votable}
      <div class="votes">
        <span class="vote adopt" onclick={() => cast('adopt')} onkeydown={keys(() => cast('adopt'))} role="button" tabindex="0"><span class="vote-icon check"></span>{t('ui.proposalMessage.adopt')}</span>
        <span class="vote reject" onclick={() => cast('reject')} onkeydown={keys(() => cast('reject'))} role="button" tabindex="0"><span class="vote-icon cross"></span>{t('ui.proposalMessage.reject')}</span>
      </div>
    {/if}
    {#if onSummary}
      <span class="details" onclick={onSummary} onkeydown={keys(onSummary)} role="button" tabindex="0">{t('ui.proposalMessage.summary')}<span class="chevron"></span></span>
    {/if}
    <span class="details" onclick={onDetails} onkeydown={keys(() => onDetails?.())} role="button" tabindex="0">{t('ui.proposalMessage.details')}<span class="external"></span></span>
  </div>
  <div class="time"><MessageStamp {time} {revealed} {deletedBy} {deletedAt} /></div>
</div>
{/if}

<style lang="scss">
  @use '../styles/mixins' as *;

  .shell {
    width: 340px;
    @include message-shell(var(--bubble-recv-bg));

    &.expired {
      opacity: 0.75;
    }
  }

  .fold {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px 10px 10px;
    border-radius: 2px 18px 6px 6px;
    background: var(--overlay-1);
    cursor: pointer;

    &:hover {
      background: var(--overlay-2);
    }

    &:focus-visible {
      outline: none;
      @include focus-ring;
    }

    .pill {
      flex: none;
    }
  }

  .fold-title {
    flex: 1;
    min-width: 0;
    font: 600 var(--text-base) / 1.3 var(--font-sans);
    color: var(--ink);
    @include truncate;
  }

  .chevron {
    @include icon(chevron-down, 16px);
    color: var(--ink-3);
  }

  .stack {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .head,
  .tally {
    display: flex;
    flex-direction: column;
    padding: 14px;
    background: var(--overlay-1);
  }

  .head {
    gap: 8px;
    border-radius: 2px 18px 6px 6px;
  }

  .tally {
    gap: 10px;
    border-radius: 6px;
  }

  .pills {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .pill {
    display: flex;
    align-items: center;
    gap: 5px;
    height: 24px;
    padding: 0 9px;
    border-radius: 12px;
    font: 700 var(--text-sm) / 1 var(--font-sans);
  }

  .pill-icon {
    width: 12px;
    height: 12px;
    background: currentColor;
  }

  .good {
    background: color-mix(in oklch, var(--status-online) 14%, transparent);
    color: var(--status-online);
  }

  .bad {
    background: var(--status-danger-soft);
    color: var(--status-danger);
  }

  .info {
    background: color-mix(in oklch, var(--status-verified) 15%, transparent);
    color: var(--status-verified);
  }

  .muted {
    background: var(--overlay-2);
    color: var(--ink-3);
  }

  .critical {
    background: var(--status-danger-soft);
    font-weight: 600;
    color: var(--status-danger);
  }

  .shield {
    @include icon(shield, 11px, $flex: null);
  }

  .title {
    font: 700 var(--text-lg) / 1.3 var(--font-sans);
    color: var(--ink);
    text-wrap: pretty;
  }

  .title .external {
    display: inline-block;
    color: var(--ink-3);
  }

  .link {
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }

    &:focus-visible {
      outline: none;
      border-radius: 2px;
      @include focus-ring;
    }
  }

  .byline {
    font: 400 text-size(12px) / 1.4 var(--font-sans);
    color: var(--ink-3);
  }

  .proposer {
    color: var(--accent-bright);
    font-weight: 600;
  }

  .figures {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
  }

  .figure {
    font: 700 text-size(14px) / 1 var(--font-mono);
  }

  .yes {
    color: var(--status-online);
  }

  .no {
    color: var(--status-danger);
  }

  .figure-label {
    font: 500 var(--text-sm) / 1 var(--font-sans);
    color: var(--ink-3);
  }

  .after {
    margin-left: 5px;
  }

  .before {
    margin-right: 5px;
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    font: 500 var(--text-sm) / 1.3 var(--font-sans);
    color: var(--ink-3);
  }

  .key {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .soft-mark {
    width: 7px;
    height: 7px;
    margin: -3px 1px 0;
    box-sizing: border-box;
    border-right: 2px solid var(--ink-2);
    border-bottom: 2px solid var(--ink-2);
    transform: rotate(45deg);
  }

  .hard-mark {
    width: 0;
    height: 0;
    border-left: 4.5px solid transparent;
    border-right: 4.5px solid transparent;
    border-top: 6px solid var(--ink);
  }

  .when {
    display: flex;
    align-items: center;
    gap: 6px;
    font: 500 text-size(12px) / 1.3 var(--font-sans);
    font-variant-numeric: tabular-nums;
    color: var(--ink-4);

    &.open {
      color: var(--ink-2);
    }
  }

  .clock {
    @include icon(clock, 12px, $flex: null);
  }

  .votes {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px;
  }

  .vote {
    @include flex-center;
    gap: 8px;
    height: 44px;
    border-radius: 6px;
    font: 700 var(--text-base) / 1 var(--font-sans);
    cursor: pointer;

    &.adopt {
      background: color-mix(in oklch, var(--status-online) 16%, transparent);
      color: var(--status-online);

      &:hover {
        background: color-mix(in oklch, var(--status-online) 24%, transparent);
      }
    }

    &.reject {
      background: var(--status-danger-soft);
      color: var(--status-danger);

      &:hover {
        background: color-mix(in oklch, var(--status-danger) 20%, transparent);
      }
    }
  }

  .vote-icon {
    width: 15px;
    height: 15px;
    background: currentColor;
  }

  .check {
    mask: var(--icon-check) center/contain no-repeat;
  }

  .cross {
    mask: var(--icon-close) center/contain no-repeat;
  }

  .details {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 40px;
    padding: 0 14px;
    border-radius: 6px;
    background: var(--overlay-1);
    font: 600 var(--text-md) / 1 var(--font-sans);
    color: var(--ink-2);
    cursor: pointer;
  }

  .chevron {
    @include icon(chevron-right, 12px, $flex: null);
  }

  .external {
    @include icon(external, 12px, $flex: null);
  }

  .time {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    padding: 6px 10px 4px;
    font: 400 text-size(11px) / 1 var(--font-mono);
    color: var(--ink-4);
  }
</style>
