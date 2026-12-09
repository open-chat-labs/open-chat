<!-- List editor with drag handles. No "Add" button: a fresh empty row appears once every row is filled (up to `max`).
     Rows past `min` get ×; drag the handle (or Alt+↑/↓ on it) to reorder; duplicates are flagged. onChange(values) gets the non-empty values. -->
<script lang="ts">
  import { useT } from '../i18n';
  import { tick, untrack } from 'svelte';

  interface Props {
    values?: string[];
    min?: number;
    max?: number;
    maxLength?: number;
    /** How a row's length is counted against maxLength; characters by default. */
    measure?: (value: string) => number;
    /** Noun for one row, resource key (or literal text): placeholders and labels ("Answer 1", "Remove answer 2"). */
    itemLabel?: string;
    /** Resource key (or literal text). */
    morePlaceholder?: string;
    /** Resource key (or literal text). */
    label?: string;
    onChange?: (values: string[]) => void;
  }

  let { values = [], min = 2, max = 10, maxLength = 50, measure = (v: string) => v.length, itemLabel = 'ui.sortableInputList.answer', morePlaceholder, label, onChange }: Props = $props();
  const t = useT();

  const clean = (a: string[]) => a.map((x) => x.trim()).filter(Boolean);

  // rows being edited (with their empty slots); dropped when the parent sends different values
  let local = $state<string[] | null>(null);
  let seen = untrack(() => values);
  $effect.pre(() => {
    const next = values;
    untrack(() => {
      if (next === seen) return;
      seen = next;
      if (local && clean(local).join('\u0001') !== clean(next).join('\u0001')) local = null;
    });
  });

  function pad(r: string[]) {
    r = r.slice();
    while (r.length < min) r.push('');
    if (r.length < max && r.every((x) => x.trim())) r.push('');
    return r;
  }

  const rows = $derived(pad(local ?? values));
  const lower = $derived(rows.map((x) => x.trim().toLowerCase()));
  const filled = $derived(rows.filter((x) => x.trim()).length);
  const item = $derived(t(itemLabel));
  const noun = $derived(item.toLowerCase());

  let drag = $state<{ i: number; dy: number; to: number; step: number } | null>(null);
  // a drop: the rows take their new order at once (no transition), the dropped row starting where it was let go
  // (`dy` from its new slot), and only it then glides the rest of the way in
  let settle = $state<{ i: number; dy: number } | null>(null);
  let instant = $state(false);
  let list: HTMLDivElement;

  function commit(r: string[]) {
    r = pad(r);
    local = r;
    onChange?.(clean(r));
  }

  function move(from: number, to: number) {
    const r = rows.slice();
    if (to < 0 || to >= r.length || from === to) return;
    const [x] = r.splice(from, 1);
    r.splice(to, 0, x);
    commit(r);
  }

  function grab(i: number, e: PointerEvent) {
    e.preventDefault();
    const els = [...list.querySelectorAll('[data-row]')];
    const tops = els.map((el) => el.getBoundingClientRect().top);
    const step = tops.length > 1 ? tops[1] - tops[0] : 52;
    const y0 = e.clientY;
    const onMove = (ev: PointerEvent) => {
      const dy = ev.clientY - y0;
      drag = { i, dy, to: Math.max(0, Math.min(els.length - 1, i + Math.round(dy / step))), step };
    };
    const up = async () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', up);
      const d = drag;
      if (!d) return;
      instant = true;
      settle = { i: d.to, dy: d.dy - (d.to - d.i) * d.step };
      drag = null;
      move(d.i, d.to);
      await tick();
      void list.offsetHeight; // the new order painted where it was let go, before the glide starts
      instant = false;
      settle = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', up);
  }

  function shift(i: number) {
    if (settle?.i === i) return `translateY(${settle.dy}px)`;
    const d = drag;
    if (!d) return 'none';
    if (d.i === i) return `translateY(${d.dy}px)`;
    if (i > d.i && i <= d.to) return `translateY(-${d.step}px)`;
    if (i < d.i && i >= d.to) return `translateY(${d.step}px)`;
    return 'none';
  }

  // drop emptied rows (beyond the required ones) when focus leaves
  function tidy() {
    const kept = rows.filter((x, i) => x.trim() || i < min);
    if (kept.length !== rows.length) commit(kept);
  }
</script>

<div class="list" class:instant bind:this={list} role="list" aria-label={label ? t(label) : t('ui.sortableInputList.listLabel', { item })}>
  {#each rows as value, i}
    {@const trailing = i === rows.length - 1 && !value.trim() && i >= min}
    {@const dup = !!lower[i] && lower.indexOf(lower[i]) !== i}
    {@const dragging = drag?.i === i}
    <div class="row" class:dup class:dragging style:transform={shift(i)} role="listitem" data-row={i}>
      <span
        class="handle"
        class:trailing
        onpointerdown={(e) => !trailing && grab(i, e)}
        onkeydown={(e) => {
          if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
            e.preventDefault();
            move(i, i + (e.key === 'ArrowUp' ? -1 : 1));
          }
        }}
        role="button"
        tabindex={trailing ? -1 : 0}
        aria-label={t('ui.sortableInputList.move', { item: noun, n: i + 1 })}
        title={t('ui.sortableInputList.dragToReorder')}><span class="grip"></span></span
      >
      <input
        {value}
        oninput={(e) => {
          const n = rows.slice();
          n[i] = e.currentTarget.value;
          commit(n);
        }}
        onblur={tidy}
        maxlength={maxLength}
        placeholder={i < min ? t('ui.sortableInputList.itemN', { item, n: i + 1 }) : morePlaceholder ? t(morePlaceholder) : t('ui.sortableInputList.another', { item: noun })}
        aria-label={t('ui.sortableInputList.itemN', { item, n: i + 1 })}
        data-sortable-input
      />
      {#if dup}<span class="dup-label">{t('ui.sortableInputList.duplicate')}</span>{/if}
      {#if maxLength - measure(value) <= 15}<span class="left">{maxLength - measure(value)}</span>{/if}
      {#if !trailing && filled > min && rows.length > min}
        <span class="remove" onclick={() => commit(rows.filter((_, k) => k !== i))} role="button" tabindex="0" aria-label={t('ui.sortableInputList.remove', { item: noun, n: i + 1 })}><span class="remove-icon"></span></span>
      {/if}
    </div>
  {/each}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 100%;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 46px;
    padding: 0 6px 0 4px;
    border-radius: 12px;
    background: var(--field);
    box-shadow: inset 0 0 0 1px var(--line-1);
    transition: transform 180ms var(--ease-out);
    position: relative;
    z-index: auto;

    .instant & {
      transition: none;
    }

    &.dragging {
      box-shadow:
        0 8px 24px rgba(0, 0, 0, 0.4),
        inset 0 0 0 1px var(--line-2);
      transition: none;
      z-index: 2;
    }

    &.dup {
      box-shadow: inset 0 0 0 1px var(--status-warning);
    }
  }

  .handle {
    flex: none;
    width: 22px;
    height: 30px;
    @include flex-center;
    cursor: grab;
    touch-action: none;
    border-radius: 6px;

    &.trailing {
      opacity: 0.3;
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .grip {
    width: 12px;
    height: 14px;
    background: radial-gradient(circle, var(--ink-4) 1.3px, transparent 1.6px) 0 0/6px 5px;
  }

  input {
    flex: 1;
    min-width: 0;
    height: 100%;
    border: 0;
    outline: none;
    background: transparent;
    padding: 0;
    font: 500 text-size(14px) / 1 var(--font-sans);
    color: var(--ink);
  }

  .dup-label {
    font: 500 var(--text-sm) / 1 var(--font-sans);
    color: var(--status-warning);
  }

  .left {
    font: 500 var(--text-sm) / 1 var(--font-mono);
    color: var(--ink-4);
  }

  .remove {
    flex: none;
    @include flex-center;
    width: 30px;
    height: 30px;
    border-radius: 8px;
    cursor: pointer;

    &:hover {
      background: var(--overlay-2);
    }
  }

  .remove-icon {
    @include icon(close, 12px, var(--ink-3), $flex: null);
  }
</style>
