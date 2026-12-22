<!-- How long a poll, a prize or a swap offer runs: its unit, then the lengths in that unit, as
     3-column rows of the builders' chips. `value` is an index into `lengths` (the library's
     lib/durations). -->
<script lang="ts">
    import { pickRunUnit, RUN_UNITS, type RunLength } from "@openchat/ui/src/lib/durations";
    import { durationText } from "@openchat/ui/src/lib/i18n";
    import { _ } from "svelte-i18n";
    import Chip from "./Chip.svelte";

    type Props = {
        lengths: readonly RunLength[];
        value: number;
        /** What the lengths are of, for a screen reader. */
        label: string;
        onChange: (index: number) => void;
    };

    let { lengths, value, label, onChange }: Props = $props();

    const picked = $derived(lengths[value].unit);
</script>

<div class="chips" role="radiogroup" aria-label={$_("ui.duration.unit.label")}>
    {#each RUN_UNITS as unit}
        <Chip on={unit === picked} onClick={() => onChange(pickRunUnit(value, unit, lengths))}>
            {$_(`ui.duration.unit.${unit}`)}
        </Chip>
    {/each}
</div>
<div class="chips" role="radiogroup" aria-label={label}>
    {#each lengths as { id, unit }, i (id)}
        {#if unit === picked}
            <Chip on={i === value} onClick={() => onChange(i)}>
                {durationText((key, values) => $_(key, { values }), id)}
            </Chip>
        {/if}
    {/each}
</div>

<style lang="scss">
    .chips {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: var(--space-6);
    }
</style>
