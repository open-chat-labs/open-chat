<!-- A dialog's first frame while its code loads (#10705, dialogFrame): drawn at once from the eager
     chunk, in place of DialogScreen's spinner, for the dialogs whose screens open on a loading
     state of their own. Their card, header and the chrome that doesn't wait for data, with the
     data as shapes, close to the screen's own loading state (to a few px: the CHIT dialog's and
     the claim history's cards are drawn here as their library components draw them), so the screen
     takes its place without moving much; DialogScreen keeps it from entering again. Back, close,
     the backdrop and Esc work as the screen's will. Plain markup, DialogShell and the library's
     skeleton-shape mixin only. -->
<script lang="ts">
    import { modal } from "@openchat/ui/src/lib/behaviours/modal";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import { useT } from "@openchat/ui/src/lib/i18n";
    import { _ } from "svelte-i18n";
    import type { DialogFrameKind } from "./dialogFrame";
    import { canGoBack, goBack } from "./linkedDialogs.svelte";

    let { kind, onClose }: { kind: DialogFrameKind; onClose: () => void } = $props();

    const t = useT();
    // opened from another dialog: its back arrow, as the screen's
    const back = canGoBack() ? goBack : undefined;
</script>

{#snippet status()}
    <span class="status" role="status">{t("ui.common.loading")}</span>
{/snippet}

{#if kind === "chit" || kind === "claim_history"}
    <div
        class="layer oc-dialog-layer"
        class:claim={kind === "claim_history"}
        role="dialog"
        aria-modal="true"
        aria-busy="true"
        use:modal={onClose}>
        <div class="oc-veil" onclick={onClose} aria-hidden="true"></div>
        <div class="card">
            <div class="head">
                {#if back}
                    <span
                        class="icon-button back"
                        onclick={back}
                        onkeydown={(e) => e.key === "Enter" && back?.()}
                        role="button"
                        tabindex="0"
                        aria-label={t("ui.common.back")}><span class="glyph back-glyph"></span></span>
                {/if}
                {#if kind === "claim_history"}<span class="head-tile"><span class="head-glyph"></span></span>{/if}
                <div class="heading">
                    <span class="title"
                        >{t(kind === "chit" ? "ui.chitDialog.title" : "ui.claimHistoryDialog.title")}</span>
                    <span class="subtitle"><span class="sk" style:width={kind === "chit" ? "96px" : "72px"}></span></span>
                </div>
                {#if kind === "chit"}
                    <span class="icon-button inert"><span class="glyph gear"></span></span>
                    <span class="icon-button inert"><span class="glyph trophy"></span></span>
                {/if}
                <span
                    class="icon-button"
                    onclick={onClose}
                    onkeydown={(e) => e.key === "Enter" && onClose()}
                    role="button"
                    tabindex="0"
                    aria-label={t("ui.common.close")}><span class="glyph close-glyph"></span></span>
            </div>
            {#if kind === "chit"}
                <div class="body chit-body">
                    {@render status()}
                    <div class="summary" aria-hidden="true">
                        <div class="ring"><span class="sk block" style:width="44px" style:height="28px"></span></div>
                        <div class="totals">
                            <span class="sk" style:width="72px" style:height="9px"></span>
                            <span class="sk block" style:width="150px" style:height="26px"></span>
                            <span class="sk" style:width="130px"></span>
                        </div>
                    </div>
                    <div class="milestones" aria-hidden="true">
                        <span class="sk" style:width="55%"></span>
                        <span class="bar"></span>
                    </div>
                    <div class="claim-area" aria-hidden="true">
                        <span class="sk block claim"></span>
                        <span class="sk" style:width="70%"></span>
                        <span class="sk" style:width="110px"></span>
                    </div>
                    <div class="extras" aria-hidden="true">
                        {#each [60, 62, 62] as height, i (i)}
                            <div class="row" class:boxed={i < 2} style:height="{height}px">
                                <span class="tile"></span>
                                <span class="row-text"
                                    ><span class="sk" style:width={["45%", "55%", "40%"][i]}></span><span
                                        class="sk"
                                        style:width={["70%", "60%", "50%"][i]}></span
                                    ></span>
                            </div>
                        {/each}
                    </div>
                </div>
            {:else}
                <div class="body claim-body">
                    {@render status()}
                    <div class="calendar" aria-hidden="true">
                    <div class="month-bar">
                        <span class="step"></span>
                        <span class="month-text"
                            ><span class="sk block" style:width="120px" style:height="15px"></span><span
                                class="sk"
                                style:width="150px"
                                style:height="9px"></span
                            ></span>
                        <span class="step"></span><span class="grow"></span><span class="segments"></span>
                    </div>
                    <div class="grid">
                        {#each { length: 7 } as _, i (i)}<span></span>{/each}
                        {#each { length: 42 } as _, i (i)}
                            <span class="day"><span class="sk" style:width="18px"></span></span>
                        {/each}
                    </div>
                    </div>
                    <div class="row boxed" aria-hidden="true" style:height="62px">
                        <span class="tile"></span>
                        <span class="row-text"
                            ><span class="sk" style:width="45%"></span><span class="sk" style:width="70%"
                            ></span></span>
                    </div>
                </div>
            {/if}
        </div>
    </div>
{:else if kind === "puzzle"}
    <DialogShell title={$_("dailyPuzzle.title")} width={560} height="auto" onBack={back} {onClose}>
        <div class="puzzle" aria-busy="true">
            {@render status()}
            <span class="sk block board"></span>
            <span class="stats"
                ><span class="sk" style:width="44px"></span><span class="sk" style:width="64px"></span><span
                    class="sk"
                    style:width="72px"></span
                ></span>
            <span class="sk block start"></span>
        </div>
    </DialogShell>
{:else}
    <DialogShell
        title={$_("dailyPuzzle.share")}
        width={460}
        height="min(600px,100%)"
        flush={true}
        z={90}
        onBack={back}
        {onClose}>
        <div class="picker" aria-busy="true">
            {@render status()}
            <div class="top" aria-hidden="true">
                <div class="item">
                    <span class="item-tile"></span>
                    <span class="row-text"
                        ><span class="sk" style:width="55%"></span><span class="sk" style:width="35%"></span></span>
                </div>
                <span class="sk block search"></span>
            </div>
            <div class="list" aria-hidden="true">
                <span class="sk list-label" style:width="90px"></span>
                {#each [55, 70, 45, 62, 50, 66] as width, i (i)}
                    <div class="chat">
                        <span class="sk block face"></span>
                        <span class="row-text"
                            ><span class="sk" style:width="{width}%"></span><span class="sk" style:width="30%"
                            ></span></span>
                    </div>
                {/each}
            </div>
        </div>
    </DialogShell>
{/if}

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    // the shapes: the library's, waiting the skeletons' delay (carried on by DialogScreen)
    .sk {
        display: block;
        flex: none;
        max-width: 100%;
        height: 11px;
        border-radius: 6px;
        @include skeleton-shape;

        &.block {
            border-radius: var(--radius-sm);
        }
    }

    .status {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }

    // ChitDialog's and ClaimHistoryDialog's own card, as they draw it
    .layer {
        z-index: 72;

        &.claim {
            z-index: 73;
        }
    }

    .card {
        position: relative;
        display: flex;
        flex-direction: column;
        width: 100%;
        max-width: 560px;
        max-height: 100%;
        box-sizing: border-box;
        border-radius: var(--radius-xl);
        background: var(--surface-1);
        box-shadow:
            inset 0 0 0 1px var(--line-2),
            var(--shadow-modal);
        overflow: hidden;
        animation: oc-dlg-in var(--duration-slow) var(--ease-out) both;

        .claim & {
            max-width: 600px;
        }
    }

    .head {
        flex: none;
        display: flex;
        align-items: center;
        gap: var(--space-12);
        padding: var(--space-24) var(--space-32);
        border-block-end: 1px solid var(--line-1);

        .claim & {
            padding: var(--space-18) 20px;
        }
    }

    .icon-button {
        flex: none;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        border-radius: var(--radius-sm);
        cursor: pointer;

        &:not(.inert):hover {
            background: var(--overlay-2);
        }

        &.inert {
            cursor: default;
        }

        &.back {
            width: 32px;
            height: 32px;
            margin-inline-start: -10px;

            .claim & {
                margin-inline-start: -8px;
            }
        }
    }

    .glyph {
        width: 17px;
        height: 17px;
        background: var(--ink-3);
    }

    .back-glyph {
        width: 16px;
        height: 16px;
        background: var(--ink-2);
        mask: var(--icon-back) center/contain no-repeat;
    }

    .close-glyph {
        width: 15px;
        height: 15px;
        mask: var(--icon-close) center/contain no-repeat;
    }

    .gear {
        mask: var(--icon-gear) center/contain no-repeat;
    }

    .trophy {
        mask: var(--icon-trophy) center/contain no-repeat;
    }

    .head-tile {
        flex: none;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 34px;
        height: 34px;
        border-radius: var(--radius-md);
        background: var(--status-chit-soft);
    }

    .head-glyph {
        width: 17px;
        height: 17px;
        background: var(--status-chit);
        mask: var(--icon-calendar) center/contain no-repeat;
    }

    .heading {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 5px;
    }

    .title {
        font: var(--weight-bold) var(--text-lg) / 1.25 var(--font-sans);
        color: var(--ink);
    }

    .subtitle {
        display: flex;
        align-items: center;
        height: calc(var(--text-sm) * 1.3);
    }

    .body {
        flex: 1;
        min-height: 0;
        overflow: hidden;
        display: flex;
        flex-direction: column;
    }

    .chit-body {
        gap: var(--space-22);
        padding: var(--space-26) var(--space-32) var(--space-32);
    }

    .summary {
        display: flex;
        align-items: center;
        gap: var(--space-22);
    }

    // the ring's empty track
    .ring {
        flex: none;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 136px;
        height: 136px;
        box-sizing: border-box;
        border: 14px solid var(--overlay-2);
        border-radius: var(--radius-pill);
    }

    .totals {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
    }

    .milestones {
        height: 90px;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: var(--space-14);
        padding: var(--space-14) 24px;
        border-radius: var(--radius-lg);
        background: var(--overlay-1);
        box-shadow: inset 0 0 0 1px var(--line-2);
    }

    .bar {
        height: 8px;
        border-radius: var(--radius-pill);
        background: var(--overlay-2);
    }

    .claim-area {
        height: 115px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-14);

        .claim {
            width: 100%;
            height: 46px;
            border-radius: var(--radius-md);
        }
    }

    .extras {
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        margin-block-start: var(--space-4);
        padding-block-start: var(--space-18);
        border-block-start: 1px solid var(--line-1);
    }

    .row {
        flex: none;
        display: flex;
        align-items: center;
        gap: var(--space-12);
        padding: var(--space-14);
        box-sizing: border-box;
        border-radius: var(--radius-lg);

        &.boxed {
            background: var(--overlay-1);
            box-shadow: inset 0 0 0 1px var(--line-2);
        }
    }

    .tile {
        flex: none;
        width: 34px;
        height: 34px;
        border-radius: var(--radius-md);
        background: var(--overlay-2);
    }

    .row-text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .claim-body {
        gap: 28px;
        padding: 20px;
    }

    .month-bar {
        height: 31px;
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .calendar {
        display: flex;
        flex-direction: column;
        gap: var(--space-14);
    }

    .step {
        flex: none;
        width: 28px;
        height: 28px;
        border-radius: var(--radius-sm);
        background: var(--overlay-1);
    }

    .grow {
        flex: 1;
    }

    // the Local / UTC switch's box
    .segments {
        flex: none;
        width: 100px;
        height: 30px;
        border-radius: var(--radius-sm);
        background: var(--overlay-1);
    }

    .month-text {
        display: flex;
        flex-direction: column;
        gap: 5px;
        padding-inline: 4px;
    }

    // the weekdays' line and six weeks, ClaimCalendar's 392px
    .grid {
        height: 392px;
        display: grid;
        grid-template-columns: repeat(7, minmax(0, 1fr));
        grid-template-rows: 21px repeat(6, minmax(0, 1fr));
        gap: 4px;
    }

    .day {
        display: flex;
        align-items: flex-end;
        justify-content: center;
        padding-block-end: 10px;
    }

    .puzzle {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-12);

        .board {
            width: min(100%, 380px);
            height: 380px;
            border-radius: var(--radius-lg);
        }

        .start {
            width: 120px;
            height: var(--control-lg);
            border-radius: var(--radius-md);
        }
    }

    .stats {
        display: flex;
        align-items: center;
        gap: var(--space-16);
        height: calc(var(--text-sm) * 1.4);
    }

    // ChatPicker's top and list, as it draws them
    .picker {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    .top {
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        padding: var(--space-16) var(--space-16) var(--space-8);
    }

    .item {
        height: 60px;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        gap: var(--space-12);
        padding: var(--space-12) var(--space-14);
        border-radius: var(--radius-md);
        background: var(--overlay-1);
    }

    .item-tile {
        flex: none;
        width: 32px;
        height: 32px;
        border-radius: var(--radius-pill);
        background: var(--overlay-2);
    }

    .search {
        width: 100%;
        height: var(--control-xl);
        border-radius: var(--radius-md);
    }

    .list {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: var(--space-4) var(--space-10) var(--space-16);
        overflow: hidden;

        .list-label {
            height: 9px;
            margin: 12px 8px 10px;
        }
    }

    .chat {
        display: flex;
        align-items: center;
        gap: var(--space-12);
        min-height: 56px;
        padding: 0 var(--space-10);

        .face {
            width: 36px;
            height: 36px;
            border-radius: 50%;
        }
    }
</style>
