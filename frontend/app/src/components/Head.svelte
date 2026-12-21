<script lang="ts">
    import {
        type ChatListScope,
        type ChatSummary,
        type CombinedUnreadCounts,
        type CommunitySummary,
        type UserLookup,
        allUsersStore,
        chatListScopeStore,
        globalUnreadCountStore,
        locationStore,
        routeForChatIdentifier,
        selectedChatSummaryStore,
        selectedCommunitySummaryStore,
    } from "@client";
    import { browserTab } from "@src/logic/chats/browserTab";
    import { onMount } from "svelte";
    import { mobileOperatingSystem } from "../utils/devices";

    let viewPortContent = $state("width=device-width, initial-scale=1");

    type Details = {
        title: string;
        icon: string;
        description: string;
        canonicalUrl: URL;
    };

    function getDetails(
        scope: ChatListScope,
        location: string,
        users: UserLookup,
        unread: CombinedUnreadCounts,
        chat: ChatSummary | undefined,
        community: CommunitySummary | undefined,
    ): Details {
        let canonicalUrl = new URL("/", window.location.origin);
        let description =
            "OpenChat is a fully featured chat application running end-to-end on the Internet Computer blockchain.";

        if (location === "/communities") {
            canonicalUrl = new URL("/communities", window.location.origin);
        }

        if (community !== undefined) {
            description = community.description;
            canonicalUrl = new URL(
                `/community/${community.id.communityId}`,
                window.location.origin,
            );
        }
        if (chat !== undefined && chat.kind !== "direct_chat") {
            description = chat.description;
            canonicalUrl = new URL(
                routeForChatIdentifier(scope.kind, chat.id),
                window.location.origin,
            );
        }
        return { ...browserTab(users, unread, chat, community), description, canonicalUrl };
    }

    onMount(() => {
        if (mobileOperatingSystem === "iOS") {
            viewPortContent += ", maximum-scale=1";
        }
    });

    let details = $derived(
        getDetails(
            $chatListScopeStore,
            $locationStore,
            $allUsersStore,
            $globalUnreadCountStore,
            $selectedChatSummaryStore,
            $selectedCommunitySummaryStore,
        ),
    );
</script>

<svelte:head>
    <title>{details.title}</title>
    <meta name="viewport" content={viewPortContent} />
    <link rel="icon" type="image/png" href={details.icon} />
    <link rel="canonical" href={details.canonicalUrl.toString()} />
    <meta name="description" content={details.description} />
    <meta property="og:title" content={details.title} />
    <meta property="og:description" content={details.description} />
</svelte:head>
