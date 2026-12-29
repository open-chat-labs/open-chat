<!-- Image, album, video and GIF messages. Media is inset 4px in the bubble; caption + time below, or time floats on media when there's no caption.
     Natural ratio capped at 360×420 (single; a GIF at 180×315), fixed grids for albums (2, 3, 4, 5+ → "+N"). Clicking a tile calls onOpen(index) → fullscreen viewer.
     `mirror` (native, your own at the inline end) mirrors the corners as ChatBubble's does.
     items: [{ src?, fallback?, bg?, w?, h? }] — src is an image URL; fallback the image shown if it fails to load (its blurred
     thumbnail, by hand, #11230); bg a CSS background fallback (placeholders).
     By hand (2026-11-20): `revealed`, a deleted message's content shown, has a bin in its ticks' place, whose popover
     (DeletedPopover) says who deleted it and when (`deletedBy`, `deletedAt`), as ChatBubble's. By hand (2026-12-03, #10803):
     `edited`, its caption edited: "Edited · " before the time, as ChatBubble's. By hand (2026-12-03, #10804): `held`, low
     bandwidth's held-back full size: the tile's veil with "Load image" / "Load GIF", which calls onOpen(0) as the tile does.
     By hand (#11211): `credit`, a GIF provider's logo in the bottom left corner. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { useT } from '../i18n';
  import DeletedPopover from './DeletedPopover.svelte';
  import { STATUS_LABEL } from './MessageStamp.svelte';
  import ReplyQuote from './ReplyQuote.svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { cssUrl } from '../cssUrl';
  import type { MediaCredit } from '../types';
  type Status = 'sending' | 'sent' | 'delivered' | 'read';

  interface Props {
    kind?: 'image' | 'album' | 'video' | 'gif';
    side?: 'received' | 'sent';
    items?: { src?: string; fallback?: string; bg?: string; w?: number; h?: number }[];
    caption?: string;
    /** The caption as the host renders it (markdown, mentions, links), shown in its place, as ChatBubble's `body`. */
    captionBody?: Snippet;
    time: string;
    /** Its caption edited: "Edited · " before the time, as ChatBubble's. */
    edited?: boolean;
    /** Sent messages default to delivered. */
    status?: Status | null;
    /** Video only, e.g. "0:42". */
    duration?: string;
    size?: string;
    upload?: { state: 'uploading' | 'failed'; progress?: number } | null;
    /** Resource key (or literal text). */
    failedText?: string;
    lastInGroup?: boolean;
    /** Your own at the inline end (native): the corners mirrored, as ChatBubble's `mirror`. */
    mirror?: boolean;
    /** A GIF at three quarters (native, by choice): 180 × 315 at most, where it's otherwise as big as a photo. */
    compactGif?: boolean;
    /** A GIF's provider, as its logo over the media (by hand, #11211). */
    credit?: MediaCredit;
    /** Reply quote (ReplyQuote, as ChatBubble's): who wrote the quoted message ("You" for your own), at the top of the message. */
    quoteName?: string;
    quoteText?: string;
    /** The quote tapped: the host goes to the quoted message. Without it the quote is only shown. */
    onQuote?: () => void;
    /** A deleted message revealed (by hand, 2026-11-20): a bin in its ticks' place (any side), with who deleted it and when. */
    revealed?: boolean;
    /** Its full size held back (low bandwidth, by hand, #10804): a veil over the tile says a click loads it. */
    held?: boolean;
    /** Who deleted it, the bin's popover's first line as the host words it ("Deleted by Alice"). */
    deletedBy?: string;
    /** When it was deleted ("Today at 14:32"), the popover's second line. */
    deletedAt?: string;
    onOpen?: (index: number) => void;
    onRetry?: () => void;
    onCancel?: () => void;
    onDelete?: () => void;
  }

  let {
    kind = 'image',
    side = 'received',
    items = [],
    caption = '',
    captionBody,
    time,
    edited = false,
    status,
    duration = '',
    size = '',
    upload = null,
    failedText = 'ui.mediaMessage.couldNotSend',
    lastInGroup = true,
    mirror = false,
    compactGif = false,
    credit,
    quoteName = '',
    quoteText = '',
    onQuote,
    revealed = false,
    held = false,
    deletedBy = '',
    deletedAt = '',
    onOpen,
    onRetry,
    onCancel,
    onDelete,
  }: Props = $props();
  const t = useT();

  // a GIF is as big as a photo, or three quarters of the export's 240 × 420 with `compactGif` (native)
  const COMPACT_GIF_W = 180, COMPACT_GIF_H = 315;
  const ALBUM: Record<number, [string, string, number]> = { 1: ['1fr', '1fr', 220], 2: ['1fr 1fr', '1fr', 200], 3: ['1fr 1fr', '1fr 1fr', 260], 4: ['1fr 1fr', '1fr 1fr', 280] };

  const list = $derived(items.length ? items : [{}]);
  const count = $derived(kind === 'album' ? list.length : 1);
  const shown = $derived(Math.min(count, 4));
  const uploading = $derived(upload?.state === 'uploading');
  const failed = $derived(upload?.state === 'failed');
  const tick = $derived(status === undefined ? (side === 'sent' ? 'delivered' : null) : status);

  const box = $derived.by(() => {
    if (kind === 'album') {
      const [cols, rows, height] = ALBUM[shown];
      return { width: '300px', height, cols, rows };
    }
    const it = list[0], w = it.w || 4, h = it.h || 3, compact = kind === 'gif' && compactGif, maxW = compact ? COMPACT_GIF_W : 360, maxH = compact ? COMPACT_GIF_H : 420;
    const sc = Math.min(maxW / w, maxH / h);
    const W = Math.round(Math.max(160, Math.min(maxW, w * sc)));
    return { width: `${W + 8}px`, height: Math.round(Math.min(maxH, (W * h) / w)), cols: '1fr', rows: '1fr' };
  });

  // the images that failed to load, whose tiles show their `fallback`: a new src is tried
  const failedSrcs = new SvelteSet<string>();
  const shownSrc = (it: { src?: string; fallback?: string }) =>
    it.fallback && (!it.src || failedSrcs.has(it.src)) ? it.fallback : it.src;
  const tileBg = (it: { src?: string; fallback?: string; bg?: string }) =>
    shownSrc(it) ? `center/cover no-repeat ${cssUrl(shownSrc(it) ?? '')}` : it.bg || 'linear-gradient(170deg,#2b1055,#7597de 55%,#ffb36b)';
</script>

<!-- `live`: the stamp shown, whose revealed bin opens its popover (the spacer's copy only keeps its room) -->
{#snippet stamp(live: boolean)}{edited ? t('ui.chatBubble.edited') + ' · ' : ''}{time}{#if revealed}{#if live}<DeletedPopover variant="mark" {deletedBy} {deletedAt} label="ui.chatBubble.deletedMark"><span class="bin"></span></DeletedPopover>{:else}<span class="bin"></span>{/if}{:else if side === 'sent' && tick}<span class="tick" role="img" aria-label={t(STATUS_LABEL[tick])} class:double={tick === 'read' || tick === 'delivered'}></span>{/if}{/snippet}

<div class="media-message" class:sent={side === 'sent'} class:mirror>
  <div class="shell" class:last={lastInGroup} class:mirror class:failed data-bubble-sent={side === 'sent' ? '' : undefined} style:width={box.width}>
    {#if quoteName}<ReplyQuote name={quoteName} text={quoteText} sent={side === 'sent'} tile {mirror} onOpen={onQuote} />{/if}
    <div
      class="media"
      class:captioned={!!caption}
      style:grid-template-columns={box.cols}
      style:grid-template-rows={box.rows}
      style:height="{box.height}px"
    >
      {#each list.slice(0, shown) as it, i}
        <div
          class="tile"
          style:background={tileBg(it)}
          style:grid-column={kind === 'album' && shown === 3 && i === 0 ? '1 / -1' : 'auto'}
          onclick={() => onOpen?.(i)}
          role="button"
          tabindex="0"
          aria-label={kind === 'video' ? t('ui.mediaMessage.openVideo') : t('ui.mediaMessage.openImage', { index: i + 1, count })}
        >
          <!-- the tile is a CSS background, which can't say it failed: the same image, unseen, does -->
          {#if it.src && it.fallback && it.src !== it.fallback}<img class="probe" src={it.src} alt="" onerror={() => it.src && failedSrcs.add(it.src)} />{/if}
          {#if count > 4 && i === 3}<span class="more">+{count - 3}</span>{/if}
        </div>
      {/each}
      {#if held && !uploading && !failed}
        <span class="veil" onclick={() => onOpen?.(0)} role="button" tabindex="0"><span class="load"><span class="load-icon"></span>{t(kind === 'gif' ? 'ui.mediaMessage.loadGif' : 'ui.mediaMessage.loadImage')}</span></span>
      {/if}
      {#if kind === 'video' && !uploading && !failed}
        <span class="play" onclick={() => onOpen?.(0)} role="button" tabindex="0" aria-label={t(duration ? 'ui.mediaMessage.playVideoDuration' : 'ui.mediaMessage.playVideo', { duration })}><span class="play-icon"></span></span>
        <span class="chip video-meta"><span class="video-icon"></span>{[duration, size].filter(Boolean).join(' · ')}</span>
      {/if}
      {#if kind === 'gif'}<span class="gif">{t('ui.mediaMessage.gif')}</span>{/if}
      {#if credit}<img class="credit" src={credit.src} alt={credit.alt} />{/if}
      {#if uploading}
        <span class="veil">
          <span class="progress">
            <span class="ring" style:background="conic-gradient(#fff {Math.round((upload?.progress || 0) * 360)}deg,rgba(255,255,255,.22) 0)"></span>
            <span class="cancel" onclick={onCancel} role="button" tabindex="0" aria-label={t('ui.mediaMessage.cancelUpload')}></span>
          </span>
        </span>
      {/if}
      {#if failed}
        <span class="veil dark"><span class="retry" onclick={onRetry} role="button" tabindex="0"><span class="retry-icon"></span>{t('ui.common.retry')}</span></span>
      {/if}
      {#if !caption && !uploading && !failed}<span class="chip on-media">{@render stamp(true)}</span>{/if}
    </div>
    {#if caption}
      <div class="caption" class:body={!!captionBody}>{#if captionBody}{@render captionBody()}{:else}{caption}{/if}<span class="stamp spacer" aria-hidden="true">{@render stamp(false)}</span><span class="stamp corner">{@render stamp(true)}</span></div>
    {/if}
  </div>
  {#if failed}<span class="failed-line"><span class="failed-icon"></span>{t(failedText)}{#if onDelete} · <span class="delete" onclick={onDelete} role="button" tabindex="0">{t('ui.common.delete')}</span>{/if}</span>{/if}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .media-message {
    --msg-bg: var(--bubble-recv-bg);
    --msg-ink: var(--bubble-recv-text);
    --msg-soft: var(--ink-4);
    --msg-tick: var(--ink-4);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    max-width: 100%;

    &.sent {
      --msg-bg: var(--bubble-send-bg);
      --msg-ink: var(--bubble-text);
      --msg-soft: var(--bubble-text-soft);
      --msg-tick: var(--bubble-tick);
    }

    &.mirror {
      align-items: flex-end;
    }
  }

  .shell {
    @include message-shell;

    .sent & {
      box-shadow: var(--bubble-shadow);
    }

    &.failed {
      opacity: 0.85;
    }
  }

  .media {
    position: relative;
    display: grid;
    gap: 2px;
    border-radius: 2px 18px 18px 2px;
    overflow: hidden;

    .last & {
      border-bottom-left-radius: 18px;
    }

    &.captioned {
      border-radius: 2px 18px 6px 6px;
    }

    // mirrored with the shell
    .mirror & {
      border-start-start-radius: 18px;
      border-start-end-radius: 2px;
      border-end-end-radius: 2px;
      border-end-start-radius: 18px;
    }

    .mirror .last & {
      border-end-end-radius: 18px;
    }

    .mirror &.captioned {
      border-end-end-radius: 6px;
      border-end-start-radius: 6px;
    }
  }

  /* under a reply quote (the card's first tile then), its top corners are a tile's */
  .shell:has(> :global(.reply-quote)) > .media {
    border-start-start-radius: 6px;
    border-start-end-radius: 6px;
  }

  .tile {
    position: relative;
    cursor: zoom-in;

    &:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
    }
  }

  .probe {
    display: none;
  }

  .more {
    position: absolute;
    inset: 0;
    @include flex-center;
    background: rgba(0, 0, 0, 0.5);
    font: 700 text-size(24px) / 1 var(--font-sans);
    color: #fff;
  }

  .play {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 52px;
    height: 52px;
    margin: -26px 0 0 -26px;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.55);
    backdrop-filter: blur(6px);
    @include flex-center;
    cursor: pointer;
  }

  .play-icon {
    @include icon(play, 20px, #fff, $flex: null);
    margin-left: 3px;
  }

  .chip {
    position: absolute;
    bottom: 8px;
    display: flex;
    align-items: center;
    height: 20px;
    padding: 0 7px;
    border-radius: 10px;
    background: rgba(0, 0, 0, 0.5);
    color: #fff;
  }

  .video-meta {
    left: 8px;
    gap: 5px;
    font: 500 11px/1 var(--font-mono);
  }

  .video-icon {
    @include icon(video, 11px, #fff, $flex: null);
  }

  .on-media {
    right: 8px;
    gap: 4px;
    font: 400 11px/1 var(--font-mono);
  }

  .gif {
    position: absolute;
    left: 8px;
    top: 8px;
    height: 18px;
    padding: 0 6px;
    display: flex;
    align-items: center;
    border-radius: 5px;
    background: rgba(0, 0, 0, 0.5);
    font: 700 10px/1 var(--font-sans);
    letter-spacing: 0.04em;
    color: #fff;
  }

  /* the shadow keeps a pale logo readable over a pale GIF */
  .credit {
    position: absolute;
    left: 8px;
    bottom: 8px;
    width: 58px;
    filter: drop-shadow(0 0 2px rgba(0, 0, 0, 0.6));
    pointer-events: none;
  }

  .veil {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.4);
    @include flex-center;

    &.dark {
      background: rgba(0, 0, 0, 0.45);
    }
  }

  .progress {
    position: relative;
    width: 48px;
    height: 48px;
    @include flex-center;
  }

  .ring {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    mask: radial-gradient(circle, transparent 20px, #000 21px);
  }

  .cancel {
    @include icon(close, 14px, #fff, $flex: null);
    cursor: pointer;
  }

  .retry,
  .load {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    padding: 0 14px;
    border-radius: 17px;
    background: rgba(0, 0, 0, 0.6);
    font: 600 text-size(13px) / 1 var(--font-sans);
    color: #fff;
    cursor: pointer;
  }

  .load-icon {
    @include icon(download, 14px, #fff, $flex: null);
  }

  .retry-icon {
    @include icon(refresh, 14px, #fff, $flex: null);
  }

  /* a revealed deleted message's bin, in its ticks' place */
  .bin {
    display: block;
    width: 13px;
    height: 13px;
    background: var(--msg-tick);
    mask: var(--icon-trash) center/contain no-repeat;

    .on-media & {
      background: #fff;
    }
  }

  .tick {
    display: block;
    width: 13px;
    height: 13px;
    background: var(--msg-tick);
    mask: var(--icon-check) center/contain no-repeat;

    &.double {
      mask: var(--icon-check-double) center/contain no-repeat;
    }

    .on-media & {
      background: #fff;
    }
  }

  .caption {
    @include caption-body;
    position: relative;
    margin: 0;
    padding: 10px 10px 8px;
    font: var(--weight-regular) var(--text-base) / 1.45 var(--font-sans);
    color: var(--msg-ink);
    text-wrap: pretty;
    overflow-wrap: anywhere;
  }

  .stamp {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font: 400 text-size(11px) / 1 var(--font-mono);
    color: var(--msg-soft);
  }

  /* invisible copy reserves room on the last line so the stamp never overlaps text */
  .spacer {
    visibility: hidden;
    margin-left: 9px;
  }

  .corner {
    position: absolute;
    right: 10px;
    bottom: 8px;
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

  .delete {
    text-decoration: underline;
    cursor: pointer;
  }
</style>
