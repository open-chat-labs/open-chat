<!-- File / document message: type tile, middle-truncated name (extension always visible), size, download.
     upload: { state: 'uploading', progress, sent } → ring + cancel, "3.2 of 5.4 MB · 60%"; { state: 'failed' } → retry + red line.
     By hand (2026-12-03, #10803): the stamp is MessageStamp: "Edited · " for an `edited` caption, your own's `status` tick
     (it had always been the double tick) and a revealed deleted message's bin (`revealed`, `deletedBy`, `deletedAt`). -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { useT } from '../i18n';
  import MessageStamp, { type MessageStatus } from './MessageStamp.svelte';
  import ReplyQuote from './ReplyQuote.svelte';
  import type { QuoteThumb } from '../types';
  const TYPE: Record<string, string> = {
    pdf: 'var(--status-danger)',
    doc: 'var(--status-verified)',
    docx: 'var(--status-verified)',
    xls: 'var(--status-online)',
    xlsx: 'var(--status-online)',
    csv: 'var(--status-online)',
    zip: 'var(--status-warning)',
    ppt: 'var(--status-chit)',
    pptx: 'var(--status-chit)',
  };

  interface Props {
    fileName: string;
    size?: string;
    side?: 'received' | 'sent';
    caption?: string;
    /** The caption as the host renders it (markdown, mentions, links), shown in its place, as ChatBubble's `body`. */
    captionBody?: Snippet;
    time: string;
    /** Your own's tick (MessageStamp); sent messages default to delivered. None while uploading or failed. */
    status?: MessageStatus | null;
    /** Its caption edited: "Edited · " before the time. */
    edited?: boolean;
    /** A deleted message revealed: a bin in its tick's place (either side), with who deleted it and when. */
    revealed?: boolean;
    /** Who deleted it, the bin's popover's first line as the host words it ("Deleted by Alice"). */
    deletedBy?: string;
    /** When it was deleted ("Today at 14:32"), the popover's second line. */
    deletedAt?: string;
    upload?: { state: 'uploading' | 'failed'; progress?: number; sent?: string } | null;
    /** Resource key (or literal text). */
    failedText?: string;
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
    onDownload?: () => void;
    onCancel?: () => void;
    onRetry?: () => void;
  }

  let {
    fileName,
    size = '',
    side = 'received',
    caption = '',
    captionBody,
    time,
    status,
    edited = false,
    revealed = false,
    deletedBy = '',
    deletedAt = '',
    upload = null,
    failedText = 'ui.fileMessage.failed',
    lastInGroup = true,
    mirror = false,
    quoteName = '',
    quoteText = '',
    quoteThumb,
    onQuote,
    onDownload,
    onCancel,
    onRetry,
  }: Props = $props();
  const t = useT();

  const ext = $derived.by(() => {
    const dot = fileName.lastIndexOf('.');
    return dot > 0 ? fileName.slice(dot + 1).toLowerCase() : '';
  });
  // keep the extension plus four characters before it; the rest ellipsises
  const tailLen = $derived(Math.min(fileName.length, (ext ? ext.length + 1 : 0) + 4));
  const hue = $derived(TYPE[ext] || 'var(--ink-2)');
  const uploading = $derived(upload?.state === 'uploading');
  const failed = $derived(upload?.state === 'failed');
  const pct = $derived(Math.round((upload?.progress || 0) * 100));
  const meta = $derived(
    uploading
      ? upload?.sent
        ? t('ui.fileMessage.uploadProgressOf', { sent: upload.sent, size, pct })
        : t('ui.fileMessage.uploadProgress', { size, pct })
      : [size, ext.toUpperCase()].filter(Boolean).join(' · '),
  );
  const ticked = $derived(side === 'sent' && !uploading && !failed);
</script>

<div class="file" class:sent={side === 'sent'} class:mirror>
  <div class="shell" class:last={lastInGroup} class:mirror data-bubble-sent={side === 'sent' ? '' : undefined}>
    {#if quoteName}<ReplyQuote name={quoteName} text={quoteText} thumb={quoteThumb} sent={side === 'sent'} tile {mirror} onOpen={onQuote} />{/if}
    <div class="row">
      {#if uploading}
        <span class="progress">
          <span class="ring" style:background="conic-gradient(var(--msg-ink) {Math.round(pct * 3.6)}deg,var(--msg-track) 0)"></span>
          <span class="cancel" onclick={onCancel} role="button" tabindex="0" aria-label={t('ui.fileMessage.cancelUpload')}></span>
        </span>
      {:else if !failed}
        <span class="type" style:background="color-mix(in oklch,{hue} 18%,transparent)" style:color={hue}>{(ext || t('ui.fileMessage.genericType')).toUpperCase().slice(0, 4)}</span>
      {/if}
      <span class="names">
        <span class="name" title={fileName}><span class="head">{fileName.slice(0, fileName.length - tailLen)}</span><span class="tail">{fileName.slice(fileName.length - tailLen)}</span></span>
        <span class="meta">{meta}</span>
      </span>
      {#if failed}
        <span class="action" onclick={onRetry} role="button" tabindex="0" aria-label={t('ui.fileMessage.retryUpload')}><span class="retry-icon"></span></span>
      {:else if !uploading}
        <span class="action download" onclick={onDownload} role="button" tabindex="0" aria-label={t('ui.fileMessage.download', { name: fileName })}><span class="download-icon"></span></span>
      {/if}
    </div>
    {#if caption}
      <div class="caption" class:body={!!captionBody}>{#if captionBody}{@render captionBody()}{:else}{caption}{/if}<span class="stamp spacer" aria-hidden="true"><MessageStamp {time} sent={ticked} {status} {edited} {revealed} live={false} /></span><span class="stamp corner"><MessageStamp {time} sent={ticked} {status} {edited} {revealed} {deletedBy} {deletedAt} /></span></div>
    {:else}
      <div class="foot">{#if uploading}{t('ui.fileMessage.sending')}{:else}<MessageStamp {time} sent={ticked} {status} {edited} {revealed} {deletedBy} {deletedAt} />{/if}</div>
    {/if}
  </div>
  {#if failed}
    <span class="failed"><span class="failed-icon"></span>{t(failedText)}</span>
  {/if}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .file {
    --msg-bg: var(--bubble-recv-bg);
    --msg-ink: var(--bubble-recv-text);
    --msg-soft: var(--ink-4);
    --msg-tick: var(--ink-4);
    --msg-seg: var(--overlay-1);
    --msg-btn: var(--overlay-2);
    --msg-track: var(--overlay-2);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    max-width: 100%;

    &.mirror {
      align-items: flex-end;
    }

    &.sent {
      --msg-bg: var(--bubble-send-bg);
      --msg-ink: var(--bubble-text);
      --msg-soft: var(--bubble-text-soft);
      --msg-tick: var(--bubble-tick);
      --msg-seg: rgba(0, 0, 0, 0.18);
      --msg-btn: rgba(0, 0, 0, 0.2);
      --msg-track: rgba(255, 255, 255, 0.22);
    }
  }

  .shell {
    width: 320px;
    @include message-shell;

    .sent & {
      box-shadow: var(--bubble-shadow);
    }
  }

  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px;
    border-radius: 2px 18px 6px 6px;

    // mirrored with the shell
    .mirror & {
      border-start-start-radius: 18px;
      border-start-end-radius: 2px;
    }
    background: var(--msg-seg);
  }

  /* under a reply quote (the card's first tile then), its top corners are a tile's */
  .shell:has(> :global(.reply-quote)) > .row {
    border-start-start-radius: 6px;
    border-start-end-radius: 6px;
  }

  .type {
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: 10px;
    @include flex-center;
    font: 800 10px/1 var(--font-sans);
  }

  .progress {
    flex: none;
    position: relative;
    width: 40px;
    height: 40px;
    @include flex-center;
  }

  .ring {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    mask: radial-gradient(circle, transparent 16px, #000 17px);
  }

  .cancel {
    @include icon(close, 14px, var(--msg-ink), $flex: null);
    cursor: pointer;
  }

  .names {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .name {
    display: flex;
    min-width: 0;
    font: 600 var(--text-base) / 1.2 var(--font-sans);
    color: var(--msg-ink);
  }

  .head {
    @include truncate;
  }

  .tail {
    flex: none;
  }

  .meta {
    font: 400 text-size(12px) / 1 var(--font-sans);
    color: var(--msg-soft);
  }

  .action {
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: var(--msg-btn);
    @include flex-center;
    cursor: pointer;
  }

  .download:hover {
    filter: brightness(1.15);
  }

  .download-icon {
    @include icon(download, 16px, var(--msg-ink), $flex: null);
  }

  .retry-icon {
    @include icon(refresh, 15px, var(--msg-ink), $flex: null);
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

  .stamp,
  .foot {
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

  .foot {
    display: flex;
    justify-content: flex-end;
    padding: 6px 10px 4px;
  }

  .failed {
    display: flex;
    align-items: center;
    gap: 6px;
    font: 500 var(--text-md) / 1 var(--font-sans);
    color: var(--status-danger);
  }

  .failed-icon {
    @include icon(failed, 13px, $flex: null);
  }
</style>
