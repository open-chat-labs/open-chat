<!-- The Getting started card at the top of a new account's Chats (native design notes §3.1): a title and a line under
     it, a 4px progress bar in the accent, and the steps. A step to do is a button (its icon in the accent, a chevron); a
     done one is a tick in the online colour and can't be pressed. The close shows only when the host gives `onClose`
     (the design: once every step is done). All text is the host's. -->
<script lang="ts">
  import { useT } from '../lib/i18n';
  import type { GettingStartedCardStep } from './types';

  interface Props {
    /** Resource key (or literal text): the card's accessible name ("Getting started"). */
    label: string;
    /** Resource key (or literal text): "Welcome, @lucy", or "You're all set". */
    title: string;
    /** Resource key (or literal text): the line under the title ("1 of 3 done. …"). */
    sub: string;
    steps: GettingStartedCardStep[];
    /** Resource key (or literal text): a done step's tick, for a screen reader. */
    doneLabel: string;
    /** Resource key (or literal text): the close button's accessible name. */
    closeLabel?: string;
    /** A step to do was pressed. */
    onStep: (id: string) => void;
    /** Given, the card shows a close button. */
    onClose?: () => void;
  }

  let { label, title, sub, steps, doneLabel, closeLabel = '', onStep, onClose }: Props = $props();
  const t = useT();

  const done = $derived(steps.filter((s) => s.done).length);
</script>

<section class="card" aria-label={t(label)}>
  <div class="head">
    <span class="text">
      <h2 class="title">{t(title)}</h2>
      <span class="sub">{t(sub)}</span>
    </span>
    {#if onClose}
      <button type="button" class="close" aria-label={t(closeLabel)} onclick={onClose}><span></span></button>
    {/if}
  </div>
  <span
    class="bar"
    role="progressbar"
    aria-label={t(label)}
    aria-valuemin={0}
    aria-valuemax={steps.length}
    aria-valuenow={done}
    aria-valuetext={t(sub)}>
    <span class="fill" style:width="{steps.length ? (done / steps.length) * 100 : 0}%"></span>
  </span>
  <ul class="steps">
    {#each steps as step (step.id)}
      <li>
        {#if step.done}
          <div class="step done">
            <span class="dot"><span class="glyph" role="img" aria-label={t(doneLabel)}></span></span>
            <span class="step-text">
              <span class="label">{t(step.label)}</span>
              <span class="step-sub">{t(step.sub)}</span>
            </span>
          </div>
        {:else}
          <button type="button" class="step" onclick={() => onStep(step.id)}>
            <span class="dot"><span class="glyph" style:mask="var(--icon-{step.icon}) center/contain no-repeat"></span></span>
            <span class="step-text">
              <span class="label">{t(step.label)}</span>
              <span class="step-sub">{t(step.sub)}</span>
            </span>
            <span class="chevron"></span>
          </button>
        {/if}
      </li>
    {/each}
  </ul>
</section>

<style lang="scss">
  @use '../lib/styles/mixins' as *;

  .card {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin: 8px 10px 14px;
    padding: 18px 16px 10px;
    border-radius: 20px;
    background: linear-gradient(
      150deg,
      color-mix(in oklch, var(--accent) 22%, var(--surface-1)) 0%,
      var(--surface-1) 70%
    );
    box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--accent) 26%, transparent);
    color: var(--ink);
  }

  .head {
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }

  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .title {
    margin: 0;
    font: 800 text-size(20px) / 1.2 var(--font-sans);
  }

  .sub {
    font: var(--weight-medium) text-size(13.5px) / 1.4 var(--font-sans);
    color: var(--ink-3);
  }

  .close {
    flex: none;
    width: 32px;
    height: 32px;
    margin: -6px -6px 0 0;
    @include flex-center;
    padding: 0;
    border: 0;
    border-radius: var(--radius-circle);
    background: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    span {
      @include icon(close, 14px, var(--ink-3));
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .bar {
    height: 4px;
    border-radius: 2px;
    background: var(--overlay-2);
    overflow: hidden;
  }

  .fill {
    display: block;
    height: 100%;
    border-radius: 2px;
    background: var(--accent);
    transition: width 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  .steps {
    display: flex;
    flex-direction: column;
    margin: 0 -6px;
    padding: 0;
    list-style: none;
  }

  .step {
    box-sizing: border-box;
    width: 100%;
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 56px;
    padding: 6px;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: inherit;
    text-align: start;
    -webkit-tap-highlight-color: transparent;
  }

  button.step {
    cursor: pointer;

    &:active {
      background: var(--overlay-2);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .dot {
    flex: none;
    width: 32px;
    height: 32px;
    @include flex-center;
    border-radius: var(--radius-circle);
    background: var(--overlay-2);

    .done & {
      background: color-mix(in oklch, var(--status-online) 16%, transparent);
    }
  }

  .glyph {
    width: 16px;
    height: 16px;
    background: var(--accent);

    .done & {
      background: var(--status-online);
      mask: var(--icon-check) center/contain no-repeat;
    }
  }

  .step-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .label {
    font: var(--weight-semibold) text-size(14.5px) / 1.25 var(--font-sans);

    .done & {
      color: var(--ink-3);
    }
  }

  .step-sub {
    font: var(--weight-medium) text-size(12px) / 1.3 var(--font-sans);
    color: var(--ink-4);
  }

  .chevron {
    @include icon(chevron-right, 14px, var(--ink-4));

    &:dir(rtl) {
      transform: scaleX(-1);
    }
  }

  @include reduced-motion {
    .fill {
      transition: none;
    }
  }
</style>
