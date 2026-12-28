<!-- Achievements just earned, as the web's AchievementToastHost shows them
     (logic/chit/achievementToasts: only with Achievement alerts on and CHIT on, one toast for each,
     in turn, held back while a sheet, an alert or a menu is open), at the native speeds (COMPONENT-CHANGES: 1.25, outro 1.8). It plays where the
     toasts sit, above the tab bar, a conversation's composer or the safe area, behind a toast that
     shows with it (TODO(design): the native design doesn't place it); a tap opens the ways to earn
     (`onOpen`). -->
<script lang="ts">
    import type { OpenChat } from "@client";
    import AchievementToast from "@openchat/ui/src/features/components/AchievementToast.svelte";
    import { AchievementToasts } from "@src/logic/chit/achievementToasts.svelte";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";

    type Props = {
        /** What the toasts sit above (Toasts' `above`). */
        above: "tabBar" | "footer" | "none";
        /** Over a footer that grows, where the toasts sit, in CSS pixels from the window's bottom. */
        floor?: number;
        onOpen: () => void;
    };

    let { above, floor, onOpen }: Props = $props();

    const client = getContext<OpenChat>("client");
    const toasts = new AchievementToasts(client, (key) => $_(key));

    $effect(() => toasts.listen());
    $effect(() => toasts.playBetweenDialogs());

    function open() {
        // the ways to earn show them all
        toasts.clear();
        onOpen();
    }
</script>

{#if toasts.current !== undefined}
    {@const toast = toasts.current}
    <!-- the toast's anchor: its bottom edge (the toast grows up from it, centred) -->
    <div
        class="anchor {above}"
        style:--toasts-footer={floor === undefined ? undefined : `${floor}px`}>
        {#key toast.key}
            <AchievementToast
                title={toast.title}
                reward={toast.reward}
                icon={toast.icon}
                speed={1.25}
                outroSpeed={1.8}
                onClick={open}
                onDone={() => toasts.next()} />
        {/key}
    </div>
{/if}

<style lang="scss">
    /* the native Toasts' bottoms; under them, so a toast with Undo stays pressable */
    .anchor {
        position: fixed;
        inset-inline: 0;
        height: 0;
        z-index: calc(var(--z-modal) + 4);

        &.tabBar {
            bottom: calc(var(--tab-bar-h) + 14px);
        }

        &.footer {
            bottom: calc(var(--toasts-footer, calc(var(--bar-end) + 52px)) + 12px);
        }

        &.none {
            bottom: calc(var(--bar-end) + 4px);
        }
    }
</style>
