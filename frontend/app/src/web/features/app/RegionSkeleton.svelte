<!-- A region while its screen's code loads (regionSkeleton, #10705): what the screen shows while
     its data loads, so the screen takes over without anything moving. The chat list is the
     library's panel itself, loading: its header (a community's shimmering), search and tabs real,
     its rows skeleton; a conversation is the header loading, the message skeleton and the
     composer (ConversationSkeleton); other lists are their skeleton. Library parts only, and the
     small pure helpers they need: the screens' own code is what's loading. -->
<script lang="ts">
    import ActivityPanel from "@openchat/ui/src/features/components/ActivityPanel.svelte";
    import ChatListPanel from "@openchat/ui/src/features/components/ChatListPanel.svelte";
    import Skeleton from "@openchat/ui/src/lib/components/Skeleton.svelte";
    import { SKELETON_DELAY_MS } from "@openchat/ui/src/lib/components/skeleton";
    import { chatListFilterStore, favouritesListFilterStore } from "@src/stores/settings";
    import { _ } from "svelte-i18n";
    import { chatListChrome } from "../chats/chatListChrome";
    import { listFilterIndex, listFilterMemory } from "../chats/listFilter";
    import ConversationSkeleton from "../conversation/ConversationSkeleton.svelte";
    import ThreadSkeleton from "../thread/ThreadSkeleton.svelte";
    import type { RegionSkeleton } from "./regionSkeleton";

    let { skeleton }: { skeleton: RegionSkeleton } = $props();
    const nothing = () => {};

    const chrome = $derived(
        skeleton.kind === "chats" ? chatListChrome(skeleton.scope, false) : undefined,
    );
    const memory = $derived(skeleton.kind === "chats" ? listFilterMemory(skeleton.scope.kind) : undefined);
    const selectedFilter = $derived(
        memory === "favourite"
            ? listFilterIndex($favouritesListFilterStore)
            : memory === "chats"
              ? listFilterIndex($chatListFilterStore)
              : 0,
    );
</script>

{#if skeleton.kind === "chats" && chrome !== undefined}
    <!-- inert: what's typed or picked here would be lost as the list's own screen takes over -->
    <div class="panel" inert>
        <ChatListPanel
            rows={[]}
            loading
            searchable
            headerKind={chrome.headerKind}
            headerLoading={chrome.headerLoading}
            headerTitle={chrome.titleKey === undefined ? undefined : $_(chrome.titleKey)}
            searchPlaceholder={chrome.searchPlaceholderKey === undefined
                ? undefined
                : $_(chrome.searchPlaceholderKey)}
            showTabs={chrome.showTabs}
            {selectedFilter} />
    </div>
{:else if skeleton.kind === "conversation"}
    <!-- the region's toolbar draws the panel toggle (and a narrow screen's Back) over it meanwhile -->
    <ConversationSkeleton kind={skeleton.header} backRoom={skeleton.backRoom} />
{:else if skeleton.kind === "thread"}
    <!-- its Back / Close do nothing until the thread's own screen is there, a moment later -->
    <ThreadSkeleton />
{:else if skeleton.kind === "activity"}
    <!-- the library's panel itself, loading, so its rows sit where the screen's will: inert, as
         its tabs and buttons would do nothing yet -->
    <div class="panel" inert>
        <ActivityPanel
            items={[]}
            loading
            onMarkRead={nothing}
            onMarkAllRead={nothing}
            onBack={skeleton.back ? nothing : undefined} />
    </div>
{:else if skeleton.kind === "list"}
    <div class="list">
        <Skeleton variant={skeleton.variant} count={5} delay={SKELETON_DELAY_MS} />
    </div>
{/if}

<style lang="scss">
    .panel {
        height: 100%;
    }

    .list {
        height: 100%;
        box-sizing: border-box;
        overflow: hidden;
        padding: var(--space-10);
        background: var(--surface-1);
    }
</style>
