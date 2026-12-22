<!-- Crypto transfer: the sign says the direction (+ received, green; − sent; none between two others), USD inline,
     then who it went to if given, "View transaction" opens details. side follows the bubble; direction defaults by it
     (sent = you sent it). Optional caption sits under the card. By hand (2026-12-03, #10803): the stamp is MessageStamp,
     with your own's `status` tick and a revealed deleted message's bin (`revealed`, `deletedBy`, `deletedAt`). -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { useT } from '../i18n';
  import MessageStamp, { type MessageStatus } from './MessageStamp.svelte';
  import ReplyQuote from './ReplyQuote.svelte';
  import TokenAvatar from './TokenAvatar.svelte';
  import type { QuoteThumb } from '../types';

  interface Props {
    side?: 'received' | 'sent';
    /** Formatted amount, without sign or symbol. */
    amount: string;
    symbol: string;
    mark?: string;
    gradient?: string;
    usd: string;
    /** Which way it went for the reader: in (+, green), out (−), or other, between two other people (no sign). Defaults by side. */
    direction?: 'in' | 'out' | 'other';
    /** Who it went to, shown after the USD value ("to Bob"). */
    recipient?: string;
    caption?: string;
    /** The caption as the host renders it (markdown, mentions, links), shown in its place, as ChatBubble's `body`. */
    captionBody?: Snippet;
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
    onOpen?: () => void;
  }

  let {
    side = 'received',
    amount,
    symbol,
    mark = symbol[0],
    gradient = 'linear-gradient(140deg,#2EE6A8,#1FB6FF)',
    usd,
    direction,
    recipient = '',
    caption = '',
    captionBody,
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
    onOpen,
  }: Props = $props();
  const t = useT();

  const sent = $derived(side === 'sent');
  const way = $derived(direction ?? (sent ? 'out' : 'in'));
  const sign = $derived(way === 'in' ? '+' : way === 'out' ? '−' : '');
</script>

<div class="shell" class:sent class:last={lastInGroup} class:mirror data-bubble-sent={sent ? '' : undefined}>
  {#if quoteName}<ReplyQuote name={quoteName} text={quoteText} thumb={quoteThumb} sent={side === 'sent'} tile {mirror} onOpen={onQuote} />{/if}
  <div class="card">
    <div class="head">
      <TokenAvatar {symbol} {mark} {gradient} badge={way === 'in' ? 'receive' : 'send'} size={40} />
      <span class="figures"
        ><span class="amount" class:in={way === 'in'}>{sign}{amount} {symbol}</span><span class="usd"
          >{usd}{#if recipient}{usd ? ' · ' : ''}{t('ui.transferMessage.to', { name: recipient })}{/if}</span
        ></span
      >
    </div>
    <span class="open" onclick={onOpen} role="button" tabindex="0">{t('ui.transferMessage.viewTransaction')}<span class="chevron"></span></span>
  </div>
  {#if caption}
    <div class="caption" class:body={!!captionBody}>{#if captionBody}{@render captionBody()}{:else}{caption}{/if}<span class="time spacer" aria-hidden="true"><MessageStamp {time} {sent} {status} {revealed} live={false} /></span><span class="time stamp"><MessageStamp {time} {sent} {status} {revealed} {deletedBy} {deletedAt} /></span></div>
  {:else}
    <div class="time footer"><MessageStamp {time} {sent} {status} {revealed} {deletedBy} {deletedAt} /></div>
  {/if}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .shell {
    --msg-ink: var(--bubble-recv-text);
    --msg-soft: var(--ink-4);
    --msg-line: var(--line-1);
    width: 280px;
    @include message-shell(var(--bubble-recv-bg));

    &.sent {
      --msg-ink: var(--bubble-text);
      --msg-soft: var(--bubble-text-soft);
      --msg-line: rgba(255, 255, 255, 0.14);
      background: var(--bubble-send-bg);
      box-shadow: var(--bubble-shadow);
    }
  }

  .card {
    display: flex;
    flex-direction: column;
    border-radius: 2px 18px 6px 6px;

    // mirrored with the shell
    .mirror & {
      border-start-start-radius: 18px;
      border-start-end-radius: 2px;
    }
    background: var(--overlay-1);
    overflow: hidden;

    .sent & {
      background: rgba(0, 0, 0, 0.18);
    }
  }

  /* under a reply quote (the card's first tile then), its top corners are a tile's */
  .shell:has(> :global(.reply-quote)) > .card {
    border-start-start-radius: 6px;
    border-start-end-radius: 6px;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px 14px 12px;
  }

  .figures {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: baseline;
    gap: 8px;
    flex-wrap: wrap;
  }

  .amount {
    font: 700 var(--text-2xl) / 1 var(--font-sans);
    letter-spacing: -0.01em;
    color: var(--msg-ink);

    &.in {
      color: var(--status-online);
    }

    .sent & {
      color: var(--bubble-text);
    }
  }

  .usd {
    font: 400 var(--text-md) / 1 var(--font-sans);
    color: var(--msg-soft);
  }

  .open {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 36px;
    padding: 0 14px;
    border-top: 1px solid var(--msg-line);
    font: 600 var(--text-md) / 1 var(--font-sans);
    color: var(--msg-soft);
    cursor: pointer;

    &:hover {
      color: var(--msg-ink);
    }
  }

  .chevron {
    @include icon(chevron-right, 12px, $flex: null);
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

  .time {
    font: 400 text-size(11px) / 1 var(--font-mono);
    color: var(--msg-soft);
  }

  /* invisible copy reserves room on the last line so the stamp never overlaps text */
  .spacer {
    display: inline-flex;
    visibility: hidden;
    align-items: center;
    gap: 4px;
    margin-left: 9px;
  }

  .stamp {
    position: absolute;
    right: 10px;
    bottom: 8px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    padding: 6px 10px 4px;
  }
</style>
