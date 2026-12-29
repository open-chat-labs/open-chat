<!-- A message card's stamp, by hand (2026-12-03, #10803): "Edited · " when `edited`, the time, then the mark in its
     ticks' place, as ChatBubble's: a revealed deleted message's bin (either side), whose popover (DeletedPopover) says
     who deleted it and when; else, on your own (`sent`), its status's tick: a clock on its way, a check sent, a double
     check delivered or read, the failed mark (in danger red) when it failed. `live` false for the invisible copy that
     keeps the stamp's room on a caption's last line (its bin plain). Inline: the host's box lays it out (inline-flex,
     its gap, the font and colour). The tick is the host's `--msg-tick`, else the sent bubble's tick colour; the bin
     the host's text colour. -->
<script lang="ts" module>
  /** A message's delivery, as its tick shows it. */
  export type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';
  /** The tick's accessible name (a resource key). Hosts give a message the other person has read as delivered. */
  export const STATUS_LABEL: Record<MessageStatus, string> = {
    sending: 'ui.messageStatus.sending',
    sent: 'ui.messageStatus.sent',
    delivered: 'ui.messageStatus.read',
    read: 'ui.messageStatus.read',
    failed: 'ui.messageStatus.failed',
  };
</script>

<script lang="ts">
  import { useT } from '../i18n';
  import DeletedPopover from './DeletedPopover.svelte';

  const ICON: Record<MessageStatus, string> = { sending: 'clock', sent: 'check', delivered: 'check-double', read: 'check-double', failed: 'failed' };

  interface Props {
    time: string;
    /** Your own: its status's tick shows. */
    sent?: boolean;
    /** Your own default to delivered; null for no tick (a failed upload shows its own failure). */
    status?: MessageStatus | null;
    edited?: boolean;
    /** A deleted message revealed: a bin in the tick's place (either side), with who deleted it and when. */
    revealed?: boolean;
    /** Who deleted it, the bin's popover's first line as the host words it ("Deleted by Alice"). */
    deletedBy?: string;
    /** When it was deleted ("Today at 14:32"), the popover's second line. */
    deletedAt?: string;
    /** The stamp shown (its bin opens the popover), not the spacer's copy that only keeps its room. */
    live?: boolean;
  }

  let { time, sent = false, status = 'delivered', edited = false, revealed = false, deletedBy = '', deletedAt = '', live = true }: Props = $props();
  const t = useT();
</script>

{edited ? t('ui.chatBubble.edited') + ' · ' : ''}{time}{#if revealed}{#if live}<DeletedPopover variant="mark" {deletedBy} {deletedAt} label="ui.chatBubble.deletedMark"><span class="bin"></span></DeletedPopover>{:else}<span class="bin"></span>{/if}{:else if sent && status}<span class="tick" role="img" aria-label={t(STATUS_LABEL[status])} class:failed={status === 'failed'} style:mask="var(--icon-{ICON[status]}) center/contain no-repeat"></span>{/if}

<style lang="scss">
  .bin,
  .tick {
    display: block;
    flex: none;
    width: 13px;
    height: 13px;
  }

  .bin {
    background: currentColor;
    mask: var(--icon-trash) center/contain no-repeat;
  }

  .tick {
    background: var(--msg-tick, var(--bubble-tick));

    &.failed {
      background: var(--status-danger);
    }
  }
</style>
