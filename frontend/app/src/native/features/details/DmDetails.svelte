<!-- A DM's details (native plan 10, Design Notes §3.6): the cover with back, favourite and the kebab
     (Delete chat, or Remove bot for an installed bot's, as the conversation's menu); the other
     person's avatar, name and @username; the tiles Call / Search / Mute (a bot's only tile, Search,
     goes on the cover); About (their bio, member
     since, the CHIT they've earned); This chat (disappearing messages, the library's TimedToggle:
     DisappearingRow; not with a bot, a deleted user or someone blocked, as the conversation's menu:
     `dmDisappearingAllowed`; the plan's read receipts aren't a setting the app has); Block. Their profile is
     loaded as it opens (logic/profile's ProfileCardData, the web's user card's); About shows once
     it's in. -->
<script lang="ts">
    import {
        allUsersStore,
        blockedUsersStore,
        botState,
        buildUserBackgroundUrl,
        chatIdentifierToString,
        chatIdentifiersEqual,
        chatListScopeStore,
        directChatBotsStore,
        favouritesStore,
        publish,
        querystringStore,
        toMonthYearString,
        userBadges,
        ownUserAvatarUrl,
        type DirectChatSummary,
        type OpenChat,
    } from "@client";
    import { activeVideoCall } from "@src/stores/video";
    import { headerCallButtons } from "../call/call.adapter";
    import AnchoredMenu from "@openchat/ui/src/native/AnchoredMenu.svelte";
    import SettingsAction from "@openchat/ui/src/native/SettingsAction.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import { directBotStatus, installedDirectBot } from "@src/logic/bots/directBotInstall";
    import { dmDisappearingAllowed } from "@src/logic/chats/chatDisappearing.svelte";
    import { chatMenuActions } from "@src/logic/chats/chatMenu";
    import { senderColor } from "@src/logic/conversation/messageRow";
    import { badgeData, badgeKeeper } from "@src/logic/profile/userBadges";
    import { ProfileCardData } from "@src/logic/profile/profileCardData.svelte";
    import { disableChit } from "@src/stores/settings";
    import { navigate } from "@src/utils/navigation";
    import { blobUrlPattern } from "@src/utils/openchatClient";
    import { getContext, untrack } from "svelte";
    import { _, locale } from "svelte-i18n";
    import { afterChatRemoved } from "../../router/locations";
    import { useOverlay } from "../../shell/overlays.svelte";
    import type { ScreenContext } from "../app/screens";
    import { removeDirectBotWithUndo } from "../botsSettings/bots.adapter";
    import { blockWithToast, favouriteWithToast, muteWithToast } from "../chats/chatToasts";
    import { removeWithUndo } from "../chats/removeWithUndo";
    import { requestSearch } from "../conversation/searchRequests";
    import DetailsHead from "./DetailsHead.svelte";
    import DetailTiles from "./DetailTiles.svelte";
    import DisappearingRow from "./DisappearingRow.svelte";
    import FactRow from "./FactRow.svelte";
    import TextRow from "./TextRow.svelte";
    import { dmTiles, searchOnCover, type DetailTileId } from "./details.adapter";

    let { chat, context }: { chat: DirectChatSummary; context: ScreenContext } = $props();

    const client = getContext<OpenChat>("client");
    const overlays = untrack(() => context.overlays);
    // the screen is this DM's for its life
    const userId = untrack(() => chat.them.userId);
    // their profile; a bot has none, so About doesn't show for one
    const card = new ProfileCardData(client, userId, () => undefined);

    const t = (key: string, values?: Record<string, string | number>) => $_(key, { values });

    const them = $derived($allUsersStore.get(userId));
    const isBot = $derived(them?.kind === "bot");
    const title = $derived(client.displayName(them));
    // the user as their @username, else their name
    const name = $derived(them?.username ? `@${them.username}` : title);
    const coverUrl = $derived(
        buildUserBackgroundUrl(blobUrlPattern, userId, card.profile?.backgroundId),
    );
    const favourite = $derived($favouritesStore.has(chat.id));
    const muted = $derived(chat.membership.notificationsMuted);
    const blocked = $derived($blockedUsersStore.has(userId));
    const disappearing = $derived(dmDisappearingAllowed({ user: them, blocked }));

    const tiles = $derived(
        dmTiles(
            {
                canCall: !client.isChatReadOnly(chat.id) && client.canStartVideoCalls(chat.id),
                muted,
                isBot,
            },
            t,
        ),
    );
    const coverSearch = $derived(searchOnCover(tiles));

    // their Diamond, streak and CHIT badges, as the users store has them, the same object while
    // they're the same
    const keepBadges = badgeKeeper();
    const badges = $derived(keepBadges(userId, badgeData(them ?? card.user, $disableChit)));

    // ---- About

    const bio = $derived(card.profile?.bio ?? "");
    const memberSince = $derived(
        card.profile !== undefined && card.profile.created > 0n
            ? toMonthYearString(new Date(Number(card.profile.created)), $locale ?? "en")
            : "",
    );
    const chit = $derived(
        card.user === undefined
            ? undefined
            : userBadges(
                  {
                      diamondStatus: card.user.diamondStatus,
                      streak: card.user.streak,
                      chitEarned: card.user.totalChitEarned,
                  },
                  $disableChit,
              ).chit,
    );

    // ---- the cover's kebab: Delete chat, or Remove bot

    const installedBot = $derived(
        installedDirectBot(chat, botState.externalBots, $directChatBotsStore),
    );
    const removal = $derived(
        chatMenuActions(chat, {
            canLeave: false,
            blocked,
            isBot,
            bot: directBotStatus(chat, botState.externalBots, $directChatBotsStore),
        }).find((action) => action === "delete" || action === "remove_bot"),
    );
    let menuAnchor = $state<HTMLElement | null>(null);
    useOverlay(
        overlays,
        () => menuAnchor !== null,
        () => (menuAnchor = null),
    );

    // back to the list, where the chat has gone (or the activity feed it was opened from:
    // afterChatRemoved), with Undo (as the conversation's menu does)
    function removeChat() {
        const action = removal;
        const bot = installedBot;
        navigate(afterChatRemoved($chatListScopeStore, $querystringStore), "dismiss");
        if (action === "remove_bot") {
            if (bot !== undefined) removeDirectBotWithUndo(client, context, bot, $_);
            return;
        }
        removeWithUndo(
            client,
            context,
            chatIdentifierToString(chat.id),
            { kind: "delete_direct_chat", chatId: chat.id, blockUser: false },
            $_("native.chats.toast.deleted"),
        );
    }

    // ---- the tiles

    // Call: a voice call, or joins the call going on, or back to the user's own (N14), as the
    // conversation's header buttons
    function call() {
        const own =
            $activeVideoCall !== undefined && chatIdentifiersEqual($activeVideoCall.chatId, chat.id)
                ? $activeVideoCall.callType
                : undefined;
        const buttons = headerCallButtons({
            canStart: !blocked,
            isPublic: false,
            chatCall: chat.videoCallInProgress?.callType,
            ownCall: own,
            // a direct chat never has one
            canStartBroadcast: false,
        });
        const button = buttons.find((b) => b.icon === "phone") ?? buttons[0];
        if (button === undefined) return;
        if (button.request === "return") activeVideoCall.setView("default");
        else publish("startVideoCall", { chatId: chat.id, ...button.request });
    }

    function onTile(id: DetailTileId) {
        switch (id) {
            case "call":
                call();
                return;
            case "search":
                // back to the conversation, which opens its search
                context.back?.();
                requestSearch(chatIdentifierToString(chat.id));
                return;
            case "mute":
                void muteWithToast(
                    client,
                    context,
                    chat.id,
                    !muted,
                    $_(muted ? "native.chats.toast.unmuted" : "native.chats.toast.muted"),
                    $_,
                );
                return;
        }
    }

    function toggleFavourite() {
        void favouriteWithToast(
            client,
            context,
            chat.id,
            !favourite,
            $_(favourite ? "native.chats.toast.unfavourited" : "native.chats.toast.favourited"),
        );
    }

    // ---- block: with Undo, as the conversation's menu

    function block(blocking: boolean) {
        const words = (key: string) => $_(`native.conversation.toast.${key}`, { values: { name } });
        void blockWithToast(
            (id, value) => client.setBlockedInDirectChat(id, value),
            context,
            userId,
            blocking,
            {
                blocking: words("blocking"),
                blocked: words("blocked"),
                unblocking: words("unblocking"),
                unblocked: words("unblocked"),
            },
        );
    }
</script>

<div class="scroll">
    <DetailsHead
        {title}
        sub={them?.username ? `@${them.username}` : ""}
        {badges}
        {coverUrl}
        photoUrl={ownUserAvatarUrl(them)}
        color={senderColor(userId)}
        square={false}
        {favourite}
        onBack={context.back}
        onSearch={coverSearch ? () => onTile("search") : undefined}
        onFavourite={toggleFavourite}
        onMore={removal !== undefined ? (anchor) => (menuAnchor = anchor) : undefined} />

    <div class="content">
        {#if !coverSearch}
            <DetailTiles {tiles} {onTile} />
        {/if}

        {#if card.profile !== undefined}
            <SettingsGroup label={$_("native.you.about")}>
                {#if bio !== ""}
                    <TextRow text={bio} />
                {/if}
                {#if memberSince !== ""}
                    <FactRow label={$_("native.you.memberSince")} value={memberSince} />
                {/if}
                {#if chit !== undefined}
                    <FactRow
                        label={$_("native.details.chitEarned")}
                        value={chit.earned.toLocaleString($locale ?? "en")}
                        mono />
                {/if}
            </SettingsGroup>
        {/if}

        {#if disappearing}
            <SettingsGroup label={$_("native.details.thisChat")}>
                <DisappearingRow {chat} {context} />
            </SettingsGroup>
        {/if}

        {#if !isBot}
            <SettingsGroup>
                {#if blocked}
                    <SettingsAction
                        icon="ban"
                        label={$_("native.details.unblock", { values: { name } })}
                        onClick={() => block(false)} />
                {:else}
                    <SettingsAction
                        icon="ban"
                        label={$_("native.conversation.menu.block", { values: { name } })}
                        danger
                        onClick={() => block(true)} />
                {/if}
            </SettingsGroup>
        {/if}
    </div>
</div>

<AnchoredMenu
    anchor={menuAnchor}
    items={[
        {
            id: removal ?? "delete",
            label: $_(
                removal === "remove_bot"
                    ? "bots.manage.remove"
                    : "native.conversation.menu.delete",
            ),
            icon: "trash",
            danger: true,
        },
    ]}
    label={$_("native.conversation.options")}
    onSelect={removeChat}
    onClose={() => (menuAnchor = null)} />

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .scroll {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: none;
    }

    .content {
        display: flex;
        flex-direction: column;
        gap: 22px;
        padding: 20px var(--space-16) var(--scroll-end);
    }
</style>
