<!-- Header above a conversation: avatar, name (opens details), presence or "Public · N members", your status icons
     (favourite / muted / @everyone muted), call buttons, extra action icons, the ⋯ menu and an optional side-panel toggle.
     The menu defaults to the standard actions per kind, worded from the current state (favourite, muted). The item with id
     "leave" calls onLeave; other items without onSelect report their `id` (else their label) via onMenu. Channel Invite only
     shows with canInvite. Actions are matched by id, never by label text. With `search` open, search in the chat takes
     the buttons' place (by hand, 2026-12-03, the design's 3a): the header on the raised surface, the name keeping its
     place, a field growing out of where the buttons were, the match count at its end, Previous (older), Next (newer) and
     Close after it, and the side panel toggle staying last. Enter is the previous (older) match, Shift+Enter the next,
     Escape closes. The host searches (`search.onInput`) and says how it stands (`search.status`). -->
<script lang="ts" module>
  /** How the search in a chat stands: nothing to count yet, searching, the match shown of how many, or none found. */
  export type HeaderSearchStatus =
    | { kind: 'idle' }
    | { kind: 'searching' }
    | { kind: 'matches'; current: number; total: number }
    | { kind: 'none' };

  /** Search in this chat, drawn in the header in place of its buttons while `open`. */
  export type HeaderSearch = {
    open: boolean;
    /** How many times the host has asked for it: each new one puts the caret in the field, open already or not. */
    asked?: number;
    /** What's typed. */
    query: string;
    status: HeaderSearchStatus;
    onInput: (query: string) => void;
    /** The previous (older) match: the up arrow and Enter. */
    onOlder: () => void;
    /** The next (newer) match: the down arrow and Shift+Enter. */
    onNewer: () => void;
    /** The close button and Escape. */
    onClose: () => void;
  };
</script>

<script lang="ts">
  import { useT } from '../../lib/i18n';
  import { onMount, tick } from 'svelte';
  import type { MenuItem } from '../../lib/types';
  import Avatar from '../../lib/components/Avatar.svelte';
  import Badge from '../../lib/components/Badge.svelte';
  import IconButton from '../../lib/components/IconButton.svelte';
  import Menu from '../../lib/components/Menu.svelte';
  import SkeletonText from '../../lib/components/SkeletonText.svelte';
  import UserBadges from '../../lib/components/UserBadges.svelte';
  import type { BadgeData } from '../../lib/userBadges';

  const mask = (name: string) => `var(--icon-${name}) center/contain no-repeat`;
  // built-in menu labels are resource keys; onMenu reports an item's id
  const K = 'ui.conversationHeader.menu.';
  type ActionItem = MenuItem & { id?: string };

  /** `label`: the button's accessible name and tooltip, a resource key (or literal text); IconButton's own for the
      icon without it. `dot`: an unread dot on its corner (unread pinned messages, say), which its name says too. */
  type Action = string | { icon: string; label?: string; dot?: boolean; minVw?: number; maxVw?: number; onPress?: () => void };

  interface Props {
    title: string;
    kind?: 'user' | 'group' | 'channel';
    color?: 'violet' | 'blue' | 'teal' | 'amber' | 'plum';
    /** The chat's picture over its colour (Avatar's `url`); the colour alone without it. */
    avatarUrl?: string;
    online?: boolean;
    verified?: boolean;
    /** Overrides the second line ("Online", or "Public · 248 members" for groups and channels): resource key (or literal text). */
    presence?: string;
    /** The chat's messages disappear after a while: a timer and `label` ("1 day") on the second line, `hint` in full as
        its tooltip. Resource keys (or literal text). */
    disappearing?: { label: string; hint: string };
    visibility?: 'Public' | 'Private';
    memberCount?: number;
    openDetails?: () => void;
    /** Tooltip and accessible name for the name area: resource key (or literal text). */
    titleHint?: string;
    /** Chevron after the name: the name opens the group itself. */
    titleChevron?: boolean;
    /** The name (a DM's user's) is still loading: Skeleton's shimmer in its place and on the avatar, read as "Loading…". */
    titleLoading?: boolean;
    /** The chat itself is still loading (by hand, 2026-12-02): the avatar, the name and the line under it are Skeleton's
        shimmer, at the same height, the name area opens nothing, and no statuses, badge, chevron, call, actions or menu
        show (the chat says which it has); only the panel toggle, when given. */
    loading?: boolean;
    statusFav?: boolean;
    /** true, or the mute duration ('8h' | '1w') for the tooltip. */
    statusMuted?: boolean | '8h' | '1w';
    statusEveryone?: boolean;
    /** Flips the favourite item's wording; defaults to statusFav. */
    isFavourite?: boolean;
    /** Channels: show Invite. */
    canInvite?: boolean;
    /** Replaces the default menu; give items an `id` to be told which was picked ("leave" calls onLeave). */
    menuItems?: ActionItem[];
    showMenu?: boolean;
    showCall?: boolean;
    /** Resource key (or literal text). */
    callLabel?: string;
    /** The call button's icon: a video call's camera, or a phone for joining a voice call. */
    callIcon?: 'video' | 'phone';
    onCall?: () => void;
    /** Shows the voice call button beside the call button. */
    onVoiceCall?: () => void;
    /** Extra icon buttons before the menu; strings are icon names wired through actionHandlers. An object may carry its
        label and an unread dot. */
    actions?: Action[];
    actionHandlers?: Record<string, () => void>;
    onLeave?: () => void;
    /** The picked item's id (or label when it has none): favourite, unfavourite, copyUrl, mute, unmute, muteEveryone,
     *  unmuteEveryone, block, delete, invite. */
    onMenu?: (id: string) => void;
    onTogglePanel?: () => void;
    panelOpen?: boolean;
    /** Search in this chat: while open, it takes the buttons' place. */
    search?: HeaderSearch;
    /** Users only: their badges after the name: Diamond, streak and CHIT earned, as UserBadges chips; null for none. */
    userBadges?: BadgeData | null;
    /** They're the current user's own badges (the year celebration finds and pops them). */
    userBadgesMine?: boolean;
  }

  let {
    title,
    kind = 'user',
    color = 'violet',
    avatarUrl,
    online = false,
    verified = false,
    presence = '',
    disappearing,
    visibility,
    memberCount = 0,
    openDetails,
    titleHint,
    titleChevron = false,
    titleLoading = false,
    loading = false,
    statusFav = false,
    statusMuted = false,
    statusEveryone = false,
    isFavourite,
    canInvite = false,
    menuItems,
    showMenu = true,
    showCall = true,
    callLabel = 'ui.conversationHeader.videoCall',
    callIcon = 'video',
    onCall,
    onVoiceCall,
    actions = ['search'],
    actionHandlers = {},
    onLeave,
    onMenu,
    onTogglePanel,
    panelOpen = false,
    search,
    userBadges = null,
    userBadgesMine = false,
  }: Props = $props();
  const t = useT();

  let menuOpen = $state(false);
  let menuBox = $state<HTMLDivElement>();
  let vw = $state(typeof window === 'undefined' ? 1920 : window.innerWidth);

  const channel = $derived(kind === 'channel');
  const many = $derived(kind === 'channel' || kind === 'group');
  const user = $derived(kind === 'user');
  const privateChat = $derived(visibility === 'Private');

  const items = $derived.by(() => {
    const fav = isFavourite ?? statusFav;
    const favourite: ActionItem = fav
      ? { id: 'unfavourite', label: K + 'removeFromFavourites', mask: mask('heart'), variant: 'regular' }
      : { id: 'favourite', label: K + 'addToFavourites', mask: mask('heart'), variant: 'regular' };
    const copyUrl: ActionItem = { id: 'copyUrl', label: K + 'copyUrl', mask: mask('link'), variant: 'regular' };
    const mute: ActionItem = statusMuted
      ? { id: 'unmute', label: K + 'unmuteNotifications', mask: mask('bell'), variant: 'regular' }
      : { id: 'mute', label: K + 'muteNotifications', mask: mask('bell-off'), variant: 'regular' };
    const muteEveryone: ActionItem = statusEveryone
      ? { id: 'unmuteEveryone', label: K + 'unmuteEveryone', mask: mask('at'), variant: 'regular' }
      : { id: 'muteEveryone', label: K + 'muteEveryone', mask: mask('at'), variant: 'regular' };
    const base: ActionItem[] =
      menuItems ??
      (channel
        ? [
            ...(canInvite ? [{ id: 'invite', label: K + 'invite', mask: mask('invite') }] : []),
            favourite,
            copyUrl,
            { id: 'leave', label: K + 'leaveChannel', mask: mask('exit'), variant: 'danger' as const },
          ]
        : kind === 'group'
          ? [favourite, copyUrl, mute, muteEveryone, { id: 'leave', label: K + 'leaveGroup', mask: mask('exit'), variant: 'danger' as const }]
          : [
              favourite,
              copyUrl,
              mute,
              { id: 'block', label: K + 'blockUser', mask: mask('ban'), variant: 'danger' as const },
              { id: 'delete', label: K + 'deleteChat', mask: mask('trash'), variant: 'danger' as const },
            ]);
    return base.map((it) => ({
      ...it,
      label: t(it.label),
      onSelect: () => {
        menuOpen = false;
        if (it.onSelect) it.onSelect();
        // dialogs are rendered by the host so their fixed layout isn't trapped in this column
        else if (it.id === 'leave') onLeave?.();
        else onMenu?.(it.id ?? it.label);
      },
    }));
  });

  const searching = $derived(!loading && search?.open === true);
  // the header's width: under 480px, searching leaves the avatar without the name (no container
  // query: its layout containment would trap the ⋯ menu's z-index in the header)
  let headerWidth = $state(0);
  const cramped = $derived(headerWidth > 0 && headerWidth < 480);
  let searchInput = $state<HTMLInputElement>();
  let searchFocused = $state(false);

  let searchBox = $state<HTMLElement>();
  // the button that opened the search (the search action), focused again as the user closes it
  let opener: HTMLElement | undefined;
  // the user closed it (Close, Escape): not the host (going to another chat, where focus stays
  // where the user clicked)
  let closedByUser = false;

  function closeSearch() {
    closedByUser = true;
    search?.onClose();
  }

  // the caret goes into the field as it opens, and each time it's asked for while open; as the user
  // closes it, focus goes back to where it was (else the field, gone inert, drops it to the page)
  let wasOpen = false;
  let lastAsked: number | undefined;
  $effect(() => {
    const open = searching;
    const asked = search?.asked;
    if (open && (!wasOpen || asked !== lastAsked)) {
      if (!wasOpen) {
        const active = document.activeElement;
        opener = active instanceof HTMLElement && active !== document.body ? active : undefined;
        closedByUser = false;
      }
      void tick().then(() => searchInput?.focus());
    } else if (!open && wasOpen) {
      const active = document.activeElement;
      const lost = active === null || active === document.body || (searchBox?.contains(active) ?? false);
      if (closedByUser && lost && opener?.isConnected) opener.focus();
      opener = undefined;
      closedByUser = false;
    }
    wasOpen = open;
    lastAsked = asked;
  });

  const searchCount = $derived.by(() => {
    const status = search?.status;
    if (status?.kind === 'matches') return t('ui.conversationHeader.search.count', { current: status.current + 1, total: status.total });
    if (status?.kind === 'none') return t('ui.conversationHeader.search.noMatches');
    return '';
  });

  // on the whole search: Escape from the field or its buttons; Enter only in the field (the
  // buttons' own Enter presses them); neither while an IME composes
  function searchKey(e: KeyboardEvent) {
    if (search === undefined || e.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeSearch();
    } else if (e.key === 'Enter' && e.target === searchInput) {
      e.preventDefault();
      if (e.shiftKey) search.onNewer();
      else search.onOlder();
    }
  }

  const shownActions = $derived(
    actions
      .map((a) => (typeof a === 'string' ? { icon: a } : a))
      .filter((a) => (a.minVw == null || vw >= a.minVw) && (a.maxVw == null || vw < a.maxVw))
      .map((a) => ({ ...a, onPress: a.onPress ?? actionHandlers[a.icon] })),
  );

  onMount(() => {
    const away = (e: MouseEvent) => {
      if (menuOpen && menuBox && !menuBox.contains(e.target as Node)) menuOpen = false;
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !menuOpen) return;
      e.preventDefault(); // keeps an enclosing dialog open
      menuOpen = false;
    };
    document.addEventListener('click', away, true);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('click', away, true);
      document.removeEventListener('keydown', esc);
    };
  });
</script>

<svelte:window bind:innerWidth={vw} />

<div class="header" class:searching bind:clientWidth={headerWidth} data-oc-header>
  {#if loading}
    <div class="identity loading">
      <div class="avatar"><Avatar size={42} shape={kind === 'group' ? 'squircle' : 'circle'} online={false} loading /></div>
      <div class="names">
        <div class="line"><SkeletonText width="160px" /></div>
        <div class="line"><span class="presence"><SkeletonText width="110px" /></span></div>
      </div>
    </div>
  {:else}
  <div class="identity" class:searching class:cramped onclick={openDetails} role="button" tabindex="0" aria-label={titleHint ? t(titleHint) : undefined} title={titleHint ? t(titleHint) : undefined}>
    <div class="avatar"><Avatar size={42} shape={kind === 'group' ? 'squircle' : 'circle'} {color} url={avatarUrl} online={online && user} loading={titleLoading} /></div>
    <div class="names">
      <div class="line">
        {#if titleLoading}
          <SkeletonText />
        {:else}
          <span class="title">{channel ? '#' : ''}{title}</span>
        {/if}
        {#if verified}
          <span class="badge"><Badge variant="verified" label="ui.exploreCommunities.verified" /></span>
        {/if}
        {#if userBadges && user && !titleLoading}
          <span class="badge"><UserBadges {...userBadges} variant="chips" mine={userBadgesMine} /></span>
        {/if}
        {#if statusFav || statusMuted || statusEveryone}
          <span class="statuses">
            {#if statusFav}
              <span class="status fav" title={t('ui.conversationHeader.inFavourites')}></span>
            {/if}
            {#if statusMuted}
              <span class="status muted" title={t(statusMuted === '8h' ? 'ui.conversationHeader.mutedFor8h' : statusMuted === '1w' ? 'ui.conversationHeader.mutedFor1w' : 'ui.conversationHeader.muted')}></span>
            {/if}
            {#if statusEveryone}
              <span class="status everyone" title={t('ui.conversationHeader.everyoneMuted')}></span>
            {/if}
          </span>
        {/if}
        {#if titleChevron}
          <span class="chevron"></span>
        {/if}
      </div>
      <div class="line">
        {#if many && visibility}
          <span class="lock" class:private={privateChat}></span>
        {/if}
        <span class="presence" class:online={online && user}>{presence ? t(presence) : many ? t('ui.conversationHeader.membersLine', { visibility: visibility ?? 'Public', count: memberCount, n: memberCount }) : online ? t('ui.conversationHeader.online') : ''}</span>
        {#if disappearing}
          <span class="timer" title={t(disappearing.hint)}><span class="timer-icon"></span>{t(disappearing.label)}</span>
        {/if}
      </div>
    </div>
  </div>
  {/if}
  <div class="stage" class:searching>
  <div class="actions" class:hidden={searching} aria-hidden={searching ? 'true' : undefined} inert={searching}>
    {#if showCall && !loading}
      {#if onVoiceCall}
        <div class="slot" title={t('ui.conversationHeader.voiceCall')}><IconButton variant="ghost" size="lg" icon="phone" label="ui.conversationHeader.voiceCall" onClick={onVoiceCall} /></div>
      {/if}
      <div class="slot" data-oc-call title={t(callLabel)}><IconButton variant="ghost" size="lg" icon={callIcon} label={callLabel} onClick={onCall} /></div>
    {/if}
    {#each loading ? [] : shownActions as action}
      <div class="slot action">
        <IconButton variant="ghost" size="lg" icon={action.icon} label={action.dot ? t('ui.conversationHeader.actionNew', { label: t(action.label ?? '') }) : action.label} onClick={action.onPress} />
        {#if action.dot}<span class="dot"></span>{/if}
      </div>
    {/each}
    {#if showMenu && !loading}
      <div class="menu-anchor" bind:this={menuBox}>
        <div class="menu-button" onclick={() => (menuOpen = !menuOpen)} role="presentation">
          <IconButton variant="ghost" size="lg" pressed={menuOpen} icon="more" />
        </div>
        {#if menuOpen}
          <div class="popover">
            <Menu {items} />
          </div>
        {/if}
      </div>
    {/if}
  </div>
  {#if search !== undefined && !loading}
    <div class="search" class:open={searching} bind:this={searchBox} onkeydown={searchKey} role="search" aria-hidden={searching ? undefined : 'true'} inert={!searching}>
      <div class="field" class:focused={searchFocused}>
        <span class="field-icon" aria-hidden="true"></span>
        <input
          bind:this={searchInput}
          value={search.query}
          oninput={(e) => search.onInput(e.currentTarget.value)}
          onfocus={() => (searchFocused = true)}
          onblur={() => (searchFocused = false)}
          placeholder={t('ui.conversationHeader.search.placeholder')}
          aria-label={t('ui.conversationHeader.search.placeholder')}
          autocomplete="off"
          spellcheck="false" />
        <span class="count" class:none={search.status.kind === 'none'} aria-live="polite">{searchCount}</span>
      </div>
      <div class="search-buttons">
        <IconButton variant="ghost" size="lg" icon="chevron-up" label="ui.conversationHeader.search.older" onClick={search.onOlder} />
        <IconButton variant="ghost" size="lg" icon="chevron-down" label="ui.conversationHeader.search.newer" onClick={search.onNewer} />
        <IconButton variant="ghost" size="lg" icon="close" label="ui.conversationHeader.search.close" onClick={closeSearch} />
      </div>
    </div>
  {/if}
  </div>
  {#if onTogglePanel}
  <div class="end">
      <span class="gap" aria-hidden="true"></span>
      <div
        class="panel-toggle"
        class:open={panelOpen}
        onclick={onTogglePanel}
        aria-label={t(panelOpen ? 'ui.conversationHeader.hidePanel' : 'ui.conversationHeader.showPanel')}
        role="button"
        tabindex="0"
        title={t(panelOpen ? 'ui.conversationHeader.hidePanel' : 'ui.conversationHeader.showPanel')}
        aria-pressed={panelOpen}
      >
        <span class="panel-icon"></span>
      </div>
  </div>
  {/if}
</div>

<style lang="scss">
  .header {
    width: 100%;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: var(--space-12);
    padding: var(--space-12) var(--space-14);
    background: var(--surface-1);
    border-block-end: 1px solid var(--line-1);
    transition: background var(--duration-base) ease;
  }

  // searching: the raised surface, while the field takes the buttons' place
  .header.searching {
    background: var(--surface-2);
  }

  .identity {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--space-12);
    padding: var(--space-6) var(--space-12) var(--space-6) var(--space-6);
    margin: calc(var(--space-6) * -1) 0 calc(var(--space-6) * -1) calc(var(--space-6) * -1);
    border-radius: var(--radius-lg);
    cursor: pointer;
  }

  // the name keeps its place, giving the field the room the buttons had
  .identity.searching {
    flex: 0 1 auto;
    max-width: 44%;
    min-width: calc(42px + var(--space-6) + var(--space-12));
    overflow: hidden;
  }

  // too narrow for the name beside the field: the avatar alone
  .identity.searching.cramped .names {
    display: none;
  }

  .identity.loading {
    cursor: default;
  }

  .identity:not(.loading):hover {
    background: var(--overlay-1);
  }

  .avatar,
  .slot {
    flex: none;
    display: flex;
  }

  .action {
    position: relative;
  }

  .dot {
    position: absolute;
    top: 6px;
    inset-inline-end: 6px;
    width: 8px;
    height: 8px;
    border-radius: var(--radius-pill);
    background: var(--accent);
    box-shadow: 0 0 0 2px var(--surface-1);
    pointer-events: none;
  }

  .names {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .line {
    display: flex;
    align-items: center;
    gap: var(--space-6);
    min-width: 0;
  }

  .title {
    font: var(--weight-bold) var(--text-base) / 1.2 var(--font-sans);
    color: var(--ink);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .badge {
    flex: none;
    display: grid;
    grid-template-columns: max-content;
  }

  .statuses {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-4);
    margin-inline-start: var(--space-2);
  }

  .status {
    flex: none;
    width: 14px;
    height: 14px;
    background: var(--ink-3);
  }

  .status.fav {
    background: var(--accent);
    mask: var(--icon-heart-filled) center/contain no-repeat;
  }

  .status.muted {
    mask: var(--icon-bell-off) center/contain no-repeat;
  }

  .status.everyone {
    mask: var(--icon-at-off) center/contain no-repeat;
  }

  .chevron {
    flex: none;
    width: 14px;
    height: 14px;
    background: var(--ink-3);
    mask: var(--icon-chevron-down) center/contain no-repeat;
  }

  .lock {
    flex: none;
    width: 13px;
    height: 13px;
    background: var(--status-online);
    mask: var(--icon-lock-open) center/contain no-repeat;
  }

  .lock.private {
    background: var(--status-danger);
    mask: var(--icon-lock) center/contain no-repeat;
  }

  .presence {
    font: var(--weight-regular) var(--text-sm) / 1.2 var(--font-sans);
    color: var(--ink-3);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .presence.online {
    color: var(--status-online);
  }

  .timer {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: var(--space-4);
    font: var(--weight-regular) var(--text-sm) / 1.2 var(--font-sans);
    color: var(--ink-3);
    white-space: nowrap;
  }

  .timer-icon {
    width: 13px;
    height: 13px;
    background: currentColor;
    mask: var(--icon-timer) center/contain no-repeat;
  }

  // the buttons, and the search drawn over them; the stage takes the room the name leaves once searching
  .stage {
    position: relative;
    flex: none;
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    height: var(--control-header);

    // in a narrow header the field keeps room to type in, the name giving way down to the avatar
    &.searching {
      flex: 1;
      min-width: min(300px, calc(100% - 132px));
    }
  }

  .actions {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-6);
    transition:
      opacity var(--duration-fast) var(--ease-out),
      transform var(--duration-base) var(--ease-out);

    &.hidden {
      position: absolute;
      inset: 0;
      opacity: 0;
      transform: translateX(10px);
      pointer-events: none;
    }
  }

  .end {
    flex: none;
    display: flex;
    align-items: center;
  }

  .search {
    position: absolute;
    inset: 0;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-6);
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--duration-fast) var(--ease-out);

    &.open {
      opacity: 1;
      pointer-events: auto;
    }
  }

  // grows out of where the buttons were
  .field {
    flex: 0 1 auto;
    min-width: 0;
    width: var(--control-header);
    height: var(--control-header);
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: var(--space-8);
    padding: 0 var(--space-12);
    border-radius: var(--radius-md);
    background: var(--field);
    box-shadow: inset 0 0 0 1px var(--line-2);
    overflow: hidden;
    transition:
      width 260ms var(--ease-out),
      box-shadow var(--duration-fast) ease;

    .open & {
      width: 100%;
    }

    &.focused {
      box-shadow: inset 0 0 0 1.5px var(--accent);
    }
  }

  .field-icon {
    flex: none;
    width: 16px;
    height: 16px;
    background: var(--ink-3);
    mask: var(--icon-search) center/contain no-repeat;
  }

  input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0;
    border: 0;
    outline: none;
    background: transparent;
    font: var(--weight-regular) var(--text-md) / 1 var(--font-sans);
    color: var(--ink);

    &::placeholder {
      color: var(--ink-4);
    }

    // the field draws the focus
    &:focus,
    &:focus-visible {
      outline: none;
      box-shadow: none;
    }
  }

  // a steady width and same-width digits, so the field doesn't move as the count changes
  .count {
    flex: none;
    min-width: 7ch;
    text-align: end;
    font: var(--weight-medium) var(--text-xs) / 1 var(--font-mono);
    font-variant-numeric: tabular-nums;
    color: var(--ink-4);
    white-space: nowrap;

    &.none {
      color: var(--status-warning);
    }
  }

  // after the field, a beat later
  .search-buttons {
    flex: none;
    display: flex;
    align-items: center;
    gap: 2px;
    opacity: 0;
    transform: translateX(6px);
    transition:
      opacity var(--duration-fast) var(--ease-out),
      transform var(--duration-base) var(--ease-out);

    .open & {
      opacity: 1;
      transform: none;
      transition-delay: 90ms;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .header,
    .actions,
    .search,
    .field,
    .search-buttons {
      transition: opacity 120ms linear;
    }
  }

  .menu-anchor {
    position: relative;
    display: flex;
  }

  .menu-button {
    flex: none;
    display: inline-flex;
  }

  .popover {
    position: absolute;
    top: calc(100% + 6px);
    inset-inline-end: 0;
    z-index: var(--z-modal);
  }

  .gap {
    flex: none;
    width: var(--space-10);
  }

  .panel-toggle {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--control-header);
    height: var(--control-header);
    border-radius: var(--radius-md);
    background: transparent;
    cursor: pointer;
  }

  .panel-toggle.open,
  .panel-toggle:hover {
    background: var(--btn-hover);
  }

  .panel-icon {
    width: 20px;
    height: 20px;
    background: var(--ink-2);
    mask: var(--icon-panel) center/contain no-repeat;
  }

  .open .panel-icon {
    background: var(--ink);
  }
</style>
