<!-- Person / bot / webhook row for member lists and pickers, or the "invite" call-to-action row.
     Right side, in priority: actionLabel button, activity (typing dots / "now" / "2m"), badge, an icon affordance, else a kebab.
     icon "toggle" is a round add/check picker and tints the whole row while selected. -->
<script lang="ts">
  import { useT } from '../i18n';
  import { cssUrl } from '../cssUrl';
  import { AVATAR_GRADIENTS } from './Avatar.svelte';
  import UserBadges from './UserBadges.svelte';
  import type { BadgeData } from '../userBadges';

  const ICONS = {
    check: 'check',
    plus: 'plus',
    close: 'close',
    chevron: 'chevron-right',
    star: 'star',
    message: 'chat',
  };

  const GRADIENTS = {
    // a person's, chat's or community's swatch is Avatar's, as everywhere (one gradient per name)
    ...AVATAR_GRADIENTS,
    rose: 'linear-gradient(140deg,#FF6B8B,#C13584)',
    slate: 'linear-gradient(140deg,#8E9BB3,#5A6478)',
  };

  interface Props {
    /** The person's / bot's name (data). For variant "invite" it's the call to action: resource key (or literal text). */
    title: string;
    /** Members: a handle (mono). Bots: a description (prose, two lines). */
    subtitle?: string;
    variant?: 'member' | 'bot' | 'webhook' | 'invite';
    /** Role chip next to the name. Resource key (or literal text). */
    /** A role id (OWNER, ADMIN, MODERATOR, MEMBER, YOU, LAPSED, BLOCKED, BOT: shown translated) or a resource key / literal text. */
    tag?: string;
    /** Your own row: adds a YOU chip. */
    isYou?: boolean;
    color?: keyof typeof GRADIENTS;
    /** Photo URL over the gradient. */
    image?: string;
    online?: boolean;
    /** Ring around the online dot; match the surface behind. */
    ringColor?: string;
    /** "typing" (animated dots), "now", or a short "2m"-style time since active. */
    activity?: string;
    icon?: '' | 'toggle' | keyof typeof ICONS;
    selected?: boolean;
    disabled?: boolean;
    /** Dimmed avatar and name (e.g. pending). */
    muted?: boolean;
    /** Resource key (or literal text); counts render as they are. */
    badge?: string;
    /** Row hover colour, for raised surfaces where the default is too faint. */
    hoverBg?: string;
    /** Defaults to onClick. */
    onIcon?: () => void;
    /** Names the icon for a screen reader and on hover. Resource key (or literal text). */
    iconLabel?: string;
    /** Resource key (or literal text). */
    actionLabel?: string;
    onAction?: () => void;
    showMenu?: boolean;
    onMenu?: () => void;
    onClick?: () => void;
    /** Their badges after the name: Diamond, streak and CHIT earned, as UserBadges medallions; null for none. */
    userBadges?: BadgeData | null;
    /** They're the current user's own badges (the year celebration finds and pops them). */
    userBadgesMine?: boolean;
  }

  let {
    title,
    subtitle = '',
    variant = 'member',
    tag = '',
    isYou = false,
    color = 'violet',
    image = '',
    online = false,
    ringColor = 'var(--card)',
    activity = '',
    icon = '',
    selected = false,
    disabled = false,
    muted = false,
    badge = '',
    hoverBg = '',
    onIcon,
    iconLabel = '',
    actionLabel = '',
    onAction,
    showMenu = true,
    onMenu,
    onClick,
    userBadges = null,
    userBadgesMine = false,
  }: Props = $props();
  // role tags are ids ('OWNER', 'YOU' …) that hosts compare against; only the displayed text is translated
  const TAGS: Record<string, string> = {
    OWNER: 'ui.memberRow.tags.owner',
    ADMIN: 'ui.memberRow.tags.admin',
    MODERATOR: 'ui.memberRow.tags.moderator',
    MEMBER: 'ui.memberRow.tags.member',
    YOU: 'ui.memberRow.you',
    LAPSED: 'ui.memberRow.tags.lapsed',
    BLOCKED: 'ui.memberRow.tags.blocked',
    BOT: 'ui.memberRow.tags.bot',
  };
  const t = useT();

  const invite = $derived(variant === 'invite');
  const toggle = $derived(icon === 'toggle');

  // the row's own buttons sit inside it: a click on one doesn't also reach the row's onClick
  const only = (fn?: () => void) => (e: MouseEvent) => {
    e.stopPropagation();
    fn?.();
  };
</script>

<div
  class="member"
  class:disabled
  class:picked={toggle && selected}
  style:--row-hover={hoverBg && !disabled ? hoverBg : null}
  onclick={onClick}
  role="button"
  tabindex="0"
>
  {#if invite}
    <span class="invite-tile"><span class="invite-icon"></span></span>
  {:else}
    <span class="avatar" class:square={variant === 'bot' || variant === 'webhook'} class:muted style:background={GRADIENTS[color] ?? GRADIENTS.violet}>
      {#if image}
        <span class="photo" style:background="{cssUrl(image)} center/cover no-repeat"></span>
      {/if}
      {#if online}
        <span class="online" style:box-shadow="0 0 0 2px {ringColor}"></span>
      {/if}
      {#if variant === 'webhook'}
        <span class="hook" title={t('ui.memberRow.webhook')}><span class="hook-icon"></span></span>
      {/if}
    </span>
  {/if}
  <div class="body">
    <div class="name-line">
      <span class="name" class:invite class:muted>{invite ? t(title) : title}</span>
      {#if userBadges && !invite}
        <span class="user-badges"><UserBadges {...userBadges} size="xs" mine={userBadgesMine} /></span>
      {/if}
      {#if tag}
        <span class="chip">{t(TAGS[tag] ?? tag)}</span>
      {/if}
      {#if isYou}
        <span class="chip you">{t('ui.memberRow.you')}</span>
      {/if}
    </div>
    {#if subtitle}
      <span class="subtitle" class:prose={variant === 'bot'}>{subtitle}</span>
    {/if}
  </div>
  {#if actionLabel}
    <span class="action" onclick={only(onAction)} role="button" tabindex="0">
      <span class="action-icon"></span>
      <span class="action-label">{t(actionLabel)}</span>
    </span>
  {/if}
  {#if activity === 'typing'}
    <span class="typing" title={t('ui.memberRow.typing')}><span class="dots">{#each [0, 1, 2] as d}<span class="typing-dot" style:animation-delay="{d * 0.15}s"></span>{/each}</span></span>
  {:else if activity}
    <span class="activity" class:now={activity === 'now'}>{activity === 'now' ? t('ui.memberRow.now') : activity}</span>
  {/if}
  {#if badge}
    <span class="badge">{t(badge)}</span>
  {/if}
  {#if toggle && !disabled}
    <span class="toggle" class:selected><span class="toggle-icon"></span></span>
  {/if}
  {#if icon && icon !== 'toggle'}
    <span class="icon-button" class:selected onclick={only(onIcon ?? onClick)} role="button" tabindex="0" aria-label={iconLabel ? t(iconLabel) : undefined} title={iconLabel ? t(iconLabel) : undefined}>
      <span class="icon" style:mask="var(--icon-{ICONS[icon] ?? 'chevron-right'}) center/contain no-repeat"></span>
    </span>
  {/if}
  {#if showMenu && !invite && !actionLabel && !icon && !badge}
    <span class="kebab" onclick={only(onMenu)} role="button" tabindex="0">
      <span class="kebab-icon"></span>
    </span>
  {/if}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .user-badges {
    flex: none;
    display: inline-flex;
    margin-inline-start: var(--space-4);
  }

  .member {
    --row-hover: var(--overlay-1);
    width: 100%;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: var(--space-12);
    padding: var(--space-8) var(--space-8);
    border-radius: var(--radius-md);
    background: transparent;
    cursor: pointer;

    &.picked {
      --row-hover: color-mix(in srgb, var(--accent) 12%, transparent);
      background: color-mix(in srgb, var(--accent) 8%, transparent);
    }

    &.disabled {
      --row-hover: transparent;
      opacity: 0.55;
      cursor: default;
    }

    &:hover {
      background: var(--row-hover);
    }
  }

  .invite-tile {
    flex: none;
    @include flex-center;
    width: 38px;
    height: 38px;
    border-radius: var(--radius-md);
    background: var(--accent-soft);
    box-shadow: inset 0 0 0 1px var(--accent-dim);
  }

  .invite-icon,
  .action-icon {
    background: var(--accent);
    mask: var(--icon-invite) center/contain no-repeat;
  }

  .invite-icon {
    width: 18px;
    height: 18px;
  }

  .avatar {
    position: relative;
    flex: none;
    width: 38px;
    height: 38px;
    border-radius: var(--radius-pill);

    &.square {
      border-radius: var(--radius-md);
    }

    &.muted {
      opacity: 0.7;
    }
  }

  .photo {
    position: absolute;
    inset: 0;
    border-radius: inherit;
  }

  .online {
    position: absolute;
    inset-inline-end: -1px;
    inset-block-end: -1px;
    width: 11px;
    height: 11px;
    border-radius: var(--radius-pill);
    background: var(--status-online);
  }

  .hook {
    position: absolute;
    inset-inline-end: -5px;
    inset-block-end: -5px;
    @include flex-center;
    width: 18px;
    height: 18px;
    border-radius: var(--radius-pill);
    background: var(--card);
    box-shadow: inset 0 0 0 1px var(--line-2);
  }

  .hook-icon {
    @include icon(hook, 11px, var(--accent), $flex: null);
  }

  .body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .name-line {
    display: flex;
    align-items: center;
    gap: var(--space-6);
    min-width: 0;
  }

  .name {
    font: var(--weight-semibold) var(--text-base) / 1.25 var(--font-sans);
    color: var(--ink);
    @include truncate;

    &.muted {
      color: var(--ink-2);
    }

    &.invite {
      color: var(--accent);
    }
  }

  .chip {
    flex: none;
    padding: 2px var(--space-6);
    border-radius: var(--radius-pill);
    background: var(--overlay-2);
    font: var(--weight-semibold) var(--text-2xs) / 1.3 var(--font-mono);
    letter-spacing: var(--tracking-wide);
    color: var(--ink-3);

    &.you {
      background: var(--accent-soft);
      color: var(--accent-bright);
    }
  }

  /* members show a handle in mono; bots describe themselves in prose */
  .subtitle {
    font: var(--weight-regular) var(--text-xs) / 1.4 var(--font-mono);
    color: var(--ink-4);
    @include truncate;

    &.prose {
      font-family: var(--font-sans);
      font-size: var(--text-sm);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      white-space: normal;
    }
  }

  .action {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-6);
    padding: var(--space-6) var(--space-8);
    border-radius: var(--radius-sm);
    cursor: pointer;

    &:hover {
      background: var(--accent-soft);
    }
  }

  .action-icon {
    width: 15px;
    height: 15px;
  }

  .action-label {
    font: var(--weight-semibold) var(--text-md) / 1 var(--font-sans);
    color: var(--accent);
    white-space: nowrap;
  }

  .typing {
    flex: none;
    display: flex;
    align-items: center;
    padding: 0 var(--space-2);
  }

  .dots {
    display: flex;
    gap: 3px;
  }

  .typing-dot {
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: var(--accent-bright);
    animation: ocTypingDot 1.2s infinite ease-in-out;
  }

  .activity {
    flex: none;
    font: var(--weight-medium) var(--text-sm) / 1 var(--font-sans);
    color: var(--ink-4);

    &.now {
      font-weight: var(--weight-semibold);
      color: var(--status-online);
    }
  }

  .badge {
    flex: none;
    padding: 2px var(--space-8);
    border-radius: var(--radius-pill);
    background: var(--overlay-2);
    font: var(--weight-semibold) var(--text-2xs) / 1.4 var(--font-mono);
    letter-spacing: var(--tracking-wide);
    color: var(--ink-4);
  }

  .toggle {
    flex: none;
    @include flex-center;
    width: 26px;
    height: 26px;
    border-radius: var(--radius-pill);
    background: var(--overlay-2);
    box-shadow: inset 0 0 0 1px var(--line-2);

    &.selected {
      background: var(--accent);
      box-shadow: inset 0 0 0 1px var(--accent);
    }
  }

  .toggle-icon {
    width: 14px;
    height: 14px;
    background: var(--ink-2);
    mask: var(--icon-plus) center/contain no-repeat;

    .toggle.selected & {
      background: var(--on-accent);
      mask: var(--icon-check) center/contain no-repeat;
    }
  }

  .icon-button {
    flex: none;
    @include flex-center;
    width: 28px;
    height: 28px;
    border-radius: var(--radius-sm);
    background: transparent;
    cursor: pointer;

    &.selected {
      background: var(--accent);
    }

    &:hover {
      background: var(--overlay-2);
    }
  }

  .icon {
    width: 16px;
    height: 16px;
    background: var(--ink-3);

    .icon-button.selected & {
      background: var(--on-accent);
    }
  }

  .kebab {
    flex: none;
    @include flex-center;
    width: 26px;
    height: 26px;
    border-radius: var(--radius-sm);

    &:hover {
      background: var(--overlay-2);
    }
  }

  .kebab-icon {
    @include icon(kebab, 15px, var(--ink-3), $flex: null);
  }
</style>
