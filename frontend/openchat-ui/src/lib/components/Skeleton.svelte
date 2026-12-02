<!-- Loading placeholder rows shaped like the real lists. Soft shimmer (the `skeleton-shimmer` mixin: tokens
     --skeleton-base/--skeleton-sheen, keyframes oc-shimmer; a still tint under prefers-reduced-motion). Announces once
     as "Loading …". variant: chat | token | activity | member | message | thread | transaction. `delay`: it stays invisible that long, then fades
     in, so a load that finishes sooner never shows it (lists use SKELETON_DELAY_MS, `skeleton.ts`). -->
<script lang="ts">
  import { useT } from '../i18n';
  import { pinSkeletonWait } from './skeleton';
  type Variant = 'chat' | 'token' | 'activity' | 'member' | 'message' | 'thread' | 'transaction';

  const LABELS: Record<Variant, string> = {
    chat: 'ui.skeleton.loadingChats',
    token: 'ui.skeleton.loadingTokens',
    activity: 'ui.skeleton.loadingActivity',
    member: 'ui.skeleton.loadingMembers',
    message: 'ui.skeleton.loadingMessages',
    thread: 'ui.skeleton.loadingThreads',
    transaction: 'ui.skeleton.loadingTransactions',
  };
  // fixed, varied widths so rows don't look stamped; deterministic so nothing jumps between renders
  const W1 = ['46%', '62%', '38%', '54%', '70%', '42%', '58%', '50%'];
  const W2 = ['78%', '64%', '84%', '56%', '72%', '88%', '60%', '68%'];
  // a message run: the sender's name, then a bubble (a one-line or a two-line one)
  const NAME = ['96px', '72px', '120px', '84px', '108px'];
  const BUBBLE = ['44%', '62%', '36%', '70%', '52%', '30%', '58%'];
  const TALL = [false, true, false, false, true, false, true];

  interface Props {
    variant?: Variant;
    count?: number;
    /** Resource key (or literal text) for the accessible name; defaults per variant. */
    label?: string;
    /** ms it stays invisible before fading in (0: shown at once). */
    delay?: number;
  }

  let { variant = 'chat', count = 6, label = '', delay = 0 }: Props = $props();
  const t = useT();
</script>

<div class="skeleton {variant}" {@attach pinSkeletonWait} class:delayed={delay > 0} style:--skeleton-delay="{delay}ms" role="status" aria-live="polite" aria-busy="true" aria-label={t(label || LABELS[variant])}>
  {#each { length: count } as _, i}
    <div class="row" style:--row-delay="{i * 90}ms" aria-hidden="true">
      <span class="shim avatar"></span>
      {#if variant === 'message'}
        <span class="lines">
          <span class="shim name" style:width={NAME[i % NAME.length]}></span>
          <span class="shim bubble" class:tall={TALL[i % TALL.length]} style:width={BUBBLE[i % BUBBLE.length]}></span>
        </span>
      {:else}
        <span class="lines">
          <span class="shim line1" style:width={W1[i % W1.length]}></span>
          <span class="shim line2" style:width={W2[i % W2.length]}></span>
          {#if variant === 'thread'}<span class="shim line3" style:width={W1[(i + 5) % W1.length]}></span>{/if}
          {#if variant === 'token'}<span class="bar" style:width={W1[(i + 3) % W1.length]}></span>{/if}
        </span>
        {#if variant !== 'member'}
          <span class="meta">
            <span class="shim meta1"></span>
            {#if variant === 'chat' || variant === 'token' || variant === 'transaction'}<span class="meta2"></span>{/if}
          </span>
        {/if}
      {/if}
    </div>
  {/each}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .skeleton {
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 100%;

    /* invisible for the delay, then a short fade in */
    &.delayed {
      /* a host that has been waiting already (an earlier skeleton in its place) shortens the wait and the fade:
         --skeleton-delay-from, --skeleton-fade */
      animation: skeleton-in var(--skeleton-fade, 220ms) ease-out var(--skeleton-delay-from, var(--skeleton-delay)) both;

      @include reduced-motion {
        animation-duration: 1ms;
      }
    }
  }

  @keyframes skeleton-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 64px;
    padding: 0 var(--space-10);
    box-sizing: border-box;
    border-radius: var(--radius-md);
    background: transparent;
  }

  .shim {
    @include skeleton-shimmer(var(--row-delay));
  }

  .avatar {
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 50%;
  }

  .lines {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .line1 {
    height: 11px;
    border-radius: 6px;
  }

  .line2 {
    height: 9px;
    border-radius: 5px;
  }

  .bar {
    height: 3px;
    border-radius: 2px;
    background: var(--skeleton-base);
  }

  .meta {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 8px;
  }

  .meta1 {
    width: 34px;
    height: 10px;
    border-radius: 5px;
  }

  .meta2 {
    width: 28px;
    height: 9px;
    border-radius: 5px;
    background: var(--skeleton-base);
  }

  .token {
    gap: 8px;

    .row {
      gap: 14px;
      min-height: 68px;
      padding: var(--space-12) var(--space-14);
      background: var(--overlay-1);
    }

    .avatar {
      width: 40px;
      height: 40px;
    }

    .meta1 {
      width: 56px;
    }
  }

  .activity {
    .row {
      min-height: 56px;
      padding: 0 var(--space-8);
    }

    .avatar {
      width: 40px;
      height: 40px;
    }
  }

  .member {
    gap: 2px;

    .row {
      min-height: 52px;
      padding: 0 var(--space-8);
    }

    .avatar {
      width: 36px;
      height: 36px;
    }
  }

  /* MessageGroup's run as the web draws it: a 34px avatar at the top, the name over a bubble (--radius-lg) */
  .message {
    gap: var(--space-16);

    .row {
      align-items: flex-start;
      gap: var(--space-10);
      min-height: 0;
      padding: 0;
    }

    .avatar {
      width: 34px;
      height: 34px;
    }

    .lines {
      gap: var(--space-6);
    }

    .name {
      max-width: 100%;
      height: 10px;
      margin: var(--space-2) var(--space-4) 0;
      border-radius: 5px;
    }

    .bubble {
      min-width: 120px;
      max-width: 560px;
      height: 44px;
      border-radius: var(--radius-lg);

      &.tall {
        height: 66px;
      }
    }
  }

  /* ThreadList's rows: a 28px face at the top, the author (and the time, at the end), the reply, the count */
  .thread {
    gap: 2px;

    .row {
      align-items: flex-start;
      gap: var(--space-10);
      min-height: 0;
      padding: var(--space-10);
    }

    .avatar {
      width: 28px;
      height: 28px;
    }

    .lines {
      gap: 9px;
      padding-top: var(--space-2);
    }

    .line3 {
      max-width: 96px;
      height: 8px;
      border-radius: 4px;
    }

    .meta {
      padding-top: var(--space-2);
    }
  }

  /* TransactionRow as the wallet lists it (pressable): a 40px kind circle, the title over the counterparty, the amount
     over its value at the end */
  .transaction {
    gap: 0;

    .row {
      gap: var(--space-12);
      min-height: 72px;
      padding: 0 var(--space-10);
    }

    .avatar {
      width: 40px;
      height: 40px;
    }

    .meta1 {
      width: 72px;
    }

    .meta2 {
      width: 48px;
    }
  }
</style>
