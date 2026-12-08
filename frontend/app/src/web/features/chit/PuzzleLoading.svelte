<!-- The daily puzzle dialog's body till today's puzzles are known (#10705): PuzzleSession's board,
     its stats line and Start as shapes, announced once. One component for the puzzle dialog
     (PuzzleDialogScreen) and its first frame while its code loads (DialogFrame), so the two
     can't drift apart. Eager-safe: SkeletonBlock and SkeletonStatus only. -->
<script lang="ts">
    import SkeletonBlock from "../app/SkeletonBlock.svelte";
    import SkeletonStatus from "../app/SkeletonStatus.svelte";
</script>

<div class="loading" aria-busy="true">
    <SkeletonStatus />
    <SkeletonBlock shape="block" width="min(100%, 380px)" height="380px" />
    <div class="stats">
        <SkeletonBlock width="44px" />
        <SkeletonBlock width="64px" />
        <SkeletonBlock width="72px" />
    </div>
    <SkeletonBlock shape="block" width="120px" height="var(--control-lg)" radius="var(--radius-md)" />
</div>

<style lang="scss">
    // PuzzleSession's column: the board, the stats, the actions
    .loading {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-12);
    }

    // a line of text (text-sm at 1.4), its stats apart as PuzzleSession's
    .stats {
        display: flex;
        align-items: center;
        gap: var(--space-16);
        height: calc(var(--text-sm) * 1.4);
    }
</style>
