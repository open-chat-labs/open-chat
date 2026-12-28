<!-- Achievements just earned (the client's chitEarned), as the old UI's earned popup shows them
     (logic/chit/achievementToasts: only with the popup on and CHIT on, one toast for each, in
     turn, held back while a dialog is open); a click opens the ways to earn, that achievement picked out. It plays just above
     the composer, centred in the middle panel, above the panel's bottom where there's no
     composer, and above the app's toasts while one shows, on their centre line (web/00 and
     web/13, updated 2026-11-12: shell/bottomPlacement). -->
<script lang="ts">
    import type { OpenChat } from "@client";
    import AchievementToast from "@openchat/ui/src/features/components/AchievementToast.svelte";
    import {
        AchievementToasts,
        type AchievementToastItem,
    } from "@src/logic/chit/achievementToasts.svelte";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import { openLinked } from "../app/linkedDialogs.svelte";
    import {
        bottomAnchor,
        boxOf,
        composerBoxes,
        composerPopups,
        watchBoxes,
        windowSize,
    } from "../../shell/bottomAnchors.svelte";
    import { achievementSpot, type AchievementSpot } from "../../shell/bottomPlacement";

    const client = getContext<OpenChat>("client");

    const toasts = new AchievementToasts(client, (key) => $_(key));

    function open(toast: AchievementToastItem) {
        // the ways to earn show them all
        toasts.clear();
        openLinked({ kind: "achievements", highlight: toast.highlight });
    }

    $effect(() => toasts.listen());

    // a thread in a sheet over the middle panel isn't in the way: they play above its composer
    function threadSheet(dialog: Element): boolean {
        return dialog.contains(bottomAnchor("rightComposer") ?? null);
    }

    $effect(() => toasts.playBetweenDialogs(threadSheet));

    // where it plays, measured only while one shows: again as the middle panel, its composer or
    // the toasts change size (a composer growing, a right column docking, a second toast), the
    // composer opens a popup (it plays above it), the window changes size or the shell scrolls in
    // it, and as any of them comes or goes
    const showing = $derived(toasts.current !== undefined);
    let spot = $state<AchievementSpot | undefined>();
    $effect(() => {
        if (!showing) {
            // the next one starts where it is then, not from where this one was
            spot = undefined;
            return;
        }
        const middle = bottomAnchor("middle");
        const composer = bottomAnchor("composer");
        // a thread's composer in a sheet over the middle panel: it plays above that too
        const sheet = bottomAnchor("rightComposer");
        const toasts = bottomAnchor("toasts");
        // the daily puzzle's own, at the window's bottom
        const banner = bottomAnchor("banner");
        let last: AchievementSpot | undefined;
        return watchBoxes([middle, composer, sheet, toasts, banner], [composer, sheet], () => {
            // the toasts' height, not their place: they're placed by the same rule (toastSpot), so
            // this doesn't wait on them having moved
            const next = achievementSpot(
                windowSize(),
                boxOf(middle),
                boxOf(composer),
                [...composerPopups(composer), ...composerBoxes(sheet)],
                boxOf(toasts)?.height,
                boxOf(banner),
            );
            if (last?.x !== next.x || last?.y !== next.y) spot = last = next;
        });
    });
</script>

{#if toasts.current !== undefined && spot !== undefined}
    {@const toast = toasts.current}
    <!-- the toast's anchor: its bottom edge, centred (the toast grows up from it) -->
    <div class="anchor" style:left="{spot.x}px" style:top="{spot.y}px">
        {#key toast.key}
            <AchievementToast
                title={toast.title}
                reward={toast.reward}
                icon={toast.icon}
                onClick={() => open(toast)}
                onDone={() => toasts.next()} />
        {/key}
    </div>
{/if}

<style lang="scss">
    .anchor {
        position: fixed;
        width: 0;
        height: 0;
        z-index: 80;
        /* a toast coming or going under it, it rises or settles back smoothly (none with reduced
           motion, the tokens' rule); its confetti is the library's, which never takes a click */
        transition:
            top var(--duration-slow) var(--ease-out),
            left var(--duration-slow) var(--ease-out);
    }
</style>
