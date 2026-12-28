<!-- Swap offer, read from the viewer's side: what leaves your wallet (−) on top, what arrives (+) below, joined by an arrow.
     state: open | pending (taken, not yet settled) | done | cancelled | expired. Your own offer (side 'sent') shows Cancel offer as a quiet segment; others' offers show accent Accept swap.
     sending: still on its way (your own, before it lands), the card as it will be with "Sending offer…" where the action would go.
     onDetails: the amounts tapped open the offer's details (by hand, 2026-12-03, #10807).
     By hand: `sending`. By hand (2026-12-03, #10803): the stamp is MessageStamp, with your own's `status` tick and a
     revealed deleted message's bin (`revealed`, `deletedBy`, `deletedAt`). -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { useT } from '../i18n';
  import MessageStamp, { type MessageStatus } from './MessageStamp.svelte';
  import ReplyQuote from './ReplyQuote.svelte';
  import Spinner from './Spinner.svelte';
  import TokenAvatar from './TokenAvatar.svelte';

  interface Leg {
    /** Formatted amount, without sign or symbol. */
    amount: string;
    symbol: string;
    mark?: string;
    usd?: string;
    gradient?: string;
  }

  interface Props {
    side?: 'received' | 'sent';
    /** pending: taken and on its way, doneText says how; cancelled reads like expired. */
    state?: 'open' | 'pending' | 'done' | 'cancelled' | 'expired';
    /** What leaves the viewer's wallet. */
    give: Leg;
    /** What arrives. */
    get: Leg;
    /** Open offers: time left, e.g. "9d 21h". */
    expiresIn?: string;
    /** Resource key (or literal text). */
    doneText?: string;
    /** The offer's message, under the card. */
    caption?: string;
    /** The caption as the host renders it (markdown, mentions, links), shown in its place, as ChatBubble's `body`. */
    captionBody?: Snippet;
    /** Whether an open offer offers its action (Accept / Cancel offer) to this reader. */
    canAct?: boolean;
    /** Still being sent: no action, "Sending offer…" in its place. */
    sending?: boolean;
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
    /** The quote tapped: the host goes to the quoted message. Without it the quote is only shown. */
    onQuote?: () => void;
    onAccept?: () => void;
    onCancel?: () => void;
    /** The amounts tapped: the host shows the offer's details (who took it, its escrow transfers). Without it they're only shown. */
    onDetails?: () => void;
  }

  let { side = 'received', state = 'open', give, get, expiresIn = '', doneText = 'ui.swapOffer.swapped', caption = '', captionBody, canAct = true, sending = false, time, status, revealed = false, deletedBy = '', deletedAt = '', lastInGroup = true, mirror = false, quoteName = '', quoteText = '', onQuote, onAccept, onCancel, onDetails }: Props = $props();
  const t = useT();

  const sent = $derived(side === 'sent');

  // the amounts as a button (onDetails): Enter and Space press it, as a button's
  function detailsKey(e: KeyboardEvent) {
    if (!onDetails || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    onDetails();
  }
  const WHEN = { pending: 'ui.swapOffer.inProgress', done: 'ui.swapOffer.finished', cancelled: 'ui.swapOffer.cancelled', expired: 'ui.swapOffer.expired' };
  const when = $derived(state === 'open' ? (expiresIn ? t('ui.swapOffer.timeLeft', { time: expiresIn }) : '') : t(WHEN[state]));
  const legs = $derived([
    { leg: give, sign: '−', incoming: false },
    { leg: get, sign: '+', incoming: true },
  ]);
</script>

<div class="shell" class:sent class:last={lastInGroup} class:mirror data-bubble-sent={sent ? '' : undefined} class:expired={state === 'expired' || state === 'cancelled'}>
  {#if quoteName}<ReplyQuote name={quoteName} text={quoteText} sent={side === 'sent'} tile {mirror} onOpen={onQuote} />{/if}
  <div class="stack">
    <div class="head"><span class="label"><span class="swap-icon"></span><span class="grow">{t('ui.swapOffer.title')}</span><span class="when">{when}</span></span></div>
    {#if onDetails}
      <div class="legs details" onclick={onDetails} onkeydown={detailsKey} role="button" tabindex="0">{@render legsBody()}</div>
    {:else}
      <div class="legs">{@render legsBody()}</div>
    {/if}
    {#if sending}
      <span class="done pending" role="status"><Spinner size={14} tone="ink" label="ui.swapOffer.sending" />{t('ui.swapOffer.sending')}</span>
    {:else if state === 'open' && canAct}
      <span class="action" onclick={sent ? onCancel : onAccept} role="button" tabindex="0">{t(sent ? 'ui.swapOffer.cancelOffer' : 'ui.swapOffer.acceptSwap')}</span>
    {:else if state === 'done'}
      <span class="done"><span class="check"></span>{t(doneText)}</span>
    {:else if state === 'pending'}
      <span class="done pending">{t(doneText)}</span>
    {/if}
  </div>
  {#if caption}<div class="caption" class:body={!!captionBody}>{#if captionBody}{@render captionBody()}{:else}{caption}{/if}</div>{/if}
  <div class="time"><MessageStamp {time} {sent} {status} {revealed} {deletedBy} {deletedAt} /></div>
</div>

{#snippet legsBody()}
  {#each legs as { leg, sign, incoming }}
    <div class="leg">
      <TokenAvatar symbol={leg.symbol} mark={leg.mark ?? leg.symbol[0]} gradient={leg.gradient} size={40} />
      <span class="figures"><span class="amount" class:incoming>{sign}{leg.amount} {leg.symbol}</span><span class="usd">{leg.usd ?? ''}</span></span>
    </div>
  {/each}
  <span class="arrow" aria-hidden="true"><span class="arrow-icon"></span></span>
{/snippet}

<style lang="scss">
  @use '../styles/mixins' as *;

  .shell {
    --msg-bg: var(--bubble-recv-bg);
    --msg-ink: var(--bubble-recv-text);
    --msg-soft: var(--ink-4);
    --msg-seg: var(--overlay-1);
    width: 300px;
    @include message-shell;

    &.sent {
      --msg-bg: var(--bubble-send-bg);
      --msg-ink: var(--bubble-text);
      --msg-soft: var(--bubble-text-soft);
      --msg-seg: rgba(0, 0, 0, 0.18);
      box-shadow: var(--bubble-shadow);
    }

    &.expired {
      opacity: 0.65;
    }
  }

  .stack {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .head {
    padding: 10px 10px 0;
  }

  .label {
    display: flex;
    align-items: center;
    gap: 6px;
    font: 500 text-size(12px) / 1 var(--font-sans);
    color: var(--msg-soft);
  }

  .swap-icon {
    @include icon(swap, 12px, $flex: null);
  }

  .grow {
    flex: 1;
  }

  .when {
    font-family: var(--font-mono);
    font-size: var(--text-sm);
  }

  .legs {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 4px;

    &.details {
      cursor: pointer;
    }
  }

  .leg {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
    border-radius: 6px;
    background: var(--msg-seg);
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
    font: 700 text-size(18px) / 1 var(--font-sans);
    letter-spacing: -0.01em;
    color: var(--msg-ink);

    .shell:not(.sent) &.incoming {
      color: var(--status-online);
    }
  }

  .usd {
    font: 400 var(--text-md) / 1 var(--font-sans);
    color: var(--msg-soft);
  }

  .arrow {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 28px;
    height: 28px;
    margin: -14px 0 0 -14px;
    border-radius: 50%;
    background: var(--msg-bg);
    box-shadow: 0 0 0 3px var(--msg-bg);
    @include flex-center;
  }

  .arrow-icon {
    @include icon(arrow-down, 14px, var(--msg-ink), $flex: null);
  }

  .action,
  .done {
    @include flex-center;
    height: 44px;
    border-radius: 6px;
  }

  .action {
    background: var(--accent);
    font: 600 var(--text-base) / 1 var(--font-sans);
    color: var(--on-accent);
    cursor: pointer;

    .sent & {
      background: rgba(0, 0, 0, 0.18);
      color: var(--bubble-text);
    }

    &:hover {
      filter: brightness(1.08);
    }
  }

  .done {
    gap: 6px;
    background: var(--msg-seg);
    font: 600 var(--text-md) / 1 var(--font-sans);
    color: var(--status-online);

    &.pending {
      color: var(--msg-soft);
    }
  }

  .check {
    @include icon(check, 13px, $flex: null);
  }

  .caption {
    @include caption-body;
    margin: 0;
    padding: 10px 10px 0;
    font: var(--weight-regular) var(--text-base) / 1.45 var(--font-sans);
    color: var(--msg-ink);
    text-wrap: pretty;
    overflow-wrap: anywhere;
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
