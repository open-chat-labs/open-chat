<!-- The right column: the panel rightPanelView (@client) picks for the last rightPanelHistory
     entry, the selected chat and the URL's open thread, shown through rightScreens. Nothing shows
     for a panel that doesn't fit the chat; a thread asked for that isn't there yet (its chat,
     community or root event loading) shows the thread's loading state (#10705). -->
<script lang="ts">
    import {
        eventsStore,
        lastRightPanelState,
        rightPanelHistory,
        rightPanelView,
        selectedChatSummaryStore,
        selectedCommunitySummaryStore,
        threadOpenStore,
    } from "@client";
    import { currentShellLayout } from "../../shell/viewport.svelte";
    import ThreadSkeleton from "../thread/ThreadSkeleton.svelte";
    import RegionScreen from "./RegionScreen.svelte";
    import { threadLoading } from "./rightColumnLoading";
    import { closeRightColumn, closeThread, rightColumnPanel } from "./rightPanel";
    import { rightScreens, type RightRegion, type ScreenContext } from "./screens";

    let { context }: { context: ScreenContext } = $props();

    const panel = $derived(rightColumnPanel($lastRightPanelState, $threadOpenStore));
    const view = $derived(
        rightPanelView({
            panel,
            chatKind: $selectedChatSummaryStore?.kind,
            inCommunity: $selectedCommunitySummaryStore !== undefined,
            events: $eventsStore,
        }),
    );
    const region = $derived<RightRegion | undefined>(
        view.kind === "none" ? undefined : { ...view, back: $rightPanelHistory.length > 1 },
    );

    // as the thread's own Back / Close (ThreadScreen)
    function closeLoadingThread() {
        closeThread();
        if (currentShellLayout().right === "modal") closeRightColumn(context.rightColumn);
    }
</script>

{#if region !== undefined}
    <RegionScreen {region} screens={rightScreens} {context} column="right" />
{:else if threadLoading($threadOpenStore, panel, view)}
    <ThreadSkeleton onClose={closeLoadingThread} />
{/if}
