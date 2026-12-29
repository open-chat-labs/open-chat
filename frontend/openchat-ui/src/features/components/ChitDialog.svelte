<!-- Daily CHIT. The balance on one line (the claim calendar at its end), then the streak hero: this year's medallion
     (UserBadges' year colours; an outline flame in the first year), the streak, what it's working towards, a bar and the
     claim. In the first year the bar is the milestones bar and ends on the first year's badge (lit for the last
     stretch); from a year on it runs through the current year in the next year's colours. With `streakYears` the hero
     opens Streak years (onAction('streakYears')). Then the daily puzzle card, streak insurance and "ways to earn".
     Claiming goes to the host (onClaim): the button waits on its promise, shows the claim only once it resolves and an
     error if it rejects; the host then passes the new streak / balance. Without onClaim there is no claim button.
     onAction: settings | leaderboard | insurance | earn | calendar | streakYears | puzzle… (see DailyPuzzleCard).
     `loading`: the user's CHIT isn't known yet (till the first sync): the card, header and buttons as they'll be, the
     data as skeleton shapes (after SKELETON_DELAY_MS, announced once as "Loading…"), no claim; pass zeros for the
     numbers. -->
<script lang="ts" module>
  import type { PuzzleAction } from './DailyPuzzleCard.svelte';

  export type ChitAction = 'settings' | 'leaderboard' | 'insurance' | 'earn' | 'calendar' | 'streakYears' | PuzzleAction;
</script>

<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import DailyPuzzleCard from './DailyPuzzleCard.svelte';
  import Confetti from '../../lib/components/Confetti.svelte';
  import { modal } from '../../lib/behaviours/modal';
  import { DialogFlow } from '../../lib/behaviours/dialog.svelte';
  import { getI18n, useT } from '../../lib/i18n';
  import { claimMadeToday, milestoneReachedToday } from '../../lib/streakRing';
  import { pinSkeletonWait, SKELETON_DELAY_MS } from '../../lib/components/skeleton';
  import Translate from '../../lib/components/Translate.svelte';
  import { STREAK_YEARS, gradient, rgba, ringPaint, streakIcon, streakTimeline, streakYear, type StreakYear } from '../../lib/userBadges';

  // milestone days that pay a bonus on top of the daily claim, with the position each one takes on the bar —
  // hand-spaced so the early run stays readable and the long haul to 365 still reads as long
  const DEFAULT_TIERS = [3, 7, 14, 30, 100, 365];
  const DEFAULT_POS: Record<number, number> = { 3: 8, 7: 16, 14: 32, 30: 48, 100: 67, 365: 100 };
  // numbers in the host's locale (i18n is set up below; fmt only runs after init)
  const fmt = (n: number) => n.toLocaleString(i18n.locale ?? 'en');

  interface Props {
    streak: number;
    balance: number;
    /** All-time CHIT earned. */
    earned: number;
    /** Today's claim. */
    daily: number;
    /** Whether today's claim is open (defaults to false). */
    claimable?: boolean;
    /** Whether today's claim has been made, here or elsewhere, for the ring and the "milestone reached" heading.
     *  Defaults to `!claimable`; pass it when nothing is claimable for another reason (CHIT turned off). */
    claimedToday?: boolean;
    /** Milestone days that pay a bonus (backend schedule); defaults to 3, 7, 14, 30, 100, 365. */
    milestones?: number[];
    /** No longer drawn (the streak ring became the streak hero, whose bar follows `streak`); kept so hosts that pass it
     *  still type-check. */
    progress?: number;
    /** Achievements for the "Ways to earn" row; the count is hidden without it. */
    achievements?: { total: number; left: number };
    /** Time until the next claim (and the next puzzle). */
    countdown?: string;
    /** Insured days bought / already used. */
    insured?: number;
    used?: number;
    /** This month's leaderboard place and score, for the trophy button's label. */
    boardRank?: number;
    boardScore?: number;
    puzzleState?: 'new' | 'progress' | 'solved' | 'unavailable' | 'hidden' | 'off';
    puzzleSub?: string;
    puzzleRemind?: boolean;
    /** DailyPuzzleCard's title and "⋯" menu (see there). */
    puzzleTitle?: string;
    puzzleMenu?: PuzzleAction[];
    /** The puzzle card's How to play button (see DailyPuzzleCard's `how`). */
    puzzleHow?: boolean;
    /** The solved puzzle card's "Next puzzle in": defaults to `countdown`. */
    puzzleCountdown?: string;
    /** The user's CHIT isn't known yet: the data drawn as skeleton shapes, no claim. */
    loading?: boolean;
    /** The streak hero opens Streak years (onAction('streakYears')), with a chevron. */
    streakYears?: boolean;
    /** Shows a back arrow (opened from another dialog). */
    onBack?: () => void;
    /** Resource key (or literal text). */
    backLabel?: string;
    /** Claim today's CHIT. Reject to show an error; resolve once the host has applied it, or with false when there was
     *  nothing to claim (claimed already, elsewhere): no claim plays then, and the dialog follows `claimable`. */
    onClaim?: (r: { amount: number }) => Promise<unknown> | void;
    onAction?: (kind: ChitAction) => void;
    onClose?: () => void;
  }

  let {
    streak,
    balance,
    earned,
    daily,
    claimable = false,
    claimedToday,
    milestones,
    achievements,
    countdown = '',
    insured = 0,
    used = 0,
    boardRank,
    boardScore,
    puzzleState = 'new',
    puzzleSub,
    puzzleRemind = false,
    puzzleTitle,
    puzzleMenu,
    puzzleHow,
    puzzleCountdown,
    loading = false,
    streakYears = false,
    onBack,
    backLabel = 'ui.common.back',
    onClaim,
    onAction,
    onClose,
  }: Props = $props();
  const t = useT();
  const i18n = getI18n();

  let claimedHere = $state<boolean | null>(null);
  // busy / leaving / the exit: the shared dialog contract (lib/behaviours/dialog.svelte.ts). A claim in flight
  // can't be dismissed or navigated away from: its result must be seen.
  const flow = new DialogFlow();
  onDestroy(() => flow.destroy());

  const days = $derived(streak);
  const TIERS = $derived(milestones?.length ? [...milestones].sort((a, b) => a - b) : DEFAULT_TIERS);
  // the default schedule keeps its hand-tuned spacing; a custom one is spaced evenly
  // the default tiers keep their hand-spaced positions, whoever passes them
  const defaultTiers = $derived(TIERS.length === DEFAULT_TIERS.length && TIERS.every((d, i) => d === DEFAULT_TIERS[i]));
  const TIER_POS = $derived<Record<number, number>>(
    defaultTiers ? DEFAULT_POS : Object.fromEntries(TIERS.map((d, i) => [d, ((i + 1) / TIERS.length) * 100])),
  );
  const claimed = $derived(claimedHere ?? !claimable);
  // a claim made here shows as made until the next one opens (claimable again, for the next day)
  let wasClaimable = untrack(() => claimable);
  $effect(() => {
    const open = claimable;
    untrack(() => {
      if (open && !wasClaimable) claimedHere = null;
      wasClaimable = open;
    });
  });
  const insuredLeft = $derived(Math.max(insured - used, 0));

  const boardHint = $derived.by(() => {
    if (boardRank == null) return t('ui.chitDialog.leaderboard');
    // ordinal category (one / two / few / other) so each language can pick its own suffix
    const ord = new Intl.PluralRules(i18n.locale ?? 'en', { type: 'ordinal' }).select(boardRank);
    return t('ui.chitDialog.boardRank', { rank: boardRank, ord, hasScore: boardScore != null ? 'yes' : 'no', score: boardScore != null ? fmt(boardScore) : '' });
  });

  const nextTier = $derived(TIERS.find((t) => t > days) ?? TIERS[TIERS.length - 1]);
  // the ring runs tier to tier so it means "distance to the next rate": empty at 0, full on the day a milestone is
  // reached (the heading then names it), and on the next segment, empty, once the next claim opens (the heading
  // counts the days to the next), so a claim never empties it; full from the last one on (lib/streakRing)
  const madeToday = $derived(claimMadeToday(claimedHere, claimedToday, claimable));
  const reachedToday = $derived(milestoneReachedToday(days, madeToday, TIERS));

  // the streak sits between its two bracketing milestones, in their spacing
  const barPct = $derived.by(() => {
    if (days <= 0) return 0;
    const top = TIERS[TIERS.length - 1];
    if (days >= top) return 100;
    const hi = TIERS.find((t) => t > days)!;
    const lo = TIERS.filter((t) => t <= days).pop() ?? 0;
    const loPos = lo ? TIER_POS[lo] : 0;
    return loPos + (TIER_POS[hi] - loPos) * ((days - lo) / (hi - lo));
  });



  async function claim() {
    if (!onClaim || claimedHere) return;
    const result = await flow.run(() => onClaim({ amount: daily }));
    if (result.ok && result.value !== false) {
      claimedHere = true;
      claimBurst++;
    }
  }
  // a claim made here bursts confetti from the claim area, as the ring pops
  let claimBurst = $state(0);

  const close = () => flow.dismiss(onClose);
  // other dialogs open from here: not while a claim is pending or the dialog is leaving
  const act = (kind: ChitAction) => !flow.locked && onAction?.(kind);
  // the streak hero: this year's medallion (as UserBadges), and what the streak is working towards: in the first year
  // the milestones, on a bar that ends on the first year's badge; after that the next year, on a bar through this one
  const years = $derived(streakTimeline(days));
  const yearNow = $derived(streakYear(years.years));
  const yearNext = $derived(streakYear(Math.min(years.years + 1, 5))!);
  const firstYear = STREAK_YEARS[0];
  const inkOf = (y: StreakYear) => (y.stops ? gradient(y.stops, null, y.shimmer) : y.solid);
  // Prism's colour is white; where it's text it reads as its pink
  const textInk = (y: StreakYear) => (y.solid === '#FFFFFF' ? '#FF8FC4' : y.solid);
  const yearInk = $derived(yearNow ? inkOf(yearNow) : 'var(--status-chit)');
  const yearNextInk = $derived(inkOf(yearNext));
  const lastStretch = $derived(!yearNow && nextTier === TIERS[TIERS.length - 1] && reachedToday == null);
  const medalFill = $derived.by(() => {
    const flat = (c: string) => `linear-gradient(${c},${c})`;
    if (!yearNow) return `${flat('var(--status-chit-soft)')} padding-box, ${flat('var(--surface-1)')} padding-box, ${flat('color-mix(in oklch, var(--status-chit) 55%, transparent)')} border-box`;
    const tint = yearNow.stops ? gradient(yearNow.stops, 0.24, yearNow.shimmer) : flat(rgba(yearNow.solid, 0.2));
    const ring = yearNow.ring ? ringPaint(yearNow.ring) : flat(yearNow.solid);
    return `${tint} padding-box, ${flat('var(--surface-1)')} padding-box, ${ring} border-box`;
  });
  const medalBorder = '2px solid transparent';
  const kickerStyle = $derived(
    yearNow?.stops ? `color:transparent;background:${yearInk};background-size:${yearNow.shimmer ? '300% 100%' : 'auto'};-webkit-background-clip:text;background-clip:text` : yearNow ? `color:${yearNow.solid}` : 'color:var(--status-chit)',
  );
  const heroWash = $derived(`color-mix(in oklch, ${yearNow ? (yearNow.stops ? yearNow.stops[0] : yearNow.solid) : 'var(--status-chit)'} 16%, transparent)`);
  const heroEdge = $derived(`color-mix(in oklch, ${yearNow ? (yearNow.stops ? yearNow.stops[0] : yearNow.solid) : 'var(--status-chit)'} 28%, transparent)`);
  const back = () => !flow.locked && onBack?.();
</script>

{#snippet balanceLine()}
  <div class="balance-line">
    <span class="balance">{t('ui.chitDialog.amount', { amount: fmt(balance) })}</span>
    <span class="muted">{t('ui.chitDialog.earnedAllTime', { amount: fmt(earned) })}</span>
    <span class="icon-button calendar-button" onclick={() => act('calendar')} onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), act('calendar'))} role="button" tabindex="0" aria-label={t(claimed ? 'ui.chitDialog.claimedViewCalendar' : 'ui.chitDialog.viewCalendar')} title={t(claimed ? 'ui.chitDialog.claimedViewCalendar' : 'ui.chitDialog.viewCalendar')}
      ><span class="glyph calendar-glyph"></span></span
    >
  </div>
{/snippet}

{#snippet heroHead()}
  <span class="medal" class:pop={!!claimedHere}>
    <span class="medal-disc" class:holo={yearNow?.shimmer} style:background={medalFill} style:border={medalBorder}>
      <span class="medal-glyph" class:holo={yearNow?.shimmer} style:background={yearInk} style:--medal-mask="var(--icon-{streakIcon(years.years)})"></span>
    </span>
  </span>
  <span class="hero-words">
    <span class="kicker" class:holo={yearNow?.shimmer} style={kickerStyle}>{yearNow ? t('ui.userBadges.streakYearsEyebrow', { name: t(yearNow.name), years: years.years }) : t('ui.chitDialog.firstYear')}</span>
    <span class="streak-title">{t('ui.userBadges.streakLong', { days: fmt(days) })}</span>
    <span class="hero-line">
      {#if yearNow && years.years >= 5}
        {t('ui.streakYearsDialog.nextYear', { year: years.years + 1, days: years.daysToNext })}
      {:else if yearNow}
        <Translate key="ui.chitDialog.nextYearBadge" params={{ days: years.daysToNext }}>{#snippet name()}<b style:color={textInk(yearNext)}>{t(yearNext.name)}</b>{/snippet}</Translate>
      {:else if reachedToday != null}
        {t('ui.chitDialog.milestoneReached', { tier: reachedToday })}
      {:else if lastStretch}
        <Translate key="ui.chitDialog.firstYearBadge" params={{ days: years.daysToNext }}>{#snippet name()}<b style:color={firstYear.solid}>{t(firstYear.name)}</b>{/snippet}</Translate>
      {:else}
        {t('ui.chitDialog.toNextMilestone', { count: nextTier - days, tier: nextTier })}
      {/if}
    </span>
  </span>
{/snippet}

<div class="layer oc-dialog-layer" class:closing={flow.closing} data-screen-label="CHIT" role="dialog" aria-modal="true" use:modal={flow.escape(onClose)}>
  <div class="oc-veil" onclick={close} aria-hidden="true"></div>

  <div class="card">
    <div class="head">
      {#if onBack}
        <span class="icon-button back" onclick={back} role="button" tabindex="0" aria-label={t(backLabel)} title={t(backLabel)}><span class="glyph back-glyph"></span></span>
      {/if}
      <div class="heading">
        <span class="title">{t('ui.chitDialog.title')}</span>
        {#if loading}
          <span class="subtitle"><span class="sk" style:width="96px" aria-hidden="true"></span></span>
        {:else}
          <span class="subtitle">{t(claimed ? 'ui.chitDialog.claimedToday' : 'ui.chitDialog.claimToday')}</span>
        {/if}
      </div>
      <span class="icon-button" onclick={() => act('settings')} role="button" tabindex="0" aria-label={t('ui.chitDialog.settings')} title={t('ui.chitDialog.settings')}
        ><span class="glyph" style:mask="var(--icon-gear) center/contain no-repeat"></span></span
      >
      <span class="icon-button" onclick={() => act('leaderboard')} role="button" tabindex="0" aria-label={boardHint} title={boardHint}
        ><span class="glyph" style:mask="var(--icon-trophy) center/contain no-repeat"></span></span
      >
      <span class="icon-button" onclick={close} role="button" tabindex="0" aria-label={t('ui.common.close')} title={t('ui.common.close')}><span class="glyph close-glyph"></span></span>
    </div>

    {#if loading}
      <!-- the same body, its data as skeleton shapes: the ring's track, the totals, the milestones' box and bar, the
           claim, the rows' tiles -->
      <div class="body" style:--skeleton-delay="{SKELETON_DELAY_MS}ms" {@attach pinSkeletonWait} aria-busy="true">
        <span class="status" role="status">{t('ui.common.loading')}</span>
        <div class="balance-line" aria-hidden="true">
          <span class="balance"><span class="sk block" style:width="140px" style:height="22px"></span></span>
          <span class="muted"><span class="sk" style:width="120px"></span></span>
        </div>
        <div class="hero" aria-hidden="true">
          <div class="hero-head">
            <span class="medal sk-medal"></span>
            <span class="hero-words">
              <span class="kicker"><span class="sk" style:width="80px"></span></span>
              <span class="streak-title"><span class="sk block" style:width="180px" style:height="26px"></span></span>
              <span class="hero-line"><span class="sk" style:width="60%"></span></span>
            </span>
          </div>
          <div class="year-bar"></div>
          <span class="sk block claim-sk"></span>
        </div>
        <div class="extras" aria-hidden="true">
          {#each [0, 1, 2] as i (i)}
            <!-- the first is the puzzle's card (DailyPuzzleCard), 2px less tall than a row -->
            <!-- the puzzle's card and the cover row on their cards (neither's tone known yet), then
                 "Ways to earn", whose title is known -->
            <div class="row sk-row" class:boxed={i < 2} style:height={i === 0 ? '60px' : undefined}>
              <span class="tile">{#if i === 2}<span class="tile-glyph spark"></span>{/if}</span>
              <div class="row-text">
                {#if i === 2}
                  <span class="row-title">{t('ui.chitDialog.waysToEarn')}</span>
                {:else}
                  <span class="row-title"><span class="sk" style:width={['45%', '55%'][i]}></span></span>
                {/if}
                <span class="row-hint"><span class="sk" style:width={['70%', '60%', '40%'][i]}></span></span>
              </div>
              {#if i === 2}<span class="chevron"></span>{/if}
            </div>
          {/each}
        </div>
      </div>
    {:else}
    <div class="body">
      {@render balanceLine()}

      <div class="hero" style:--hero-wash={heroWash} style:--hero-edge={heroEdge}>
        {#if streakYears}
          <div class="hero-head link" onclick={() => act('streakYears')} onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), act('streakYears'))} role="button" tabindex="0" aria-label={t('ui.streakYearsDialog.title')}>
            {@render heroHead()}
            <span class="chevron"></span>
          </div>
        {:else}
          <div class="hero-head">{@render heroHead()}</div>
        {/if}

        {#if yearNow}
          <div class="year-bar" role="img" aria-label={t('ui.streakYearsDialog.barLabel', { percent: Math.round(years.progress * 100) })}>
            <span class:holo={yearNext.shimmer} style:width="{Math.max(2, Math.round(years.progress * 100))}%" style:background={yearNextInk}></span>
          </div>
        {:else}
          <div class="bar-wrap">
            <div class="bar"><div class="fill" style:width="{barPct.toFixed(1)}%"></div></div>
            {#each TIERS.slice(0, -1) as tier}
              <span class="notch" style:inset-inline-start="{TIER_POS[tier]}%"></span>
            {/each}
            <div class="labels">
              {#each TIERS.slice(0, -1) as tier}
                <span class="tier" class:reached={tier <= days} style:inset-inline-start="{TIER_POS[tier]}%">{tier}</span>
              {/each}
            </div>
            <!-- the bar ends on the first year's badge, lit for the last stretch -->
            <span class="first-badge" class:lit={lastStretch} title={t(firstYear.name)}><span class="first-badge-glyph"></span></span>
          </div>
        {/if}

        <div class="claim-area">
          {#if !claimed}
            {#if onClaim}
              <div class="claim" onclick={claim} role="button" tabindex="0" aria-disabled={flow.locked}>
                <span class="flame"></span>
                <span class="claim-label">{t(flow.busy ? 'ui.chitDialog.claiming' : 'ui.chitDialog.claim', { amount: fmt(daily) })}</span>
              </div>
            {/if}
            {#if flow.failed}
              <span class="note error" role="alert">{t('ui.chitDialog.claimFailed')}</span>
            {/if}
          {:else}
            <div class="claimed">
              <span class="check"></span>
              <span class="claimed-label">{t('ui.chitDialog.comeBackIn', { countdown })}</span>
            </div>
          {/if}
          <div class="burst" aria-hidden="true"><Confetti fire={claimBurst} /></div>
        </div>
      </div>

      <div class="extras">
        <DailyPuzzleCard state={puzzleState} sub={puzzleSub} countdown={puzzleCountdown ?? countdown} remind={puzzleRemind} title={puzzleTitle} menu={puzzleMenu} how={puzzleHow} onAction={(k) => act(k)} />
        <div class="row cover" class:insured={insuredLeft > 0} onclick={() => act('insurance')} role="button" tabindex="0">
          <span class="tile cover-tile"><span class="tile-glyph shield"></span></span>
          <div class="row-text">
            <span class="row-title">{insuredLeft > 0 ? t('ui.chitDialog.insuredFor', { count: insuredLeft }) : t('ui.chitDialog.noInsurance')}</span>
            <span class="row-hint"
              >{insuredLeft > 0 ? t('ui.chitDialog.insuredHint') : t('ui.chitDialog.uninsuredHint', { count: days })}</span
            >
          </div>
          {#if insuredLeft > 0}
            <span class="pips">
              {#each { length: Math.min(insuredLeft, 7) } as _}
                <span class="pip"></span>
              {/each}
            </span>
          {/if}
          <span class="chevron cover-chevron"></span>
        </div>
        <div class="row link" onclick={() => act('earn')} role="button" tabindex="0">
          <span class="tile"><span class="tile-glyph spark"></span></span>
          <div class="row-text">
            <span class="row-title">{t('ui.chitDialog.waysToEarn')}</span>
            {#if achievements}<span class="row-hint">{t('ui.chitDialog.achievementsLeft', { total: achievements.total, left: achievements.left })}</span>{/if}
          </div>
          <span class="chevron"></span>
        </div>
      </div>
    </div>
    {/if}
  </div>
</div>

<style lang="scss">
  @use '../../lib/styles/mixins' as *;

  /* loading: a shape in a piece of text's place, on its line (a block: its own height) */
  .sk {
    display: inline-block;
    max-width: 100%;
    height: 11px;
    border-radius: 6px;
    vertical-align: middle;
    @include skeleton-shape;
  }
  .sk.block {
    border-radius: var(--radius-sm);
  }
  .claim-sk {
    display: block;
    width: 100%;
    height: 46px;
    border-radius: var(--radius-md);
  }
  .sk-row {
    cursor: default;
  }
  .sk-row.boxed {
    background: var(--overlay-1);
    box-shadow: inset 0 0 0 1px var(--line-2);
  }
  .status {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .layer {
    z-index: 72;
  }

  .card {
    position: relative;
    display: flex;
    flex-direction: column;
    width: 100%;
    max-width: 560px;
    max-height: 100%;
    box-sizing: border-box;
    border-radius: var(--radius-xl);
    background: var(--surface-1);
    box-shadow:
      inset 0 0 0 1px var(--line-2),
      var(--shadow-modal);
    overflow: hidden;
    animation: oc-dlg-in var(--duration-slow) var(--ease-out) both;
  }

  .closing .card {
    animation: oc-dlg-out 170ms var(--ease-standard) both;
  }

  .head {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-12);
    padding: var(--space-24) var(--space-32);
    border-block-end: 1px solid var(--line-1);
  }

  .icon-button {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border-radius: var(--radius-sm);
    cursor: pointer;
  }

  .icon-button:hover {
    background: var(--overlay-2);
  }

  .icon-button.back {
    width: 32px;
    height: 32px;
    margin-inline-start: -10px;
  }

  .glyph {
    width: 17px;
    height: 17px;
    background: var(--ink-3);
  }

  .back-glyph {
    width: 16px;
    height: 16px;
    background: var(--ink-2);
    mask: var(--icon-back) center/contain no-repeat;
  }

  .close-glyph {
    width: 15px;
    height: 15px;
    mask: var(--icon-close) center/contain no-repeat;
  }

  .heading {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .title {
    font: var(--weight-bold) var(--text-lg) / 1.25 var(--font-sans);
    color: var(--ink);
  }

  .subtitle {
    font: var(--weight-regular) var(--text-sm) / 1.3 var(--font-sans);
    color: var(--ink-4);
  }

  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    display: flex;
    flex-direction: column;
    gap: var(--space-22);
    padding: var(--space-26) var(--space-32) var(--space-32);
  }

  /* the balance on one line, the claim calendar at its end */
  .balance-line {
    flex: none;
    display: flex;
    align-items: baseline;
    gap: var(--space-10);
    min-width: 0;
  }

  .balance {
    flex: none;
    font: var(--weight-bold) var(--text-2xl) / 1 var(--font-sans);
    letter-spacing: var(--tracking-tight);
    color: var(--ink);
  }

  .muted {
    flex: 1;
    min-width: 0;
    font: var(--weight-regular) var(--text-sm) / 1 var(--font-sans);
    color: var(--ink-4);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .calendar-button {
    align-self: center;
    margin-inline-end: -8px;
  }

  .calendar-glyph {
    background: var(--ink-3);
    mask: var(--icon-calendar) center/contain no-repeat;
  }

  /* the streak hero: this year's medallion, the streak, what's next, a bar and the claim */
  .hero {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: var(--space-16);
    padding: var(--space-22);
    border-radius: var(--radius-xl);
    background: radial-gradient(120% 90% at 0% 0%, var(--hero-wash, transparent), transparent 60%), var(--overlay-1);
    box-shadow: inset 0 0 0 1px var(--hero-edge, var(--line-2));
  }

  .hero-head {
    display: flex;
    align-items: center;
    gap: var(--space-16);
    min-width: 0;
    margin: -6px;
    padding: 6px;
    border-radius: var(--radius-lg);

    &.link {
      cursor: pointer;

      &:hover {
        background: var(--overlay-1);
      }

      &:focus-visible {
        outline: none;
        box-shadow: var(--focus-ring);
      }
    }
  }

  .medal {
    flex: none;
    display: block;
    border-radius: 50%;

    &.pop {
      animation: oc-chit-pop 420ms var(--ease-out);
    }

    &.sk-medal {
      width: 72px;
      height: 72px;
      background: var(--overlay-2);
    }
  }

  .medal-disc {
    display: grid;
    place-items: center;
    width: 72px;
    height: 72px;
    box-sizing: border-box;
    border-radius: 50%;
  }

  .medal-glyph {
    display: block;
    width: 37px;
    height: 37px;
    background-size: 300% 100%;
    mask: var(--medal-mask) center/contain no-repeat;
    -webkit-mask: var(--medal-mask) center/contain no-repeat;
  }

  .hero-words {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .kicker {
    align-self: flex-start;
    font: var(--weight-semibold) var(--text-2xs) / 1 var(--font-mono);
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
  }

  .streak-title {
    font: var(--weight-bold) var(--text-3xl) / 1.05 var(--font-sans);
    letter-spacing: var(--tracking-tight);
    color: var(--ink);
  }

  .hero-line {
    font: var(--weight-regular) var(--text-sm) / 1.3 var(--font-sans);
    color: var(--ink-3);
    text-wrap: pretty;

    :global(b) {
      font-weight: var(--weight-semibold);
    }
  }

  .year-bar {
    height: 8px;
    border-radius: var(--radius-pill);
    background: var(--overlay-2);
    overflow: hidden;

    span {
      display: block;
      height: 100%;
      background-size: 300% 100%;
    }
  }

  .bar-wrap {
    position: relative;
    margin-inline-end: 22px;
  }

  /* the first year's badge at the bar's end, its edge on the claim button's */
  .first-badge {
    position: absolute;
    inset-inline-end: -22px;
    top: -9px;
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    box-sizing: border-box;
    border-radius: 50%;
    background: var(--surface-1);
    box-shadow: inset 0 0 0 1.5px rgba(156, 140, 255, 0.45);

    &.lit {
      box-shadow:
        inset 0 0 0 1.5px #9c8cff,
        0 0 0 4px rgba(156, 140, 255, 0.16),
        0 0 18px rgba(156, 140, 255, 0.55);

      .first-badge-glyph {
        opacity: 1;
      }
    }
  }

  .first-badge-glyph {
    width: 14px;
    height: 14px;
    background: #9c8cff;
    opacity: 0.6;
    mask: var(--icon-flame-core) center/contain no-repeat;
    -webkit-mask: var(--icon-flame-core) center/contain no-repeat;
  }

  .bar {
    position: relative;
    height: 8px;
    border-radius: var(--radius-pill);
    background: var(--overlay-2);
    overflow: hidden;
  }

  .fill {
    position: absolute;
    inset-block: 0;
    inset-inline-start: 0;
    background: linear-gradient(90deg, var(--accent), var(--status-chit));
    transition: width var(--duration-slow) var(--ease-out);
  }

  .notch {
    position: absolute;
    top: -1px;
    width: 2px;
    height: 10px;
    border-radius: 1px;
    background: var(--surface-1);
    transform: translateX(-50%);
  }

  .labels {
    position: relative;
    height: 14px;
    margin-block-start: var(--space-8);
  }

  .tier {
    position: absolute;
    transform: translateX(-50%);
    font: var(--weight-semibold) var(--text-xs) / 1 var(--font-mono);
    color: var(--ink-4);
    white-space: nowrap;
  }

  .tier.reached {
    color: var(--status-chit);
  }

  .claim-area {
    position: relative;
    flex: none;
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
  }

  /* the confetti's box: the claim area's, out of its flow */
  .burst {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .claim,
  .claimed {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-8);
    height: 46px;
    border-radius: var(--radius-md);
    user-select: none;
  }

  .claim {
    background: linear-gradient(100deg, var(--accent), var(--status-chit));
    cursor: pointer;
  }

  .claim:hover {
    filter: brightness(1.06);
  }

  .flame {
    width: 17px;
    height: 17px;
    background: var(--on-accent);
    mask: var(--icon-flame) center/contain no-repeat;
  }

  .claim-label {
    font: var(--weight-bold) var(--text-base) / 1 var(--font-sans);
    color: var(--on-accent);
  }

  .claimed {
    box-shadow: inset 0 0 0 1px var(--line-2);
  }

  .check {
    width: 15px;
    height: 15px;
    background: var(--status-online);
    mask: var(--icon-check) center/contain no-repeat;
  }

  .claimed-label {
    font: var(--weight-semibold) var(--text-base) / 1 var(--font-sans);
    color: var(--ink-2);
  }

  .note {
    padding-block-start: var(--space-2);
    font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
    color: var(--ink-4);
    text-align: center;
    text-wrap: pretty;
  }

  .note.error {
    color: var(--status-danger);
  }

  .extras {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: var(--space-12);
    margin-block-start: var(--space-4);
    padding-block-start: var(--space-18);
    border-block-start: 1px solid var(--line-1);
  }

  .row {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-12);
    padding: var(--space-14);
    box-sizing: border-box;
    border-radius: var(--radius-lg);
    cursor: pointer;
  }

  .cover {
    --cover-ink: var(--status-warning);
    background: color-mix(in srgb, var(--status-warning) 12%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--status-warning) 50%, transparent);
    transition:
      background var(--duration-fast) var(--ease-out),
      filter var(--duration-fast) var(--ease-out);
  }

  .cover.insured {
    --cover-ink: var(--status-online);
    background: var(--overlay-1);
    box-shadow: inset 0 0 0 1px var(--line-2);
  }

  .cover:hover {
    filter: brightness(1.14);
  }

  .link {
    transition: background var(--duration-fast) var(--ease-out);
  }

  .link:hover {
    background: var(--overlay-1);
  }

  .tile {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: var(--radius-md);
    background: var(--overlay-2);
  }

  .cover-tile {
    background: color-mix(in srgb, var(--status-warning) 18%, transparent);
  }

  .insured .cover-tile {
    background: color-mix(in srgb, var(--status-online) 14%, transparent);
  }

  .tile-glyph {
    width: 18px;
    height: 18px;
    background: var(--ink-3);
  }

  .shield {
    background: var(--cover-ink);
    mask: var(--icon-shield) center/contain no-repeat;
  }

  .spark {
    mask: var(--icon-spark) center/contain no-repeat;
  }

  .holo {
    background-size: 300% 100% !important;
    animation: chit-holo 6s linear infinite;
  }

  @include reduced-motion {
    .holo {
      animation: none;
    }
  }

  @keyframes chit-holo {
    from {
      background-position: 0% 50%;
    }
    to {
      background-position: 300% 50%;
    }
  }

  .row-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .row-title {
    font: var(--weight-semibold) var(--text-md) / 1.25 var(--font-sans);
    color: var(--ink);
  }

  .row-hint {
    font: var(--weight-regular) var(--text-sm) / 1.35 var(--font-sans);
    color: var(--ink-4);
    text-wrap: pretty;
  }

  .pips {
    flex: none;
    display: flex;
    align-items: center;
    gap: 3px;
  }

  .pip {
    width: 13px;
    height: 13px;
    background: var(--status-online);
    mask: var(--icon-shield) center/contain no-repeat;
  }

  .chevron {
    flex: none;
    width: 14px;
    height: 14px;
    background: var(--ink-3);
    mask: var(--icon-chevron-right) center/contain no-repeat;
  }

  .cover-chevron {
    background: var(--cover-ink);
  }
</style>
