<!-- Voice note bubble: play/pause button, seekable waveform, speed toggle (1x → 1.5x → 2x), elapsed / total and time.
     cornerBottomLeft (px or any CSS length) overrides the tail corner, e.g. to sit flush against a reply strip.
     By hand: `side` 'sent' is the sent bubble's colours only, as ChatBubble's (every bubble is left-aligned, so the
     shape is the same for both sides); `mirror` flips the corners for a right-aligned layout (mobile, native).
     By hand (2026-12-03, #10803), as FileMessage's and MediaMessage's: a `caption` under it, the stamp then at the caption's
     end; the stamp is MessageStamp ("Edited · " for an `edited` caption, your own's `status` tick, a revealed deleted
     message's bin with `deletedBy` / `deletedAt`); `upload`: { state: 'uploading', progress } → a ring with cancel
     (onCancel) in the play button's place; { state: 'failed' } → retry (onRetry) there and a red line under it. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { useT } from '../i18n';
  import MessageStamp, { type MessageStatus } from './MessageStamp.svelte';
  import ReplyQuote from './ReplyQuote.svelte';
  import Waveform from './Waveform.svelte';
  import type { QuoteThumb } from '../types';

  const H = [7, 14, 20, 11, 17, 9, 15, 21, 10, 16, 6, 13, 19, 8, 12, 18, 10, 15, 7, 20];
  const LEVELS = H.concat(H, H).slice(0, 48).map((h) => h / 22);
  const SPEEDS = ['1x', '1.5x', '2x'] as const;
  type Speed = (typeof SPEEDS)[number];

  interface Props {
    /** 0–1 */
    progress?: number;
    /** The recording's waveform, 0–1 per bar; placeholder bars without it. */
    levels?: number[];
    elapsed: string;
    total: string;
    speed?: Speed;
    side?: 'received' | 'sent';
    /** A right-aligned layout (mobile, native): the grouped corners on the inline-end side, as ChatBubble's. */
    mirror?: boolean;
    /** Reply quote (ReplyQuote, as ChatBubble's): who wrote the quoted message ("You" for your own), at the top of the message. */
    quoteName?: string;
    quoteText?: string;
    /** The quoted photo's, video's or GIF's picture (ReplyQuote's `thumb`). */
    quoteThumb?: QuoteThumb;
    /** The quote tapped: the host goes to the quoted message. Without it the quote is only shown. */
    onQuote?: () => void;
    lastInGroup?: boolean;
    time: string;
    caption?: string;
    /** The caption as the host renders it (markdown, mentions, links), shown in its place, as ChatBubble's `body`. */
    captionBody?: Snippet;
    /** Its caption edited: "Edited · " before the time. */
    edited?: boolean;
    /** Your own's tick (MessageStamp); sent messages default to delivered. None while uploading or failed. */
    status?: MessageStatus | null;
    /** A deleted message revealed: a bin in its tick's place (either side), with who deleted it and when. */
    revealed?: boolean;
    /** Who deleted it, the bin's popover's first line as the host words it ("Deleted by Alice"). */
    deletedBy?: string;
    /** When it was deleted ("Today at 14:32"), the popover's second line. */
    deletedAt?: string;
    upload?: { state: 'uploading' | 'failed'; progress?: number } | null;
    /** Resource key (or literal text). */
    failedText?: string;
    cornerBottomLeft?: number | string | null;
    playing?: boolean;
    onPlay?: () => void;
    onPause?: () => void;
    onSpeedChange?: (speed: Speed) => void;
    onSeek?: (fraction: number) => void;
    onRetry?: () => void;
    onCancel?: () => void;
  }

  let { progress = 0, levels, elapsed, total, speed = '1x', side = 'received', mirror = false, quoteName = '', quoteText = '', quoteThumb, onQuote, lastInGroup = true, time, caption = '', captionBody, edited = false, status, revealed = false, deletedBy = '', deletedAt = '', upload = null, failedText = 'ui.voiceMessage.failed', cornerBottomLeft = null, playing = false, onPlay, onPause, onSpeedChange, onSeek, onRetry, onCancel }: Props = $props();
  const t = useT();

  // play state, seeking and speed changes stick locally until the parent sends new values
  let isPlaying = $derived(playing);
  let at = $derived(Math.max(0, Math.min(1, progress)));
  let speedIndex = $derived(Math.max(0, SPEEDS.indexOf(speed)));

  const sent = $derived(side === 'sent');
  const uploading = $derived(upload?.state === 'uploading');
  const failed = $derived(upload?.state === 'failed');
  const ticked = $derived(sent && !uploading && !failed);
  // on the sent bubble's own shade the accent wouldn't show: the bubble's text colours instead
  const SENT_WAVE = {
    playedColor: 'var(--bubble-text)',
    restColor: 'color-mix(in oklch, var(--bubble-text) 32%, transparent)',
    ring: 'var(--bubble-send-bg)',
  };
  const bottomLeft = $derived(
    cornerBottomLeft == null || cornerBottomLeft === ''
      ? mirror ? 'var(--radius-xl)' : lastInGroup ? 'var(--radius-lg)' : 'var(--radius-xl)'
      : /[a-z%]/i.test(String(cornerBottomLeft)) ? String(cornerBottomLeft) : `${cornerBottomLeft}px`,
  );

  function togglePlay() {
    isPlaying = !isPlaying;
    if (isPlaying) onPlay?.();
    else onPause?.();
  }

  function cycleSpeed() {
    speedIndex = (speedIndex + 1) % SPEEDS.length;
    onSpeedChange?.(SPEEDS[speedIndex]);
  }

  function seek(f: number) {
    at = f;
    onSeek?.(f);
  }
</script>

{#snippet stamp(live: boolean)}<MessageStamp {time} sent={ticked} {status} {edited} {revealed} {deletedBy} {deletedAt} {live} />{/snippet}

<div class="row" class:mirror>
  <div class="bubble" class:sent class:mirror data-bubble-sent={sent ? '' : undefined} class:last={lastInGroup} style:border-end-start-radius={bottomLeft}>
    {#if quoteName}<ReplyQuote name={quoteName} text={quoteText} thumb={quoteThumb} sent={side === 'sent'} onOpen={onQuote} />{/if}
    <div class="controls">
      {#if uploading}
        <span class="play progress">
          <span class="ring" style:background="conic-gradient(var(--voice-ink) {Math.round((upload?.progress || 0) * 360)}deg,var(--overlay-2) 0)"></span>
          <span class="cancel" onclick={onCancel} role="button" tabindex="0" aria-label={t('ui.voiceMessage.cancelUpload')}></span>
        </span>
      {:else if failed}
        <span class="play" onclick={onRetry} role="button" tabindex="0" aria-label={t('ui.voiceMessage.retryUpload')}><span class="retry-icon"></span></span>
      {:else}
        <div class="play" class:playing={isPlaying} onclick={togglePlay} role="button" tabindex="0" aria-label={t(isPlaying ? 'ui.voiceMessage.pause' : 'ui.voiceMessage.play')}>
          <span class="play-icon"></span>
        </div>
      {/if}
      <div class="wave">
        <Waveform
          levels={levels?.length ? levels : LEVELS}
          progress={at}
          seekable={true}
          onSeek={seek}
          height={22}
          label={t('ui.voiceMessage.seek')}
          {...sent ? SENT_WAVE : {}}
        />
      </div>
      <div class="speed" onclick={cycleSpeed} role="button" tabindex="0">{SPEEDS[speedIndex]}</div>
    </div>
    <div class="meta">
      <span class="clock">{elapsed}<span class="slash"> / </span><span class="total">{total}</span></span>
      {#if !caption}<span class="time">{@render stamp(true)}</span>{/if}
    </div>
    {#if caption}
      <div class="caption" class:body={!!captionBody}>{#if captionBody}{@render captionBody()}{:else}{caption}{/if}<span class="time spacer" aria-hidden="true">{@render stamp(false)}</span><span class="time corner">{@render stamp(true)}</span></div>
    {/if}
  </div>
  {#if failed}<span class="failed-line"><span class="failed-icon"></span>{t(failedText)}</span>{/if}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .row {
    --voice-ink: var(--ink);
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;

    /* a right-aligned layout: the bubble at the inline end */
    &.mirror {
      align-items: flex-end;
    }
  }

  .bubble {
    text-align: start;
    width: 330px;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--space-12);
    background: var(--bubble-recv-bg);
    box-shadow: var(--bubble-ring), var(--bubble-shadow);
    border-start-start-radius: var(--radius-xs);
    border-start-end-radius: var(--radius-xl);
    border-end-end-radius: var(--radius-xl);
    padding: var(--space-10) var(--space-14) var(--space-10) var(--space-12);

    &.sent {
      --voice-ink: var(--bubble-text);
      background: var(--bubble-send-bg);
      box-shadow: var(--bubble-shadow);
    }

    &.mirror {
      border-start-start-radius: var(--radius-xl);
      border-start-end-radius: var(--radius-xs);

      &.last {
        border-end-end-radius: var(--radius-lg);
      }
    }
  }

  /* the quote reaches into the bubble's padding, as ChatBubble's; 8px over the controls */
  .bubble > :global(.reply-quote) {
    margin: -4px -8px -4px -6px;
  }

  .controls {
    display: flex;
    align-items: center;
    gap: var(--space-14);
  }

  .play {
    position: relative;
    flex: none;
    width: 30px;
    height: 30px;
    border-radius: var(--radius-pill);
    background: var(--overlay-2);

    /* while it plays, a halo spreads from the button and fades, again and again (by hand) */
    &::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: inherit;
      box-shadow: 0 0 0 2px var(--voice-halo, var(--accent));
      opacity: 0;
      pointer-events: none;
    }

    &.playing::after {
      animation: voiceHalo 1.44s ease-out infinite;
    }

    @media (prefers-reduced-motion: reduce) {
      &.playing::after {
        animation: none;
      }
    }

    .sent & {
      --voice-halo: var(--bubble-text);
      background: color-mix(in oklch, var(--bubble-text) 12%, transparent);
    }
    @include flex-center;
    cursor: pointer;

    &:hover {
      background: var(--btn-hover);
    }
  }

  .play-icon {
    width: 14px;
    height: 14px;
    margin-left: 2px;
    background: var(--ink);
    mask: var(--icon-play-filled) center/contain no-repeat;

    .sent & {
      background: var(--bubble-text);
    }

    .playing & {
      margin-left: 0;
      mask: var(--icon-pause-filled) center/contain no-repeat;
    }
  }

  .ring {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    mask: radial-gradient(circle, transparent 12px, #000 13px);
  }

  .cancel {
    @include icon(close, 12px, var(--voice-ink), $flex: null);
    cursor: pointer;
  }

  .retry-icon {
    @include icon(refresh, 14px, var(--voice-ink), $flex: null);
  }

  .wave {
    flex: 1;
    min-width: 0;
  }

  .speed {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 22px;
    padding: 0;
    box-sizing: border-box;
    border-radius: var(--radius-pill);
    background: var(--overlay-1);
    box-shadow: inset 0 0 0 1px var(--line-1);
    font: var(--weight-medium) var(--text-xs) / 1 var(--font-mono);
    color: var(--ink-2);
    cursor: pointer;
    user-select: none;

    .sent & {
      color: var(--bubble-text);
      background: color-mix(in oklch, var(--bubble-text) 8%, transparent);
      box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--bubble-text) 16%, transparent);
    }

    &:hover {
      background: var(--btn-hover);
    }
  }

  .meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-10);
    padding-inline-start: 44px;
  }

  .clock {
    flex: none;
    font: var(--weight-medium) var(--text-xs) / 1 var(--font-mono);
    color: var(--accent);

    .sent & {
      color: var(--bubble-text);
    }
  }

  .slash {
    color: var(--ink-3);

    .sent & {
      color: var(--bubble-text-soft);
    }
  }

  .total {
    color: var(--ink);

    .sent & {
      color: var(--bubble-text);
    }
  }

  .time {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font: var(--weight-regular) var(--text-xs) / 1 var(--font-mono);
    color: var(--meta);

    .sent & {
      color: var(--bubble-text-soft);
    }
  }

  .caption {
    @include caption-body;
    position: relative;
    margin: 0;
    font: var(--weight-regular) var(--text-base) / 1.45 var(--font-sans);
    color: var(--bubble-recv-text);
    text-wrap: pretty;
    overflow-wrap: anywhere;

    .sent & {
      color: var(--bubble-text);
    }
  }

  /* invisible copy reserves room on the last line so the stamp never overlaps text */
  .spacer {
    visibility: hidden;
    margin-left: 9px;
  }

  .corner {
    position: absolute;
    right: 0;
    bottom: 0;
  }

  .failed-line {
    display: flex;
    align-items: center;
    gap: 6px;
    font: 500 var(--text-md) / 1 var(--font-sans);
    color: var(--status-danger);
  }

  .failed-icon {
    @include icon(failed, 13px, $flex: null);
  }

  @keyframes voiceHalo {
    0% {
      opacity: 0.55;
      transform: scale(1);
    }
    /* gone well before it's spread all the way */
    65% {
      opacity: 0;
    }
    100% {
      opacity: 0;
      transform: scale(1.7);
    }
  }
</style>
