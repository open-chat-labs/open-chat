<!-- A group's or channel's settings page (native plan 11), pushed from its details without a URL:
     Edit group from the cover, Manage's Access gates, Rules, Permissions and Bots and webhooks
     (BotsPage; Stats isn't built: #10373), and Edit channel from a community's Channels page. The chat
     is the selected one, or for a channel's Edit from its community, one of the user's chats
     (allChatsStore), held while the screen slides out once it isn't; its page is
     GroupSettingsEditor's, mounted once the chat is in (and for Rules, its rules, which only the
     selected chat has). -->
<script lang="ts">
    import {
        allChatsStore,
        chatIdentifiersEqual,
        selectedChatDetailsFailedStore,
        selectedChatRulesStore,
        selectedChatSummaryStore,
        selectedCommunityIdStore,
        type MultiUserChat,
        type OpenChat,
        type VersionedRules,
    } from "@client";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import type { NativeScreen } from "../../router/locations";
    import type { ScreenProps } from "../app/screens";
    import Placeholder from "../app/Placeholder.svelte";
    import { HeldWhileLeaving } from "../conversation/heldWhileLeaving";
    import BotsPage from "../botsSettings/BotsPage.svelte";
    import DetailsFailed from "../communitySettings/DetailsFailed.svelte";
    import { botLocation } from "@src/logic/bots/botProfile";
    import GroupSettingsEditor from "./GroupSettingsEditor.svelte";
    import { pageTitle, settingsReady } from "./settings.adapter";

    let { screen, context }: ScreenProps<Extract<NativeScreen, { kind: "group_settings" }>> =
        $props();

    const client = getContext<OpenChat>("client");
    const t = (key: string, values?: Record<string, string | number>) => $_(key, { values });

    const selected = $derived(
        $selectedChatSummaryStore !== undefined &&
            $selectedChatSummaryStore.kind !== "direct_chat" &&
            chatIdentifiersEqual($selectedChatSummaryStore.id, screen.chatId),
    );
    // a channel edited from its community's Channels page isn't selected: it's one of the user's
    const unselected = $derived.by(() => {
        if (selected) return undefined;
        const found = $allChatsStore.get(screen.chatId);
        return found === undefined || found.kind === "direct_chat" ? undefined : found;
    });
    const held = new HeldWhileLeaving<MultiUserChat | undefined>(undefined);
    const chat = $derived(
        held.of(
            selected || unselected !== undefined,
            selected && $selectedChatSummaryStore?.kind !== "direct_chat"
                ? $selectedChatSummaryStore
                : unselected,
        ),
    );
    // its rules, in with its details (a moment after it's selected), held as the chat is
    const heldRules = new HeldWhileLeaving<VersionedRules | undefined>(undefined);
    const rules = $derived(heldRules.of(selected, $selectedChatRulesStore));
    // the Rules page's draft is made from them, so it waits for them: made without, it would show
    // the default rules, and saving would put those in place of the group's
    const ready = $derived(
        settingsReady(screen.page, chat, rules, selected && $selectedChatDetailsFailedStore),
    );
</script>

<div class="group-settings">
    {#if screen.page === "bots"}
        {#if chat === undefined}
            <NativePageHeader title="" onBack={context.back} />
        {:else}
            {@const location = botLocation(chat)}
            <BotsPage
                title={pageTitle("bots", chat.kind === "channel", t)}
                {chat}
                {location}
                botsHere={location.kind === "community"
                    ? $selectedCommunityIdStore?.communityId === location.communityId
                    : selected}
                webhooksHere={selected}
                {context} />
        {/if}
    {:else if screen.page === "stats"}
        <!-- not built yet (#10373) -->
        <Placeholder
            title={pageTitle(screen.page, false, t)}
            detail="N7 left this page for later (#10373)"
            root={false}
            back={context.back}
            links={[]} />
    {:else if ready === "ready" && chat !== undefined}
        <GroupSettingsEditor {chat} {rules} page={screen.page} {context} />
    {:else}
        <!-- the chat (for Rules, its rules too) isn't in yet (a moment after a cold start, or after
             Retry), or Rules' details failed to load: Back stays -->
        <NativePageHeader
            title={chat === undefined ? "" : pageTitle(screen.page, chat.kind === "channel", t)}
            onBack={context.back} />
        {#if ready === "failed"}
            <DetailsFailed onRetry={() => client.retryChatDetails()} />
        {/if}
    {/if}
</div>

<style lang="scss">
    .group-settings {
        position: relative;
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }
</style>
