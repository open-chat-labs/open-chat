<!-- Horizontal journey steps for page headers (Details → Quote → Swap). current is 0-based; complete ticks every step.
     compact shows only the current step's label (narrow layouts). -->
<script lang="ts">
  import { useT } from '../i18n';
  interface Props {
    /** Step labels: resource keys (or literal text). */
    steps: string[];
    current?: number;
    complete?: boolean;
    compact?: boolean;
  }

  let { steps, current = 0, complete = false, compact = false }: Props = $props();
  const t = useT();
</script>

<div class="steps" aria-label={t('ui.stepIndicator.progress', { step: Math.min(current, steps.length - 1) + 1, total: steps.length })}>
  {#each steps as label, i}
    <span class="step" class:current={i === current} aria-current={!complete && i === current ? 'step' : undefined}>
      <span class="num" class:on={complete || i <= current}>{complete || i < current ? '✓' : i + 1}</span>
      {#if !compact || i === current}<span>{t(label)}</span>{/if}
      {#if i < steps.length - 1}<span class="sep"></span>{/if}
    </span>
  {/each}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .steps {
    flex: none;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .step {
    display: flex;
    align-items: center;
    gap: 6px;
    font: var(--weight-semibold) text-size(12px) / 1 var(--font-sans);
    color: var(--ink-4);
    white-space: nowrap;

    &.current {
      color: var(--ink);
    }
  }

  .num {
    width: 20px;
    height: 20px;
    border-radius: var(--radius-pill);
    @include flex-center;
    background: var(--overlay-2);
    font: 700 11px/1 var(--font-mono);
    color: var(--ink-3);

    &.on {
      background: var(--accent);
      color: var(--on-accent);
    }
  }

  .sep {
    width: 14px;
    height: 1px;
    background: var(--line-2);
  }
</style>
