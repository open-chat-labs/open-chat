<!-- A user's badges (Diamond, streak, CHIT earned) next to their name. "medallions": small overlapping discs for the
     tight spots (chat rows, sender names, member rows), each opening a popover on hover, focus or tap. "chips": tinted
     pills where there's room (the conversation header, profiles); size md spells the badge out. Streaks of a year or more
     get a solid flame (with a hollow core to four years, full from five), their own colours, and from two years a ring
     drawn inside the edge so it adds no size. Shows nothing when there's nothing to show. The rules: lib/userBadges.ts. -->
<script lang="ts">
  import { getI18n, useT } from '../i18n';
  import { userBadges, badgeHairline, ringPaint, type Copy, type DiamondStatus, type UserBadge } from '../userBadges';

  interface Props {
    /** Diamond membership: '' for none (or lapsed). */
    diamond?: DiamondStatus;
    /** Streak in days; shows from 3. */
    streak?: number;
    /** CHIT earned all time; shows from 10k. */
    chit?: number;
    variant?: 'medallions' | 'chips';
    size?: 'xs' | 'sm' | 'md';
    /** The current user's own badges (marks the discs, `data-ub-mine`, for the year celebration to find). */
    mine?: boolean;
    /** Medallions open their popovers. Off where the whole row or header is the tap target (native): they're plain marks. */
    popovers?: boolean;
  }

  let { diamond = '', streak = 0, chit = 0, variant = 'medallions', size = 'sm', mine = false, popovers = true }: Props = $props();
  const t = useT();
  const i18n = getI18n();
  // a badge's copy: days with the host locale's digit grouping ("1,204-day streak"); years stay a number for the plural
  const tc = (c: Copy, extra: Record<string, string> = {}) =>
    t(c.key, { ...c.params, ...(c.params?.days != null ? { days: Number(c.params.days).toLocaleString(i18n.locale ?? 'en') } : {}), ...extra });

  const list = $derived(userBadges({ diamond, streak, chit }));
  const medallions = $derived(variant === 'medallions');
  const disc = $derived(size === 'xs' ? 16 : 19);

  // the popover: which disc, where (position:fixed, in the coordinates of the nearest transformed ancestor), pinned by tap
  let open = $state(-1);
  let pinned = $state(false);
  let below = $state(false);
  let x = $state(0);
  let y = $state(0);
  let root = $state<HTMLElement>();

  // half the popover's width, and its gap from the window's edges
  const HALF = 118;
  const EDGE = 8;

  function origin(el: HTMLElement) {
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.transform !== 'none' || cs.filter !== 'none' || cs.perspective !== 'none' || /paint|layout|strict|content/.test(cs.contain || '') || /transform|filter/.test(cs.willChange || '')) {
        const r = a.getBoundingClientRect();
        return { left: r.left, top: r.top, k: a.offsetWidth ? r.width / a.offsetWidth : 1 };
      }
    }
    return { left: 0, top: 0, k: 1 };
  }

  function show(i: number, el: HTMLElement, pin: boolean) {
    const r = el.getBoundingClientRect();
    const o = origin(el);
    // under the badge near the top of the window
    below = r.top / o.k < 150;
    // kept on screen: a sender's badges sit near the edge of a phone
    const centre = Math.max(EDGE + HALF * o.k, Math.min(r.left + r.width / 2, window.innerWidth - EDGE - HALF * o.k));
    x = (centre - o.left) / o.k;
    y = ((below ? r.bottom : r.top) - o.top) / o.k + (below ? 10 : -10);
    open = i;
    pinned = pin;
  }
  function hide() {
    open = -1;
    pinned = false;
  }

  // while it's open: a press anywhere but on the badges closes it (a touch may send no blur), as does a scroll, which it
  // wouldn't follow
  function dismissable() {
    const press = (e: PointerEvent) => {
      if (!root?.contains(e.target as Node)) hide();
    };
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('scroll', hide, true);
    return () => {
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('scroll', hide, true);
    };
  }

  // the disc: its tint on an opaque base so overlapping discs don't show through; a year's ring drawn inside the edge
  function discStyle(b: UserBadge, i: number): string {
    const sep = 'var(--ub-sep, var(--surface-1))';
    const flat = (c: string) => `linear-gradient(${c},${c})`;
    const base = b.softOpaque
      ? [`${b.softOpaque} padding-box`, `${flat(sep)} padding-box`]
      : [`${flat(`color-mix(in oklch,${b.color} 26%,${sep})`)} padding-box`];
    const layers = b.ring ? [...base, `${ringPaint(b.ring)} border-box`] : base;
    const sizes = layers.map((_, k) => (k === 0 && b.shimmer ? '300% 100%' : '100% 100%'));
    return [
      `--disc:${disc}px`,
      `margin-inline-start:${i === 0 ? 0 : -4}px`,
      `z-index:${list.length - i}`,
      `border:${b.ring ? '1.5px solid transparent' : '0'}`,
      `background:${layers.join(',')}`,
      `background-size:${sizes.join(',')}`,
      `box-shadow:0 0 0 1.5px ${sep}${b.glow ? `,0 0 10px 1px ${b.glow}` : ''}`,
    ].join(';');
  }

  const glyph = (b: UserBadge, px: number) =>
    `width:${px}px;height:${px}px;background:${b.ink};background-size:${b.shimmer ? '300% 100%' : 'auto'};--mask:var(--icon-${b.icon})`;

  function chipStyle(b: UserBadge): string {
    const glow = b.ring && b.glow ? `,0 0 10px ${b.glow.replace(/[\d.]+\)$/, '0.35)')}` : '';
    return `background:${b.soft};background-size:${b.shimmer ? '300% 100%' : 'auto'};box-shadow:${badgeHairline(b)}${glow}`;
  }
  const isGradient = (ink: string) => ink.includes('gradient');
  const textStyle = (b: UserBadge) =>
    isGradient(b.ink) ? `color:transparent;background:${b.ink};background-size:${b.shimmer ? '300% 100%' : 'auto'};-webkit-background-clip:text;background-clip:text` : `color:${b.ink}`;

  const chipText = (b: UserBadge) => (size === 'md' ? tc(b.long) : b.short);
  const popped = $derived(medallions && open >= 0 && open < list.length ? list[open] : null);
</script>

{#snippet face(b: UserBadge, i: number)}
  <span data-ub-disc={b.kind} class="disc" class:holo={b.shimmer} style={discStyle(b, i)}>
    <span class="glyph" class:holo={b.shimmer} style={glyph(b, Math.round(disc * 0.68))}></span>
  </span>
{/snippet}

{#if list.length}
  <span bind:this={root} class="user-badges" class:chips={!medallions} class:md={size === 'md'} class:xs={size === 'xs'} data-ub-mine={mine ? 'true' : undefined}>
    {#if medallions && !popovers}
      {#each list as b, i (b.kind)}
        <span class="medallion still" role="img" aria-label={tc(b.label)}>{@render face(b, i)}</span>
      {/each}
    {:else if medallions}
      {#each list as b, i (b.kind)}
        <span
          class="medallion"
          role="button"
          tabindex="0"
          aria-label={tc(b.label)}
          onmouseenter={(e) => { if (!pinned) show(i, e.currentTarget as HTMLElement, false); }}
          onmouseleave={() => { if (!pinned || open === i) hide(); }}
          onfocus={(e) => { if (!pinned) show(i, e.currentTarget as HTMLElement, false); }}
          onblur={() => { if (!pinned || open === i) hide(); }}
          onclick={(e) => {
            e.stopPropagation();
            if (open === i && pinned) hide();
            else show(i, e.currentTarget as HTMLElement, true);
          }}
          onkeydown={(e) => { if (e.key === 'Escape') hide(); }}
        >
          {@render face(b, i)}
        </span>
      {/each}
    {:else}
      {#each list as b (b.kind)}
        {@const text = chipText(b)}
        <span class="chip" class:holo={b.shimmer} class:text={!!text} title={tc(b.label)} style={chipStyle(b)}>
          <span class="glyph" class:holo={b.shimmer} style={glyph(b, size === 'md' ? 14 : size === 'xs' ? 10 : 12)}></span>
          {#if text}
            <span class="chip-text" class:holo={b.shimmer} style={textStyle(b)}>{text}</span>
          {/if}
        </span>
      {/each}
    {/if}
  </span>
{/if}

{#if popped}
  <!-- data-oc-popover-open brings its MessageGroup over the messages next to it -->
  <div class="popover" class:below role="tooltip" data-oc-popover-open {@attach dismissable} style="left:{x}px;top:{y}px">
    <span class="pop-head">
      <span class="pop-tile" class:holo={popped.shimmer} style="background:{popped.soft};background-size:{popped.shimmer ? '300% 100%' : 'auto'};box-shadow:{badgeHairline(popped)}">
        <span class="glyph" class:holo={popped.shimmer} style={glyph(popped, 19)}></span>
      </span>
      <span class="pop-words">
        <span
          class="eyebrow"
          class:holo={popped.shimmer}
          style={popped.yearName ? textStyle(popped) : undefined}
        >{tc(popped.eyebrow, { name: popped.yearName ? t(popped.yearName) : '' })}</span>
        <span class="title">{tc(popped.title)}</span>
      </span>
    </span>
    {#if popped.progress != null}
      <span class="bar"><span class:holo={popped.shimmer} style="width:{Math.max(4, Math.round(popped.progress * 100))}%;background:{popped.ink};background-size:{popped.shimmer ? '300% 100%' : 'auto'}"></span></span>
    {/if}
  </div>
{/if}

<style lang="scss">
  @use '../styles/mixins' as *;

  .user-badges {
    display: inline-flex;
    flex: none;
    align-items: center;
    vertical-align: middle;

    &.chips {
      gap: var(--space-4);
    }
  }

  .medallion {
    position: relative;
    flex: none;
    display: inline-grid;
    border-radius: 50%;
    outline: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &.still {
      cursor: inherit;
    }

    &:hover,
    &:focus {
      z-index: 5 !important;
    }

    &:focus-visible {
      box-shadow: var(--focus-ring);
    }
  }

  .disc {
    display: grid;
    place-items: center;
    width: var(--disc);
    height: var(--disc);
    box-sizing: border-box;
    border-radius: 50%;
  }

  .glyph {
    display: block;
    flex: none;
    mask: var(--mask) center / contain no-repeat;
    -webkit-mask: var(--mask) center / contain no-repeat;
  }

  .chip {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 18px;
    padding: 0 var(--space-4);
    box-sizing: border-box;
    border-radius: var(--radius-pill);

    &.text {
      padding: 0 6px 0 var(--space-4);
    }

    .md & {
      height: 22px;
    }

    .xs & {
      height: 16px;
    }
  }

  .chip-text {
    font: var(--weight-bold) text-size(11px) / 1 var(--font-sans);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;

    .md & {
      font-size: text-size(12px);
    }

    .xs & {
      font-size: text-size(10px);
    }
  }

  .popover {
    position: fixed;
    z-index: 400;
    width: 236px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--space-10);
    padding: var(--space-12);
    border-radius: 14px;
    background: var(--surface-3);
    box-shadow: 0 0 0 1px var(--line-2), 0 12px 32px rgba(0, 0, 0, 0.5);
    pointer-events: none;
    text-align: start;
    transform: translate(-50%, -100%);
    animation: ub-pop 0.16s cubic-bezier(0.2, 0.8, 0.2, 1) both;

    &.below {
      transform: translate(-50%, 0);
      animation-name: ub-pop-below;
    }
  }

  .pop-head {
    display: flex;
    align-items: center;
    gap: var(--space-10);
  }

  .pop-tile {
    flex: none;
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    box-sizing: border-box;
    border-radius: 11px;
  }

  .pop-words {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .eyebrow {
    align-self: flex-start;
    text-transform: uppercase;
    font: var(--weight-semibold) text-size(9.5px) / 1 var(--font-mono);
    letter-spacing: 0.08em;
    color: var(--ink-4);
  }

  .title {
    font: var(--weight-bold) text-size(13.5px) / 1.2 var(--font-sans);
    color: var(--ink);
  }

  .bar {
    display: block;
    height: 4px;
    border-radius: 2px;
    background: var(--overlay-2);
    overflow: hidden;

    span {
      display: block;
      height: 100%;
    }
  }

  .holo {
    animation: ub-holo 6s linear infinite;
  }

  @include reduced-motion {
    .holo {
      animation: none;
    }
  }

  @keyframes ub-holo {
    from {
      background-position: 0% 50%;
    }
    to {
      background-position: 300% 50%;
    }
  }

  @keyframes ub-pop {
    from {
      opacity: 0;
      transform: translate(-50%, calc(-100% + 4px));
    }
    to {
      opacity: 1;
      transform: translate(-50%, -100%);
    }
  }

  @keyframes ub-pop-below {
    from {
      opacity: 0;
      transform: translate(-50%, -4px);
    }
    to {
      opacity: 1;
      transform: translate(-50%, 0);
    }
  }
</style>
