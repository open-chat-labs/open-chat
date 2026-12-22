<!-- A DM's panel while its code loads: its loading state (DmPanelLoading), with the DM's own settings
     where the chat is known already (as DmPanelScreen will show them, so nothing changes as it takes
     over), and a live Close (the column's, RegionScreen's). -->
<script lang="ts">
    import { blockedUsersStore, favouritesStore, selectedChatSummaryStore } from "@client";
    import DmPanelLoading from "../../dm/DmPanelLoading.svelte";
    import { dmChatProps } from "../../dm/dm.adapter";
    import type { SkeletonProps } from "../skeletons";

    let { skeleton, onClose }: SkeletonProps = $props();

    const chat = $derived(
        $selectedChatSummaryStore?.kind === "direct_chat" ? $selectedChatSummaryStore : undefined,
    );
    const settings = $derived(
        chat &&
            dmChatProps({
                eventsTTL: chat.eventsTTL,
                muted: chat.membership.notificationsMuted,
                favourite: $favouritesStore.has(chat.id),
                blocked: $blockedUsersStore.has(chat.them.userId),
            }),
    );
</script>

{#if skeleton.kind === "dmPanel"}
    <div class="panel">
        <DmPanelLoading {settings} {onClose} />
    </div>
{/if}

<style lang="scss">
    .panel {
        height: 100%;
    }
</style>
