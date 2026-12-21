<!-- The browser tab's title and icon (logic/chats/browserTab): the open community's and chat's names,
     the unread count in front and the unread icon while anything unmuted is unread. For the new
     trees' roots; the old trees' Head renders the same with its page meta tags. Renders nothing
     else. -->
<script lang="ts">
    import {
        allUsersStore,
        globalUnreadCountStore,
        selectedChatSummaryStore,
        selectedCommunitySummaryStore,
    } from "@client";
    import { browserTab } from "@src/logic/chats/browserTab";

    const tab = $derived(
        browserTab(
            $allUsersStore,
            $globalUnreadCountStore,
            $selectedChatSummaryStore,
            $selectedCommunitySummaryStore,
        ),
    );
</script>

<svelte:head>
    <title>{tab.title}</title>
    <!-- after index.html's own icon link: a browser shows the last one -->
    <link rel="icon" type="image/png" href={tab.icon} />
</svelte:head>
