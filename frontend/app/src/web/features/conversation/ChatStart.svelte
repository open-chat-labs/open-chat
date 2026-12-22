<!-- The start of a group or channel, before its first message: its name, picture, description and how
     many members it has (`chatStart`), as the old trees' InitialChatMessage.
     TODO(design): no start-of-chat block in the design; the old one's, from the library's pieces. -->
<script lang="ts">
    import type { MultiUserChat, OpenChat } from "@client";
    import { chatIdentifierToString, selectedCommunitySummaryStore } from "@client";
    import { interpolateNewUi } from "@i18n/i18n";
    import Avatar from "@openchat/ui/src/lib/components/Avatar.svelte";
    import Badge from "@openchat/ui/src/lib/components/Badge.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import { chatAvatarUrl, groupAvatarLookups } from "@src/logic/chats/chatRow";
    import { chatStart } from "@src/logic/conversation/chatStart";
    import { swatchFor } from "@src/logic/swatch";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";

    let { chat }: { chat: MultiUserChat } = $props();
    const client = getContext<OpenChat>("client");

    const start = $derived(chatStart(chat));
    const avatarUrl = $derived(
        chatAvatarUrl(
            chat,
            new Map(),
            groupAvatarLookups(client, $selectedCommunitySummaryStore),
        ),
    );
</script>

<div class="chat-start">
    <Avatar size={72} color={swatchFor(chatIdentifierToString(chat.id))} url={avatarUrl} />
    <h2 class="title">
        {interpolateNewUi($_, start.title)}
        {#if start.verified}<Badge variant="verified" />{/if}
    </h2>
    {#if start.description !== ""}
        <div class="description"><Markdown inline={false} text={start.description} /></div>
    {/if}
    <p class="members">{interpolateNewUi($_, start.members)}</p>
</div>

<style lang="scss">
    .chat-start {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-12);
        max-width: 400px;
        margin-inline: auto;
        padding-block: var(--space-24) var(--space-8);
        text-align: center;
        font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
        color: var(--ink-3);
        overflow-wrap: anywhere;
    }

    .title {
        display: flex;
        align-items: center;
        gap: var(--space-6);
        margin: 0;
        font: var(--weight-semibold) var(--text-lg) / 1.3 var(--font-sans);
        color: var(--ink);
    }

    .description {
        max-width: 100%;
    }

    .members {
        margin: 0;
    }
</style>
