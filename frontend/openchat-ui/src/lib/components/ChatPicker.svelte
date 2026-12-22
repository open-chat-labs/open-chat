<!-- Share something to one chat: pick → preview with optional message → Send.
     item: what is being shared. onSend({ chatId, chat, message }) fires on Send with the picked chat's id (and its name for
     display); the parent closes the picker and shows its own toast.
     multi: tick several chats, then one confirm step with an optional note for all of them; onSendMany({ chatIds, chats,
     message }) fires on Send with each ticked chat once (by hand, 2026-12-03).
     itemLoading: what's shared isn't known yet (a puzzle result while today's puzzles load): its card's text as skeleton
     shapes (after SKELETON_DELAY_MS, announced once as "Loading…"), the search, the chats (and in multi, the Next bar)
     there but inert till it is (by hand, 2026-12-03).
     chatsLoading: the chats aren't known yet: "Recent chats" over chat rows as skeleton shapes (the rows' face, name and
     kind), the search inert, announced once (with itemLoading, by the item's card) (by hand, 2026-12-08). -->
<script lang="ts">
  import Button from './Button.svelte';
  import DialogShell from './DialogShell.svelte';
  import Field from './Field.svelte';
  import IconButton from './IconButton.svelte';
  import TextArea from './TextArea.svelte';
  import { cssUrl } from '../cssUrl';
  import { useT } from '../i18n';
  import { PAGE, pageEnd } from '../pageEnd';
  import { pinSkeletonWait, SKELETON_DELAY_MS } from './skeleton';

  interface Item {
    title: string;
    sub?: string;
    /** Text mark in the tile, when there is no icon. */
    mark?: string;
    icon?: string;
    /** Tile background; neutral when absent. */
    grad?: string;
    /** false = rounded square tile. */
    round?: boolean;
  }

  interface Chat {
    /** The host's id for the chat; passed back on Send. */
    id: string;
    name: string;
    kind?: string;
    /** Literal text under the name, in place of `kind` (a DM's last seen, a group's description). */
    sub?: string;
    /** Literal text, shown as given: the section it's listed under (Favourites, Direct chats, a community's name);
     *  chats of one section come together, and the list shows a header for each. */
    group?: string;
    grad: string;
    radius?: string;
    /** The chat's picture over `grad` (an uploaded avatar); `grad` alone without one, or while it loads. */
    avatarUrl?: string;
  }

  interface Props {
    /** Resource key (or literal text). */
    title?: string;
    /** Resource key (or literal text). */
    sendLabel?: string;
    /** Resource key (or literal text). */
    previewLabel?: string;
    item?: Item | null;
    /** What's shared isn't known yet: its card loading, nothing to pick till it is. */
    itemLoading?: boolean;
    /** The chats aren't known yet: their rows as skeleton shapes, the search inert. */
    chatsLoading?: boolean;
    chats: Chat[];
    onSend?: (v: { chatId: string; chat: string; message: string }) => void;
    /** Several chats are ticked, then sent to at once (onSendMany), in place of one picked (onSend). */
    multi?: boolean;
    /** Send, in `multi`: the ticked chats' ids (each once, in the order ticked), their names, and the one note for all. */
    onSendMany?: (v: { chatIds: string[]; chats: string[]; message: string }) => void;
    onClose?: () => void;
    /** A back arrow in the header (DialogShell's), to the dialog this one took the place of (by hand, 2026-11-23). */
    onBack?: () => void;
    z?: number;
    /** The host's search: the chats to list for a query (a name, a username, a community …); the picker otherwise
     *  matches `chats` by name and kind. */
    filter?: (query: string) => Chat[];
    /** Resource key (or literal text): what an empty list says when nothing is searched for. */
    emptyLabel?: string;
  }

  let {
    title = 'ui.chatPicker.title',
    sendLabel = 'ui.common.send',
    previewLabel = 'ui.chatPicker.sharing',
    item = null,
    itemLoading = false,
    chatsLoading = false,
    chats,
    onSend,
    multi = false,
    onSendMany,
    onClose,
    onBack,
    z = 90,
    filter,
    emptyLabel = 'ui.chatPicker.noChats',
  }: Props = $props();
  const t = useT();

  let query = $state('');
  let to = $state<Chat | null>(null);
  let message = $state('');
  // multi: the ticked chats (kept while the search changes), and whether the confirm step shows
  let ticked = $state<Chat[]>([]);
  let confirming = $state(false);

  const needle = $derived(query.trim().toLowerCase());
  const list = $derived(
    filter ? filter(query.trim()) : needle ? chats.filter((c) => `${c.name} ${c.kind ?? ''}`.toLowerCase().includes(needle)) : chats,
  );
  // Someone can have thousands of chats, so the list is rendered a page at a time, the next as the end of those comes
  // near (pageEnd); a search starts again from one page. Only the rendering is paged: the search is of every chat.
  let limit = $derived.by(() => {
    void needle;
    return PAGE;
  });
  // whether the list is in sections (the host gave them): a header starts each, in place of "Recent chats"
  const sectioned = $derived(list.some((c) => c.group !== undefined));

  const isTicked = (c: Chat) => ticked.some((x) => x.id === c.id);
  // the ticked chats' names, as the design joins them: "A and B", "A, B and 3 more"
  const tickedNames = $derived(
    ticked.length <= 2
      ? ticked.length === 2
        ? t('ui.chatPicker.twoChats', { first: ticked[0].name, second: ticked[1].name })
        : (ticked[0]?.name ?? '')
      : t('ui.chatPicker.manyChats', { first: ticked[0].name, second: ticked[1].name, count: ticked.length - 2 }),
  );
  // multi's confirm step: the ticked chats as one recipient, with the first one's face
  const recipient = $derived<Chat | null>(multi ? (confirming && ticked.length > 0 ? { ...ticked[0], name: tickedNames } : null) : to);

  function pick(c: Chat) {
    if (multi) {
      ticked = isTicked(c) ? ticked.filter((x) => x.id !== c.id) : [...ticked, c];
      return;
    }
    to = c;
    message = '';
  }

  function back() {
    if (multi) confirming = false;
    else to = null;
  }

  function send() {
    if (multi) {
      if (ticked.length > 0) onSendMany?.({ chatIds: ticked.map((c) => c.id), chats: ticked.map((c) => c.name), message: message.trim() });
      return;
    }
    if (to) onSend?.({ chatId: to.id, chat: to.name, message: message.trim() });
  }
</script>

{#snippet tile()}
  <span
    class="item-tile"
    class:graded={!!item?.grad}
    style:border-radius={item?.round === false ? '10px' : 'var(--radius-pill)'}
    style:background={item?.grad || 'var(--overlay-2)'}
  >
    {#if item?.icon}<span class="item-icon" style:mask="var(--icon-{item.icon}) center/contain no-repeat"></span>{:else}{item?.mark ?? ''}{/if}
  </span>
{/snippet}

{#snippet face(chat: Chat)}
  <span
    class="face"
    style:border-radius={chat.radius ?? '50%'}
    style:background={chat.avatarUrl ? `${cssUrl(chat.avatarUrl)} center/cover no-repeat, ${chat.grad}` : chat.grad}
  ></span>
{/snippet}

<DialogShell {title} width={460} height="min(600px,100%)" flush={true} {z} {onBack} {onClose}>
  <div class="picker">
    {#if !recipient}
      <div class="top">
        {#if itemLoading}
          <div class="item" style:--skeleton-delay="{SKELETON_DELAY_MS}ms" {@attach pinSkeletonWait} aria-busy="true">
            <span class="status" role="status">{t('ui.common.loading')}</span>
            <span class="item-tile" style:border-radius="var(--radius-pill)" style:background="var(--overlay-2)" aria-hidden="true"></span>
            <span class="item-text" aria-hidden="true"
              ><span class="item-title"><span class="sk" style:width="55%"></span></span><span class="item-sub"><span class="sk" style:width="35%"></span></span></span
            >
          </div>
        {:else if item}
          <div class="item">
            {@render tile()}
            <span class="item-text"><span class="item-title clip">{item.title}</span><span class="item-sub clip">{item.sub ?? ''}</span></span>
          </div>
        {/if}
        <div class="search" inert={itemLoading || chatsLoading}><Field placeholder={t('ui.chatPicker.searchChats')} value={query} onInput={(e) => (query = e.currentTarget.value)} onClear={() => (query = '')} showShortcut={false} /></div>
      </div>
      <div class="list" inert={itemLoading} role="listbox" aria-label={t('ui.chatPicker.chats')} aria-multiselectable={multi}>
        {#if !sectioned || chatsLoading}<span class="list-label">{t(needle ? 'ui.chatPicker.results' : 'ui.chatPicker.recentChats')}</span>{/if}
        {#if chatsLoading}
          <!-- the rows as they'll be, their face, name and kind as shapes -->
          <div class="rows-loading" style:--skeleton-delay="{SKELETON_DELAY_MS}ms" {@attach pinSkeletonWait} aria-busy="true">
            {#if !itemLoading}<span class="status" role="status">{t('ui.common.loading')}</span>{/if}
            {#each [55, 70, 45, 62, 50, 66] as width, i (i)}
              <div class="chat loading" aria-hidden="true">
                <span class="sk face-sk"></span>
                <span class="chat-text"><span class="chat-name"><span class="sk" style:width="{width}%"></span></span><span class="chat-kind"><span class="sk" style:width="30%"></span></span></span>
              </div>
            {/each}
          </div>
        {:else}
        {#each list.slice(0, limit) as chat, i}
          {#if sectioned && chat.group !== list[i - 1]?.group}<span class="list-label">{chat.group}</span>{/if}
          {@const on = multi && isTicked(chat)}
          <div class="chat" onclick={() => pick(chat)} role="option" aria-selected={on} tabindex="0">
            {@render face(chat)}
            <span class="chat-text"><span class="chat-name">{chat.name}</span><span class="chat-kind">{chat.sub ?? chat.kind ?? ''}</span></span>
            {#if multi}
              <span class="tick" class:on aria-hidden="true"><span class="tick-icon"></span></span>
            {:else}
              <span class="chevron" data-oc-flip=""></span>
            {/if}
          </div>
        {/each}
        {#if list.length > limit}<div {@attach pageEnd(limit, (next) => (limit = next))}></div>{/if}
        {#if needle && list.length === 0}<span class="empty">{t('ui.chatPicker.noMatches', { query })}</span>
        {:else if list.length === 0}<span class="empty">{t(emptyLabel)}</span>{/if}
        {/if}
      </div>
      {#if multi}
        <div class="next" inert={itemLoading}>
          <span class="ticked-names">{ticked.length > 0 ? tickedNames : t('ui.chatPicker.pickSome')}</span>
          <Button label={t('ui.chatPicker.next', { count: ticked.length })} variant="primary" disabled={ticked.length === 0} onClick={() => (confirming = ticked.length > 0)} />
        </div>
      {/if}
    {:else}
      <div class="confirm">
        <div class="recipient">
          <IconButton variant="ghost" icon="back" label="ui.chatPicker.chooseAnother" onClick={back} />
          {@render face(recipient)}
          <span class="chat-text"><span class="sending-to">{t('ui.chatPicker.sendingTo')}</span><span class="chat-name">{recipient.name}</span></span>
        </div>
        <div class="preview">
          <span class="preview-label">{t(previewLabel)}</span>
          <div class="item-row">
            {@render tile()}
            <span class="item-text"><span class="item-title wrap">{item?.title ?? ''}</span><span class="item-sub wrap">{item?.sub ?? ''}</span></span>
          </div>
        </div>
        <TextArea value={message} placeholder="ui.chatPicker.messagePlaceholder" help="" maxLength={500} minHeight={76} onInput={(e) => (message = e.currentTarget.value)} />
      </div>
      <div class="actions">
        <Button label="ui.common.back" variant="secondary" onClick={back} />
        <Button label={sendLabel} variant="primary" onClick={send} />
      </div>
    {/if}
  </div>
</DialogShell>

<style lang="scss">
  @use '../styles/mixins' as *;

  /* lays nothing out: inert while the item loads */
  .search {
    display: contents;
  }

  /* itemLoading: a shape in a piece of the item's text's place, on its line */
  .sk {
    display: inline-block;
    max-width: 100%;
    height: 10px;
    border-radius: 5px;
    vertical-align: middle;
    @include skeleton-shape;
  }

  .rows-loading {
    display: contents;
  }

  .chat.loading {
    pointer-events: none;
    cursor: default;
  }

  .sk.face-sk {
    flex: none;
    width: 36px;
    height: 36px;
    border-radius: 50%;
  }

  .status {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .picker {
    min-height: 0;
    /* the shell's grid column would otherwise grow to a long unbroken line (a link) */
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .top {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: var(--space-12);
    padding: var(--space-16) var(--space-16) var(--space-8);
  }

  .item,
  .preview {
    padding: var(--space-12) var(--space-14);
    border-radius: var(--radius-md);
    background: var(--overlay-1);
  }

  .item,
  .item-row {
    display: flex;
    align-items: center;
    gap: var(--space-12);
  }

  .item-tile {
    flex: none;
    width: 32px;
    height: 32px;
    @include flex-center;
    font: 700 14px/1 var(--font-sans);
    color: var(--ink-2);

    &.graded {
      color: #0b0b10;
    }
  }

  .item-icon {
    display: block;
    width: 16px;
    height: 16px;
    background: currentColor;
  }

  .item-text,
  .chat-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .item-title {
    font: var(--weight-semibold) var(--text-base) / 1.2 var(--font-sans);
    color: var(--ink);
  }

  .item-sub {
    font: var(--weight-regular) text-size(12px) / 1.2 var(--font-mono);
    color: var(--ink-4);
  }

  .clip {
    @include truncate;
  }

  .wrap {
    line-height: 1.3;
    overflow-wrap: anywhere;
  }

  .list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: var(--space-4) var(--space-10) var(--space-16);
  }

  .list-label {
    padding: 10px 8px 8px;
    font: var(--weight-semibold) var(--text-sm) / 1 var(--font-mono);
    letter-spacing: 0.08em;
    /* the host's section names (Group chats, a community's name) read as the design's labels */
    text-transform: uppercase;
    color: var(--ink-4);
  }

  .chat {
    display: flex;
    align-items: center;
    gap: var(--space-12);
    min-height: 56px;
    padding: 0 var(--space-10);
    border-radius: var(--radius-md);
    cursor: pointer;

    &:hover {
      background: var(--overlay-1);
    }
  }

  .face {
    flex: none;
    width: 36px;
    height: 36px;
  }

  .chat-name {
    font: var(--weight-semibold) var(--text-md) / 1.1 var(--font-sans);
    color: var(--ink);
    @include truncate;
    @include glyph-room;
  }

  .chat-kind,
  .sending-to {
    font: var(--weight-regular) text-size(12px) / 1 var(--font-sans);
    color: var(--ink-4);
  }

  .chevron {
    @include icon(chevron-right, 16px, var(--ink-4));
  }

  .tick {
    flex: none;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    @include flex-center;
    box-shadow: inset 0 0 0 1.5px var(--ink-4);

    &.on {
      background: var(--accent);
      box-shadow: none;
    }
  }

  .tick-icon {
    width: 11px;
    height: 11px;
    background: var(--on-accent);
    mask: var(--icon-check) center/contain no-repeat;
    opacity: 0;

    .on & {
      opacity: 1;
    }
  }

  .next {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-12);
    padding: var(--space-14) var(--space-22);
    border-top: 1px solid var(--line-1);
  }

  .ticked-names {
    flex: 1;
    min-width: 0;
    font: var(--weight-medium) var(--text-sm) / 1.3 var(--font-sans);
    color: var(--ink-3);
    @include truncate;
  }

  .empty {
    padding: 24px 12px;
    text-align: center;
    font: var(--weight-regular) var(--text-md) / 1.5 var(--font-sans);
    color: var(--ink-4);
  }

  .confirm {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: var(--space-16);
    padding: var(--space-16);
  }

  .recipient {
    display: flex;
    align-items: center;
    gap: var(--space-12);
  }

  .preview {
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
  }

  .preview-label {
    font: var(--weight-semibold) text-size(11px) / 1 var(--font-mono);
    letter-spacing: 0.08em;
    color: var(--ink-4);
  }

  .actions {
    flex: none;
    display: flex;
    justify-content: flex-end;
    gap: var(--space-8);
    padding: var(--space-12) var(--space-16) var(--space-16);
    border-top: 1px solid var(--line-1);
  }
</style>
