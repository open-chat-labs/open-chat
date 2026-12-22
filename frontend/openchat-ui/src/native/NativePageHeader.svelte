<!-- Native page header (native design notes §1, §2): back, a title or an avatar + name + sub line, and trailing icon
     buttons in touch-target cells (44pt iOS, 48dp Android). Back is a chevron on iOS and an arrow on Android, the
     kebab horizontal dots on iOS and vertical on Android (both from the root's data-os). It pads the top by the safe
     area. size="lg" is a tab root's title row ("Chats": 21px extra-bold, no back). With an avatar it's the
     conversation's header: the avatar, name and sub line open the details (onTitleClick), and `divider` draws the
     hairline the messages scroll under. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { useT } from '../lib/i18n';
  import SkeletonText from '../lib/components/SkeletonText.svelte';
  import type { NativeHeaderAction } from './types';

  interface Props {
    /** Resource key (or literal text): the page title, or the name beside the avatar. */
    title: string;
    /** The title (a user's name) is still loading: Skeleton's shimmer in its place, read as "Loading…". */
    titleLoading?: boolean;
    /** Resource key (or literal text): the line under the name (a status, a member count). */
    sub?: string;
    /** The chat's messages disappear after a while: a timer and `label` ("1 day") on the second line, `hint` in full as
        its tooltip. Resource keys (or literal text). */
    disappearing?: { label: string; hint: string };
    /** Resource key (or literal text): a pill right after the title (a token page's price), as PageHeader's. */
    titleTag?: string;
    /** Marks right after the title (a person's badges); plain ones, as the title is a button with onTitleClick. */
    titleMarks?: Snippet;
    /** md: a pushed page's 17px title. lg: a tab root's 21px title, without back. */
    size?: 'md' | 'lg';
    /** The avatar before the name (the conversation's header): an Avatar or TokenAvatar, about 36px. */
    avatar?: Snippet;
    onBack?: () => void;
    /** Resource key (or literal text). */
    backLabel?: string;
    /** Makes the title (with its avatar and sub line) a button: the conversation's details. */
    onTitleClick?: () => void;
    /** Resource key (or literal text): the title button's accessible name, when it says more than the title. */
    titleLabel?: string;
    /** Trailing icon buttons, before the kebab. */
    actions?: NativeHeaderAction[];
    /** Shows the kebab last; gets the button, to anchor a menu to. */
    onMore?: (anchor: HTMLElement) => void;
    /** Resource key (or literal text). */
    moreLabel?: string;
    /** A hairline under the header. */
    divider?: boolean;
    /** Trailing content before the icon buttons (a custom button, a badge). */
    children?: Snippet;
  }

  let {
    title, titleLoading = false, sub = '', disappearing, titleTag, titleMarks, size = 'md', avatar, onBack, backLabel = 'ui.common.back', onTitleClick, titleLabel = '', actions = [],
    onMore, moreLabel = 'ui.common.moreOptions', divider = false, children,
  }: Props = $props();
  const t = useT();

  const back = $derived(size === 'md' ? onBack : undefined);
</script>

{#snippet heading()}
  {#if avatar}{@render avatar()}{/if}
  <span class="text">
    {#if titleLoading}<SkeletonText />{:else if titleTag || titleMarks}<span class="title-line"
        ><span class="title">{t(title)}</span>{#if titleTag}<span class="tag">{t(titleTag)}</span>{/if}{@render titleMarks?.()}</span
      >{:else}<span class="title">{t(title)}</span>{/if}
    {#if disappearing}<span class="sub-line"
        >{#if sub}<span class="sub">{t(sub)}</span>{/if}<span class="sub timer" title={t(disappearing.hint)}
          ><span class="timer-icon"></span>{t(disappearing.label)}</span
        ></span
      >{:else if sub}<span class="sub">{t(sub)}</span>{/if}
  </span>
{/snippet}

<header class="header {size}" class:person={!!avatar} class:no-back={!back} class:divider>
  {#if back}
    <button type="button" class="cell" aria-label={t(backLabel)} onclick={back}><span class="back-icon"></span></button>
  {/if}
  {#if onTitleClick}
    <button type="button" class="heading" aria-label={titleLabel ? t(titleLabel) : undefined} onclick={onTitleClick}>{@render heading()}</button>
  {:else}
    <div class="heading">{@render heading()}</div>
  {/if}
  {#if children}{@render children()}{/if}
  {#each actions as action (action.icon + action.label)}
    <button type="button" class="cell" class:live={action.live} aria-label={t(action.label)} onclick={(e) => action.onClick(e.currentTarget)}>
      <span class="action-icon" style:mask="var(--icon-{action.icon}) center/contain no-repeat"></span>
    </button>
  {/each}
  {#if onMore}
    <button type="button" class="cell" aria-label={t(moreLabel)} aria-haspopup="menu" onclick={(e) => onMore(e.currentTarget)}><span class="more-icon"></span></button>
  {/if}
</header>

<style lang="scss">
  @use '../lib/styles/mixins' as *;

  .header {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: var(--safe-top) 8px 6px 4px;
    color: var(--ink);

    &.no-back {
      padding-inline-start: 16px;
    }

    // a tab root: the title row under the status bar
    &.lg {
      gap: 4px;
      padding: calc(var(--safe-top) + 8px) 8px 0 20px;
    }

    // the conversation's header
    &.person {
      gap: 2px;
      padding: var(--safe-top) 2px 8px 4px;
    }

    &.divider {
      box-shadow: inset 0 -1px 0 var(--line-1);
    }
  }

  .cell {
    flex: none;
    width: var(--touch-target);
    height: var(--touch-target);
    @include flex-center;
    padding: 0;
    border: 0;
    border-radius: var(--radius-circle);
    background: none;
    color: var(--ink);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  // the call going on here, which this button joins
  .cell.live {
    background: color-mix(in oklch, var(--status-online) 18%, transparent);
    color: var(--status-online);
    animation: ocCallPulse 1.8s ease-out 3;

    @include reduced-motion {
      animation: none;
    }
  }

  // back: a chevron on iOS, an arrow on Android; both point against the reading direction
  .back-icon {
    @include icon(chevron-right, 22px);
    transform: rotate(180deg);

    &:dir(rtl) {
      transform: none;
    }

    :global([data-os='android']) & {
      mask: var(--icon-back) center/contain no-repeat;
      transform: none;

      &:dir(rtl) {
        transform: scaleX(-1);
      }
    }
  }

  .action-icon {
    width: 22px;
    height: 22px;
    background: currentColor;
  }

  // kebab: horizontal dots on iOS, vertical on Android
  .more-icon {
    @include icon(more, 20px);

    :global([data-os='android']) & {
      mask: var(--icon-kebab) center/contain no-repeat;
    }
  }

  .heading {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;

    &:is(button) {
      cursor: pointer;
    }

    // a tab root's title row is a touch target tall with or without buttons beside it (the
    // prototype's rows all carry its icons' 44/48px), so every root's title sits at the same height
    .lg & {
      min-height: var(--touch-target);
    }
  }

  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .title {
    font: var(--weight-bold) var(--text-xl) / 1.2 var(--font-sans);
    @include truncate;

    .lg & {
      font: 800 text-size(21px) / 1.15 var(--font-sans);
      letter-spacing: -0.01em;
    }

    .person & {
      font: var(--weight-bold) var(--text-lg) / 1.2 var(--font-sans);
    }
  }

  // the title with its pill (a token's price) or marks, which never shrink
  .title-line {
    display: flex;
    align-items: center;
    gap: var(--space-8);
    min-width: 0;
  }

  .tag {
    flex: none;
    height: 22px;
    padding: 0 var(--space-8);
    border-radius: var(--radius-pill);
    display: inline-flex;
    align-items: center;
    background: var(--overlay-2);
    font: var(--weight-medium) text-size(12px) / 1 var(--font-mono);
    color: var(--ink-3);
  }

  .sub {
    font: var(--weight-medium) text-size(12px) / 1.2 var(--font-sans);
    color: var(--ink-4);
    @include truncate;
  }

  // the line under the name with the disappearing messages' timer after it, which never shrinks
  .sub-line {
    display: flex;
    align-items: center;
    gap: var(--space-8);
    min-width: 0;
  }

  .timer {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: var(--space-4);
  }

  .timer-icon {
    @include icon(timer, 12px);
  }
</style>
