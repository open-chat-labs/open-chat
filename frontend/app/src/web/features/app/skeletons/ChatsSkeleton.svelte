<!-- The chat list while its screen's code loads: the library's panel itself, loading (its header
     for the scope, a community's shimmering, search and tabs real, its rows skeleton), inert: what's
     typed or picked here would be lost as the list's own screen takes over. -->
<script lang="ts">
    import ChatListPanel from "@openchat/ui/src/features/components/ChatListPanel.svelte";
    import { chatListFilterStore, favouritesListFilterStore } from "@src/stores/settings";
    import { _ } from "svelte-i18n";
    import { chatListChrome } from "../../chats/chatListChrome";
    import { listFilterIndex, listFilterMemory } from "../../chats/listFilter";
    import type { SkeletonProps } from "../skeletons";

    let { skeleton }: SkeletonProps = $props();

    const scope = $derived(skeleton.kind === "chats" ? skeleton.scope : undefined);
    const chrome = $derived(scope === undefined ? undefined : chatListChrome(scope, false));
    const memory = $derived(scope === undefined ? undefined : listFilterMemory(scope.kind));
    const selectedFilter = $derived(
        memory === "favourite"
            ? listFilterIndex($favouritesListFilterStore)
            : memory === "chats"
              ? listFilterIndex($chatListFilterStore)
              : 0,
    );
</script>

{#if chrome !== undefined}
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
            scrollTabs
            showThreads={false}
            {selectedFilter} />
    </div>
{/if}

<style lang="scss">
    .panel {
        height: 100%;
    }
</style>
