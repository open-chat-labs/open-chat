<!-- The daily puzzle dialog's body till today's puzzles are known (#10705): the tutorial's (a day's
     first look): PuzzleSession's board, its step's title and text, and its buttons as shapes,
     announced once. One component for the puzzle dialog (PuzzleDialogScreen) and its first frame
     while its code loads (DialogFrame), so the two can't drift apart. Eager-safe: SkeletonBlock and
     SkeletonStatus only. -->
<script lang="ts">
    import SkeletonBlock from "../app/SkeletonBlock.svelte";
    import SkeletonStatus from "../app/SkeletonStatus.svelte";
</script>

<div class="loading" aria-busy="true">
    <SkeletonStatus />
    <div class="board">
        <SkeletonBlock shape="block" height="100%" />
    </div>
    <div class="step">
        <SkeletonBlock width="140px" />
        <SkeletonBlock />
    </div>
    <div class="nav">
        <SkeletonBlock width="80px" height="6px" />
        <SkeletonBlock shape="block" width="76px" height="42px" radius="var(--radius-md)" />
    </div>
</div>

<style lang="scss">
    .loading {
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
    }

    .board {
        align-self: center;
        width: min(100%, 420px);
        aspect-ratio: 1;
    }

    .step {
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-height: 64px;
    }

    .nav {
        display: flex;
        align-items: center;
        justify-content: space-between;
    }
</style>
