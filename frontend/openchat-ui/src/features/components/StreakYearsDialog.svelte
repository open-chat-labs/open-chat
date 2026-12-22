<!-- Streak years: your streak year by year, opened from the CHIT dialog and from your own streak badge. The current year's
     medallion, the streak, the next year and a bar through this one; five tiers (Amethyst, Rose, Sunset, Aurora, Prism
     from five years): earned ones in colour with the day they were reached (the current one outlined), the next with its
     countdown, the rest locked. An earned year opens its card, whose Replay hands the year to the host (onReplayYear),
     which closes this dialog and plays the year's celebration (YearCelebration). The rules: lib/userBadges.ts. -->
<script lang="ts">
  import DialogShell from '../../lib/components/DialogShell.svelte';
  import { getI18n, useT } from '../../lib/i18n';
  import { modal } from '../../lib/behaviours/modal';
  import { STREAK_BANDS, gradient, ringPaint, rgba, streakIcon, streakTimeline, streakYear, type StreakYear } from '../../lib/userBadges';

  interface Props {
    /** The streak, in days. */
    streak: number;
    /** Today, for the dates (defaults to now). */
    today?: Date;
    /** Opened from another dialog: a back arrow to it. */
    onBack?: () => void;
    /** Resource key (or literal text) for the back arrow; "Back to CHIT" by default. */
    backLabel?: string;
    onClose?: () => void;
    /** Replay a year's celebration (from its card). Without it the card has no Replay. */
    onReplayYear?: (tier: 1 | 2 | 3 | 4 | 5) => void;
  }

  let { streak, today, onBack, backLabel = 'ui.streakYearsDialog.backToChit', onClose, onReplayYear }: Props = $props();
  const t = useT();
  const i18n = getI18n();

  const tl = $derived(streakTimeline(streak, today ?? new Date()));
  const year = $derived(streakYear(tl.years));
  const nextYear = $derived(streakYear(Math.min(tl.years + 1, 5))!);
  const num = (n: number) => n.toLocaleString(i18n.locale ?? 'en');
  const date = (d: Date) => d.toLocaleDateString(i18n.locale ?? 'en', { day: 'numeric', month: 'short', year: 'numeric' });
  // Prism's colour is white; where it's text it reads as its pink
  const textInk = (y: StreakYear) => (y.solid === '#FFFFFF' ? '#FF8FC4' : y.solid);
  const ink = (y: StreakYear) => (y.stops ? gradient(y.stops, null, y.shimmer) : y.solid);
  const band = (d: number) => (STREAK_BANDS.find(([n]) => d >= n) ?? [0, 'var(--ink-4)'])[1];

  /** A medallion's paint: the year's tint over an opaque base, its ring inside the edge, its glow. */
  function medal(y: StreakYear, ringPx: number): string {
    const ring = y.ring ? ringPaint(y.ring) : null;
    const tint = y.stops ? gradient(y.stops, 0.26, y.shimmer) : `linear-gradient(color-mix(in oklch,${y.solid} 26%,var(--surface-2)),color-mix(in oklch,${y.solid} 26%,var(--surface-2)))`;
    return [
      `border:${ring ? `${ringPx}px solid transparent` : '0'}`,
      `background:${tint} padding-box,linear-gradient(var(--surface-2),var(--surface-2)) padding-box${ring ? `,${ring} border-box` : ''}`,
      `background-size:${y.shimmer ? '300% 100%' : '100% 100%'},100% 100%${ring ? ',100% 100%' : ''}`,
      `box-shadow:${y.glow ? `0 0 28px 4px ${y.glow}` : 'none'}`,
    ].join(';');
  }
  const glyph = (paint: string, icon: string, shimmer: boolean) =>
    `background:${paint};background-size:${shimmer ? '300% 100%' : 'auto'};--mask:var(--icon-${icon})`;

  let card = $state<1 | 2 | 3 | 4 | 5 | 0>(0);
  const cardTier = $derived(card ? tl.tiers[card - 1] : null);
  const tierYears = (n: number) => (n === 5 ? t('ui.streakYearsDialog.yearsPlus', { count: 5 }) : t('ui.streakYearsDialog.years', { count: n }));
</script>

<DialogShell title="ui.streakYearsDialog.title" subtitle="ui.streakYearsDialog.lede" width={560} height="auto" flush {onBack} {backLabel} {onClose}>
  <div class="body">

    <div class="hero">
      {#if year}
        <span class="medal" class:holo={year.shimmer} style={medal(year, 3)}>
          <span class="glyph" class:holo={year.shimmer} style={glyph(ink(year), streakIcon(tl.years), year.shimmer)}></span>
        </span>
      {:else}
        <span class="medal" style="background:color-mix(in oklch,{band(streak)} 18%,var(--surface-2))">
          <span class="glyph" style={glyph(band(streak), 'flame', false)}></span>
        </span>
      {/if}
      <div class="hero-words">
        {#if year}
          <span
            class="eyebrow"
            class:holo={year.shimmer}
            style={year.stops ? `color:transparent;background:${ink(year)};background-size:${year.shimmer ? '300% 100%' : 'auto'};-webkit-background-clip:text;background-clip:text` : `color:${year.solid}`}
          >{t('ui.userBadges.streakYearsEyebrow', { name: t(year.name), years: tl.years })}</span>
        {:else}
          <span class="eyebrow">{t('ui.userBadges.streakEyebrow')}</span>
        {/if}
        <span class="title">{t('ui.userBadges.streakLong', { days: num(streak) })}</span>
        <span class="next">
          {#if tl.years >= 5}
            {t('ui.streakYearsDialog.nextYear', { year: tl.years + 1, days: tl.daysToNext })}
          {:else}
            {t('ui.streakYearsDialog.nextLabel')}
            <b style="color:{textInk(nextYear)}">{t(nextYear.name)}, {date(tl.nextOn)}</b>
            · {t('ui.streakYearsDialog.inDays', { days: tl.daysToNext })}
          {/if}
        </span>
      </div>
    </div>

    <span class="bar" role="img" aria-label={t('ui.streakYearsDialog.barLabel', { percent: Math.round(tl.progress * 100) })}>
      <span class:holo={nextYear.shimmer} style="width:{Math.max(2, Math.round(tl.progress * 100))}%;background:{ink(nextYear)};background-size:{nextYear.shimmer ? '300% 100%' : 'auto'}"></span>
    </span>

    <div class="tiers">
      {#each tl.tiers as y (y.tier)}
        {@const name = t(y.year.name)}
        <div
          class="tier"
          class:earned={y.earned}
          role="button"
          tabindex={y.earned ? 0 : -1}
          aria-disabled={!y.earned}
          aria-label={y.earned ? t('ui.streakYearsDialog.tierEarned', { name, date: date(y.reachedOn) }) : t('ui.streakYearsDialog.tierLocked', { name })}
          onclick={() => { if (y.earned) card = y.tier; }}
          onkeydown={(e) => { if (y.earned && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); card = y.tier; } }}
        >
          <span
            class="tile"
            style="box-shadow:{y.current ? `inset 0 0 0 1.5px ${y.year.ring && !y.year.ring.includes('gradient') ? y.year.ring : '#FF5FA2'}` : y.earned ? 'none' : 'inset 0 0 0 1px var(--line-2)'}"
          >
            <span
              class="glyph tile-glyph"
              class:holo={y.earned && y.year.shimmer}
              style="opacity:{y.earned ? 1 : 0.22};{glyph(y.earned ? ink(y.year) : y.year.solid, streakIcon(y.tier), y.earned && y.year.shimmer)}"
            ></span>
            {#if !y.earned}
              <span class="lock"><span class="glyph" style="--mask:var(--icon-lock)"></span></span>
            {/if}
          </span>
          <span class="tier-years">{tierYears(y.tier)}</span>
          <span class="tier-name" style="color:{y.earned ? textInk(y.year) : 'var(--ink-2)'}">{name}</span>
          <span class="tier-status" style="color:{y.earned ? 'var(--ink-3)' : y.next ? textInk(y.year) : 'var(--ink-4)'}">
            {#if y.earned}
              {y.current ? t('ui.streakYearsDialog.now', { date: date(y.reachedOn) }) : date(y.reachedOn)}
            {:else if y.next}
              {t('ui.streakYearsDialog.inDaysCap', { days: y.daysTo })}
            {:else}
              {date(y.reachedOn)}
            {/if}
          </span>
        </div>
      {/each}
    </div>

    <span class="foot">{t('ui.streakYearsDialog.foot')}</span>
  </div>
</DialogShell>

{#if cardTier}
  {@const y = cardTier.year}
  {@const title = t('ui.streakYearsDialog.cardTitle', { years: cardTier.tier, name: t(y.name) })}
  <div class="card-layer" role="dialog" aria-modal="true" aria-label={title} use:modal={() => (card = 0)}>
    <div class="card-veil" aria-hidden="true" onclick={() => (card = 0)}></div>
    <div class="year-card" style="--wash:{y.glow ?? rgba(y.solid === '#FFFFFF' ? '#FF5FA2' : y.solid, 0.18)}">
      <span class="card-medal" class:holo={y.shimmer} style={medal(y, 2.5)}>
        <span class="glyph" class:holo={y.shimmer} style={glyph(ink(y), streakIcon(cardTier.tier), y.shimmer)}></span>
      </span>
      <span class="card-reached" style="color:{textInk(y)}">{t('ui.streakYearsDialog.reached', { date: date(cardTier.reachedOn) })}</span>
      <span class="card-title">{title}</span>
      <span class="card-body">{t('ui.streakYearsDialog.cardBody', { days: num(365 * cardTier.tier), streak: num(streak) })}</span>
      <span class="card-actions">
        <button type="button" class="card-btn" onclick={() => (card = 0)}>{t('ui.common.close')}</button>
        {#if onReplayYear}
          <button type="button" class="card-btn primary" onclick={() => { const tier = cardTier.tier; card = 0; onReplayYear(tier); }}>
            <span class="glyph" style="--mask:var(--icon-play)"></span>{t('ui.streakYearsDialog.replay')}
          </button>
        {/if}
      </span>
    </div>
  </div>
{/if}

<style lang="scss">
  @use '../../lib/styles/mixins' as *;

  /* the CHIT dialog's body padding: Streak years opens from it */
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-22);
    padding: var(--space-26) var(--space-32) var(--space-32);
    overflow-y: auto;
  }

  .glyph {
    display: block;
    flex: none;
    mask: var(--mask) center / contain no-repeat;
    -webkit-mask: var(--mask) center / contain no-repeat;
  }

  .hero {
    display: flex;
    align-items: center;
    gap: var(--space-18);
  }

  .medal {
    flex: none;
    display: grid;
    place-items: center;
    width: 84px;
    height: 84px;
    box-sizing: border-box;
    border-radius: 50%;

    .glyph {
      width: 44px;
      height: 44px;
    }
  }

  .hero-words {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
  }

  .eyebrow {
    align-self: flex-start;
    text-transform: uppercase;
    font: var(--weight-semibold) var(--text-xs) / 1 var(--font-mono);
    letter-spacing: 0.08em;
    color: var(--ink-4);
  }

  .title {
    font: var(--weight-bold) var(--text-3xl) / 1.05 var(--font-sans);
    letter-spacing: var(--tracking-tight);
    color: var(--ink);
  }

  .next {
    font: var(--weight-regular) var(--text-sm) / 1.35 var(--font-sans);
    color: var(--ink-3);

    b {
      font-weight: var(--weight-bold);
    }
  }

  .bar {
    display: block;
    height: 8px;
    border-radius: var(--radius-pill);
    background: var(--overlay-2);
    overflow: hidden;

    span {
      display: block;
      height: 100%;
    }
  }

  .tiers {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: var(--space-8);
  }

  .tier {
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-8);
    padding: var(--space-12) var(--space-4);
    border-radius: var(--radius-lg);
    background: var(--overlay-1);
    text-align: center;

    &.earned {
      cursor: pointer;

      &:hover {
        background: var(--overlay-2);
      }

      .tile {
        background: var(--overlay-2);
      }
    }

    &:focus-visible {
      outline: none;
      box-shadow: var(--focus-ring);
    }
  }

  .tile {
    position: relative;
    display: grid;
    place-items: center;
    width: 58px;
    height: 58px;
    box-sizing: border-box;
    border-radius: 18px;
    background: repeating-linear-gradient(135deg, transparent 0 4px, var(--overlay-1) 4px 8px);
  }

  .tile-glyph {
    width: 32px;
    height: 32px;
  }

  .lock {
    position: absolute;
    right: -4px;
    bottom: -4px;
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--surface-3);
    box-shadow: 0 0 0 2px var(--surface-1);

    .glyph {
      width: 11px;
      height: 11px;
      background: var(--ink-3);
    }
  }

  .tier-years {
    font: var(--weight-semibold) text-size(9.5px) / 1 var(--font-mono);
    letter-spacing: 0.08em;
    color: var(--ink-4);
    text-transform: uppercase;
  }

  .tier-name {
    font: var(--weight-bold) var(--text-md) / 1.2 var(--font-sans);
  }

  .tier-status {
    font: var(--weight-medium) text-size(11px) / 1.3 var(--font-sans);
  }

  .foot {
    font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
    color: var(--ink-4);
    text-align: center;
    text-wrap: pretty;
  }

  .card-layer {
    position: fixed;
    inset: 0;
    z-index: 90;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--space-22);
  }

  .card-veil {
    position: absolute;
    inset: 0;
    background: var(--scrim);
    animation: oc-veil-in 200ms ease-out both;
  }

  .year-card {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    width: 100%;
    max-width: 340px;
    box-sizing: border-box;
    padding: 28px var(--space-24) 20px;
    border-radius: 24px;
    text-align: center;
    background: radial-gradient(120% 70% at 50% 0%, var(--wash), transparent 70%), var(--surface-2);
    box-shadow: inset 0 0 0 1px var(--line-2), var(--shadow-modal);
    animation: oc-dlg-in 260ms ease-out both;
  }

  .card-medal {
    display: grid;
    place-items: center;
    width: 72px;
    height: 72px;
    box-sizing: border-box;
    border-radius: 50%;

    .glyph {
      width: 38px;
      height: 38px;
    }
  }

  .card-reached {
    font: var(--weight-semibold) text-size(10px) / 1 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .card-title {
    font: 800 text-size(24px) / 1.15 var(--font-sans);
    letter-spacing: -0.01em;
    color: var(--ink);
  }

  .card-body {
    font: var(--weight-regular) text-size(13.5px) / 1.5 var(--font-sans);
    color: var(--ink-2);
    text-wrap: pretty;
  }

  .card-actions {
    align-self: stretch;
    display: flex;
    gap: var(--space-8);
    margin-top: var(--space-6);
  }

  .card-btn {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-8);
    height: 40px;
    border: 0;
    border-radius: 12px;
    background: var(--overlay-2);
    color: var(--ink);
    font: var(--weight-semibold) text-size(13.5px) / 1 var(--font-sans);
    cursor: pointer;

    &.primary {
      background: var(--accent);
      color: var(--on-accent);
      font-weight: var(--weight-bold);
    }

    .glyph {
      width: 13px;
      height: 13px;
      background: currentColor;
    }

    &:focus-visible {
      outline: none;
      box-shadow: var(--focus-ring);
    }
  }

  .holo {
    animation: syd-holo 6s linear infinite;
  }

  @include reduced-motion {
    .holo {
      animation: none;
    }
  }

  @keyframes syd-holo {
    from {
      background-position: 0% 50%;
    }
    to {
      background-position: 300% 50%;
    }
  }
</style>
