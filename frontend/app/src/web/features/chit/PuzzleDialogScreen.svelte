<!-- Today's daily puzzle (?chit=puzzle, ?chit=puzzle:<gameId>, ?chit=howto[:<gameId>]; 8d, #10130),
     in the CHIT dialog's place over the same backdrop, laid out as the design's PuzzleDialog. That
     one plays Bridges only, so the app draws it for every game: its frame (PuzzleFrame) around a
     play session (PuzzleSession). One frame for as long as
     the dialog is open, so its backdrop never plays in again: it waits for today's puzzles to load
     (a reload or a link lands before the first fetch) and only its body changes: "no puzzle"
     until the store holds one (a later poll may bring it), then a session, a new one for another
     game or view. The header is the session's. Share (a solve) opens the chat picker in its
     place (PuzzleShareDialogScreen, ?chit=share:<gameId>), its back arrow returning here. A solve's
     banner plays at the bottom of the window, over the backdrop and clear of the card. -->
<script lang="ts">
    import {
        dailyPuzzleStore,
        type OpenChat,
        type ResourceKey,
    } from "@client";
    import AchievementToast from "@openchat/ui/src/features/components/AchievementToast.svelte";
    import PuzzleFrame from "./PuzzleFrame.svelte";
    import PuzzleLoading from "./PuzzleLoading.svelte";
    import { openablePuzzle } from "@src/core/dailyPuzzle/registry";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { getContext, onMount } from "svelte";
    import { _ } from "svelte-i18n";
    import type { DialogProps, LinkedDialog } from "../app/dialogs";
    import { canGoBack, goBack, openFromDialog } from "../app/linkedDialogs.svelte";
    import { bottomAnchorFor } from "../../shell/bottomAnchors.svelte";
    import { puzzleHeading } from "@src/logic/dailyPuzzle/puzzleCard";
    import PuzzleSession, { type PuzzleSessionInfo } from "./PuzzleSession.svelte";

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
    // what the session reports for the frame (its puzzle, one the poll swapped in included, and the
    // view it shows), with the session it came from
    let reported = $state<{ key: string; info: PuzzleSessionInfo }>();
    const session = $derived(
        available && reported?.key === sessionKey ? reported.info : undefined,
    );
    // till this session has reported, the puzzle it opens (the same pick), so the header never
    // shows the generic heading or the last game's for a render
    const playing = $derived(
        available ? (session?.puzzle ?? openablePuzzle($dailyPuzzleStore, dialog.gameId)) : undefined,
    );
    const heading = $derived(
        puzzleHeading(
            playing,
            session?.view === "tutorial",
            (key: ResourceKey) => interpolateNewUi($_, key),
            session?.step,
        ),
    );

    // The banner holds for as long as the pointer is on it, which here would keep the player from
    // the solved view: it never hears of the pointer
    function noHover(node: HTMLElement) {
        const stop = (e: Event) => e.stopPropagation();
        node.addEventListener("mouseenter", stop, true);
        return { destroy: () => node.removeEventListener("mouseenter", stop, true) };
    }

    // opened from the CHIT dialog: its back arrow returns to it in its place
    const back = $derived(canGoBack() ? goBack : undefined);
</script>

<PuzzleFrame
    title={heading.title}
    sub={heading.sub}
    wide={session?.wide}
    locked={session?.locked}
    content={`${session?.view}|${session?.started}`}
    leave={session?.leaveTutorial}
    onHowToPlay={session?.howToPlay}
    onBack={back}
    leftOver={session?.leftOver}
    foot={session?.banner === undefined ? undefined : banner}
    board={session?.board}
    {onClose}>
    {#snippet children(close)}
        {#if available}
            {#key sessionKey}
                <PuzzleSession
                    gameId={dialog.gameId}
                    {how}
                    onInfo={(info) => (reported = { key: sessionKey, info })}
                    onShare={(gameId) => openFromDialog({ kind: "puzzle_share", gameId })}
                    onDone={close} />
            {/key}
        {:else if ready}
            <p class="text">{$_("dailyPuzzle.unavailable")}</p>
        {:else}
            <!-- till today's puzzles are known (#10705), where a spinner was -->
            <PuzzleLoading />
        {/if}
    {/snippet}
</PuzzleFrame>

{#snippet banner()}
    {#if session?.banner !== undefined}
        <!-- the session says it, once -->
        <div class="banner" aria-hidden="true" use:noHover {@attach bottomAnchorFor("banner")}>
            <div class="toast">
                <AchievementToast
                    kicker={session.banner.kicker}
                    title={session.banner.title}
                    reward={session.banner.reward}
                    showZeroReward
                    icon="trophy"
                    speed={1.25}
                    outroSpeed={1.8}
                    onClick={session.skipBanner}
                    onDone={session.bannerDone} />
            </div>
        </div>
    {/if}
{/snippet}

<style lang="scss">
    .banner {
        height: 100%;
    }

    .toast {
        position: relative;
        height: 64px;

        > :global(*) {
            pointer-events: auto;
        }
    }

    .text {
        margin: 0;
        text-align: center;
        font: var(--weight-regular) var(--text-base) / 1.5 var(--font-sans);
        color: var(--ink-2);
    }
</style>
