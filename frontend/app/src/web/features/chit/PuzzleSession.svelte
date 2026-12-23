<!-- A play session on today's puzzle, the body of the puzzle dialog's frame (PuzzleDialogScreen) once
     today's puzzles are known. It's laid out as the design's PuzzleDialog, for every game: the app's
     own boards (core/dailyPuzzle), driven by the same flow as the old puzzle screens
     (DailyPuzzleGame, logic/dailyPuzzle).
     - Tutorial: the game's demo (DemoSteps) before Start, or over a game under way: the board, the
       step's title and text, the dots, Back and Next, and on the last step the way to the puzzle.
     - Play: the time, hints and streak as chips, the board, and beside it (under it in a narrow
       window) how far it is (for a game that counts it), the rules, a hint's sentence, Undo, Reset
       and Use a hint; before the puzzle is started, Start with its fee, which only that button pays.
       A press that only landed on Start or the hint because it took the last button's place doesn't
       pay (PayGuard). And Use a hint never moves while the puzzle is played, or a click too many on
       Undo or Reset would land on it: what comes and goes (`.message`) has a place of its own above
       the buttons, the buttons keep their height whatever they say, and the wide card's side takes
       the board's height, its rules scrolling if they need more.
     - Solving, for a solve made here (SolveReveal, as on native): the "Challenge solved" banner over
       the finished board first (AchievementToast at native's speed, just under five seconds; a
       click on it, Enter or Space skips it), with every other button of the game's off. The CHIT
       is paid by then, so closing the dialog loses nothing.
     - Solved: the trophy, the time, hints and streak, the CHIT it paid, Share to chat (a solve slow
       enough to be carded, `canShare`) and Done, over the next puzzle's countdown.
     Opened on how to play (`how`), the tutorial shows once the game is under way (the demo stands in
     for the board before it starts, and a solved puzzle shows its result, never the tutorial). -->
<script lang="ts" module>
    import type { PublicDailyPuzzle } from "@client";

    /** What the frame shows for the session. */
    export type PuzzleSessionInfo = {
        puzzle: PublicDailyPuzzle | undefined;
        view: "none" | "tutorial" | "play" | "solved";
        /** The tutorial's step, for the header. */
        step: { index: number; count: number } | undefined;
        /** Whether the puzzle is under way (or solved), rather than still to start. */
        started: boolean;
        /** The board beside its rules, in a wide card. */
        wide: boolean;
        /** A paid call or the board's check is under way: nothing closes the dialog. */
        locked: boolean;
        /** The tutorial's way out: Skip before Start, Back to puzzle over a game under way. */
        leaveTutorial: { label: string; run: () => void } | undefined;
        howToPlay: (() => void) | undefined;
    };

    // the design's: from here up, the board has its rules beside it
    const WIDE_QUERY = "(min-width: 900px)";
</script>

<script lang="ts">
    import {
        currentUserIdStore,
        formatTimeRemaining,
        type OpenChat,
        type ResourceKey,
    } from "@client";
    import AchievementToast from "@openchat/ui/src/features/components/AchievementToast.svelte";
    import { useT } from "@openchat/ui/src/lib/i18n";
    import { DemoSteps } from "@src/core/dailyPuzzle/demoSteps.svelte";
    import { toastingPuzzleHost } from "@src/core/dailyPuzzle/puzzleHost";
    import { openDailyPuzzle } from "@src/core/dailyPuzzle/registry";
    import { interpolateNewUi, i18nKey } from "@src/i18n/i18n";
    import {
        formatSolveTime,
        gameNameKey,
        hintButtonParts,
    } from "@src/logic/dailyPuzzle/dailyPuzzle.svelte";
    import { PayGuard } from "@src/logic/dailyPuzzle/payGuard";
    import { puzzleHeading } from "@src/logic/dailyPuzzle/puzzleCard";
    import { ruleSentences } from "@src/logic/dailyPuzzle/ruleSentences";
    import { SolveReveal } from "@src/logic/dailyPuzzle/solveReveal.svelte";
    import { now500 } from "@src/stores/time";
    import { getContext, onDestroy, untrack } from "svelte";
    import { MediaQuery } from "svelte/reactivity";
    import { _, locale } from "svelte-i18n";

    type Props = {
        // the game to play, or the first on today's rota
        gameId: string | undefined;
        // opened on how to play
        how: boolean;
        // told what the frame shows for the session, as it changes
        onInfo: (info: PuzzleSessionInfo) => void;
        // shares the result of the game played into a chat (#10236)
        onShare: (gameId: string) => void;
        onDone: () => void;
    };

    let { gameId, how, onInfo, onShare, onDone }: Props = $props();

    const client = getContext<OpenChat>("client");
    const tr = (key: ResourceKey) => interpolateNewUi($_, key);
    const t = useT();

    // the game the link names, or the first on today's rota; no `game` for a puzzle this build
    // can't draw
    const opened = openDailyPuzzle(
        client,
        // read once: PuzzleDialogScreen makes a new session for another game or view
        untrack(() => gameId),
        $currentUserIdStore,
        {
            ...toastingPuzzleHost(
                (key) => $_(key),
                () => $locale,
            ),
            holdsOwnSolve: true,
        },
    );
    const { def, game } = opened;
    if (untrack(() => how)) game?.openTutorial();
    onDestroy(() => game?.dispose());

    // the demo's steps, back to the first as it's shown again
    const steps = def?.demo === undefined ? undefined : new DemoSteps(def);

    function howToPlay() {
        steps?.restart();
        game?.showHowToPlay();
    }

    // the session's puzzle, which the poll may have replaced since this opened
    const current = $derived(game?.puzzle ?? opened.puzzle);
    const solved = $derived(game?.solved);
    // the banner, then the solved view, for a solve made here; anew for a puzzle the poll swaps in
    const reveal = $derived.by(() => {
        void current;
        return new SolveReveal(untrack(() => game?.solved !== undefined));
    });
    $effect.pre(() => reveal.observe(solved !== undefined, game?.solvedHere));
    const celebrating = $derived(solved !== undefined && reveal.view === "banner");
    const view = $derived.by((): PuzzleSessionInfo["view"] => {
        if (game === undefined || current === undefined) return "none";
        if (solved !== undefined) return reveal.view === "solved" ? "solved" : "play";
        return game.showsDemo && steps !== undefined ? "tutorial" : "play";
    });
    const roomy = new MediaQuery(WIDE_QUERY);
    const wide = $derived(view === "play" && roomy.current);

    // What a press now would do, where one left over from what was there before mustn't: pay (Start,
    // the hint), skip the banner, or Share or Done, which come where the board or the banner was.
    // A paid one changes with the puzzle, the price and each hint bought, and goes while a call is
    // under way, so whatever comes after is a new offer.
    const guard = new PayGuard();
    const offer = $derived.by(() => {
        if (celebrating || view === "solved") return `${view}|${current?.number}`;
        if (game === undefined || view !== "play" || game.busy) return undefined;
        if (!game.started) {
            return game.canStart ? `start|${game.puzzle.number}|${game.entryFee}` : undefined;
        }
        return game.hintDisabled
            ? undefined
            : `hint|${game.puzzle.number}|${game.hintPrice}|${game.hintsUsed}`;
    });
    $effect(() => guard.offer(offer, performance.now()));

    // every press in the window, wherever it lands, before the button it lands on hears of it
    function pointerPress(e: MouseEvent) {
        // a click from the keyboard or a screen reader has no place
        const placed = e.type !== "click" || e.detail > 0;
        guard.press(e.timeStamp, placed ? { x: e.clientX, y: e.clientY } : undefined);
    }

    function keyPress(e: KeyboardEvent) {
        if (e.key !== "Enter" && e.key !== " ") return;
        guard.press(e.timeStamp);
        // the keyboard's way to skip the banner, but not from a button (Close)
        const onButton = e.target instanceof Element && e.target.closest("button, [role=button]");
        if (!celebrating || onButton) return;
        // Space would scroll the card
        e.preventDefault();
        meant(() => reveal.bannerDone());
    }

    // does it unless the press is left over from what was there before
    function meant(action: () => void) {
        if (guard.allows()) action();
    }

    // The banner holds for as long as the pointer is on it, which here would keep the player from
    // the solved view: it never hears of the pointer
    function noHover(node: HTMLElement) {
        const stop = (e: Event) => e.stopPropagation();
        node.addEventListener("mouseenter", stop, true);
        return { destroy: () => node.removeEventListener("mouseenter", stop, true) };
    }

    // the tutorial's way out, before Start and over a game under way
    function leaveTutorial() {
        if (game?.tutorialOpen) game.toggleTutorial();
        else game?.skipDemo();
    }
    const backToPuzzle = $derived(t("ui.puzzleDialog.backToPuzzle"));

    $effect.pre(() => {
        const info: PuzzleSessionInfo = {
            puzzle: current,
            view,
            started: game?.started ?? false,
            step:
                view === "tutorial" && steps !== undefined
                    ? { index: steps.index, count: steps.count }
                    : undefined,
            wide,
            locked: game !== undefined && (game.busy || game.submitting),
            leaveTutorial:
                view === "tutorial"
                    ? {
                          label: game?.tutorialOpen ? backToPuzzle : t("ui.puzzleDialog.skip"),
                          run: leaveTutorial,
                      }
                    : undefined,
            howToPlay: view === "play" && game?.offersHowToPlay ? howToPlay : undefined,
        };
        untrack(() => onInfo(info));
    });

    const hint = $derived(game === undefined ? undefined : hintButtonParts(game.hintButton));
    const rules = $derived(
        game === undefined ? [] : ruleSentences(tr(game.rulesKey), $locale ?? "en"),
    );
    const heading = $derived(puzzleHeading(current, false, tr));
    const nextIn = $derived(
        current === undefined
            ? ""
            : formatTimeRemaining($now500, Math.max($now500, Number(current.expiresAt)), true),
    );
</script>

<svelte:window
    onpointerdowncapture={pointerPress}
    onclickcapture={pointerPress}
    onkeydowncapture={keyPress} />

<!-- a paid call under way, in the label's colour, as the library's Button draws its own -->
{#snippet spinner()}
    <svg class="spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" opacity="0.25" />
        <circle
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            stroke-width="3"
            stroke-linecap="round"
            stroke-dasharray="17.6 62.8" />
    </svg>
{/snippet}

{#if current === undefined}
    <p class="text">{$_("dailyPuzzle.unavailable")}</p>
{:else if game === undefined}
    <p class="text">{$_("dailyPuzzle.needsNewerApp")}</p>
{:else if view === "solved" && solved !== undefined}
    {@const time = formatSolveTime(Number(solved.solveTimeMs))}
    <div class="solved">
        <span class="trophy" aria-hidden="true"><span class="trophy-icon"></span></span>
        <div class="solved-heading">
            <span class="solved-title">{t("ui.puzzleDialog.solvedIn", { time })}</span>
            <span class="solved-sub">{heading.title} · {heading.sub}</span>
            <span class="reward">
                {tr(i18nKey("dailyPuzzle.reward", { reward: solved.reward }))}
            </span>
        </div>
        <div class="results">
            <span class="result">
                <span class="result-value">{time}</span>
                <span class="result-label">{t("ui.puzzleDialog.time")}</span>
            </span>
            <span class="result">
                <span class="result-value">{solved.hintsUsed}</span>
                <span class="result-label">{t("ui.puzzleDialog.hints")}</span>
            </span>
            <span class="result">
                <span class="result-value chit">{solved.streak}</span>
                <span class="result-label">{t("ui.puzzleDialog.puzzleStreak")}</span>
            </span>
        </div>
        <div class="row">
            {#if game.canShare}
                <button type="button" class="action" onclick={() => meant(() => onShare(game.puzzle.gameId))}>
                    <span class="action-icon share"></span>{t("ui.puzzleDialog.share")}
                </button>
            {/if}
            <button type="button" class="action" onclick={() => meant(onDone)}>
                {t("ui.common.done")}
            </button>
        </div>
        <span class="next">{t("ui.puzzleDialog.nextIn", { countdown: nextIn })}</span>
    </div>
{:else if view === "tutorial" && steps?.board !== undefined && steps.frame !== undefined}
    {@const demoBoard = steps.board}
    <div class="tutorial">
        <!-- the buttons below step through it; a click on the board is a shortcut -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="board demo" onclick={() => steps.tapBoard()}>
            <demoBoard.Board
                board={demoBoard}
                violations={steps.violations}
                focus={steps.pointed}
                target={steps.pointed}
                disabled
                onTap={() => {}} />
        </div>
        <div class="step" aria-live="polite" aria-atomic="true">
            <span class="step-title">
                {tr(i18nKey(`${def?.i18nPrefix}.${steps.frame.title}`))}
            </span>
            <span class="step-text">
                {tr(i18nKey(`${def?.i18nPrefix}.${steps.frame.caption}`))}
            </span>
        </div>
        <div class="step-nav">
            <span class="dots" aria-hidden="true">
                {#each { length: steps.count } as _dot, i (i)}
                    <span
                        class="dot"
                        class:current={i === steps.index}
                        class:passed={i <= steps.index}></span>
                {/each}
            </span>
            {#if !steps.isFirst}
                <button type="button" class="action nav" onclick={() => steps.prev()}>
                    {t("ui.common.back")}
                </button>
            {/if}
            <!-- the last step goes to the puzzle, where Start says its fee: the tutorial takes none -->
            <button
                type="button"
                class="action nav primary"
                onclick={() => (steps.isLast ? leaveTutorial() : steps.next())}>
                {#if !steps.isLast}
                    {t("ui.common.next")}
                {:else if game.tutorialOpen}
                    {backToPuzzle}
                {:else}
                    {t("ui.puzzleDialog.startToday")}
                {/if}
            </button>
        </div>
    </div>
{:else}
    {@const progress = game.board.progress}
    <div class="play">
        <!-- there before it has anything to say, so a screen reader hears it -->
        <span class="announcement" role="status">
            {celebrating && solved !== undefined
                ? t(`ui.achievementToast.announce${solved.reward > 0 ? "Reward" : ""}`, {
                      kicker: $_("native.chit.challengeSolved"),
                      title: $_(gameNameKey(game.puzzle.gameId)),
                      reward: solved.reward,
                  })
                : ""}
        </span>
        <div class="stats">
            <span class="stat" title={t("ui.puzzleDialog.time")}>
                <span class="stat-icon timer"></span>
                <span class="mono">{formatSolveTime(game.elapsed($now500))}</span>
            </span>
            <span class="stat" title={t("ui.puzzleDialog.hintsUsed")}>
                <span class="stat-icon spark"></span>
                {t("ui.puzzleDialog.hintCount", { count: game.hintsUsed })}
            </span>
            <span class="stat streak" title={t("ui.puzzleDialog.puzzleStreak")}>
                <span class="stat-icon flame"></span>
                {t("ui.puzzleDialog.dayCount", { count: game.streak })}
            </span>
            {#if def?.Settings !== undefined}
                <def.Settings />
            {/if}
        </div>
        <div class="grid" class:wide>
            <!-- every game's board, whose colours are its own in either theme, on the same card -->
            <div class="board" class:pending={!game.started} class:checking-board={game.submitting} aria-busy={game.submitting}>
                <game.board.Board
                    board={game.board}
                    violations={game.violations}
                    focus={game.focus}
                    target={game.target}
                    greyed={!game.started}
                    disabled={game.inputDisabled}
                    onTap={(key: number) => game.tap(key)} />
                {#if celebrating && solved !== undefined}
                    <!-- said once, by the session's own status below -->
                    <div class="celebration" aria-hidden="true">
                        <div class="banner" use:noHover>
                            <AchievementToast
                                kicker={$_("native.chit.challengeSolved")}
                                title={$_(gameNameKey(game.puzzle.gameId))}
                                reward={solved.reward}
                                icon="trophy"
                                speed={1.25}
                                outroSpeed={1.8}
                                onClick={() => meant(() => reveal.bannerDone())}
                                onDone={() => reveal.bannerDone()} />
                        </div>
                    </div>
                {/if}
            </div>
            <div class="side">
                {#if wide || progress !== undefined || game.showsRules}
                    <div class="info">
                        {#if progress !== undefined && def?.progressLabel !== undefined}
                            <div class="progress">
                                <span class="progress-head">
                                    <span>{t(def.progressLabel)}</span>
                                    <span class="mono soft">{progress.done} / {progress.total}</span>
                                </span>
                                <span class="progress-track">
                                    <span
                                        class="progress-fill"
                                        style:width="{(progress.done / Math.max(1, progress.total)) * 100}%"
                                    ></span>
                                </span>
                            </div>
                        {/if}
                        {#if wide || game.showsRules}
                            <div class="rules">
                                <span class="rules-title">{t("ui.puzzleDialog.rulesTitle")}</span>
                                {#each rules as rule, i (i)}
                                    <span class="rule"><span class="rule-n">{i + 1}</span>{rule}</span>
                                {/each}
                            </div>
                        {/if}
                    </div>
                {/if}
                <!-- one thing at a time. Under the board its room is kept when it's empty -->
                {#if game.started || game.replaced}
                    <div class="message">
                        {#if game.submitting}
                            <span class="checking" role="status">
                                {t("ui.puzzleDialog.checking")}
                            </span>
                        {:else if game.canCheckAgain}
                            <button type="button" class="action" onclick={() => game.submit()}>
                                <span class="action-icon reset"></span>{t("ui.puzzleDialog.checkAgain")}
                            </button>
                        {:else if game.caption !== undefined}
                            <p class="caption" class:mistake={game.mistakes.size > 0} role="status">
                                {tr(game.caption)}
                            </p>
                        {:else if game.replaced}
                            <p class="caption">{$_("dailyPuzzle.replaced")}</p>
                        {/if}
                    </div>
                {/if}
                {#if !game.started}
                    <!-- busy, it keeps its look and focus (aria-disabled), with a spinner -->
                    <button
                        type="button"
                        class="action primary"
                        disabled={!game.canStart && !game.busy}
                        aria-disabled={game.busy || undefined}
                        aria-busy={game.busy}
                        onclick={() => meant(() => game.start())}>
                        {#if game.busy}{@render spinner()}{/if}
                        {game.entryFee === 0
                            ? $_("dailyPuzzle.startFree")
                            : tr(i18nKey("dailyPuzzle.startFee", { fee: game.entryFee }))}
                    </button>
                {:else}
                    <div class="row">
                        <button
                            type="button"
                            class="action"
                            disabled={!game.canUndo}
                            onclick={() => game.undo()}>
                            <span class="action-icon undo"></span>{t("ui.common.undo")}
                        </button>
                        <!-- asks again before it clears the board (#9361) -->
                        <button
                            type="button"
                            class="action"
                            class:danger={game.resetArmed}
                            disabled={!game.canReset}
                            onclick={() => game.reset()}>
                            <span class="action-icon reset"></span>
                            {game.resetArmed
                                ? $_("dailyPuzzle.resetConfirm")
                                : t("ui.puzzleDialog.reset")}
                        </button>
                    </div>
                    <button
                        type="button"
                        class="action hint"
                        disabled={game.hintDisabled && !game.busy}
                        aria-disabled={game.busy || undefined}
                        aria-busy={game.busy}
                        onclick={() => meant(() => game.hint())}>
                        {#if game.busy}
                            {@render spinner()}
                        {:else}
                            <span class="hint-icon"></span>
                        {/if}
                        {#if hint !== undefined}
                            {tr(hint.label)}
                            {#if hint.meta.length > 0}
                                <span class="hint-meta">{hint.meta.map(tr).join(" · ")}</span>
                            {/if}
                        {/if}
                    </button>
                {/if}
            </div>
        </div>
    </div>
{/if}

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .text {
        margin: 0;
        text-align: center;
        font: var(--weight-regular) var(--text-base) / 1.5 var(--font-sans);
        color: var(--ink-2);
    }

    .mono {
        font-family: var(--font-mono);
    }

    .soft {
        color: var(--ink-2);
    }

    // ---- the buttons: the design's quiet one, the accent (`primary`), the hint's

    .action {
        @include flex-center;
        gap: 7px;
        min-height: 42px;
        padding: 6px var(--space-14);
        border: 0;
        border-radius: var(--radius-md);
        background: var(--overlay-2);
        font: var(--weight-semibold) var(--text-sm) / 1.2 var(--font-sans);
        color: var(--ink);
        cursor: pointer;

        &:hover:not(:disabled) {
            background: var(--overlay-3);
        }

        &:focus-visible {
            @include focus-ring;
        }

        &:disabled {
            opacity: 0.45;
            cursor: default;
        }

        &[aria-busy="true"] {
            cursor: progress;
        }

        &.primary {
            background: var(--accent);
            color: var(--on-accent);
            font-weight: var(--weight-bold);

            &:hover:not(:disabled) {
                background: var(--accent);
                filter: brightness(1.08);
            }
        }

        &.danger {
            color: var(--status-danger);
        }
    }

    .action-icon {
        &.undo {
            @include icon(rotate-back, 15px);
        }

        &.reset {
            @include icon(refresh, 15px);
        }

        &.share {
            @include icon(share, 15px);
        }
    }

    .spin {
        flex: none;
        width: 15px;
        height: 15px;
        animation: oc-spin 0.9s linear infinite;
    }

    .row {
        display: flex;
        gap: 8px;

        > .action {
            flex: 1;
            min-width: 0;
        }
    }

    // ---- the board, on its card

    .board {
        position: relative;
        box-sizing: border-box;
        width: 100%;
        align-self: start;
        padding: 10px;
        border-radius: var(--radius-lg);
        background: var(--surface-2);
        box-shadow: inset 0 0 0 1px var(--line-1);

        &.pending {
            opacity: 0.6;
        }

        &.checking-board {
            opacity: 0.7;
        }

        &.demo {
            max-width: 420px;
            align-self: center;
            cursor: pointer;
        }
    }

    // the solve's banner, in the middle of the board, or of what shows of it when the card scrolls
    .celebration {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        // the widest (a long language, a narrow window) never makes the card scroll sideways
        overflow-x: clip;
        pointer-events: none;
    }

    .banner {
        position: sticky;
        top: var(--space-16);
        bottom: var(--space-16);
        width: 100%;
        height: 64px;

        > :global(*) {
            pointer-events: auto;
        }
    }

    .announcement {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }

    // ---- the tutorial

    .tutorial {
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
    }

    .step {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-height: 64px;
    }

    .step-title {
        font: var(--weight-bold) var(--text-md) / 1.2 var(--font-sans);
    }

    .step-text {
        font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
        color: var(--ink-2);
        text-wrap: pretty;
    }

    .step-nav {
        display: flex;
        align-items: center;
        gap: var(--space-10);
    }

    .nav.primary {
        padding-inline: var(--space-18);
    }

    .dots {
        flex: 1;
        display: flex;
        gap: 6px;
    }

    .dot {
        width: 6px;
        height: 6px;
        border-radius: 3px;
        background: var(--overlay-3);
        transition:
            width 200ms var(--ease-out),
            background 200ms;

        &.passed {
            background: var(--accent);
        }

        &.current {
            width: 22px;
        }
    }

    // ---- the board in play, and what's beside it

    .play {
        display: flex;
        flex-direction: column;
        gap: var(--space-14);
    }

    .stats {
        display: flex;
        gap: 8px;
    }

    .stat {
        flex: 1;
        min-width: 0;
        @include flex-center;
        gap: 7px;
        height: 34px;
        border-radius: var(--radius-md);
        background: var(--surface-2);
        font: var(--weight-semibold) var(--text-sm) / 1 var(--font-sans);
        white-space: nowrap;

        &.streak {
            color: var(--status-chit);
        }
    }

    .stat-icon {
        &.timer {
            @include icon(timer, 14px);
        }

        &.spark {
            @include icon(spark, 14px);
        }

        &.flame {
            @include icon(flame, 14px);
        }
    }

    .grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-20, 20px);

        &.wide {
            grid-template-columns: minmax(0, 1fr) 300px;
            // room for the rules beside a board that's wider than it's tall
            grid-template-rows: minmax(420px, auto);
        }
    }

    .side {
        display: flex;
        flex-direction: column;
        gap: var(--space-14);
        min-width: 0;

        // the board's height, whatever it holds
        .wide & {
            contain: size;
        }

        // two lines of a label's room, kept with one: "Reset" asks "Clear the board?"
        > .action {
            flex: none;
            height: max(44px, calc(2.4em + 12px));
        }

        > .row {
            flex: none;
        }

        > .row > .action {
            height: max(42px, calc(2.4em + 12px));
        }
    }

    .info {
        display: flex;
        flex-direction: column;
        gap: var(--space-14);

        .wide & {
            flex: 1 1 0;
            min-height: 0;
            overflow-y: auto;
        }
    }

    // a hint's sentence, a mistake, the board's check. The 3px is a focus ring's room
    .message {
        box-sizing: border-box;
        flex: none;
        height: calc(6 * var(--text-sm) + 6px); // four lines
        margin: -3px;
        padding: 3px;
        overflow-y: auto;

        .wide & {
            height: auto;
            max-height: 50%;

            &:empty {
                display: none;
            }
        }
    }

    .progress {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 12px 14px;
        border-radius: var(--radius-md);
        background: var(--surface-2);
    }

    .progress-head {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        font: var(--weight-semibold) var(--text-sm) / 1 var(--font-sans);
        white-space: nowrap;
    }

    .progress-track {
        height: 6px;
        border-radius: 3px;
        background: var(--overlay-2);
        overflow: hidden;
    }

    .progress-fill {
        display: block;
        height: 100%;
        border-radius: 3px;
        background: var(--accent);
        transition: width 240ms var(--ease-out);
    }

    .rules {
        display: flex;
        flex-direction: column;
        gap: 9px;
        font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
        color: var(--ink-2);
    }

    .rules-title {
        font: var(--weight-semibold) var(--text-xs) / 1 var(--font-sans);
        color: var(--ink-3);
    }

    .rule {
        display: flex;
        gap: 8px;
        text-wrap: pretty;
    }

    .rule-n {
        flex: none;
        @include flex-center;
        width: 18px;
        height: 18px;
        margin-top: 1px;
        border-radius: 50%;
        background: var(--overlay-2);
        // px: a number in a fixed circle
        font: var(--weight-bold) 10.5px/1 var(--font-mono);
    }

    .caption {
        margin: 0;
        font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
        color: var(--ink-2);
        text-wrap: pretty;

        &.mistake {
            color: var(--status-danger);
        }
    }

    .checking {
        font: var(--weight-medium) var(--text-sm) / 1.3 var(--font-sans);
        color: var(--ink-3);
    }

    .action.hint {
        gap: 8px;
        min-height: 44px;
        background: color-mix(in oklch, var(--status-chit) 16%, var(--surface-2));
        box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--status-chit) 35%, transparent);

        &:hover:not(:disabled) {
            background: color-mix(in oklch, var(--status-chit) 16%, var(--surface-2));
            filter: brightness(1.12);
        }

        &:focus-visible {
            @include focus-ring;
        }
    }

    .hint-icon {
        @include icon(spark, 15px, var(--status-chit));
    }

    .hint-meta {
        font: var(--weight-medium) var(--text-xs) / 1 var(--font-mono);
        color: var(--ink-2);
    }

    // ---- solved

    .solved {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-16);
        padding-top: var(--space-6);
        text-align: center;

        > .row {
            width: 100%;

            > .action {
                gap: 8px;
                min-height: 44px;
            }
        }
    }

    .trophy {
        @include flex-center;
        width: 80px;
        height: 80px;
        border-radius: 24px;
        background: var(--accent-soft);
        animation: oc-pz-pop 420ms var(--ease-out) both;

        @include reduced-motion {
            animation: none;
        }
    }

    .trophy-icon {
        @include icon(trophy, 38px, var(--accent-bright));
    }

    .solved-heading {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .solved-title {
        font: var(--weight-bold) text-size(22px) / 1.1 var(--font-sans);
        letter-spacing: -0.01em;
    }

    .solved-sub {
        font: var(--weight-medium) var(--text-sm) / 1.2 var(--font-sans);
        color: var(--ink-3);
    }

    .reward {
        font: var(--weight-semibold) var(--text-sm) / 1.2 var(--font-sans);
        color: var(--status-chit);
    }

    .results {
        width: 100%;
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
    }

    .result {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 12px 8px;
        border-radius: var(--radius-md);
        background: var(--surface-2);
    }

    .result-value {
        font: var(--weight-bold) var(--text-xl) / 1 var(--font-mono);

        &.chit {
            color: var(--status-chit);
        }
    }

    .result-label {
        font: var(--weight-medium) var(--text-xs) / 1.2 var(--font-sans);
        color: var(--ink-3);
    }

    .next {
        font: var(--weight-medium) var(--text-xs) / 1.2 var(--font-mono);
        color: var(--ink-4);
    }
</style>
