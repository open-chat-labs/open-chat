<!-- A streak year's celebration, full screen over the whole app (or, `contained`, over the nearest positioned ancestor:
     a device frame). Replayed from Streak years. The sequence and its rules are in lib/yearCelebration.ts. The host mounts
     it with pointer-events:none on its own wrapper: the overlay takes the pointer itself while it plays and lets it
     through while the particles fade after closing. Mark the part of the app that rumbles with data-yc-shake. Esc or
     "Keep it going" closes; onClose fires once the last particle has gone. -->
<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte';
  import { getI18n, useT } from '../i18n';
  import { createYearCelebration, type CelebrationTier } from '../yearCelebration';

  interface Props {
    /** The year to celebrate: 1 Amethyst … 5 Prism. */
    tier: CelebrationTier;
    /** The current streak, in days. */
    streak: number;
    /** Fill the nearest positioned ancestor instead of the window. */
    contained?: boolean;
    /** Days of that year the streak insurance covered (0-based), outlined in the grid; the line about them (or "not one
     *  missed") is left out without it. */
    insuredDays?: number[];
    /** CHIT earned in that year; the line is left out without it. */
    chit?: number;
    onClose?: () => void;
  }

  let { tier, streak, contained = false, insuredDays, chit, onClose }: Props = $props();
  const t = useT();
  const i18n = getI18n();

  let root: HTMLDivElement;
  let engine: ReturnType<typeof createYearCelebration> | null = null;

  function start() {
    engine?.stop();
    engine = createYearCelebration(root, {
      streak: Math.max(365 * tier, streak),
      t: (key, params) => t(key, params),
      locale: i18n.locale ?? 'en',
      insuredDays,
      chit,
      onClose: () => onClose?.(),
    });
    // after layout: the engine measures the overlay
    requestAnimationFrame(() => engine?.play(tier));
  }

  onMount(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        engine?.dismiss();
      }
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  });

  // a new tier or streak replays it from the start
  $effect(() => {
    void tier;
    void streak;
    untrack(start);
  });

  onDestroy(() => {
    engine?.stop();
    const app = document.querySelector<HTMLElement>('[data-yc-shake]');
    if (app) app.style.transform = '';
  });
</script>

<div
  bind:this={root}
  class="year-celebration"
  class:contained
  role="dialog"
  aria-modal="true"
  aria-label={t('ui.yearCelebration.label', { years: tier, name: t(['', 'ui.userBadges.years.amethyst', 'ui.userBadges.years.rose', 'ui.userBadges.years.sunset', 'ui.userBadges.years.aurora', 'ui.userBadges.years.prism'][tier]) })}
>
  <div data-yc="dim" class="layer dim"></div>
  <!-- no backdrop-filter here: a full-screen blur re-rendered every frame under the burst costs more than the whole canvas -->
  <div data-yc="haze" class="layer"></div>
  <div data-yc="glow" class="glow"></div>
  <div data-yc="sweep" class="sweep"></div>
  <div data-yc="light" class="layer screen"></div>
  <canvas data-yc="fx" class="fx"></canvas>
  <div data-yc="story" class="story"></div>
  <div data-yc="hold" class="hold" role="button" tabindex="0" aria-label={t('ui.yearCelebration.hold')}>
    <span data-yc="hold-r" class="hold-ring"></span>
    <span data-yc="hold-l" class="hold-label"></span>
  </div>
  <div data-yc="flash" class="layer screen"></div>
  <div data-yc="num" class="num"></div>
  <div data-yc="ring" class="ring"></div>
  <div data-yc="medal" class="medal"><span data-yc="medal-g" class="medal-g"></span></div>
  <div data-yc="card" class="card"></div>
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .year-celebration {
    position: fixed;
    inset: 0;
    z-index: 300;
    overflow: hidden;
    pointer-events: auto;
    isolation: isolate;
    color: #ececf1;
    font-family: var(--font-sans);

    &.contained {
      position: absolute;
    }
  }

  .layer {
    position: absolute;
    inset: 0;
    opacity: 0;
    pointer-events: none;

    &.dim {
      pointer-events: auto;
    }

    &.screen {
      mix-blend-mode: screen;
    }
  }

  .glow {
    position: absolute;
    left: -10%;
    right: -10%;
    bottom: -40%;
    height: 80%;
    opacity: 0;
    pointer-events: none;
    mix-blend-mode: screen;
  }

  .sweep {
    position: absolute;
    top: -20%;
    bottom: -20%;
    left: 0;
    width: 50%;
    opacity: 0;
    pointer-events: none;
    mix-blend-mode: screen;
    transform: translateX(-120%) skewX(-18deg);
  }

  .fx {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }

  .story {
    position: absolute;
    left: 0;
    right: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-10);
    text-align: center;
    opacity: 0;
    pointer-events: none;
  }

  .hold {
    position: absolute;
    display: none;
    width: 140px;
    height: 140px;
    border-radius: 50%;
    cursor: pointer;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    outline: none;

    &:focus-visible {
      box-shadow: var(--focus-ring);
    }
  }

  .hold-ring {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2.5px));
    mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2.5px));
  }

  .hold-label {
    position: absolute;
    left: 50%;
    top: calc(100% + 14px);
    transform: translateX(-50%);
    white-space: nowrap;
    font: var(--weight-bold) text-size(13px) / 1 var(--font-sans);
    color: #ececf1;
    letter-spacing: 0.02em;
    animation: yc-hint 1.6s ease-in-out infinite;
  }

  .num {
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    transform: translateY(-50%);
    text-align: center;
    font: 800 150px / 1 var(--font-sans);
    letter-spacing: -0.04em;
    opacity: 0;
    pointer-events: none;
    font-variant-numeric: tabular-nums;
  }

  .ring {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 120px;
    height: 120px;
    margin: -60px;
    border-radius: 50%;
    opacity: 0;
    pointer-events: none;
  }

  .medal {
    position: absolute;
    left: 0;
    top: 0;
    width: 112px;
    height: 112px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    opacity: 0;
    pointer-events: none;
  }

  .medal-g {
    display: block;
    width: 60px;
    height: 60px;
  }

  .card {
    position: absolute;
    left: 50%;
    top: 50%;
    opacity: 0;
    pointer-events: none;
  }

  // the engine adds this class to what it paints, inside the overlay and on your badges in the app, so it's global
  :global(.yc-holo) {
    animation: yc-holo 6s linear infinite;
  }

  @include reduced-motion {
    :global(.yc-holo),
    .hold-label {
      animation: none;
    }
  }

  :global {
    @keyframes yc-holo {
      from {
        background-position: 0% 50%;
      }
      to {
        background-position: 300% 50%;
      }
    }
  }

  @keyframes yc-hint {
    0%,
    100% {
      opacity: 0.55;
    }
    50% {
      opacity: 1;
    }
  }
</style>
