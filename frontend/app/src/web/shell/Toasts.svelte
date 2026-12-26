<!-- The app's toast layer, docked at the foot of the middle panel, just above its composer (above
     the panel's bottom where it has none), centred on the panel, over every dialog, sheet and veil
     and any popup it has open, and above a thread sheet's composer over the panel (web/00 and
     pass 7: bottomPlacement's toastSpot; the window's bottom with the panel hidden). An app toast
     about a thread's or the details panel's action (toastStore's `panel`) docks the same way at
     the right column's foot, above a thread's composer, while the column is open:
     the library components' toasts (`library`: a wallet send's, an invite's …, which they hand to
     the host: setToastHost), and under them the app's toast (toastStore: showFailureToast,
     showSuccessToast), as the library's UndoToast without its action. Both can show at once, as
     they did when a component showed its own: a dialog's "That didn't go through" and the app's
     reason. They sit above the daily puzzle's solve banner while it plays. A library toast
     for an operation on its way (`showPending`: a moderator's unfreeze or un-suspend) shows a loader until it settles, then how it went in its place. The app's failure stays until it's closed, as the old UI's; its success goes by itself
     (toastStore), and a library toast after its own time (ToastLayer). -->
<script lang="ts">
    import { interpolateNewUi } from "@i18n/i18n";
    import UndoToast from "@openchat/ui/src/lib/components/UndoToast.svelte";
    import type { ToastLayer } from "@openchat/ui/src/lib/toasts.svelte";
    import { toastStore } from "@src/stores/toast";
    import type { ResourceKey } from "@client";
    import { onDestroy } from "svelte";
    import {
        bottomAnchor,
        bottomAnchorFor,
        boxOf,
        composerBoxes,
        composerPopups,
        watchBoxes,
        windowSize,
    } from "./bottomAnchors.svelte";
    import { toastSpot, type ToastSpot } from "./bottomPlacement";
    import { _ } from "svelte-i18n";

    let { library }: { library: ToastLayer } = $props();

    const toast = $derived($toastStore);
    // the key is a store of its own, which can change while the toast shows
    let resourceKey = $state<ResourceKey | undefined>();
    $effect(() => {
        if (toast === undefined) {
            resourceKey = undefined;
            return;
        }
        return toast.resourceKey.subscribe((key) => (resourceKey = key));
    });

    onDestroy(() => library.dispose());

    // where they show, measured only while one does: again as the middle panel or its composer
    // change size (a composer growing, a right column docking), the composer opens a popup, the
    // window changes size or the shell scrolls in it, and as either comes or goes (a chat opened,
    // the wallet in its place)
    const showing = $derived(
        library.current !== null || (toast !== undefined && resourceKey !== undefined),
    );
    // the app's toast about a thread's or the details panel's action docks at the right column's
    // foot while it's open (web/00), and the layer with it
    const onRight = $derived(toast?.panel === "right");
    let spot = $state<ToastSpot | undefined>();
    $effect(() => {
        if (!showing) {
            spot = undefined;
            return;
        }
        const right = onRight ? bottomAnchor("right") : undefined;
        const panel = right ?? bottomAnchor("middle");
        const composer = bottomAnchor(right !== undefined ? "rightComposer" : "composer");
        // a thread's composer in a sheet over the middle panel (below the docking width): the
        // toasts sit above it too (toastSpot only counts it where it's across the panel)
        const sheet = right === undefined ? bottomAnchor("rightComposer") : undefined;
        const toasts = bottomAnchor("toasts");
        // the daily puzzle's solve banner, at the window's bottom
        const banner = bottomAnchor("banner");
        let last: ToastSpot | undefined;
        return watchBoxes([panel, composer, sheet, toasts, banner], [composer, sheet], () => {
            const next = toastSpot(
                windowSize(),
                boxOf(panel),
                boxOf(composer),
                [...composerPopups(composer), ...composerBoxes(sheet)],
                boxOf(toasts)?.height,
                boxOf(banner),
            );
            if (last?.left !== next.left || last?.width !== next.width || last?.y !== next.y) {
                spot = last = next;
            }
        });
    });
</script>

{#if showing && spot !== undefined}
    <!-- the achievement toast stacks above it while it shows (bottomAnchors) -->
    <div
        class="toasts"
        style:left="{spot.left}px"
        style:width="{spot.width}px"
        style:bottom="calc(100% - {spot.y}px)"
        {@attach bottomAnchorFor("toasts")}>
        {#if library.current !== null}
            {@const shown = library.current}
            <div class="library">
                {#key shown.id}
                    <UndoToast
                        message={shown.message}
                        detail={shown.detail}
                        tone={shown.tone}
                        size={shown.size}
                        icon={shown.icon}
                        actionLabel={shown.actionLabel}
                        busy={shown.busy}
                        onAction={shown.onAction && (() => library.action())}
                        onClose={() => library.close()} />
                {/key}
            </div>
        {/if}
        {#if toast !== undefined && resourceKey !== undefined}
            <div role="status">
                <!-- TODO(design): no failure tone for a toast in the design -->
                <UndoToast
                    message={interpolateNewUi($_, resourceKey)}
                    tone={toast.kind === "success" ? "success" : "neutral"}
                    icon={toast.kind === "success" ? "check" : "none"}
                    onClose={() => toastStore.hideToast()} />
            </div>
        {/if}
    </div>
{/if}

<style lang="scss">
    /* placed by its spot (left, width, bottom), in the window's coordinates whatever the direction;
       it moves with the achievement toast above it (the same timing), none with reduced motion */
    .toasts {
        position: fixed;
        transition:
            bottom var(--duration-slow) var(--ease-out),
            left var(--duration-slow) var(--ease-out),
            width var(--duration-slow) var(--ease-out);
        /* over every dialog, sheet and veil, the library's menus and pickers (up to 96) and the
           sign-in dialog (200) included: a toast is never under, or inside, one (design pass 7) */
        z-index: 300;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-8);
        pointer-events: none;
    }

    .toasts > :global(*) {
        pointer-events: auto;
        max-width: calc(100% - 48px);
    }

    /* a library toast is as wide as it was in its component's own layer */
    .library {
        width: min(480px, calc(100% - 48px));
        display: grid;
        grid-template-columns: minmax(0, 1fr);
    }
</style>
