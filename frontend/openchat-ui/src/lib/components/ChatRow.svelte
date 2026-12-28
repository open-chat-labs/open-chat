<!-- One chat in the chat list: avatar, title, last message (or typing dots and who's typing / live call), time, unread
     mentions (@) and unread count. A suspended user (`suspended`) has a dimmed avatar with a ban mark and a Suspended tag.
     Row menu (menuItems): right-click opens at the cursor, the kebab (hover / focus only) anchors under itself,
     a touch long-press anchors to the row at the finger, Shift+F10 / Menu key anchors to the row. All share one ContextMenu.
     `titleLoading`: the title (a user's name) is still loading: Skeleton's shimmer in its place (SkeletonText) and on
     the avatar (Avatar's `loading`); read as "Loading…". -->
<script lang="ts">
  import { useT } from '../i18n';
  import { onDestroy, type Snippet } from 'svelte';
  import type { MenuItem } from '../types';
  import Avatar from './Avatar.svelte';
  import ContextMenu from './ContextMenu.svelte';
  import Pill from './Pill.svelte';
  import SkeletonText from './SkeletonText.svelte';
  import UserBadges from './UserBadges.svelte';
  import type { BadgeData } from '../userBadges';

  type Rect = { left: number; right: number; top: number; bottom: number };

  interface Props {
    title: string;
    /** Channels: their community's name, before the title, where a list mixes communities' channels (Favourites). */
    community?: string;
    preview: string;
    /**
     * An icon before the preview, e.g. `forward` when the last message was forwarded; `clock`, the user's own still on
     * its way, and `failed`, theirs not delivered (in the danger colour, as ChatBubble's "Not delivered"). Those three
     * are read out; any other is decoration.
     */
    previewIcon?: string;
    /** The preview's text as the host renders it (markdown, mentions), shown in its place; plain text without it. */
    previewText?: Snippet<[string]>;
    /** The preview's author (a group's latest message's sender) is still loading: a shimmer in place of their name,
        before the preview, which then leaves the name out. */
    previewAuthorLoading?: boolean;
    time: string;
    kind?: 'user' | 'group' | 'channel';
    color?: 'violet' | 'blue' | 'teal' | 'amber' | 'plum';
    /** The avatar's image (an uploaded avatar) over the `color` gradient. */
    avatarUrl?: string;
    liveCall?: '' | 'voice' | 'video';
    unreadCount?: number;
    /** Unread mentions of the user: an @ before the unread count. */
    mentions?: number;
    /** Someone is typing, in place of the preview: the dots, then the text if it's one ("Lucy is typing"). */
    typing?: boolean | string;
    /** A private channel or group: a lock before the title. */
    locked?: boolean;
    pinned?: boolean;
    /** A favourite: a heart before the time (native). */
    fav?: boolean;
    muted?: boolean;
    selected?: boolean;
    /** Users only. */
    verified?: boolean;
    /** Users only. */
    online?: boolean;
    /** Users only: their account is suspended. The avatar dims with a ban mark (no online dot) and the name gets a Suspended tag. */
    suspended?: boolean;
    /** The title (a user's name) is still loading: a shimmer bar in its place and a neutral avatar, read as "Loading…". */
    titleLoading?: boolean;
    menuItems?: MenuItem[];
    onClick?: () => void;
    /** Users only: their badges after the name: Diamond, streak and CHIT earned, as UserBadges medallions; null for none. */
    userBadges?: BadgeData | null;
    /** They're the current user's own badges (the year celebration finds and pops them). */
    userBadgesMine?: boolean;
    /** Their badges open popovers. Off on native, where a tap anywhere on the row opens the chat. */
    userBadgesPopovers?: boolean;
  }

  let {
    title,
    community,
    preview,
    previewIcon,
    previewText,
    previewAuthorLoading = false,
    time,
    kind = 'user',
    color = 'violet',
    avatarUrl,
    liveCall = '',
    unreadCount = 0,
    mentions = 0,
    typing = false,
    locked = false,
    pinned = false,
    fav = false,
    muted = false,
    selected = false,
    verified = false,
    online = false,
    suspended = false,
    titleLoading = false,
    menuItems = [],
    onClick,
    userBadges = null,
    userBadgesMine = false,
    userBadgesPopovers = true,
  }: Props = $props();
  const t = useT();

  let root: HTMLDivElement;
  let kebab = $state<HTMLSpanElement>();
  let hover = $state(false);
  let focused = $state(false);
  let focusVisible = $state(false);
  let touch = $state(false);
  let menu = $state<{ point: { x: number; y: number } | null; anchor: Rect | null; align: 'start' | 'end' } | null>(null);

  // long-press bookkeeping
  let pressTimer: ReturnType<typeof setTimeout> | undefined;
  let pressStart: { x: number; y: number } | null = null;
  let pressFired = false;
  onDestroy(() => clearTimeout(pressTimer));

  // what the preview's icon says to a screen reader, for those that say something
  const PREVIEW_ICON_LABELS: Record<string, string> = {
    forward: 'ui.chatRow.forwarded',
    clock: 'ui.chatRow.sending',
    failed: 'ui.chatRow.notDelivered',
  };
  const previewIconLabel = $derived(previewIcon ? PREVIEW_ICON_LABELS[previewIcon] : undefined);

  const hasMenu = $derived(menuItems.length > 0);
  const showKebab = $derived(hasMenu && !touch && (hover || focused || !!menu));

  const rect = (el: Element): Rect => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
  };

  function openAt(point: { x: number; y: number } | null, anchor: Rect | null, align: 'start' | 'end' = 'end') {
    menu = { point, anchor, align };
  }

  function select(e: MouseEvent) {
    // a long-press must not also open the chat
    if (pressFired) {
      pressFired = false;
      e.stopPropagation();
      return;
    }
    onClick?.();
  }

  function onKey(e: KeyboardEvent) {
    if (!hasMenu || e.target !== root) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick?.();
    } else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      e.preventDefault();
      openAt(null, rect(root));
    }
  }

  // long-press (touch): 500ms hold without moving opens an anchored popover at the finger
  function pointerDown(e: PointerEvent) {
    touch = e.pointerType === 'touch';
    if (!hasMenu || !touch) return;
    const x = e.clientX, y = e.clientY;
    pressStart = { x, y };
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
      pressFired = true;
      const r = rect(root);
      openAt(null, { left: x, right: x, top: r.top, bottom: r.bottom }, 'start');
    }, 500);
  }

  function pointerMove(e: PointerEvent) {
    if (pressStart && Math.hypot(e.clientX - pressStart.x, e.clientY - pressStart.y) > 10) {
      clearTimeout(pressTimer);
      pressStart = null;
    }
  }

  function pointerUp() {
    clearTimeout(pressTimer);
    pressStart = null;
  }

  function contextMenu(e: MouseEvent) {
    if (!hasMenu) return;
    e.preventDefault();
    e.stopPropagation();
    if (touch) {
      if (!menu) {
        clearTimeout(pressTimer);
        pressFired = true;
        const r = rect(root);
        openAt(null, { left: e.clientX, right: e.clientX, top: r.top, bottom: r.bottom }, 'start');
      }
      return;
    }
    openAt({ x: e.clientX, y: e.clientY }, null);
  }

  function toggleMenu(e: MouseEvent) {
    e.stopPropagation();
    e.preventDefault();
    if (menu) menu = null;
    else openAt(null, kebab ? rect(kebab) : rect(root));
  }
</script>

<div
  class="chat-row"
  class:focus-visible={focusVisible}
  bind:this={root}
  onclick={select}
  role="button"
  oncontextmenu={contextMenu}
  onpointerenter={(e) => e.pointerType !== 'touch' && hasMenu && (hover = true)}
  onpointerleave={() => (hover = false)}
  onpointerdown={pointerDown}
  onpointerup={pointerUp}
  onpointercancel={pointerUp}
  onpointermove={pointerMove}
  onfocusin={(e) => {
    if (!hasMenu) return;
    focused = true;
    focusVisible = e.target === root && root.matches(':focus-visible');
  }}
  onfocusout={(e) => {
    if (!root.contains(e.relatedTarget as Node | null)) focused = focusVisible = false;
  }}
  onkeydown={onKey}
  tabindex={hasMenu ? 0 : undefined}
>
  <div class="row" class:menu-open={!!menu}>
    {#if selected}
      <div class="selected"></div>
    {/if}
    <div class="avatar">
      <Avatar size={42} shape={kind === 'group' ? 'squircle' : 'circle'} {color} url={avatarUrl} online={online && kind === 'user'} suspended={suspended && kind === 'user'} loading={titleLoading} />
    </div>
    <div class="body">
      <div class="line">
        {#if locked}<span class="lock" role="img" aria-label={t('ui.chatRow.private')}></span>{/if}
        {#if titleLoading}
          <SkeletonText />
        {:else}
          {#if community}<span class="community" style:min-width="{Math.min(community.length, 6)}ch">{community}</span><span class="crumb">›</span>{/if}
          <span class="title">{kind === 'channel' ? '#' : ''}{title}</span>
        {/if}
        {#if verified && kind === 'user'}
          <span class="verified"></span>
        {/if}
        {#if userBadges && kind === 'user' && !titleLoading}
          <span class="user-badges"><UserBadges {...userBadges} size="xs" mine={userBadgesMine} popovers={userBadgesPopovers} /></span>
        {/if}
        {#if suspended && kind === 'user' && !titleLoading}
          <!-- TODO(design): the Suspended tag and the avatar's mark aren't in the design export -->
          <Pill label="ui.chatRow.suspended" tone="danger" />
        {/if}
        <div class="grow"></div>
        {#if pinned}
          <span class="flag pin"></span>
        {/if}
        {#if fav}
          <span class="flag fav" role="img" aria-label={t('ui.chatRow.favourite')} title={t('ui.chatRow.favourite')}></span>
        {/if}
        {#if muted}
          <span class="flag mute" title={t('ui.chatRow.muted')}></span>
        {/if}
        <span class="time">{time}</span>
      </div>
      <div class="line second">
        {#if typing}
          <div class="typing">
            <span class="dots" aria-hidden={typeof typing === 'string' ? 'true' : undefined}>
              <span class="dot"></span>
              <span class="dot mid"></span>
              <span class="dot dim"></span>
            </span>
            {#if typeof typing === 'string'}<span class="typing-text">{typing}</span>{/if}
          </div>
        {:else if liveCall}
          <span class="call"><span class="call-icon" style:mask="var(--icon-{liveCall === 'video' ? 'video' : 'phone'}) center/contain no-repeat"></span><span class="call-label">{t(liveCall === 'video' ? 'ui.chatRow.videoCallLive' : 'ui.chatRow.voiceCallLive')}</span></span>
        {:else}
          <span class="preview" class:unread={unreadCount > 0}
            >{#if previewIcon}<span
                class="preview-icon"
                class:failed={previewIcon === 'failed'}
                style:mask="var(--icon-{previewIcon}) center/contain no-repeat"
                role={previewIconLabel ? 'img' : undefined}
                aria-label={previewIconLabel ? t(previewIconLabel) : undefined}
                aria-hidden={previewIconLabel ? undefined : 'true'}></span
              >{/if}{#if previewAuthorLoading}<SkeletonText width="64px" />{/if}<span class="preview-text"
                >{#if previewText}{@render previewText(preview)}{:else}{preview}{/if}</span
              ></span>
        {/if}
        {#if mentions > 0}
          <span class="count mention" role="img" aria-label={t('ui.chatRow.mentions', { count: mentions })} title={t('ui.chatRow.mentions', { count: mentions })}>@</span>
        {/if}
        {#if unreadCount > 0}
          <span class="count" class:muted>{unreadCount}</span>
        {/if}
        {#if hasMenu}<span class="kebab-slot" class:shown={showKebab} aria-hidden={showKebab ? undefined : 'true'}
            ><span
              class="kebab"
              bind:this={kebab}
              onclick={toggleMenu}
              aria-label={t('ui.common.more')}
              onpointerdown={(e) => e.stopPropagation()}
              role="button"
              tabindex="-1"
              title={t('ui.common.more')}
              aria-haspopup="menu"
              aria-expanded={!!menu}><span class="kebab-icon"></span></span
            ></span
          >{/if}
      </div>
    </div>
  </div>
  <!-- the menu sits inside the row, so a pick must not also select the row (open the chat) -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="menu-host" onclick={(e) => e.stopPropagation()} onpointerdown={(e) => e.stopPropagation()} onpointerup={(e) => e.stopPropagation()}>
    {#if menu}
      <ContextMenu
        open
        point={menu.point}
        anchor={menu.anchor}
        align={menu.align}
        items={menuItems}
        onClose={() => {
          menu = null;
          hover = false;
        }}
      />
    {/if}
  </div>
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .user-badges {
    flex: none;
    display: inline-flex;
    margin-inline-start: var(--space-4);
  }

  .menu-host {
    display: contents;
  }

  .chat-row {
    position: relative;
    width: 100%;
    outline: none;
    border-radius: var(--radius-lg);

    &.focus-visible {
      box-shadow: 0 0 0 2px var(--accent);
    }
  }

  .row {
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--space-12);
    padding: var(--space-12);
    border-radius: var(--radius-lg);
    background: transparent;
    cursor: pointer;

    &:hover,
    &.menu-open {
      background: var(--overlay-1);
    }
  }

  .selected {
    position: absolute;
    inset: 0;
    border-radius: var(--radius-lg);
    background: var(--overlay-1);
    box-shadow: inset 0 0 0 1px var(--line-1);
  }

  .avatar {
    position: relative;
    flex: none;
  }

  .body {
    position: relative;
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .line {
    display: flex;
    align-items: center;
    gap: var(--space-6);

    &.second {
      min-height: 17px;
    }
  }

  .title {
    font: var(--weight-bold) var(--text-base) / 1.2 var(--font-sans);
    color: var(--ink);
    @include truncate;
  }

  // gives way before the channel's name, down to its first few letters (its min-width)
  .community {
    flex: 0 1000 auto;
    font: var(--weight-medium) var(--text-base) / 1.2 var(--font-sans);
    color: var(--ink-3);
    @include truncate;
  }

  .crumb {
    flex: none;
    color: var(--ink-4);
  }

  .verified {
    @include icon(verified, 16px, var(--status-verified));
  }

  .grow {
    flex: 1;
  }

  .flag {
    flex: none;
    width: 12px;
    height: 12px;
    background: var(--ink-4);
  }

  .pin {
    background: var(--accent);
    mask: var(--icon-pin) center/contain no-repeat;
  }

  .fav {
    width: 11px;
    height: 11px;
    background: var(--accent);
    mask: var(--icon-heart-filled) center/contain no-repeat;
  }

  .lock {
    @include icon(lock, 13px, var(--ink-3));
  }

  .mute {
    mask: var(--icon-bell-off) center/contain no-repeat;
  }

  .time {
    flex: none;
    font: var(--weight-regular) var(--text-xs) / 1 var(--font-mono);
    color: var(--ink-4);
  }

  .typing {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--space-6);
  }

  .dots {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-4);
  }

  // who's typing, in the accent as the composer's typing strip has it
  .typing-text {
    min-width: 0;
    font: var(--weight-medium) var(--text-md) / 1.35 var(--font-sans);
    color: var(--accent-bright);
    @include truncate;
  }

  .dot {
    width: 5px;
    height: 5px;
    border-radius: var(--radius-pill);
    background: var(--accent);

    &.mid {
      background: var(--accent-mid);
    }

    &.dim {
      background: var(--accent-dim);
    }
  }

  .call,
  .preview {
    flex: 1;
    min-width: 0;
    font: var(--weight-regular) var(--text-md) / 1.35 var(--font-sans);
    overflow: hidden;
    white-space: nowrap;
  }

  .call {
    display: flex;
    align-items: center;
    gap: 6px;
    font-weight: 600;
    color: var(--status-online);
  }

  .call-icon {
    flex: none;
    width: 13px;
    height: 13px;
    background: currentColor;
  }

  .call-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .preview {
    display: flex;
    align-items: center;
    gap: 5px;
    color: var(--ink-3);

    &.unread {
      font-weight: 600;
    }
  }

  .preview-icon {
    flex: none;
    width: 13px;
    height: 13px;
    background: currentColor;

    &.failed {
      background: var(--status-danger);
    }
  }

  .preview-text {
    @include truncate;
    min-width: 0;
  }

  // the host's rendering (previewText) takes the line's box: no margins of its own (the app's Markdown is a <p>, whose
  // browser margins made the row 16px taller)
  .preview-text > :global(*) {
    margin: 0;
  }

  // the host's rendering (previewText): a link is text in the row's colour, and a click on it or on a spoiler opens the
  // chat (a spoiler stays hidden in the row)
  .preview-text :global(:is(a, spoiler-span)) {
    color: inherit;
    text-decoration: none;
    pointer-events: none;
  }

  .count {
    flex: none;
    @include flex-center(inline-flex);
    min-width: 18px;
    height: 18px;
    padding: 0 var(--space-4);
    box-sizing: border-box;
    border-radius: var(--radius-pill);
    background: var(--accent);
    color: var(--on-accent);
    font: var(--weight-bold) var(--text-xs) / 1 var(--font-sans);

    // a muted chat's unread count: grey, as Badge's muted count
    &.muted {
      background: var(--overlay-2);
      color: var(--ink-3);
    }
  }

  .kebab-slot {
    flex: none;
    display: flex;
    justify-content: flex-end;
    height: 18px;
    align-items: center;
    overflow: visible;
    width: 0px;
    margin-inline-start: calc(var(--space-6) * -1);
    opacity: 0;
    pointer-events: none;
    transition:
      width 180ms cubic-bezier(0.2, 0.8, 0.2, 1),
      margin 180ms cubic-bezier(0.2, 0.8, 0.2, 1),
      opacity 160ms ease;

    &.shown {
      width: 14px;
      margin-inline-start: var(--space-4);
      opacity: 1;
      pointer-events: auto;
    }
  }

  .kebab {
    flex: none;
    width: 24px;
    height: 24px;
    margin-inline-end: -8px;
    border-radius: var(--radius-sm);
    @include flex-center;
    background: transparent;
    cursor: pointer;

    .menu-open &,
    &:hover {
      background: var(--overlay-2);
    }
  }

  .kebab-icon {
    @include icon(kebab, 14px, var(--ink-3), $flex: null);
  }
</style>
