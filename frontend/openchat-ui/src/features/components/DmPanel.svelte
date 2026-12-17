<!-- Side panel for a direct chat: cover (⋯ opens menuItems), big avatar and name (open the profile), Mute and Favourite pills,
     member-since / CHIT / about cards, the per-chat settings and Block. Mute and favourite apply at once and roll back with an
     error if the host rejects; Block asks first and waits for the host. Favourite and Block are hidden without callbacks. -->
<script lang="ts">
  import { useT } from '../../lib/i18n';
  import { untrack, type ComponentProps, type Snippet } from 'svelte';
  import type { MenuItem, MuteKey } from '../../lib/types';
  import DetailSection from '../../lib/components/DetailSection.svelte';
  import DmChatSettings from './DmChatSettings.svelte';
  import { Optimistic } from '../../lib/behaviours/optimistic.svelte';
  import Menu from '../../lib/components/Menu.svelte';
  import PanelCover from '../../lib/components/PanelCover.svelte';
  import Pill from '../../lib/components/Pill.svelte';
  import SkeletonText from '../../lib/components/SkeletonText.svelte';
  import { pinSkeletonWait } from '../../lib/components/skeleton';
  import { AVATAR_GRADIENTS } from '../../lib/components/Avatar.svelte';
  import UserBadges from '../../lib/components/UserBadges.svelte';
  import type { BadgeData } from '../../lib/userBadges';

  const MUTE_SPANS: { key: MuteKey; label: string; tile: string }[] = [
    { key: '8h', label: 'ui.mute.for8h', tile: 'ui.mute.muted8h' },
    { key: '1w', label: 'ui.mute.for1w', tile: 'ui.mute.muted1w' },
    { key: 'always', label: 'ui.mute.untilOn', tile: 'ui.mute.muted' },
  ];
  const GRADIENTS = {
    // a person's, chat's or community's swatch is Avatar's, as everywhere (one gradient per name)
    ...AVATAR_GRADIENTS,
    rose: 'linear-gradient(140deg,#ff7a9c,#d6336c)',
    slate: 'linear-gradient(140deg,#8a93a6,#3b4252)',
  };

  type Settings = ComponentProps<typeof DmChatSettings>;

  interface Props {
    title: string;
    handle?: string;
    about?: string;
    /** Rendered in place of `about` when given (the host's formatted bio); `about` still decides whether the section shows. */
    aboutContent?: Snippet;
    color?: keyof typeof GRADIENTS;
    /** CSS background (image URL or gradient) for the avatar; falls back to the colour gradient. */
    avatar?: string;
    online?: boolean;
    /** Their account is suspended: a Suspended tag under the name, and no online dot. */
    suspended?: boolean;
    memberSince: string;
    /** CHIT earned; its card is left out without it (the viewer has turned CHIT off). */
    chit?: string;
    fav?: boolean;
    muted?: MuteKey | null;
    /** The mute lengths offered (all of them by default): a host that can't keep a length leaves it out. */
    muteSpans?: MuteKey[];
    disappearOn?: boolean;
    disappearAfter?: string;
    readReceipts?: boolean;
    cover?: string;
    /** Behind the cover's ⋯; the button only shows when there are items. */
    menuItems?: MenuItem[];
    coverHandlers?: { close?: () => void };
    onMuteChange?: (key: MuteKey | null) => Promise<unknown> | void;
    /** Receives the new state. */
    onToggleFavourite?: (fav: boolean) => Promise<unknown> | void;
    onDisappearChange?: Settings['onDisappearChange'];
    onReadReceiptsChange?: Settings['onReadReceiptsChange'];
    onOpenProfile?: (tab: 'profile') => void;
    /** You have blocked this person (shows Unblock). */
    blocked?: boolean;
    /** Block after the user confirms. Hidden without it. */
    onBlock?: () => Promise<unknown> | void;
    onUnblock?: () => Promise<unknown> | void;
    /** The person's details are still loading (by hand, 2026-12-03): the cover and Close are real and live; the pills,
        Member since's label, This chat and the footer are real but inert (nothing changes meanwhile); the picture, the
        name, the handle and Member since's value are Skeleton's shimmer, after the skeletons' delay. Switching it off
        on the same panel fills it in place. `title` and `memberSince` may be empty meanwhile. */
    loading?: boolean;
    /** Their badges under the handle: Diamond, streak and CHIT earned, as UserBadges chips (md, spelled out); null for none. */
    userBadges?: BadgeData | null;
    /** They're the current user's own badges (the year celebration finds and pops them). */
    userBadgesMine?: boolean;
  }

  let {
    title,
    handle = '',
    about = '',
    aboutContent,
    color = 'violet',
    avatar,
    online = false,
    suspended = false,
    memberSince,
    chit,
    fav = false,
    muted = null,
    muteSpans = ['8h', '1w', 'always'],
    disappearOn = false,
    disappearAfter = '12 hours',
    readReceipts = false,
    cover = '',
    menuItems = [],
    coverHandlers = {},
    onMuteChange,
    onToggleFavourite,
    onDisappearChange,
    onReadReceiptsChange,
    onOpenProfile,
    blocked = false,
    onBlock,
    onUnblock,
    loading = false,
    userBadges = null,
    userBadgesMine = false,
  }: Props = $props();
  const t = useT();

  // optimistic fields (lib/behaviours/optimistic.svelte.ts): latest call wins, a rejected latest call falls back to the
  // host's last accepted value, host changes are followed once nothing is in flight
  const mute = new Optimistic<MuteKey | null>(() => muted);
  const favourite = new Optimistic(() => fav);
  $effect.pre(() => {
    void muted;
    untrack(() => mute.sync());
  });
  $effect.pre(() => {
    void fav;
    untrack(() => favourite.sync());
  });
  const isMuted = $derived(mute.current);
  const isFav = $derived(favourite.current);
  let lastToggle = $state<'mute' | 'fav'>('mute');
  const toggleFailed = $derived(lastToggle === 'mute' ? mute.failed : favourite.failed);
  let menuOpen = $state(false);
  let muteMenu = $state<{ top: number; left: number } | null>(null);
  let blockError = $state<string | null>(null);
  let blockStep = $state<'idle' | 'confirm' | 'busy'>('idle');

  const span = $derived(MUTE_SPANS.find((o) => o.key === isMuted));
  const items = $derived(
    menuItems.map((it) =>
      it.onSelect
        ? {
            ...it,
            onSelect: () => {
              menuOpen = false;
              it.onSelect?.();
            },
          }
        : it,
    ),
  );
  const muteOptions = $derived(
    isMuted
      ? [{ label: 'ui.mute.unmute', key: null }, ...MUTE_SPANS.filter((o) => o.key !== isMuted && muteSpans.includes(o.key)).map((o) => ({ label: o.label, key: o.key }))]
      : MUTE_SPANS.filter((o) => muteSpans.includes(o.key)).map((o) => ({ label: o.label, key: o.key })),
  );

  function setMute(key: MuteKey | null) {
    muteMenu = null;
    lastToggle = 'mute';
    mute.set(key, () => onMuteChange?.(key));
  }

  function toggleFav() {
    if (!onToggleFavourite) return;
    lastToggle = 'fav';
    const next = !isFav;
    favourite.set(next, () => onToggleFavourite(next));
  }

  function cancelBlock() {
    if (blockStep === 'busy') return;
    blockStep = 'idle';
    blockError = null;
  }

  async function confirmBlock() {
    // the host may flip `blocked` before it resolves, so decide from the state the user acted on
    const wasBlocked = blocked;
    const call = wasBlocked ? onUnblock : onBlock;
    if (!call || blockStep === 'busy') return;
    blockStep = 'busy';
    blockError = null;
    try {
      await call();
    } catch {
      blockStep = 'confirm';
      blockError = wasBlocked ? 'ui.dmPanel.unblockFailed' : 'ui.dmPanel.blockFailed';
      return;
    }
    blockStep = 'idle';
  }

  // mute: same pill + span menu as the group side panel, placed under the pill inside the panel
  function openMuteMenu(e: MouseEvent & { currentTarget: HTMLElement }) {
    const el = e.currentTarget, root = el.closest('[data-panel-root]');
    if (!root) return;
    const r = el.getBoundingClientRect(), b = root.getBoundingClientRect();
    muteMenu = { top: r.bottom - b.top + 6, left: Math.max(16, Math.min(r.left - b.left, b.width - 232)) };
  }
</script>

<div class="panel" data-panel-root="true">
  <div class="scroll" onscroll={() => (muteMenu = null)}>
    <div class="cover">
      <PanelCover {cover} actions={['close']} trailActions={items.length ? ['more'] : []} handlers={{ ...coverHandlers, more: () => (menuOpen = !menuOpen) }} />
    </div>
    <div class="body">
      <div class="identity">
        {#if loading}
        <!-- the loading parts wait the skeletons' delay, then fade in (oc-loading-part), each keeping the wait it
             mounted with (pinSkeletonWait): a profile that's there a moment later never flashes them -->
        <div class="avatar placeholder"><span class="loading-picture oc-loading-part" {@attach pinSkeletonWait}><span class="shim"></span></span></div>
        <span class="name oc-loading-part" {@attach pinSkeletonWait}><SkeletonText width="150px" /></span>
        <span class="handle oc-loading-part" {@attach pinSkeletonWait}><SkeletonText width="90px" /></span>
        {:else}
        <div class="avatar" style:background={avatar || (GRADIENTS[color] ?? GRADIENTS.violet)} onclick={() => onOpenProfile?.('profile')} aria-label={t('ui.dmPanel.viewProfile')} role="button" tabindex="0" title={t('ui.dmPanel.viewProfile')}>
          {#if online && !suspended}
            <span class="online"></span>
          {/if}
        </div>
        <span class="name" onclick={() => onOpenProfile?.('profile')} aria-label={t('ui.dmPanel.viewProfile')} role="button" tabindex="0" title={t('ui.dmPanel.viewProfile')}>{title}</span>
        {#if handle}
          <span class="handle">{handle}</span>
        {/if}
        {#if userBadges}
          <span class="user-badges"><UserBadges {...userBadges} variant="chips" size="md" mine={userBadgesMine} /></span>
        {/if}
        {/if}
        {#if suspended && !loading}
          <!-- TODO(design): the Suspended tag isn't in the design export (ChatRow's) -->
          <Pill label="ui.chatRow.suspended" tone="danger" />
        {/if}
        <!-- nothing changes while the person loads: the pills are there, inert -->
        <div class="pills" inert={loading}>
          <span class="pill mute" class:on={!!isMuted} onclick={openMuteMenu} aria-label={t(isMuted ? 'ui.mute.change' : 'ui.mute.muteNotifications')} role="button" tabindex="0" title={t(isMuted ? 'ui.mute.change' : 'ui.mute.muteNotifications')}>
            <span class="pill-icon" style:mask="var(--icon-{isMuted ? 'bell-off' : 'bell'}) center/contain no-repeat"></span>{t(span ? span.tile : 'ui.mute.mute')}
            <span class="pill-divider"></span><span class="caret"></span>
          </span>
          {#if onToggleFavourite}
            <span class="pill fav" class:on={isFav} onclick={toggleFav} role="button" tabindex="0" aria-pressed={isFav}>
              <span class="pill-icon heart"></span>{t(isFav ? 'ui.dmPanel.favourited' : 'ui.dmPanel.favourite')}
            </span>
          {/if}
        </div>
      </div>
      {#if loading}
      <!-- the loaded cards' layout: Member since in its pair (CHIT earned and About come with the profile, if they
           have them) -->
      <div class="cards">
        <div class="pair">
          <div class="cell">{#snippet joining()}<span class="oc-loading-part" {@attach pinSkeletonWait}><SkeletonText width="110px" /></span>{/snippet}<DetailSection label="ui.dmPanel.memberSince" value="" variant="prose" children={joining} /></div>
        </div>
      </div>
      {:else}
      <div class="cards">
        <div class="pair">
          <div class="cell"><DetailSection label="ui.dmPanel.memberSince" value={memberSince} /></div>
          {#if chit !== undefined}
            <div class="cell"><DetailSection label="ui.dmPanel.chitEarned" value={chit} highlight={true} /></div>
          {/if}
        </div>
        {#if about}
          <div class="cell"><DetailSection label="ui.dmPanel.about" value={about} variant="prose" clamp={3} children={aboutContent} /></div>
        {/if}
      </div>
      {/if}
      {#if toggleFailed && blockStep === 'idle'}<span class="error" role="alert">{t('ui.dmPanel.actionFailed')}</span>{/if}
    </div>
  </div>

  <div class="settings" inert={loading}>
    <span class="settings-title">{t('ui.dmPanel.thisChat')}</span>
    <div class="cell"><DmChatSettings peerName={title} {disappearOn} {disappearAfter} {readReceipts} {onDisappearChange} {onReadReceiptsChange} /></div>
  </div>

  {#if blockStep !== 'idle'}
    <div class="footer confirm">
      <span class="confirm-text">{blockError ? t(blockError) : t(blocked ? 'ui.dmPanel.unblockConfirm' : 'ui.dmPanel.blockConfirm', { name: title })}</span>
      <div class="confirm-actions">
        <span class="cancel" onclick={cancelBlock} role="button" tabindex="0">{t('ui.common.cancel')}</span>
        <span class="block" class:busy={blockStep === 'busy'} onclick={confirmBlock} role="button" tabindex="0" aria-disabled={blockStep === 'busy'}
          ><span class="ban"></span>{t(blockStep === 'busy' ? 'ui.dmPanel.working' : blocked ? 'ui.dmPanel.unblockUser' : 'ui.dmPanel.blockUser')}</span
        >
      </div>
    </div>
  {:else if blocked ? onUnblock : onBlock}
    <div class="footer" inert={loading}>
      <span class="block" onclick={() => (blockStep = 'confirm')} role="button" tabindex="0"><span class="ban"></span>{t(blocked ? 'ui.dmPanel.unblockUser' : 'ui.dmPanel.blockUser')}</span>
    </div>
  {/if}

  {#if muteMenu}
    <div class="backdrop mute-backdrop" onclick={() => (muteMenu = null)} aria-hidden="true"></div>
    <div class="mute-menu" style:top="{muteMenu.top}px" style:left="{muteMenu.left}px">
      <span class="mute-title">{t(isMuted ? 'ui.mute.muted' : 'ui.mute.muteFor')}</span>
      {#each muteOptions as o}
        <div class="mute-option" onclick={() => setMute(o.key)} role="button" tabindex="0">{t(o.label)}</div>
      {/each}
    </div>
  {/if}

  {#if menuOpen && items.length > 0}
    <div class="backdrop" onclick={() => (menuOpen = false)} aria-hidden="true"></div>
    <div class="menu">
      <Menu {items} />
    </div>
  {/if}
</div>

<style lang="scss">
  @use '../../lib/styles/mixins' as *;

  .user-badges {
    display: flex;
    justify-content: center;
    margin-top: var(--space-6);
  }

  .panel {
    position: relative;
    width: 100%;
    height: 100%;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: var(--surface-1);
  }

  .scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    display: flex;
    flex-direction: column;
  }

  /* content scrolls instead of squashing: no child of the scroll column may shrink */
  .scroll > :global(*) {
    flex-shrink: 0;
  }

  .cover {
    flex: none;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }

  .cell {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }

  .body {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: var(--space-22);
    padding: 0 var(--space-16) var(--space-22);
    margin-top: -64px;
  }

  .identity {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-6);
    min-width: 0;
  }

  // the person still loading: Skeleton's shimmer in the picture's place (a still tint under reduced motion)
  .avatar.placeholder {
    background: var(--surface-1);
    cursor: default;
  }

  // the picture's shimmer over the avatar's place (opaque: it hides the cover it overlaps), fading in after the delay
  .loading-picture {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    overflow: hidden;
  }

  .shim {
    display: block;
    width: 100%;
    height: 100%;
    @include skeleton-shimmer($under: var(--surface-1));
  }

  .avatar {
    position: relative;
    flex: none;
    width: 128px;
    height: 128px;
    margin-bottom: var(--space-8);
    border-radius: var(--radius-pill);
    box-shadow: 0 0 0 4px var(--surface-1);
    cursor: pointer;
  }

  .online {
    position: absolute;
    bottom: 8px;
    inset-inline-end: 8px;
    width: 18px;
    height: 18px;
    border-radius: var(--radius-pill);
    background: var(--status-online);
    border: 3px solid var(--surface-1);
  }

  .name {
    max-width: 100%;
    font: var(--weight-bold) var(--text-xl) / 1.2 var(--font-sans);
    letter-spacing: var(--tracking-tight);
    color: var(--ink);
    text-align: center;
    text-wrap: pretty;
    cursor: pointer;
  }

  .handle {
    font: var(--weight-medium) var(--text-md) / 1 var(--font-mono);
    color: var(--ink-3);
  }

  .pills {
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: var(--space-8);
    margin-top: var(--space-12);
  }

  .pill {
    --pill-ink: var(--ink-2);
    display: flex;
    align-items: center;
    gap: 7px;
    height: 34px;
    box-sizing: border-box;
    border-radius: var(--radius-pill);
    background: transparent;
    box-shadow: inset 0 0 0 1px var(--line-2);
    font: var(--weight-semibold) var(--text-md) / 1 var(--font-sans);
    color: var(--pill-ink);
    cursor: pointer;
    user-select: none;
  }

  .pill.on {
    --pill-ink: var(--accent-bright);
    background: var(--accent-soft);
    box-shadow: inset 0 0 0 1px var(--accent);
  }

  .pill:hover {
    background: var(--overlay-2);
  }

  .mute {
    padding: 0 9px 0 12px;
  }

  .fav {
    padding: 0 13px 0 12px;
  }

  .pill-icon {
    flex: none;
    width: 14px;
    height: 14px;
    background: var(--pill-ink);
  }

  .pill-icon.heart {
    mask: var(--icon-heart) center/contain no-repeat;
  }

  .pill-divider {
    width: 1px;
    height: 16px;
    margin: 0 2px 0 3px;
    background: var(--line-2);
  }

  .caret {
    flex: none;
    width: 12px;
    height: 12px;
    background: var(--pill-ink);
    mask: var(--icon-chevron-down) center/contain no-repeat;
  }

  .cards {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-6);
  }

  .settings {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: var(--space-10);
    padding: var(--space-8) var(--space-16) var(--space-16);
  }

  .settings-title {
    padding-inline-start: var(--space-4);
    font: var(--weight-semibold) var(--text-xs) / 1 var(--font-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--ink-4);
  }

  .footer {
    flex: none;
    height: 72px;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    padding: 0 var(--space-16);
    border-top: 1px solid var(--line-1);
  }

  .error {
    font: var(--weight-medium) var(--text-sm) / 1.4 var(--font-sans);
    color: var(--status-danger);
  }

  .footer.confirm {
    height: auto;
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-10);
    padding: var(--space-14) var(--space-16);
  }

  .confirm-text {
    font: var(--weight-regular) var(--text-sm) / 1.4 var(--font-sans);
    color: var(--ink-2);
  }

  .confirm-actions {
    display: flex;
    align-items: center;
    gap: var(--space-8);
  }

  .cancel {
    flex: none;
    padding: 0 var(--space-14);
    font: var(--weight-semibold) var(--text-base) / 1 var(--font-sans);
    color: var(--ink-2);
    cursor: pointer;
  }

  .block.busy {
    opacity: 0.6;
    cursor: default;
  }

  .block {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-8);
    height: var(--control-lg);
    border-radius: var(--radius-md);
    background: var(--btn-danger-bg);
    font: var(--weight-semibold) var(--text-base) / 1 var(--font-sans);
    color: var(--status-danger);
    cursor: pointer;
    user-select: none;
  }

  .block:hover {
    background: var(--btn-danger-hover, rgba(240, 68, 56, 0.14));
  }

  .ban {
    width: 15px;
    height: 15px;
    background: var(--status-danger);
    mask: var(--icon-ban) center/contain no-repeat;
  }

  .backdrop {
    position: absolute;
    inset: 0;
    z-index: 40;
  }

  .mute-backdrop {
    z-index: 44;
  }

  .mute-menu {
    position: absolute;
    z-index: 45;
    width: 216px;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: var(--space-8);
    box-sizing: border-box;
    border-radius: var(--radius-md);
    background: var(--surface-2);
    box-shadow:
      inset 0 0 0 1px var(--line-2),
      0 18px 40px rgba(0, 0, 0, 0.5);
  }

  .mute-title {
    padding: var(--space-6) var(--space-8) var(--space-8);
    font: var(--weight-regular) var(--text-xs) / 1.4 var(--font-sans);
    color: var(--ink-4);
  }

  .mute-option {
    display: flex;
    align-items: center;
    min-width: 0;
    padding: var(--space-8);
    border-radius: var(--radius-sm);
    font: var(--weight-medium) var(--text-md) / 1.3 var(--font-sans);
    color: var(--ink-2);
    cursor: pointer;
    user-select: none;
  }

  .mute-option:hover {
    background: var(--overlay-2);
  }

  .menu {
    position: absolute;
    top: 46px;
    inset-inline-end: var(--space-16);
    z-index: 41;
    display: grid;
    grid-template-columns: max-content;
    justify-items: end;
  }
</style>
