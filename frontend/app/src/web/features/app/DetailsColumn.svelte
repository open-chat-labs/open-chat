<!-- The right column: the panel rightPanelView (@client) picks for the last rightPanelHistory
     entry, the selected chat and the URL's open thread, shown through rightScreens. Nothing shows
     for a panel that doesn't fit the chat; a thread asked for that isn't there yet (its chat,
     community or root event loading) shows the thread's loading state (#10705), until the root
     turns up with no thread (an empty one opens on it) or isn't there (the thread closes, #10774). -->
<script lang="ts">
    import {
        allUsersStore,
        chatsCaughtUpStore,
        eventIndexesLoadedStore,
        eventsStore,
        lastRightPanelState,
        messageIndexStore,
        rightPanelHistory,
        rightPanelView,
        selectedChatIdStore,
        selectedChatSummaryStore,
        selectedCommunitySummaryStore,
        threadMessageIndexStore,
        threadOpenStore,
        type OpenChat,
    } from "@client";
    import { getContext, untrack } from "svelte";
    import { currentShellLayout } from "../../shell/viewport.svelte";
    import RegionSkeleton from "./RegionSkeleton.svelte";
    import { threadChatName } from "../thread/threadChatName";
    import RegionScreen from "./RegionScreen.svelte";
    import { deepLinkedThreadRoot, rootChat } from "@src/logic/threads/threadRoot";
    import { ClosingThread } from "@src/logic/threads/threadUrl";
    import { threadLoading } from "./rightColumnLoading";
    import { closeRightColumn, closeThread, rightColumnPanel } from "./rightPanel";
    import { rightScreens, screenLoader, type RightRegion, type ScreenContext } from "./screens";

    let { context }: { context: ScreenContext } = $props();

    const client = getContext<OpenChat>("client");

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

    const closingThread = new ClosingThread();
    const closing = $derived(
        closingThread.is(
            {
                open: $threadOpenStore,
                chatId: $selectedChatIdStore,
                messageIndex: $messageIndexStore,
            },
            panel.kind === "message_thread_panel" ? panel.threadRootMessageIndex : undefined,
        ),
    );
    const loadingThread = $derived(
        !closing && region === undefined && threadLoading($threadOpenStore, panel, view),
    );
    // the selected chat's name is known already (a thread opened from its message): drawn, not
    // shimmering
    const chatName = $derived(
        threadChatName($selectedChatSummaryStore, (userId) =>
            client.displayName($allUsersStore.get(userId)),
        ),
    );

    // the thread's code starts loading with its data, so RegionScreen has it when the thread
    // is there, rather than putting up its own skeleton again meanwhile
    $effect(() => {
        if (!loadingThread) return;
        const load = rightScreens.thread;
        untrack(() => {
            if (load !== undefined) screenLoader(load).want();
        });
    });

    // A thread the URL opens before its panel is asked for (a deep link): ChatEventList opens it
    // when its root has replies; a root with none gets an empty thread, ready for the first reply,
    // as "Reply in thread" opens one (not for a link to a reply, `/:tmi`, whose thread is there);
    // no root (deleted with no replies, or not there) closes it
    const linkedRoot = $derived(
        loadingThread && panel.kind === "no_panel" && $messageIndexStore !== undefined
            ? deepLinkedThreadRoot(
                  $messageIndexStore,
                  $threadMessageIndexStore !== undefined,
                  $eventsStore,
                  $eventIndexesLoadedStore,
                  $selectedChatSummaryStore === undefined
                      ? undefined
                      : rootChat($selectedChatSummaryStore, $chatsCaughtUpStore),
              )
            : undefined,
    );
    $effect(() => {
        const root = linkedRoot;
        const chatId = $selectedChatIdStore;
        if (root === undefined || chatId === undefined) return;
        untrack(() => {
            switch (root.kind) {
                case "no_thread":
                    client.openThread(chatId, root.rootEvent, true);
                    break;
                case "deleted":
                case "not_found":
                    closeLoadingThread();
                    break;
            }
        });
    });

    // as the thread's own Back / Close (ThreadScreen)
    function closeLoadingThread() {
        closeThread();
        if (currentShellLayout().right === "modal") closeRightColumn(context.rightColumn);
    }
</script>

{#if region !== undefined}
    <RegionScreen {region} screens={rightScreens} {context} column="right" />
{:else if loadingThread}
    <!-- the thread's loading state, in a chunk of its own (skeletons.ts) -->
    <RegionSkeleton skeleton={{ kind: "thread" }} onClose={closeLoadingThread} {chatName} />
{/if}
