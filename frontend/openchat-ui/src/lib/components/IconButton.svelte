<!-- Square icon-only button. variant: surface (tinted) | ghost (bare until hover; `pressed` keeps the tint for open menus/panels)
     | accent | overlay (smaller, ringed, for use on covers). `state` forces a look for specimens.
     icon: any name from icons.css, or a legacy alias (userPlus). The accessible name falls back to a label derived from the icon. -->
<script lang="ts">
  import { useT } from '../i18n';
  // legacy aliases → canonical names in lib/icons.js
  const ALIASES: Record<string, string> = { userPlus: 'invite' };
  // glyphs that point along the reading direction; mirrored under dir="rtl" via [data-oc-flip]
  const DIRECTIONAL = new Set(['arrow', 'back', 'chevron-right', 'chevrons-right', 'exit', 'forward', 'reply', 'send']);
  // default accessible names (resource keys) for common glyphs
  const LABELS: Record<string, string> = { back: 'ui.common.back', close: 'ui.common.close', more: 'ui.common.moreOptions', kebab: 'ui.common.moreOptions', search: 'ui.common.search', plus: 'ui.common.add', userPlus: 'ui.iconButton.addMembers', copy: 'ui.common.copy', share: 'ui.common.share', edit: 'ui.common.edit', settings: 'ui.common.settings', bell: 'ui.iconButton.notifications', send: 'ui.common.send', menu: 'ui.iconButton.menu' };

  interface Props {
    icon: string;
    variant?: 'surface' | 'ghost' | 'accent' | 'overlay';
    state?: 'default' | 'hover' | 'focus' | 'active';
    pressed?: boolean;
    /** md: 34px (--control-md), the default; lg: 38px (--control-header), a 20px icon, where the button stands alone in a header. Not for `overlay`. */
    size?: 'md' | 'lg';
    label?: string;
    /** A short count over its top corner ("12", "999+"), read out after its label. */
    badge?: string;
    onClick?: () => void;
  }

  let { icon, variant = 'surface', state: look = 'default', pressed = false, size = 'md', label = '', badge = '', onClick }: Props = $props();

  const t = useT();

  // a role=button div: Enter and Space press it, as they would a button (as RoundIconButton does)
  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick?.();
    }
  }

  const name = $derived(t(label || LABELS[icon] || icon.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase())));
</script>

<div class="box" class:accent={variant === 'accent'} class:lg={size === 'lg'}>
  <div class="button {variant} {look}" class:pressed class:lg={size === 'lg'} onclick={onClick} {onkeydown} role="button" tabindex="0" aria-label={badge ? `${name} (${badge})` : name} title={name}>
    <span class="icon" style:mask="var(--icon-{ALIASES[icon] ?? icon}) center/contain no-repeat" data-oc-flip={DIRECTIONAL.has(icon) ? '' : undefined}></span>
  </div>
  {#if badge}<span class="count" aria-hidden="true">{badge}</span>{/if}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .count {
    position: absolute;
    top: -6px;
    inset-inline-end: -6px;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    box-sizing: border-box;
    @include flex-center;
    border-radius: 9px;
    background: var(--accent);
    font: var(--weight-bold) 10px / 1 var(--font-sans);
    color: var(--on-accent);
    pointer-events: none;
  }

  .box {
    position: relative;
    flex: none;
    width: 34px;
    height: 34px;
    display: inline-flex;

    &.accent {
      width: 36px;
      height: 36px;
    }
  }

  .button {
    --ring: none;
    @include flex-center;
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: var(--radius-md);
    cursor: pointer;
    box-shadow: var(--ring);
  }

  .focus {
    --ring: 0 0 0 3px var(--accent-dim);
  }

  .active {
    --ring: inset 0 2px 6px rgba(0, 0, 0, 0.32);
    transform: scale(0.94);
  }

  .icon {
    flex: none;
    width: 17px;
    height: 17px;
    background: var(--ink-2);
  }

  .surface {
    background: var(--overlay-1);
  }

  .ghost {
    background: transparent;

    &.hover .icon,
    &.pressed .icon {
      background: var(--ink);
    }
  }

  .surface:hover,
  .surface.hover,
  .ghost:hover,
  .ghost.hover,
  .ghost.pressed {
    background: var(--btn-hover);
  }

  .button.accent {
    width: 36px;
    height: 36px;
    background: var(--accent);

    .icon {
      background: var(--on-accent);
    }

    &:hover,
    &.hover {
      background: var(--accent-hover);
    }
  }

  /* one size up (--control-header), the icon in proportion */
  .box.lg,
  .button.lg {
    width: var(--control-header);
    height: var(--control-header);
  }

  .button.lg .icon {
    width: 20px;
    height: 20px;
  }

  .overlay {
    flex: initial;
    width: 30px;
    height: 30px;
    border-radius: var(--radius-sm);
    background: var(--card-2);
    box-shadow: inset 0 0 0 1px var(--line-2), var(--ring);

    &.default,
    &.hover {
      box-shadow: inset 0 0 0 1px var(--line-2);
    }

    /* the hover tint over the button's own surface: on its own it's see-through, and a cover is
       under it */
    &:hover,
    &.hover {
      background: linear-gradient(var(--btn-hover), var(--btn-hover)), var(--card-2);
    }

    .icon {
      flex: initial;
      width: 16px;
      height: 16px;
      background: var(--ink-3);
    }
  }
</style>
