<!-- The daily puzzle dialog's frame, as the design's PuzzleDialog draws it (which plays Bridges only,
     so the app draws it for every game): the veil, the card (520px, `wide` 880px for the board
     beside its rules) and its header: the puzzle's tile, its number over its game and tier, then
     the tutorial's way out (`leave`) or How to play (`onHowToPlay`), and close. The app adds the
     back arrow to the dialog it was opened from. Closing plays the design's exit first; nothing
     closes it while `locked` (a paid call or the board's check under way), as the other dialogs'
     calls. The body gets that close, for its Done. When the body changes (`content`) and takes the
     focused button with it, focus goes to the dialog itself, never to the button that takes its
     place: a key still held would press it. A `foot` (the solve's banner) sits near the bottom of the
     window over the backdrop; the card moves up, and gets shorter if it must, to stay clear of it.
     It sits 44px up, or less (22px at least) where that would hide some of the board (`board`).
     Eager-safe: DialogFrame draws it while the puzzle's code loads, so it imports the library's
     basics only. -->
<script lang="ts">
    import { DialogFlow } from "@openchat/ui/src/lib/behaviours/dialog.svelte";
    import { modal } from "@openchat/ui/src/lib/behaviours/modal";
    import IconButton from "@openchat/ui/src/lib/components/IconButton.svelte";
    import { useT } from "@openchat/ui/src/lib/i18n";
    import { onDestroy, untrack, type Snippet } from "svelte";

    interface Props {
        title: string;
        sub?: string;
        wide?: boolean;
        locked?: boolean;
        /** What the body shows, by a key that changes with it. */
        content?: string;
        /** Shown near the bottom of the window, under the card: 64px tall, at the top of a box that
         *  goes on to the window's bottom (so the box resizes as it moves). */
        foot?: Snippet;
        /** The board in the body, which the foot keeps in view if it can. */
        board?: HTMLElement;
        /** Whether a press is left over from what was there before: one on the backdrop then
         *  doesn't close the dialog. */
        leftOver?: () => boolean;
        /** The tutorial's way out: Skip, or Back to puzzle. */
        leave?: { label: string; run: () => void };
        onHowToPlay?: () => void;
        onBack?: () => void;
        onClose: () => void;
        children: Snippet<[() => void]>;
    }

    let {
        title,
        sub,
        wide = false,
        locked = false,
        content,
        foot,
        board,
        leftOver,
        leave,
        onHowToPlay,
        onBack,
        onClose,
        children,
    }: Props = $props();

    // the card's bottom padding, px
    const CARD_PADDING = 20;

    const t = useT();
    const flow = new DialogFlow();
    onDestroy(() => flow.destroy());

    let layer: HTMLDivElement | undefined = $state();
    let shown = untrack(() => content);
    $effect(() => {
        if (content === shown) return;
        shown = content;
        const active = document.activeElement;
        if (active === null || active === document.body) layer?.focus({ preventScroll: true });
    });

    // how far down the card the board goes, with the card's own padding under it
    let boardEnd: number | undefined = $state();
    $effect(() => {
        if (foot === undefined || board === undefined) return;
        const el = board;
        const sizes = new ResizeObserver(() => {
            // from the card's top, however it's scrolled (it's the board's offset parent)
            boardEnd = el.offsetTop + el.offsetHeight + CARD_PADDING;
        });
        sizes.observe(el);
        return () => sizes.disconnect();
    });

    function close() {
        if (!locked) flow.dismiss(onClose);
    }

    function closeFromBackdrop() {
        if (!leftOver?.()) close();
    }

    function back() {
        if (!locked) flow.handOff(onBack);
    }
</script>

<div
    class="layer oc-dialog-layer"
    class:closing={flow.closing}
    class:footed={foot !== undefined}
    style:--board-end={boardEnd === undefined ? undefined : `${boardEnd}px`}
    role="dialog"
    aria-modal="true"
    aria-label={title}
    tabindex="-1"
    bind:this={layer}
    use:modal={flow.closing ? undefined : close}>
    <div class="oc-veil" onclick={closeFromBackdrop} aria-hidden="true"></div>
    <div class="card" class:wide>
        <div class="head">
            {#if onBack !== undefined}
                <IconButton label="ui.common.back" variant="ghost" icon="back" onClick={back} />
            {/if}
            <span class="badge"><span class="badge-icon"></span></span>
            <span class="heading">
                <span class="title">{title}</span>
                {#if sub !== undefined}<span class="sub">{sub}</span>{/if}
            </span>
            {#if leave !== undefined}
                <button type="button" class="leave" onclick={leave.run}>{leave.label}</button>
            {/if}
            {#if onHowToPlay !== undefined}
                <button
                    type="button"
                    class="head-button"
                    title={t("ui.puzzleDialog.howToPlay")}
                    aria-label={t("ui.puzzleDialog.howToPlay")}
                    onclick={onHowToPlay}><span class="info"></span></button>
            {/if}
            <button
                type="button"
                class="head-button"
                title={t("ui.common.close")}
                aria-label={t("ui.common.close")}
                onclick={close}><span class="cross"></span></button>
        </div>
        {@render children(close)}
    </div>
    <div class="room">
        {#if foot !== undefined}
            <div class="foot">{@render foot()}</div>
        {/if}
    </div>
</div>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .layer {
        // the foot's 64px, the 14px of air over it, and 22px under it besides the layer's own 22px
        --foot-least: calc(64px + var(--space-14) + var(--safe-bottom, 0px));
        --foot-most: calc(var(--foot-least) + var(--space-22));

        z-index: 74;
        outline: none;
        // the card in the middle, between two equal rooms
        flex-direction: column;

        &::before {
            content: "";
            flex: 1 0 0;
        }

        // the foot's room, only where the card would come that low: what the board leaves
        &.footed > .room {
            min-height: clamp(
                var(--foot-least),
                100% - var(--board-end, 100%),
                var(--foot-most)
            );
        }
    }

    .room {
        position: relative;
        width: 100%;
        flex: 1 0 0;
        min-height: 0;
        pointer-events: none;
        transition: min-height var(--duration-slow) var(--ease-out);
    }

    // outside the card, whose scrolling would trap it. Clicks beside it are the backdrop's. Its
    // height: the 64px, and the way from there to the window's bottom
    .foot {
        position: absolute;
        inset-inline: calc(-1 * var(--space-22));
        bottom: calc(-1 * var(--space-22));
        height: calc(
            64px + var(--space-22) + var(--safe-bottom, 0px) +
                clamp(0px, 100% - var(--foot-least), var(--space-22))
        );

        .closing & {
            opacity: 0;
            transition: opacity 170ms var(--ease-standard);
        }
    }

    .card {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
        width: 100%;
        max-width: 520px;
        min-height: 0;
        max-height: 100%;
        overflow-y: auto;
        box-sizing: border-box;
        padding: var(--space-18) var(--space-20, 20px) var(--space-20, 20px);
        border-radius: var(--radius-xl);
        background: var(--surface-1);
        box-shadow:
            inset 0 0 0 1px var(--line-2),
            0 24px 60px rgba(0, 0, 0, 0.5);
        color: var(--ink);
        animation: oc-dlg-in var(--duration-slow) var(--ease-out) both;

        &.wide {
            max-width: 880px;
        }

        .closing & {
            animation: oc-dlg-out 170ms var(--ease-standard) both;
        }
    }

    .head {
        flex: none;
        display: flex;
        align-items: center;
        gap: var(--space-10);
    }

    .badge {
        flex: none;
        @include flex-center;
        width: 36px;
        height: 36px;
        border-radius: var(--radius-md);
        background: var(--accent-soft);
    }

    .badge-icon {
        @include icon(joystick, 18px, var(--accent-bright));
    }

    .heading {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 5px;
    }

    .title {
        font: var(--weight-bold) var(--text-lg) / 1.1 var(--font-sans);
        letter-spacing: -0.01em;
        @include truncate;
        @include glyph-room;
    }

    .sub {
        font: var(--weight-medium) var(--text-sm) / 1 var(--font-sans);
        color: var(--ink-3);
        @include truncate;
        @include glyph-room;
    }

    .leave,
    .head-button {
        flex: none;
        @include flex-center;
        height: 32px;
        padding: 0;
        border: 0;
        border-radius: var(--radius-sm);
        background: none;
        cursor: pointer;

        &:focus-visible {
            @include focus-ring;
        }
    }

    .leave {
        padding: 0 var(--space-10);
        font: var(--weight-semibold) var(--text-sm) / 1 var(--font-sans);
        color: var(--ink-3);

        &:hover {
            background: var(--overlay-1);
            color: var(--ink);
        }
    }

    .head-button {
        width: 32px;

        &:hover {
            background: var(--overlay-2);
        }
    }

    .info {
        @include icon(info, 16px, var(--ink-3));
    }

    .cross {
        @include icon(close, 15px, var(--ink-3));
    }
</style>
