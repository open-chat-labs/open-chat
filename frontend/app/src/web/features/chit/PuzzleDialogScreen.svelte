<!-- Today's daily puzzle (?chit=puzzle, ?chit=puzzle:<gameId>, ?chit=howto[:<gameId>]; 8d, #10130),
     in the CHIT dialog's place over the same backdrop. The design's PuzzleDialog plays Bridges
     only, so this is a plain frame around a play session (PuzzleSession). One frame for as long as
     the dialog is open, so its backdrop never plays in again: it waits for today's puzzles to load
     (a reload or a link lands before the first fetch) and only its body changes: "no puzzle"
     until the store holds one (a later poll may bring it), then a session, a new one for another
     game or view. The title is the session's puzzle's. Share (a solve) opens the chat picker in its
     place (PuzzleShareDialogScreen, ?chit=share:<gameId>), its back arrow returning here. -->
<script lang="ts">
    import {
        dailyPuzzleStore,
        type OpenChat,
        type PublicDailyPuzzle,
        type ResourceKey,
    } from "@client";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import SkeletonBlock from "../app/SkeletonBlock.svelte";
    import SkeletonStatus from "../app/SkeletonStatus.svelte";
    import { openablePuzzle } from "@src/core/dailyPuzzle/registry";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { getContext, onMount } from "svelte";
    import { _ } from "svelte-i18n";
    import type { DialogProps, LinkedDialog } from "../app/dialogs";
    import { canGoBack, goBack, openFromDialog } from "../app/linkedDialogs.svelte";
    import { puzzleTitle } from "@src/logic/dailyPuzzle/puzzleCard";
    import PuzzleSession from "./PuzzleSession.svelte";

    let { dialog, onClose }: DialogProps<Extract<LinkedDialog, { kind: "puzzle" }>> = $props();

    const client = getContext<OpenChat>("client");

    // today's puzzles are known once a fetch has come back: the poll's, or this one's, which also
    // settles for a guest (who has none) and after a failed fetch (none known, so none offered)
    let fetched = $state(false);
    onMount(async () => {
        if ($dailyPuzzleStore.lastFetched !== undefined) return;
        try {
            await client.dailyPuzzleFetch();
        } finally {
            fetched = true;
        }
    });
    const ready = $derived(fetched || $dailyPuzzleStore.lastFetched !== undefined);
    const how = $derived(dialog.how ?? false);

    // whether the store holds a puzzle to play: a session starts once it does, and ends if it's
    // switched off
    const available = $derived(
        ready && openablePuzzle($dailyPuzzleStore, dialog.gameId) !== undefined,
    );
    // a session per game and view
    const sessionKey = $derived(`${dialog.gameId ?? ""}|${how}`);
    // the puzzle the session plays (one the poll swapped in included), as it reports it, with the
    // session it came from
    let reported = $state<{ key: string; puzzle: PublicDailyPuzzle | undefined }>();
    // till this session has reported, the puzzle it opens (the same pick), so the title never
    // shows the generic heading or the last game's for a render
    const playing = $derived(
        reported?.key === sessionKey
            ? reported.puzzle
            : openablePuzzle($dailyPuzzleStore, dialog.gameId),
    );
    const title = $derived(
        puzzleTitle(available ? playing : undefined, (key: ResourceKey) => interpolateNewUi($_, key)),
    );

    // opened from the CHIT dialog: its back arrow returns to it in its place
    const back = $derived(canGoBack() ? goBack : undefined);
</script>

<!-- TODO(design): the design's PuzzleDialog plays Bridges only; #10654 -->
<DialogShell {title} width={560} height="auto" onBack={back} {onClose}>
    {#if available}
        {#key sessionKey}
            <PuzzleSession
                gameId={dialog.gameId}
                {how}
                onPuzzle={(puzzle) => (reported = { key: sessionKey, puzzle })}
                onShare={(gameId) => openFromDialog({ kind: "puzzle_share", gameId })}
                {onClose} />
        {/key}
    {:else if ready}
        <p class="text">{$_("dailyPuzzle.unavailable")}</p>
    {:else}
        <!-- till today's puzzles are known (#10705): PuzzleSession's board, its stats line and
             Start as shapes, where a spinner was -->
        <div class="loading" aria-busy="true">
            <SkeletonStatus />
            <SkeletonBlock shape="block" width="min(100%, 380px)" height="380px" />
            <div class="stats">
                <SkeletonBlock width="44px" />
                <SkeletonBlock width="64px" />
                <SkeletonBlock width="72px" />
            </div>
            <SkeletonBlock
                shape="block"
                width="120px"
                height="var(--control-lg)"
                radius="var(--radius-md)" />
        </div>
    {/if}
</DialogShell>

<style lang="scss">
    .text {
        margin: 0;
        text-align: center;
        font: var(--weight-regular) var(--text-base) / 1.5 var(--font-sans);
        color: var(--ink-2);
    }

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
