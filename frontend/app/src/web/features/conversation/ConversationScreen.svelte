<!-- The middle column's conversation (region "conversation", phase 3b): the selected chat's header,
     its messages and its composer. The messages and the composer are MessageArea's, which a
     thread's panel (4c) shows its replies through too. -->
<script lang="ts">
    import { showInRightColumn } from "../app/rightPanel";
    import {
        allUsersStore,
        usersLoadingStore,
        anonUserStore,
        blockedUsersStore,
        botState,
        chatIdentifierToString,
        chatsInitialisedStore,
        chatIdentifiersEqual,
        communitiesStore,
        currentUserIdStore,
        directChatBotsStore,
        favouritesStore,
        messagesRead,
        platformModeratorStore,
        selectedChatPinnedMessagesStore,
        selectedChatSummaryStore,
        selectedCommunitySummaryStore,
        publish,
        subscribe,
        userOrUserGroupId,
        type OpenChat,
    } from "@client";
    import ConversationHeader from "@openchat/ui/src/features/components/ConversationHeader.svelte";
    import ConversationSkeleton from "./ConversationSkeleton.svelte";
    import { conversationHeaderKind } from "./conversationChrome";
    import { getContext, onDestroy, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import type { MiddleRegion, ScreenProps } from "../app/screens";
    import { chatMenuState, runChatMenuItem } from "./chatMenu";
    import { LastOnline } from "@src/logic/conversation/lastOnline.svelte";
    import { hasProposals } from "@src/logic/conversation/messageRow";
    import { now } from "@src/stores/time";
    import { chatHeaderAvatar, favouriteCommunity, underCommunity, userLoading } from "@src/logic/chats/chatRow";
    import { disappearingLabel } from "@src/logic/chats/disappearingMessages";
    import { badgeData, badgeKeeper } from "@src/logic/profile/userBadges";
    import { disableChit } from "@src/stores/settings";
    import {
        headerMenuItems,
        headerSearchStatus,
        readonlyMenuItems,
    } from "./conversation.adapter";
    import MessageArea from "./MessageArea.svelte";
    import { ChatSearch } from "@src/logic/conversation/chatSearch.svelte";
    import { getPendingToastHost } from "@openchat/ui/src/lib/toasts.svelte";
    import { activeVideoCall } from "@src/stores/video";
    import CallView from "../call/CallView.svelte";
    import { chatCall, startChatCall } from "../call/chatCall";
    import {
        DirectBotInstallPrompt,
        directBotStatus,
        uninstalledDirectBot,
    } from "@src/logic/bots/directBotInstall";

    let { region, context: screen }: ScreenProps<Extract<MiddleRegion, { kind: "conversation" }>> =
        $props();

    const client = getContext<OpenChat>("client");
    const pendingToasts = getPendingToastHost();

    // the route's chat, once the client has selected it (Router: setSelectedChat)
    const chat = $derived($selectedChatSummaryStore);

    // ── the header ──

    const title = $derived(
        chat === undefined
            ? ""
            : chat.kind === "direct_chat"
              ? client.displayName($allUsersStore.get(chat.them.userId))
              : chat.name,
    );
    // a DM whose other user is still being fetched: the name and picture shimmer until they arrive
    const titleLoading = $derived(
        chat?.kind === "direct_chat" &&
            userLoading(chat.them.userId, $allUsersStore, $usersLoadingStore),
    );
    const favourite = $derived(chat !== undefined && $favouritesStore.has(chat.id));
    // the chat's own picture, as its chat list row has it: its swatch without one (2026-11-10)
    const avatar = $derived(
        chat === undefined
            ? undefined
            : chatHeaderAvatar(client, chat, $allUsersStore, $selectedCommunitySummaryStore),
    );

    // a DM's line under the name: when the other person was last online, following the app clock
    // ("Online now", "Last online 5 minutes ago"), or that their account is suspended; nothing for
    // a bot (LastOnline, as the old trees' ChatSubtext). TODO(design): web/05 doesn't say
    // what the presence line says; the old words
    const them = $derived(
        chat?.kind === "direct_chat" ? $allUsersStore.get(chat.them.userId) : undefined,
    );
    // a DM's badges after the person's name, the same object while they're the same: the users
    // store changes with anyone's update
    const keepBadges = badgeKeeper();
    const themBadges = $derived(
        chat?.kind === "direct_chat"
            ? keepBadges(chat.them.userId, badgeData(them, $disableChit))
            : null,
    );
    const dmLine = new LastOnline(client, {
        userId: () => (chat?.kind === "direct_chat" ? chat.them.userId : undefined),
        user: () => them,
        now: () => $now,
        formatter: () => $_,
    });

    // among the favourites, a channel's community goes before its members line
    const community = $derived(
        chat === undefined
            ? undefined
            : favouriteCommunity(chat, region.route.scope, {
                  get: (id) => $communitiesStore.get(id),
              }),
    );
    const underName = $derived(
        chat === undefined || chat.kind === "direct_chat" || community === undefined
            ? dmLine.text
            : underCommunity(
                  community,
                  $_("ui.conversationHeader.membersLine", {
                      values: {
                          visibility: chat.public ? "Public" : "Private",
                          count: chat.memberCount,
                          n: chat.memberCount,
                      },
                  }),
              ),
    );

    const headerKind = $derived(conversationHeaderKind(chat?.kind));
    const menuState = $derived(
        chat === undefined
            ? undefined
            : chatMenuState(client, chat, {
                  favourite,
                  blocked: $blockedUsersStore,
                  users: $allUsersStore,
                  community: $selectedCommunitySummaryStore,
                  anon: $anonUserStore,
                  unblockLabel: $_("unblockUser"),
                  bot: directBotStatus(chat, botState.externalBots, $directChatBotsStore),
                  platformModerator: $platformModeratorStore,
                  translate: (key) => interpolateNewUi($_, key),
              }),
    );
    // a proposals chat's filters open in the right column, where there is one
    const withFilters = $derived(
        menuState !== undefined && screen.hasRightColumn && hasProposals(chat)
            ? { ...menuState, proposalFilters: $_("proposal.filter") }
            : menuState,
    );
    const readonly = $derived(chat !== undefined && client.isChatReadOnly(chat.id));
    // a dot on the pin while a group's or channel's pinned messages have changed since the user
    // last looked at them, as the old desktop header's; opening them marks them read
    // (PinnedMessages), so it follows the read state
    const unreadPins = $derived.by(() => {
        void $messagesRead;
        return (
            chat !== undefined &&
            chat.kind !== "direct_chat" &&
            client.unreadPinned(chat.id, chat.dateLastPinned)
        );
    });
    // a preview (read only) has a reduced menu (readonlyMenuItems)
    const menuItems = $derived(
        withFilters === undefined
            ? []
            : readonly
              ? readonlyMenuItems(withFilters)
              : headerMenuItems(withFilters),
    );

    // ── the call (web 7b) ──

    // the user is in this chat's call; it shows in place of the messages until they minimise it
    const inCall = $derived(
        chat !== undefined &&
            $activeVideoCall !== undefined &&
            chatIdentifiersEqual($activeVideoCall.chatId, chat.id),
    );
    // in full screen the call covers the whole window (CallHost), so the column shows the messages
    const callInColumn = $derived(inCall && $activeVideoCall?.view === "default");
    const call = $derived(
        chat === undefined
            ? ({ show: false } as const)
            : chatCall(client, chat, $activeVideoCall, $blockedUsersStore),
    );

    // a DM with a bot not installed for the user asks them to install it first, once per chat, as
    // the old trees do (#10721): it can't take their messages until then
    const botToInstall = $derived(
        $chatsInitialisedStore
            ? uninstalledDirectBot(chat, botState.externalBots, $directChatBotsStore)
            : undefined,
    );
    const installPrompt = new DirectBotInstallPrompt();
    $effect(() => {
        installPrompt.update(
            client,
            () => ({
                chat: chat === undefined ? undefined : chatIdentifierToString(chat.id),
                bot: botToInstall,
            }),
            (bot) => {
                screen.dialogs.open({
                    kind: "bot",
                    location: { kind: "direct_chat", userId: $currentUserIdStore },
                    bot,
                });
                return true;
            },
        );
    });

    function onCall() {
        if (chat !== undefined) startChatCall(call, chat.id);
    }

    function onVoiceCall() {
        if (chat === undefined) return;
        publish("startVideoCall", { chatId: chat.id, callType: "audio", join: false });
    }

    // ── search in the chat (logic/conversation/chatSearch): the header's search icon turns the
    // header into a search, the match shown kept marked and scrolled to in the messages. The
    // screen stays as the chat changes, so a search is for the chat it was opened in: going to
    // another chat ends it, so a search waiting for a pause (or under way) can't go to, or show
    // its matches in, the next chat

    let area: MessageArea | undefined = $state();
    let searchFor = $state<string>();
    let searchAsked = $state(0);
    let query = $state("");
    const chatKey = $derived(chat === undefined ? undefined : chatIdentifierToString(chat.id));
    const searchOpen = $derived(searchFor !== undefined && searchFor === chatKey);
    $effect(() => {
        if (chatKey === untrack(() => searchFor)) return;
        // the old chat's match stays marked in the list, which outlives the chat
        untrack(() => {
            if (searchFor !== undefined) area?.clearSearchMatch();
            closeSearch();
        });
    });

    const search = new ChatSearch({
        search: async (term, mentions) => {
            const current = chat;
            if (current === undefined) return undefined;
            const response = await client.searchChat(current.id, term, mentions, 200);
            return response.kind === "success" ? response.matches : undefined;
        },
        get group() {
            return chat !== undefined && chat.kind !== "direct_chat";
        },
        lookup: (name) => {
            const found = client.lookupUserForMention(name, true);
            return found === undefined ? undefined : (userOrUserGroupId(found) ?? "");
        },
        onGoTo: (index) => {
            if (searchFor !== undefined && searchFor === chatKey) {
                area?.showSearchMatch(index, search.term);
            }
        },
    });
    onDestroy(() => search.dispose());

    function openSearch(words: string) {
        search.dispose();
        query = words;
        searchFor = chatKey;
        searchAsked += 1;
        if (words !== "") void search.search(words);
    }

    // /search, typed in this chat or in a thread of it (which has no search of its own)
    $effect(() =>
        subscribe("searchChat", ([{ chatId }, words]) => {
            if (chat !== undefined && chatIdentifiersEqual(chatId, chat.id)) openSearch(words);
        }),
    );

    function closeSearch() {
        search.dispose();
        query = "";
        searchFor = undefined;
    }

    function step(go: () => void) {
        if (search.searched(query)) go();
        else void search.search(query);
    }

    const headerSearch = $derived({
        open: searchOpen,
        asked: searchAsked,
        query,
        status: headerSearchStatus({
            searching: search.searching,
            total: search.matches.length,
            current: search.current,
            noMatches: search.noMatches,
        }),
        onInput: (next: string) => {
            query = next;
            search.typed(next);
        },
        // up is older, down newer, going round past the ends (as the old header). Before typing
        // has paused, Enter (or an arrow) searches for what's typed now, as the old header's Enter
        onOlder: () => step(() => search.older(true)),
        onNewer: () => step(() => search.newer(true)),
        onClose: closeSearch,
    });

    // TODO(4b): convert, import and the webhook (parts 4 and 5)
    function onMenu(id: string) {
        if (chat === undefined) return;
        if (id === "proposalFilters") {
            showInRightColumn(screen.rightColumn, { kind: "proposal_filters" });
            return;
        }
        runChatMenuItem(id, {
            client,
            chat,
            title,
            dialogs: screen.dialogs,
            formatter: $_,
            pendingToasts,
        });
    }

    // a group's or channel's name opens Manage (the About page for someone who can't edit it), a
    // DM's the other person's profile, with the DM's own settings on its This chat tab
    function openDetails() {
        if (chat === undefined) return;
        if (chat.kind === "direct_chat") {
            screen.dialogs.open({
                kind: "user",
                userId: chat.them.userId,
                chatButton: false,
                inGlobalContext: true,
                dmTab: "profile",
            });
        } else {
            screen.dialogs.open({ kind: "manage", target: chat.id, section: "main" });
        }
    }
</script>

{#if chat === undefined}
    <!-- the chat isn't known yet (a channel whose community is still loading): its messages to come -->
    <ConversationSkeleton
        kind={conversationHeaderKind(region.route.chatId.kind)}
        onTogglePanel={screen.hasRightColumn ? () => screen.rightColumn.toggle() : undefined}
        panelOpen={screen.rightColumn.open} />
{:else}
    <MessageArea bind:this={area} {chat} thread={undefined} {screen}>
        {#snippet frame(list, composer)}
            <ConversationHeader
                {title}
                {titleLoading}
                kind={headerKind}
                userBadges={themBadges}
                userBadgesMine={chat.kind === "direct_chat" && chat.them.userId === $currentUserIdStore}
                avatarUrl={avatar?.url}
                color={avatar?.color}
                verified={chat.kind === "group_chat" && chat.verified}
                visibility={chat.kind === "direct_chat"
                    ? undefined
                    : chat.public
                      ? "Public"
                      : "Private"}
                memberCount={chat.kind === "direct_chat" ? 0 : chat.memberCount}
                online={dmLine.online}
                presence={underName}
                disappearing={disappearingLabel(chat, $_)}
                statusFav={favourite}
                statusMuted={chat.membership.notificationsMuted}
                statusEveryone={chat.membership.atEveryoneMuted}
                isFavourite={favourite}
                showMenu={menuItems.length > 0}
                showCall={call.show}
                callLabel={call.show ? $_(call.label) : undefined}
                callIcon={call.show ? call.icon : undefined}
                {onCall}
                onVoiceCall={call.show && call.voice ? onVoiceCall : undefined}
                actions={[
                    // search in the chat, right after the call buttons
                    {
                        icon: "search",
                        label: "ui.conversationHeader.search.open",
                        onPress: () => openSearch(""),
                    },
                    ...(screen.hasRightColumn && $selectedChatPinnedMessagesStore.size > 0
                        ? [
                              {
                                  icon: "pin",
                                  label: $_("pinnedMessages"),
                                  dot: unreadPins,
                                  onPress: () =>
                                      showInRightColumn(screen.rightColumn, {
                                          kind: "show_pinned",
                                      }),
                              },
                          ]
                        : []),
                ]}
                search={headerSearch}
                {menuItems}
                {onMenu}
                onLeave={() => onMenu("leave")}
                {openDetails}
                titleChevron={chat.kind !== "direct_chat"}
                titleHint={chat.kind === "direct_chat"
                    ? "ui.dmPanel.viewProfile"
                    : menuState?.canEdit
                      ? `ui.conversationHeader.menu.manage${chat.kind === "channel" ? "Channel" : "Group"}`
                      : `ui.conversationHeader.menu.${chat.kind === "channel" ? "channel" : "group"}Details`}
                onTogglePanel={screen.hasRightColumn
                    ? () => screen.rightColumn.toggle()
                    : undefined}
                panelOpen={screen.rightColumn.open} />
            {#if callInColumn}
                <CallView
                    session={screen.call}
                    {title}
                    started={chat.videoCallInProgress === undefined
                        ? undefined
                        : Number(chat.videoCallInProgress.started)} />
            {:else}
                {@render list()}
                {@render composer()}
            {/if}
        {/snippet}
    </MessageArea>
{/if}
