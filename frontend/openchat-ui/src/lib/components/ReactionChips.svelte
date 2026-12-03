<!-- A message's reaction chips, overlapping the bottom edge of the bubble above them. Limited to maxRows; the rest fold
     into a "+N" chip that expands them, and a close chip folds them again. Click a chip → onToggle(emoji).
     By hand: ChatBubble's chips as their own component, so every kind of message shows its reactions (MessageGroup puts
     them under the kinds that don't draw their own). Also by hand (web 5a, TODO(design)): the tips a message got, a chip
     per token (its logo and the total) before the reactions, the viewer's own tipped ones marked as their reactions are.
     A reaction chip's popover (by hand, 2026-12-03, as the old trees' reaction tooltips): the emoji large, then who
     reacted (`label`, bold) and what with (`onDescribe`, got as it opens: "reacted with :thumbs_up:"). It opens after
     a hovering pointer rests 400ms, on keyboard focus, or on a touch's long-press (which opens neither the
     message's menu nor the browser's, and whose release doesn't toggle the reaction); it closes as the pointer leaves, the focus goes, on Esc,
     as the page scrolls, or (opened by a touch) on the next touch. Placed on the page, always inside the viewport (lib/reactionPopover).
     A tip with an `id` is a button with onTip (by hand, web 5b, 2026-11-23): onTip(id) tips again in that token. -->
<script lang="ts" module>
  export interface Reaction {
    /** The host's key for it, handed back to onToggle. */
    emoji: string;
    count: number;
    mine?: boolean;
    /** An image emoji (a custom one): the chip shows it, loaded once it's near the viewport, in place of `emoji`. */
    url?: string;
    /** Literal text: what an image emoji is called, for its accessible name. */
    name?: string;
    /** Literal text: who reacted, in the chip's popover (on hover and keyboard focus). */
    label?: string;
  }

  /** The tips a message got in one token. */
  export interface Tip {
    /** Formatted total, without the symbol. */
    amount: string;
    symbol: string;
    /** The token's logo, as a CSS background. */
    logo: string;
    /** The viewer is one of those who tipped. */
    mine?: boolean;
    /** Who tipped, for the chip's tooltip. */
    label?: string;
    /** The host's id for the token, handed back to onTip (by hand, web 5b). */
    id?: string;
  }
</script>

<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { useT } from '../i18n';
  import { DELETED_POPOVER_DELAY_MS, LONG_PRESS_MS, hoversIn } from '../deletedPopover';
  import { reactionPopoverPlace } from '../reactionPopover';
  import ReactionGlyph from './ReactionGlyph.svelte';

  interface Props {
    reactions: Reaction[];
    /** The tips the message got, a chip per token before the reactions (never folded into "+N"). */
    tips?: Tip[];
    /** Rows of chips before the rest fold into "+N". */
    maxRows?: number;
    /** Right-aligned layouts (native sent bubbles): the chips at the inline end, under the message. */
    mirror?: boolean;
    onToggle?: (emoji: string) => void;
    onShowAll?: () => void;
    /** A tip chip pressed (one with an `id`): the viewer tips again in its token. Tips are only shown without it. */
    onTip?: (id: string) => void;
    /** Literal text: what a reaction's popover says after who reacted ("reacted with :thumbs_up:"), got as it opens. */
    onDescribe?: (emoji: string) => Promise<string | undefined>;
  }

  let { reactions, tips = [], maxRows = 1, mirror = false, onToggle, onShowAll, onTip, onDescribe }: Props = $props();

  // ---- a chip's popover: which chip, and what it says after who reacted once that's in
  const peekId = $props.id();
  let peek = $state<{ emoji: string; chip: HTMLElement; detail?: string }>();
  let peekBox = $state<HTMLDivElement>();
  let peekAt = $state<{ left: number; top: number }>();
  let peekTimer: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(peekTimer));

  // the reaction as it is now (its count and who reacted change while it's open); none once it's gone
  const peeked = $derived(peek === undefined ? undefined : reactions.find((r) => r.emoji === peek?.emoji));

  function peekOpen(chip: HTMLElement, emoji: string) {
    clearTimeout(peekTimer);
    peekAt = undefined;
    peek = { emoji, chip };
    void onDescribe?.(emoji).then((detail) => {
      if (peek !== undefined && peek.chip === chip && peek.emoji === emoji) peek.detail = detail;
    });
  }

  function peekClose() {
    clearTimeout(peekTimer);
    peek = undefined;
  }

  // ---- a touch's long-press on a chip opens its popover, not the message's menu (MessageGroup's long-press) nor the
  // browser's; the click its release makes doesn't toggle the reaction. A tap toggles it as before.
  let pressFrom: { x: number; y: number } | undefined;
  let pressTimer: ReturnType<typeof setTimeout> | undefined;
  // a long-press opened the popover: the click that follows is its release, not a tap
  let longPressed = false;
  onDestroy(() => clearTimeout(pressTimer));

  function chipDown(e: PointerEvent, emoji: string) {
    if (hoversIn(e.pointerType, e.buttons)) return;
    // the message's own long-press (its menu) doesn't start from a chip
    e.stopPropagation();
    const chip = e.currentTarget as HTMLElement;
    longPressed = false;
    pressFrom = { x: e.clientX, y: e.clientY };
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => pressHeld(chip, emoji), LONG_PRESS_MS);
  }

  function pressHeld(chip: HTMLElement, emoji: string) {
    clearTimeout(pressTimer);
    pressFrom = undefined;
    longPressed = true;
    peekOpen(chip, emoji);
  }

  // a press that moves (a scroll) isn't held
  function chipMove(e: PointerEvent) {
    if (pressFrom !== undefined && Math.hypot(e.clientX - pressFrom.x, e.clientY - pressFrom.y) > 10) chipUp();
  }

  function chipUp() {
    clearTimeout(pressTimer);
    pressFrom = undefined;
  }

  // a touch held (some browsers say so before LONG_PRESS_MS): the popover, and neither the browser's menu nor the
  // message's; a right-click is the message's menu, as before
  function chipContextMenu(e: MouseEvent, emoji: string) {
    if (pressFrom === undefined && !longPressed) return;
    e.preventDefault();
    e.stopPropagation();
    if (!longPressed) pressHeld(e.currentTarget as HTMLElement, emoji);
  }

  function chipClick(emoji: string) {
    if (longPressed) {
      longPressed = false;
      return;
    }
    onToggle?.(emoji);
  }

  // a hovering pointer leaving closes it; a touch lifting (its leave) doesn't
  function chipLeave(e: PointerEvent) {
    if (hoversIn(e.pointerType, e.buttons)) peekClose();
  }

  function chipEnter(e: PointerEvent, emoji: string) {
    if (!hoversIn(e.pointerType, e.buttons)) return;
    const chip = e.currentTarget as HTMLElement;
    clearTimeout(peekTimer);
    peekTimer = setTimeout(() => peekOpen(chip, emoji), DELETED_POPOVER_DELAY_MS);
  }

  // only the keyboard's focus opens it (a tap or click focuses the chip too)
  function chipFocus(e: FocusEvent, emoji: string) {
    const chip = e.currentTarget as HTMLElement;
    if (chip.matches(':focus-visible')) peekOpen(chip, emoji);
  }

  // placed once its size is known, and again as what it says changes
  $effect(() => {
    const box = peekBox;
    const p = peek;
    if (!box || !p) return;
    void p.detail;
    void peeked?.label;
    peekAt = reactionPopoverPlace(p.chip.getBoundingClientRect(), { width: box.offsetWidth, height: box.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }, mirror);
  });

  // closed on Esc, as the page scrolls (it's placed on the page, not with the chip), and, opened by a touch, on the
  // next touch anywhere
  $effect(() => {
    if (peek === undefined) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') peekClose();
    };
    const press = (e: PointerEvent) => {
      if (!hoversIn(e.pointerType, e.buttons)) peekClose();
    };
    window.addEventListener('scroll', peekClose, true);
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', press, true);
    return () => {
      window.removeEventListener('scroll', peekClose, true);
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointerdown', press, true);
    };
  });

  // a reaction's count as the old trees show it: 999+ past that
  const count = (n: number) => (n > 999 ? '999+' : String(n));

  // Enter and Space press a tip chip, as they would a button
  function tipKey(e: KeyboardEvent, id: string) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onTip?.(id);
    }
  }
  const t = useT();

  // fit === null renders every chip so their rows can be measured
  let fit = $state<number | null>(null);
  let expanded = $state(false);
  let chips = $state<HTMLDivElement>();

  const shown = $derived(fit === null || expanded ? reactions : reactions.slice(0, fit));
  const hidden = $derived(reactions.length - shown.length);

  // no arithmetic: let the browser wrap, read how many rows it actually used,
  // and drop one chip per pass until it fits. Monotonic, so it always terminates.
  $effect(() => {
    void shown;
    const el = chips;
    if (!el || untrack(() => expanded)) return;
    const kids = [...el.children];
    if (!kids.length) return;
    const rows = new Set(kids.map((k) => Math.round(k.getBoundingClientRect().top))).size;
    if (rows <= Math.max(1, maxRows)) return;
    const count = untrack(() => (fit === null ? reactions.length : fit));
    if (count > 1) fit = count - 1;
  });

  // the row is as wide as the message (width 0, min-width 100%), whatever its chips: a stable trigger
  // to show them all and converge down again when the message's width changes
  $effect(() => {
    const el = chips;
    if (!el) return;
    let last = el.getBoundingClientRect().width;
    const ro = new ResizeObserver(() => {
      const w = el.getBoundingClientRect().width;
      if (!w || Math.abs(w - last) < 1) return;
      last = w;
      if (!untrack(() => expanded)) fit = null;
    });
    ro.observe(el);
    return () => ro.disconnect();
  });
</script>

{#if reactions.length > 0 || tips.length > 0}
  <div class="reactions" class:mirror bind:this={chips}>
    {#each tips as tip}
      {#if onTip && tip.id !== undefined}
        {@const id = tip.id}
        <span
          class="chip tip tippable"
          class:mine={tip.mine}
          data-oc-tip
          title={tip.label}
          onclick={() => onTip(id)}
          onkeydown={(e) => tipKey(e, id)}
          role="button"
          tabindex="0"
          ><span class="coin" style:background={tip.logo} aria-hidden="true"></span>{tip.amount} {tip.symbol}</span
        >
      {:else}
        <span class="chip tip" class:mine={tip.mine} data-oc-tip title={tip.label}
          ><span class="coin" style:background={tip.logo} aria-hidden="true"></span>{tip.amount} {tip.symbol}</span
        >
      {/if}
    {/each}
    {#each shown as r}
      {#if onToggle}
        <span
          class="chip"
          class:mine={r.mine}
          data-oc-chip
          aria-describedby={peek?.emoji === r.emoji ? peekId : undefined}
          onpointerenter={(e) => chipEnter(e, r.emoji)}
          onpointerleave={chipLeave}
          onpointerdown={(e) => chipDown(e, r.emoji)}
          onpointermove={chipMove}
          onpointerup={chipUp}
          onpointercancel={chipUp}
          oncontextmenu={(e) => chipContextMenu(e, r.emoji)}
          onfocus={(e) => chipFocus(e, r.emoji)}
          onblur={peekClose}
          onclick={() => chipClick(r.emoji)}
          role="button"
          tabindex="0"
          aria-pressed={!!r.mine}
          aria-label={t(r.mine ? 'ui.chatBubble.removeReaction' : 'ui.chatBubble.addReaction', { emoji: r.name ?? r.emoji, count: r.count })}
          ><ReactionGlyph reaction={r} /> {count(r.count)}</span
        >
      {:else}
        <!-- read only (no onToggle): shown, not pressed (by hand, 2026-11-20) -->
        <span
          class="chip read-only"
          class:mine={r.mine}
          data-oc-chip
          onpointerenter={(e) => chipEnter(e, r.emoji)}
          onpointerleave={chipLeave}
          onpointerdown={(e) => chipDown(e, r.emoji)}
          onpointermove={chipMove}
          onpointerup={chipUp}
          onpointercancel={chipUp}
          oncontextmenu={(e) => chipContextMenu(e, r.emoji)}
          role="note"><ReactionGlyph reaction={r} /> {count(r.count)}</span
        >
      {/if}
    {/each}
    {#if hidden > 0}
      <span
        class="chip-more"
        data-oc-more
        onclick={() => {
          onShowAll?.();
          expanded = true;
          fit = null;
        }}
        role="button"
        tabindex="0">+{hidden}</span
      >
    {/if}
    {#if expanded}
      <span
        class="collapse"
        onclick={() => {
          expanded = false;
          fit = null;
        }}
        role="button"
        tabindex="0"><span class="collapse-icon"></span></span
      >
    {/if}
  </div>
  {#if peek !== undefined && peeked !== undefined}
    <div
      class="peek"
      id={peekId}
      role="tooltip"
      bind:this={peekBox}
      style:left="{peekAt?.left ?? 0}px"
      style:top="{peekAt?.top ?? 0}px"
      style:visibility={peekAt ? 'visible' : 'hidden'}
    >
      <span class="peek-glyph"><ReactionGlyph reaction={peeked} size={28} /></span>
      <span class="peek-text">{#if peeked.label}<strong>{peeked.label}</strong>{/if}{#if peek.detail}{' '}{peek.detail}{/if}</span>
    </div>
  {/if}
{/if}

<style lang="scss">
  @use '../styles/mixins' as *;

  .reactions {
    width: 0;
    min-width: 100%;
    box-sizing: border-box;
    padding-inline-start: 8px;
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-start;
    gap: var(--space-4);
    margin-top: -9px;
    position: relative;
    z-index: 2;

    &.mirror {
      justify-content: flex-end;
      padding-inline: 0 8px;
    }
  }

  /* chips overlap the bubble's bottom edge, so their backgrounds are opaque */
  .chip.read-only {
    cursor: default;
  }

  .chip {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    padding: var(--space-6) var(--space-8);
    border-radius: var(--radius-pill);
    background: var(--card-2);
    box-shadow: inset 0 0 0 1px var(--line-2);
    font: var(--weight-semibold) var(--text-sm) / 1 var(--font-sans);
    color: var(--ink-2);
    cursor: pointer;
    user-select: none;
    /* a long-press is the chip's popover: no callout (iOS), and its image isn't what's pressed (no image menu) */
    -webkit-touch-callout: none;

    :global(.image-emoji) {
      pointer-events: none;
      -webkit-user-drag: none;
    }

    &.mine {
      background: color-mix(in oklch, var(--accent) 20%, var(--card-2));
      box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--accent) 55%, transparent);
      color: var(--ink);
    }

    &:hover {
      filter: brightness(1.15);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  /* a tip isn't a toggle: no pointer, no hover, unless it tips again (onTip) */
  .chip.tip:not(.tippable) {
    cursor: default;

    &:hover {
      filter: none;
    }
  }

  /* a reaction's popover: the app tooltip's inverted look, its content centred, placed on the page */
  .peek {
    position: fixed;
    z-index: 200;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-4);
    text-align: center;
    box-sizing: border-box;
    width: max-content;
    max-width: min(250px, calc(100vw - 16px));
    max-height: calc(100vh - 16px);
    overflow: hidden;
    padding: var(--space-8) var(--space-10);
    border-radius: 8px;
    background: var(--ink);
    color: var(--surface-1);
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.28);
    font: var(--weight-regular) var(--text-sm) / 1.35 var(--font-sans);
    overflow-wrap: anywhere;
    pointer-events: none;

    strong {
      font-weight: var(--weight-semibold);
    }
  }

  .peek-glyph {
    font-size: 28px;
    line-height: 1;
  }

  .coin {
    flex: none;
    width: 14px;
    height: 14px;
    border-radius: 50%;
  }

  .chip-more,
  .collapse {
    display: flex;
    align-items: center;
    border-radius: var(--radius-pill);
    background: var(--card-2);
    box-shadow: inset 0 0 0 1px var(--line-2);
    cursor: pointer;
  }

  .chip-more {
    padding: var(--space-6) var(--space-8);
    font: var(--weight-semibold) var(--text-sm) / 1 var(--font-sans);
    color: var(--ink-2);
    white-space: nowrap;
  }

  .collapse {
    justify-content: center;
    height: 24px;
    min-width: 24px;
    box-sizing: border-box;
  }

  .chip-more:hover,
  .collapse:hover {
    background: var(--overlay-2);
  }

  .collapse-icon {
    @include icon(close, 10px, var(--ink-2), $flex: null);
  }
</style>
