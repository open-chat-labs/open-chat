<!-- A flow's amount (the prototype's): typed large with its token's symbol after it, a line under it
     with its value or what's wrong with it, and the quick picks (or the flow's own `steps`). The
     wallet's Send, the composer's Send crypto and a message's tip. -->
<script lang="ts">
    import type { QuickPick, QuickStep } from "./flows.adapter";
    import QuickPicks from "./QuickPicks.svelte";

    type Props = {
        value: string;
        symbol: string;
        /** The field's name (translated). */
        label: string;
        /** Its value, or what's wrong with it (`warn`), translated. */
        note: { text: string; warn: boolean };
        onInput: (e: Event & { currentTarget: HTMLInputElement }) => void;
        onPick?: (pick: QuickPick) => void;
        /** Picks of the flow's own, in the quick picks' place. */
        steps?: QuickStep[];
        disabled?: boolean;
        picksDisabled?: boolean;
    };

    let {
        value,
        symbol,
        label,
        note,
        onInput,
        onPick,
        steps,
        disabled = false,
        picksDisabled = false,
    }: Props = $props();
</script>

<div class="amount-card">
    <label class="amount-line">
        <input
            class="amount"
            style:width={`${Math.max(1, (value || "0").length) + 0.4}ch`}
            {value}
            oninput={onInput}
            inputmode="decimal"
            autocomplete="off"
            placeholder="0"
            aria-label={label}
            {disabled} />
        <span class="amount-symbol">{symbol}</span>
    </label>
    <span class="note" class:warn={note.warn}>{note.text}</span>
    <QuickPicks {onPick} {steps} disabled={picksDisabled} />
</div>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .amount-card {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        padding: 20px 14px 14px;
        border-radius: var(--radius-lg);
        background: var(--overlay-1);
    }

    .amount-line {
        display: flex;
        align-items: baseline;
        justify-content: center;
        gap: var(--space-8);
        max-width: 100%;
    }

    // 16px or more, or iOS zooms in on focus
    .amount {
        min-width: 1ch;
        max-width: 240px;
        padding: 0;
        border: 0;
        outline: 0;
        background: transparent;
        color: var(--ink);
        font: 800 text-size(40px) / 1.1 var(--font-sans);
        letter-spacing: -0.02em;
        text-align: end;

        &::placeholder {
            color: var(--ink-4);
        }
    }

    .amount-symbol {
        font: var(--weight-bold) text-size(18px) / 1 var(--font-sans);
        color: var(--ink-3);
    }

    .note {
        font: var(--weight-medium) text-size(13px) / 1 var(--font-mono);
        color: var(--ink-3);

        &.warn {
            color: var(--status-warning);
        }
    }
</style>
