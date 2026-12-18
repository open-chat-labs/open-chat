<!-- A streak year's celebration over the whole app, replayed from Streak years (YearCelebration,
     logic/chit). The mount lets the pointer through; the celebration takes it itself while it
     plays, and lets it through again while its particles fade after closing. The part of the app
     that rumbles is the shell's row (Shell's data-yc-shake). Without what the year's story could
     also say, as the app doesn't have them per year: the days streak insurance covered (so no "not
     one missed" line either) and the CHIT earned in it. -->
<script lang="ts">
    import YearCelebration from "@openchat/ui/src/lib/components/YearCelebration.svelte";
    import type { YearCelebration as Celebration } from "@src/logic/chit/yearCelebration.svelte";

    let { celebration }: { celebration: Celebration } = $props();

    const playing = $derived(celebration.playing);
</script>

{#if playing !== undefined}
    <div class="celebration-mount">
        <YearCelebration
            tier={playing.tier}
            streak={playing.streak}
            onClose={() => celebration.close()} />
    </div>
{/if}

<style lang="scss">
    .celebration-mount {
        // over everything, dialogs and toasts included, as the celebration's own layer is
        position: fixed;
        inset: 0;
        z-index: 300;
        pointer-events: none;
    }
</style>
