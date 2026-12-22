<!-- Poll: header tile (question + rule chips), option rows with slim bars (voter avatars on public polls), footer tile.
     Results stay hidden until you vote (the host can say otherwise with showResults). Radios for single choice, checkboxes for multiple.
     Controlled via `myVotes` + onVote(indexes), or uncontrolled; readonly locks it. By hand (2026-12-03, #10803): the stamp
     is MessageStamp, with your own's `status` tick and a revealed deleted message's bin (`revealed`, `deletedBy`, `deletedAt`). -->
<script lang="ts">
  import { useT } from '../i18n';
  import MessageStamp, { type MessageStatus } from './MessageStamp.svelte';
  import ReplyQuote from './ReplyQuote.svelte';
  import AvatarStack from './AvatarStack.svelte';
  import type { QuoteThumb } from '../types';

  const RULES = {
    pub: { label: 'ui.pollMessage.publicVotes', icon: 'eye' },
    anon: { label: 'ui.pollMessage.anonymous', icon: 'eye-off' },
    multi: { label: 'ui.pollMessage.pickAny', icon: 'check-double' },
    single: { label: 'ui.pollMessage.pickOne', icon: 'check' },
    change: { label: 'ui.pollMessage.canChangeVote', icon: 'rotate-back' },
  };

  interface Props {
    question: string;
    /** voters: CSS backgrounds for AvatarStack (public polls). */
    options: { label: string; votes?: number; voters?: string[] }[];
    multiple?: boolean;
    publicVotes?: boolean;
    canChange?: boolean;
    closed?: boolean;
    endsIn?: string;
    myVotes?: number[] | null;
    /** No voting at all (a DM, a read-only chat); closed and a cast vote that can't change lock it too. */
    readonly?: boolean;
    /** Whether the counts and bars show; defaults to once you've voted or it's closed. */
    showResults?: boolean;
    side?: 'received' | 'sent';
    time: string;
    /** Your own's tick (MessageStamp); sent messages default to delivered. */
    status?: MessageStatus | null;
    /** A deleted message revealed: a bin in its tick's place (either side), with who deleted it and when. */
    revealed?: boolean;
    /** Who deleted it, the bin's popover's first line as the host words it ("Deleted by Alice"). */
    deletedBy?: string;
    /** When it was deleted ("Today at 14:32"), the popover's second line. */
    deletedAt?: string;
    lastInGroup?: boolean;
    /** Your own at the inline end (native): the corners mirrored, as ChatBubble's `mirror`. */
    mirror?: boolean;
    /** Reply quote (ReplyQuote, as ChatBubble's): who wrote the quoted message ("You" for your own), at the top of the message. */
    quoteName?: string;
    quoteText?: string;
    /** The quoted photo's, video's or GIF's picture (ReplyQuote's `thumb`). */
    quoteThumb?: QuoteThumb;
    /** The quote tapped: the host goes to the quoted message. Without it the quote is only shown. */
    onQuote?: () => void;
    onVote?: (indexes: number[]) => void;
    onViewVotes?: () => void;
  }

  let {
    question,
    options,
    multiple = false,
    publicVotes = false,
    canChange = true,
    closed = false,
    endsIn = '',
    myVotes = null,
    readonly = false,
    showResults,
    side = 'received',
    time,
    status,
    revealed = false,
    deletedBy = '',
    deletedAt = '',
    lastInGroup = true,
    mirror = false,
    quoteName = '',
    quoteText = '',
    quoteThumb,
    onQuote,
    onVote,
    onViewVotes,
  }: Props = $props();
  const t = useT();

  let own = $state<number[]>([]);

  const sent = $derived(side === 'sent');
  const mine = $derived(myVotes ?? own);
  const counts = $derived(options.map((o, j) => (o.votes || 0) + (myVotes == null && mine.includes(j) ? 1 : 0)));
  const total = $derived(counts.reduce((a, b) => a + b, 0));
  const voted = $derived(mine.length > 0);
  const show = $derived(showResults ?? (voted || closed));
  const locked = $derived(readonly || closed || (voted && !canChange));
  const rules = $derived([publicVotes ? RULES.pub : RULES.anon, multiple ? RULES.multi : RULES.single, ...(canChange ? [RULES.change] : [])]);
  const foot = $derived(
    t(closed ? 'ui.pollMessage.footClosed' : show ? 'ui.pollMessage.footVoted' : 'ui.pollMessage.footHidden', {
      count: total,
      hasEnd: endsIn ? 'yes' : 'no',
      endsIn,
    }),
  );

  function pick(j: number) {
    if (locked) return;
    const next = multiple ? (mine.includes(j) ? mine.filter((x) => x !== j) : [...mine, j]) : mine.includes(j) ? [] : [j];
    if (myVotes == null) own = next;
    onVote?.(next);
  }
</script>

<div class="shell" class:sent class:last={lastInGroup} class:mirror data-bubble-sent={sent ? '' : undefined}>
  {#if quoteName}<ReplyQuote name={quoteName} text={quoteText} thumb={quoteThumb} sent={side === 'sent'} tile {mirror} onOpen={onQuote} />{/if}
  <div class="stack">
    <div class="tile head">
      <span class="kicker"><span class="poll-icon"></span>{t('ui.pollMessage.poll')}</span>
      <span class="question">{question}</span>
      <div class="rules">
        {#each rules as rule}<span class="rule"><span class="rule-icon" style:mask="var(--icon-{rule.icon}) center/contain no-repeat"></span>{t(rule.label)}</span>{/each}
      </div>
    </div>
    <div class="tile options" role={multiple ? 'group' : 'radiogroup'} aria-label={t('ui.pollMessage.options')}>
      {#each options as option, j}
        {@const on = mine.includes(j)}
        {@const pct = total ? Math.round((counts[j] / total) * 100) : 0}
        <div class="option" class:on class:locked onclick={() => pick(j)} role={multiple ? 'checkbox' : 'radio'} aria-checked={on} tabindex="0">
          <div class="line">
            <span class="mark" class:multiple><span class="mark-tick"></span></span>
            <span class="label">{option.label}</span>
            {#if show && publicVotes && option.voters?.length}
              <span class="voters"><AvatarStack people={option.voters.slice(0, 3)} size={20} max={4} ring={sent ? 'var(--bubble-send-bg)' : 'var(--bubble-recv-bg)'} /></span>
            {/if}
            <span class="pct" class:hidden={!show} aria-hidden={!show}>{show ? pct : 0}%</span>
          </div>
          <div class="track"><span class="bar" style:width="{show ? pct : 0}%"></span></div>
        </div>
      {/each}
    </div>
    <div class="tile foot">
      <span class="foot-text">{foot}</span>
      {#if publicVotes && show && onViewVotes}<span class="view" onclick={onViewVotes} role="button" tabindex="0">{t('ui.pollMessage.viewVotes')}</span>{/if}
    </div>
  </div>
  <div class="time"><MessageStamp {time} {sent} {status} {revealed} {deletedBy} {deletedAt} /></div>
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .shell {
    --msg-bg: var(--bubble-recv-bg);
    --msg-ink: var(--bubble-recv-text);
    --msg-soft: var(--ink-4);
    --msg-seg: var(--overlay-1);
    --msg-chip: var(--overlay-2);
    --msg-track: var(--overlay-2);
    --msg-link: var(--accent-bright);
    --msg-on-mark: var(--on-accent);
    --msg-fill: var(--accent);
    --msg-idle: var(--ink-4);
    --msg-ring: var(--line-3);
    width: 330px;
    @include message-shell;

    &.sent {
      --msg-bg: var(--bubble-send-bg);
      --msg-ink: var(--bubble-text);
      --msg-soft: var(--bubble-text-soft);
      --msg-seg: rgba(0, 0, 0, 0.18);
      --msg-chip: rgba(0, 0, 0, 0.2);
      --msg-track: rgba(0, 0, 0, 0.25);
      --msg-link: var(--bubble-text);
      --msg-on-mark: var(--bubble-send-bg);
      --msg-fill: #fff;
      --msg-idle: rgba(255, 255, 255, 0.45);
      --msg-ring: rgba(255, 255, 255, 0.6);
      box-shadow: var(--bubble-shadow);
    }
  }

  .stack {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .tile {
    border-radius: 6px;
    background: var(--msg-seg);
  }

  .head {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 14px;
    border-radius: 2px 18px 6px 6px;

    // mirrored with the shell
    .mirror & {
      border-start-start-radius: 18px;
      border-start-end-radius: 2px;
    }
  }

  /* under a reply quote (the card's first tile then), its top corners are a tile's */
  .shell:has(> :global(.reply-quote)) > .stack > .head {
    border-start-start-radius: 6px;
    border-start-end-radius: 6px;
  }

  .kicker {
    display: flex;
    align-items: center;
    gap: 6px;
    font: 600 var(--text-sm) / 1 var(--font-sans);
    color: var(--msg-soft);
  }

  .poll-icon {
    @include icon(poll, 13px, $flex: null);
  }

  .question {
    font: 700 text-size(16px) / 1.3 var(--font-sans);
    color: var(--msg-ink);
    text-wrap: pretty;
  }

  .rules {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .rule {
    display: flex;
    align-items: center;
    gap: 5px;
    height: 22px;
    padding: 0 8px;
    border-radius: 11px;
    background: var(--msg-chip);
    font: 500 11.5px/1 var(--font-sans);
    color: var(--msg-soft);
  }

  .rule-icon {
    width: 11px;
    height: 11px;
    background: currentColor;
  }

  .options {
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding: 20px 14px;
  }

  .option {
    display: flex;
    flex-direction: column;
    gap: 7px;
    cursor: pointer;
    outline: none;

    &.locked {
      cursor: default;
    }

    &:focus-visible {
      box-shadow: var(--focus-ring);
      border-radius: 6px;
    }
  }

  .line {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .mark {
    flex: none;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1.5px var(--msg-ring);
    background: transparent;
    @include flex-center;

    &.multiple {
      border-radius: 5px;
    }

    .on & {
      box-shadow: none;
      background: var(--msg-fill);
    }
  }

  .mark-tick {
    display: none;
    width: 11px;
    height: 11px;
    background: var(--msg-on-mark);
    mask: var(--icon-check) center/contain no-repeat;

    .on & {
      display: block;
    }
  }

  .label {
    flex: 1;
    min-width: 0;
    font: 500 text-size(14px) / 1.3 var(--font-sans);
    color: var(--msg-ink);

    .on & {
      font-weight: 600;
    }
  }

  .voters {
    display: flex;
    margin-right: 2px;
  }

  /* as wide as "100%" whether or not the results show, so voting doesn't rewrap the label */
  .pct {
    flex: none;
    min-width: 4ch;
    text-align: right;
    font: 700 var(--text-md) / 1 var(--font-mono);
    color: var(--msg-ink);

    &.hidden {
      visibility: hidden;
    }
  }

  .track {
    margin-left: 28px;
    height: 6px;
    border-radius: 3px;
    background: var(--msg-track);
    overflow: hidden;
  }

  .bar {
    display: block;
    height: 100%;
    border-radius: 3px;
    background: var(--msg-idle);
    transition: width 0.45s cubic-bezier(0.2, 0.7, 0.3, 1);

    .on & {
      background: var(--msg-fill);
    }
  }

  .foot {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    padding: 0 14px;
  }

  .foot-text {
    flex: 1;
    min-width: 0;
    font: 500 text-size(12px) / 1.3 var(--font-sans);
    color: var(--msg-soft);
  }

  .view {
    font: 600 var(--text-md) / 1 var(--font-sans);
    color: var(--msg-link);
    cursor: pointer;
  }

  .time {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    padding: 6px 10px 4px;
    font: 400 text-size(11px) / 1 var(--font-mono);
    color: var(--msg-soft);
  }
</style>
