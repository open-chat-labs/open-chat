<!-- The over-the-air update's row (native design, OTA Update Options 3a): 48px at the top of the bottom chrome, right
     above the tab bar. While the update downloads: "Updating OpenChat", the percentage, and a 2px accent line growing
     along the top edge. Once it's all here: "Update ready" with a Reload pill, which stays until it's pressed. Same
     height for both, so nothing moves between them.
     It takes room rather than floating: its height is `--update-row`, which the host sets on the native root
     (UPDATE_ROW_HEIGHT open, 0px closed) and `--tab-bar-h` counts in, so whatever sits over the tab bar (the screens,
     the FAB, a sheet peeking up, toasts, the call pill) moves up with it. Registered here as a length, it opens and
     closes over 0.32s (none with reduced motion). Its `role="status"` text is always in the page, set only while
     there's an update, so screen readers hear it arrive and hear it's ready, but not every percent. -->
<script lang="ts">
  import { useT } from '../lib/i18n';
  import type { UpdateRowState } from './types';

  interface Props {
    /** The update to show, or undefined for none (the host closes the row with `--update-row`). */
    update: UpdateRowState | undefined;
    /** Reload was pressed. */
    onReload: () => void;
  }

  let { update, onReload }: Props = $props();
  const t = useT();

  // what it last showed stays while the row closes
  let shown = $state.raw<UpdateRowState>();
  $effect.pre(() => {
    if (update !== undefined) shown = update;
  });

  const text = (u: UpdateRowState) => t(u.kind === 'ready' ? 'ui.native.updateRow.ready' : 'ui.native.updateRow.updating');
</script>

<span class="live" role="status">{update === undefined ? '' : text(update)}</span>

<div class="update-row" inert={update === undefined}>
  {#if shown !== undefined}
    <div class="content">
      <span class="text" aria-hidden="true">{text(shown)}</span>
      {#if shown.kind === 'downloading'}
        <span class="line" role="progressbar" aria-label={text(shown)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={shown.percent}>
          <span class="fill" style:width="{shown.percent}%"></span>
        </span>
        <span class="percent" aria-hidden="true">{shown.percent}%</span>
      {:else}
        <button type="button" class="reload" onclick={onReload}>
          <span class="pill"><span class="icon"></span>{t('ui.native.updateRow.reload')}</span>
        </button>
      {/if}
    </div>
  {/if}
</div>

<style lang="scss">
  @use '../lib/styles/mixins' as *;

  // a length, so it can move: the row and everything over the tab bar open and close together
  @property --update-row {
    syntax: '<length>';
    inherits: true;
    initial-value: 0px;
  }

  // On the native root, where --tab-bar-h is worked out. OfflineStrip moves its own height the same way from `html`,
  // often the same element, and one `transition` replaces another, so this one (the more specific) names both
  :global([data-platform='native']) {
    transition:
      --update-row 0.32s var(--ease-out),
      --offline-strip 0.2s var(--ease-out);

    @include reduced-motion {
      transition: none;
    }
  }

  .live {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .update-row {
    height: var(--update-row, 0px);
    overflow: hidden;
    background: var(--surface-1);
  }

  // its full height from the start: it comes up from behind the tab bar as the row opens
  .content {
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
    height: 48px;
    box-sizing: border-box;
    padding-inline: 16px 8px;
    box-shadow: inset 0 1px 0 var(--line-1);
  }

  .line {
    position: absolute;
    inset: 0 0 auto;
    height: 2px;
    overflow: hidden;
  }

  .fill {
    display: block;
    height: 100%;
    background: var(--accent);
    transition: width 0.35s ease-out;

    @include reduced-motion {
      transition: none;
    }
  }

  .text {
    flex: 1;
    min-width: 0;
    @include truncate;
    font: var(--weight-semibold) text-size(13.5px) / 1.3 var(--font-sans);
    color: var(--ink);
  }

  .percent {
    flex: none;
    padding-inline-end: 8px;
    font: var(--weight-semibold) text-size(12.5px) / 1 var(--font-mono);
    font-variant-numeric: tabular-nums;
    color: var(--ink-3);
  }

  // the whole row's height to press, around a 32px pill
  .reload {
    flex: none;
    display: flex;
    align-items: center;
    height: 100%;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:focus-visible {
      outline: none;
    }

    &:focus-visible .pill {
      @include focus-ring;
    }

    &:active .pill {
      opacity: 0.8;
    }
  }

  .pill {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding-inline: 11px 14px;
    border-radius: 16px;
    background: var(--accent);
    font: var(--weight-bold) text-size(13px) / 1 var(--font-sans);
    color: var(--on-accent);
  }

  .icon {
    @include icon('refresh', 14px);
  }
</style>
