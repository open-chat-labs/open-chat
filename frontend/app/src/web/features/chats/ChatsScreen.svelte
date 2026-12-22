<!-- The left column's chat list (region "chats"): DMs and groups, favourites, or a community's channels,
     as the route's scope says (DATA.md, ChatListPanel rows). Picking a chat routes to it. -->
<script lang="ts">
    import {
        chatRowActionLabel,
        chatRowMenu,
        chatRowHasMenu,
        type ChatRowAction,
    } from "@src/logic/chats/chatMenu";
    import { directBotStatus } from "@src/logic/bots/directBotInstall";
    import { muteChat } from "@src/logic/chats/muteChat";
    import { swatchFor } from "@src/logic/swatch";
    import { signInFirst } from "@src/logic/auth/guestPass";
    import {
        allUsersStore,
        botState,
        bridgedUsersStore,
        canDeleteGroup,
        canRemoveFromList,
        chatIdentifierToString,
        chatsInitialisedStore,
        allServerChatsStore,
        chatSummariesListStore,
        chatSummariesStore,
        communitiesStore,
        currentUserIdStore,
        deletedChannelsStore,
        directChatBotsStore,
        failedMessagesStore,
        queuedMessagesStore,
        unconfirmedStore,
        favouritesStore,
        i18nKey,
        messagesRead,
        numberOfThreadsStore,
        platformModeratorStore,
        pinChatFailureMessage,
        pinnedChatsStore,
        publish,
        routeForChatIdentifier,
        scopeUnreadCounts,
        selectedChatIdStore,
        translationsStore,
        userGroupSummariesStore,
        usersLoadingStore,
        selectedCommunitySummaryStore,
        byContext as typersByContext,
        unreadCommunityChannelCountsStore,
        unreadCountShown,
        unreadDirectAndGroupCountsStore,
        unreadFavouriteCountsStore,
        ownGroupAvatarUrl,
        ownUserAvatarUrl,
        withEqCheck,
        type ChannelMatch,
        type ChatSummary,
        type OpenChat,
        anonUserStore,
        anythingUnread,
    } from "@client";
    import ChatListPanel from "@openchat/ui/src/features/components/ChatListPanel.svelte";
    import { sameFields } from "@openchat/ui/src/lib/keepSame";
    import {
        latestUnsentByChat,
        orderWithUnsent,
        unsentFor,
    } from "@src/logic/chats/unsentMessages";
    import Markdown from "@src/core/Markdown.svelte";
    import { chatListLoading } from "./chatListLoading";
    import { chatListChrome } from "./chatListChrome";
    import type { MenuItem } from "@openchat/ui/src/lib/types";
    import { interpolateNewUi } from "@i18n/i18n";
    import { now } from "@src/stores/time";
    import { toastStore } from "@src/stores/toast";
    import { navigate } from "@src/utils/navigation";
    import { withQueryStringFlag } from "@src/utils/urls";
    import { getContext, onDestroy, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import type { LeftRegion, ScreenProps } from "../app/screens";
    import { runChatMenuItem } from "../conversation/chatMenu";
    import { communityMenuItems, pickCommunityMenuItem } from "./communityMenu";
    import { getPendingToastHost } from "@openchat/ui/src/lib/toasts.svelte";
    import {
        chatsHeaderMenu,
        foundRows,
        type ChatListPanelRow,
        type FoundRows,
        type FoundTarget,
    } from "./chatList.adapter";
    import {
        chatListEntry,
        chatRow,
        groupAvatarLookups,
        listed,
        liveRow,
        rowContext,
        type ChatListEntry,
        type RowContext,
    } from "@src/logic/chats/chatRow";
    import {
        botAvatarUrl,
        chatListSearchProgress,
        outsideList,
        pendingSearchTabs,
        searchTerm,
        type ChatListSearchProgress,
    } from "@src/logic/chats/chatSearch";
    import { chatListFilterStore, favouritesListFilterStore } from "@src/stores/settings";
    import { listFilterIndex, listFilterMemory, rememberListFilter } from "./listFilter";
    import { OnlineUsers } from "@src/logic/chats/onlineUsers.svelte";
    import { badgeData, badgeKeeper } from "@src/logic/profile/userBadges";
    import { disableChit } from "@src/stores/settings";
    import { communityMutes, NOT_MUTED } from "@src/logic/communities/muteAll";
    import { canReadChannel, otherChannels } from "@src/logic/communities/otherChannels";
    import { FoundChannels } from "@src/logic/communities/foundChannels.svelte";
    import { TermSearch } from "@src/logic/chats/termSearch.svelte";

    let { region, context: screen }: ScreenProps<Extract<LeftRegion, { kind: "chats" }>> = $props();

    const client = getContext<OpenChat>("client");
    const pendingToasts = getPendingToastHost();

    const scope = $derived(region.scope);
    // the user's messages the backend doesn't have yet (sending, queued, failed): a row shows its
    // chat's latest, and the list's order follows it (#10591)
    const unsent = $derived(latestUnsentByChat($unconfirmedStore, $failedMessagesStore, $queuedMessagesStore));
    const chats = $derived(
        orderWithUnsent(
            $chatSummariesListStore,
            new Set(($pinnedChatsStore.get(scope.kind) ?? []).map(chatIdentifierToString)),
            unsent,
        ),
    );
    const community = $derived(
        scope.kind === "community" ? $selectedCommunitySummaryStore : undefined,
    );

    // the list's known parts for its scope (the same as its skeleton's while its code loads)
    const chrome = $derived(
        chatListChrome(
            scope,
            scope.kind === "community" &&
                community?.id.communityId === scope.id.communityId,
        ),
    );

    // the list's scope: the search is the scope's, so it starts again empty in another scope
    const scopeKey = $derived(scope.kind === "community" ? scope.id.communityId : scope.kind);
    // the panel's search text: the list searches itself (onSearch), so archived chats can show
    // while it's on. The panel's field follows it. A change of scope empties it (a writable
    // derived: back to "" whenever the scope changes, onSearch sets it in between), so coming
    // back to a scope doesn't bring its old search back
    let query = $derived.by(() => {
        void scopeKey;
        return "";
    });
    // people, bots and public groups on OpenChat, outside the list (the client's searchChatList;
    // the groups at the user's request of 2026-11-12, web/04 has none)
    // each kind of result shows as it arrives: the people don't wait for the group index
    const found = new TermSearch<ChatListSearchProgress>((term, soFar) =>
        chatListSearchProgress(client.searchChatList(term, { groups: true }), soFar),
    );
    // the People and Groups tabs show no count until their answer is in, rather than 0
    const searchPending = $derived(pendingSearchTabs(found.results, searchTerm(query)));
    onDestroy(() => found.dispose());
    // and the people found go with it: a new scope starts with nothing looked up
    $effect(() => {
        void scopeKey;
        untrack(() => found.set(""));
    });

    // the filter (All / Direct / Groups / Unread), remembered on this browser: DMs and groups keep
    // the one the mobile and native lists keep, Favourites one of its own, and a community's
    // channels have none (listFilter)
    const filterMemory = $derived(listFilterMemory(scope.kind));
    const filterStore = $derived(
        filterMemory === "favourite" ? favouritesListFilterStore : chatListFilterStore,
    );
    const selectedFilter = $derived(
        filterMemory === "favourite"
            ? listFilterIndex($favouritesListFilterStore)
            : filterMemory === "chats"
              ? listFilterIndex($chatListFilterStore)
              : 0,
    );

    function onSearch(text: string) {
        query = text;
        found.set(searchTerm(text));
    }

    const context = $derived.by((): RowContext => {
        // read so unread counts and mentions follow messages being read
        void $messagesRead;
        return rowContext(client, {
            formatter: $_,
            me: $currentUserIdStore,
            users: $allUsersStore,
            // looked up only for a message that mentions a user group, so other rows don't
            // follow the store
            userGroups: { get: (id) => $userGroupSummariesStore.get(id) },
            translations: $translationsStore,
            bridgedUsers: { get: (key) => $bridgedUsersStore.get(key) },
            pinned: $pinnedChatsStore.get(scope.kind) ?? [],
            selected: $selectedChatIdStore,
            community,
            scope,
            communities: { get: (id) => $communitiesStore.get(id) },
            withMentionsAndAvatars: true,
            usersLoading: $usersLoadingStore,
        });
    });

    const listedChats = $derived(chats.filter((chat) => listed(chat, query, $allUsersStore)));

    // a DM's online dot, looked up on the app's clock: only this follows the clock, and its set
    // changes only when someone comes online or goes offline, so the rows aren't built again on
    // every tick (as the old list, ec9b75ac59)
    const onlineUsers = new OnlineUsers((userId, at) => client.getUserStatus(userId, at));
    onDestroy(() => onlineUsers.dispose());
    // joined, so a list rebuilt with the same DMs (a keystroke, a message read) looks nobody up
    // again: only a change to the DM set or the clock does
    const dmUserIds = $derived(
        listedChats
            .flatMap((chat) => (chat.kind === "direct_chat" ? [chat.them.userId] : []))
            .join(" "),
    );
    $effect(() => {
        const userIds = dmUserIds === "" ? [] : dmUserIds.split(" ");
        const at = $now;
        // only the users and the clock: nothing the look-up reads along the way
        untrack(() => void onlineUsers.refresh(userIds, at));
    });

    // every chat's entry, with the rest of its row and its menu worked out by the panel as it
    // renders them
    const chatRows = $derived(
        listedChats.map((chat) => {
            const entry = chatListEntry(chat, context);
            return { ...entry, build: () => buildRow(chat), menu: () => menuFor(chat, entry) };
        }),
    );

    // a DM's badges after the person's name, each the same object while it's the same (badgeKeeper)
    const keepBadges = badgeKeeper();

    // who's typing and who's online go over the built row (liveRow), and a DM's badges
    function buildRow(chat: ChatSummary): ChatListPanelRow {
        const them = chat.kind === "direct_chat" ? chat.them.userId : undefined;
        return {
            ...chatRow(chat, context, undefined, unsentFor(chat, unsent)),
            ...liveRow(chat, {
                formatter: $_,
                users: $allUsersStore,
                typers: $typersByContext,
                online: onlineUsers.online,
            }),
            userBadges:
                them === undefined
                    ? null
                    : keepBadges(them, badgeData($allUsersStore.get(them), $disableChit)),
            userBadgesMine: them !== undefined && them === $currentUserIdStore,
        };
    }

    // ---- the community's channels the user isn't in that they can read (public, or invited to),
    // found once per community (FoundChannels), below the joined ones as "Other channels".
    // Picking one opens it as a preview. A search narrows them by name, as it does the joined ones.
    // An owner also gets the private ones they can't read, which don't open: their row menu deletes
    // them (#11235). TODO(design): no place for these in the design
    const communityId = $derived(scope.kind === "community" ? scope.id.communityId : undefined);
    const foundChannels = new FoundChannels(client);
    onDestroy(() => foundChannels.dispose());
    $effect(() => {
        const id = communityId;
        untrack(() => void foundChannels.load(id));
    });
    const notJoined = $derived(
        otherChannels(
            foundChannels.found,
            (id) =>
                $chatSummariesStore.has(id) ||
                $deletedChannelsStore.has(chatIdentifierToString(id)),
            community !== undefined && canDeleteGroup(community),
        ),
    );
    const otherChannelRows = $derived.by((): ChatListPanelRow[] => {
        const term = query.trim().toLowerCase();
        const lookups = groupAvatarLookups(client, community);
        const section = $_("communities.otherChannels");
        return notJoined
            .filter((c) => term === "" || c.name.toLowerCase().includes(term))
            .map((c) => {
                const id = chatIdentifierToString(c.id);
                return {
                    id,
                    section,
                    title: c.name,
                    kind: "channel",
                    preview: $_("ui.chatListPanel.groupMembers", {
                        values: { count: c.memberCount },
                    }),
                    time: "",
                    color: swatchFor(id),
                    avatarUrl: ownGroupAvatarUrl({ id: c.id, blobUrl: c.avatar.blobUrl }, lookups),
                    locked: !c.public,
                    menu: canReadChannel(c)
                        ? undefined
                        : [
                              {
                                  label: $_("ui.manageDialog.delete", {
                                      values: { noun: "channel" },
                                  }),
                                  variant: "danger",
                                  onSelect: () => deleteChannel(c),
                              },
                          ],
                };
            });
    });

    function deleteChannel({ id, name }: ChannelMatch) {
        screen.dialogs.open({
            kind: "leave_or_delete",
            action: { kind: "delete", chatId: id },
            name,
        });
    }

    // the people, bots and public groups the search found that aren't in the list: the panel's
    // People and Groups
    const searchRows = $derived.by((): FoundRows => {
        const term = searchTerm(query);
        const results = found.results;
        // what has arrived: all of it, or the kinds in so far while the rest is on its way
        const arrived =
            results.kind === "found"
                ? results.found.found
                : results.kind === "searching"
                  ? results.soFar?.found
                  : undefined;
        if (term === "" || results.kind === "idle" || results.term !== term || !arrived) {
            return { people: [], groups: [] };
        }
        // read here, so the rows follow a suspend or un-suspend after the search
        const users = $allUsersStore;
        const lookups = groupAvatarLookups(client);
        return foundRows({
            // the user's DMs, groups and group previews in every scope, not just this one's list:
            // someone they already have a DM with, or a group they're in or previewing, isn't new
            // in a community or in Favourites either
            found: outsideList(
                arrived,
                [...chats, ...$allServerChatsStore.values()],
                $currentUserIdStore,
            ),
            userName: (user) => client.displayName(user),
            userSuspended: (user) => (users.get(user.userId) ?? user).suspended,
            // their own pictures, else the rows' swatches, as the list's chats
            userAvatar: ownUserAvatarUrl,
            botAvatar: botAvatarUrl,
            groupAvatar: (group) =>
                ownGroupAvatarUrl(
                    { id: group.chatId, blobUrl: group.blobUrl, subtype: group.subtype },
                    lookups,
                ),
            members: (count) => $_("ui.chatListPanel.groupMembers", { values: { count } }),
        });
    });
    const foundTargets = $derived(
        new Map(
            [...searchRows.people, ...searchRows.groups].map(({ row, target }) => [row.id, target]),
        ),
    );
    const people = $derived(searchRows.people.map(({ row }) => row));
    const groups = $derived(searchRows.groups.map(({ row }) => row));

    // the route scope's thread replies: the unmuted count, else the muted one, in grey
    // (unreadCountShown)
    const scopeUnread = $derived(
        scopeUnreadCounts(scope, {
            directAndGroup: $unreadDirectAndGroupCountsStore,
            favourite: $unreadFavouriteCountsStore,
            communityChannels: $unreadCommunityChannelCountsStore,
        }),
    );
    const threadCount = $derived(unreadCountShown(scopeUnread.threads));

    async function setPinned(chatId: ChatSummary["id"], pin: boolean) {
        const success = await (pin ? client.pinChat(chatId) : client.unpinChat(chatId));
        if (!success) toastStore.showFailureToast(pinChatFailureMessage(pin));
    }

    async function toggleMute(chatId: ChatSummary["id"], mute: boolean) {
        const failed = await muteChat(client, chatId, mute, undefined, $_);
        if (failed !== undefined) toastStore.showFailureToast(failed);
    }

    // the row menu, in the app's words (chatRowMenu); a preview's row has none, a guest's or
    // anyone's (chatRowHasMenu)
    function menuFor(chat: ChatSummary, row: ChatListEntry): MenuItem[] {
        if (!chatRowHasMenu(chat)) return [];
        const actions = chatRowMenu(chat, {
            pinned: row.pinned,
            favourite: $favouritesStore.has(chat.id),
            unread: row.unreadCount,
            canLeave: chat.kind !== "direct_chat" && client.canLeaveGroup(chat.id),
            canRemove: canRemoveFromList(chat, chat.kind === "channel" ? community : undefined),
            bot: directBotStatus(chat, botState.externalBots, $directChatBotsStore),
        });
        return actions.map((action) => menuItem(action, chat, row));
    }

    function menuItem(action: ChatRowAction, chat: ChatSummary, row: ChatListEntry): MenuItem {
        const label = interpolateNewUi($_, chatRowActionLabel(action, chat));
        switch (action) {
            case "favourite":
                return { label, onSelect: () => client.addToFavourites(chat.id) };
            case "unfavourite":
                return { label, onSelect: () => client.removeFromFavourites(chat.id) };
            case "pin":
                return { label, onSelect: () => setPinned(chat.id, true) };
            case "unpin":
                return { label, onSelect: () => setPinned(chat.id, false) };
            case "mute":
            case "unmute":
                return { label, onSelect: () => toggleMute(chat.id, action === "mute") };
            case "mark_read":
                return { label, onSelect: () => client.markAllRead(chat) };
            case "archive":
                return { label, onSelect: () => archive(chat) };
            case "unarchive":
                // opening an archived chat un-archives it
                return { label, onSelect: () => select(row.id) };
            case "leave":
            case "delete":
                return { label, variant: "danger", onSelect: () => leaveOrDelete(chat, row.title) };
            case "remove_bot":
                return {
                    label,
                    variant: "danger",
                    onSelect: () =>
                        runChatMenuItem(action, {
                            client,
                            chat,
                            title: row.title,
                            dialogs: screen.dialogs,
                            formatter: $_,
                            pendingToasts,
                        }),
                };
            case "remove":
                return { label, onSelect: () => client.removeFromList(chat) };
        }
    }

    // leaving a group or channel, or deleting a DM, asks first
    function leaveOrDelete(chat: ChatSummary, name: string) {
        screen.dialogs.open({
            kind: "leave_or_delete",
            action:
                chat.kind === "direct_chat"
                    ? { kind: "delete_direct_chat", chatId: chat.id, blockUser: false }
                    : { kind: "leave", chatId: chat.id },
            name,
        });
    }

    async function archive(chat: ChatSummary) {
        // the web layout is always two columns: archiving the open chat opens the next one
        if (!(await client.archiveChat(chat.id, false))) {
            toastStore.showFailureToast(i18nKey("archiveChatFailed"));
        }
    }

    function select(id: string) {
        const target = foundTargets.get(id);
        if (target !== undefined) {
            pickFound(target);
            return;
        }
        const chat =
            chats.find((c) => chatIdentifierToString(c.id) === id) ??
            notJoined.find((c) => canReadChannel(c) && chatIdentifierToString(c.id) === id);
        if (chat !== undefined) navigate(routeForChatIdentifier(scope.kind, chat.id));
    }

    // a person or bot: a chat with them (appEvents' chatWith opens it, or the DM there is); a
    // public group: its page, which previews it, as a link to it does
    function pickFound(target: FoundTarget) {
        switch (target.kind) {
            case "chat_with":
                publish("chatWith", { kind: "direct_chat", userId: target.userId });
                break;
            case "group":
                navigate(routeForChatIdentifier("chats", target.chatId));
                break;
        }
    }

    // what's muted in all the community's channels (the scope's chats), kept while it's the same:
    // the list changes with every message
    const mutes = $derived.by(
        withEqCheck(
            () => (community === undefined ? NOT_MUTED : communityMutes($chatSummariesListStore)),
            sameFields,
        ),
    );
    // Chats and Favourites have the list's own menu, a community its own (the library's while
    // the community loads, when it doesn't open)
    const headerMenuItems = $derived(
        community !== undefined
            ? communityMenuItems(
                  client,
                  community,
                  $anonUserStore,
                  $platformModeratorStore,
                  scopeUnread,
                  mutes,
                  $_,
              )
            : scope.kind === "community"
              ? undefined
              : chatsHeaderMenu(anythingUnread(scopeUnread)),
    );

    // a guest is asked to sign in first
    function createGroup() {
        if (signInFirst(client)) return;
        screen.dialogs.open({ kind: "create_group", level: "group" });
    }

    // TODO(4b): the community's stats and bot items
    function onHeaderMenu(item: string) {
        if (community === undefined) {
            // Chats and Favourites: every chat the list's scope holds, as the old UI's item
            if (item === "markAllRead") client.markAllReadForCurrentScope();
            return;
        }
        pickCommunityMenuItem(client, community, item, screen.dialogs, pendingToasts, $_);
    }
</script>

<!-- a new scope starts the panel again: an empty field, the scope's remembered filter -->
{#key scopeKey}
    <ChatListPanel
        rows={[...chatRows, ...otherChannelRows]}
        {people}
        {groups}
        onSelect={select}
        headerKind={chrome.headerKind}
        headerLoading={chrome.headerLoading}
        headerTitle={community?.name ??
            (chrome.titleKey === undefined ? undefined : $_(chrome.titleKey))}
        headerVisibility={community?.public === false ? "Private" : "Public"}
        headerMembers={community?.memberCount ?? 0}
        headerAvatarUrl={community?.avatar.blobUrl}
        headerVerified={community?.verified}
        headerColor={community && swatchFor(community.id.communityId)}
        {headerMenuItems}
        {onHeaderMenu}
        onCreateGroup={createGroup}
        onHeaderDetails={community &&
            (() => screen.dialogs.open({ kind: "manage", target: community.id, section: "main" }))}
        searchable
        searchPlaceholder={chrome.searchPlaceholderKey === undefined
            ? undefined
            : $_(chrome.searchPlaceholderKey)}
        {query}
        {onSearch}
        {searchPending}
        onNewMessage={() => !signInFirst(client)}
        showTabs={chrome.showTabs}
        {selectedFilter}
        onFilter={(i) => rememberListFilter(filterStore, i)}
        showThreads={$numberOfThreadsStore > 0}
        scrollThreads
        scrollTabs
        threadCount={threadCount.count}
        threadsMuted={threadCount.muted}
        threadsAction={() => navigate(withQueryStringFlag("threads"), "overlay")}
        loading={chatListLoading(
            $chatsInitialisedStore,
            scope.kind === "community"
                ? { kind: "community", communityId: scope.id.communityId }
                : { kind: "other" },
            community?.id.communityId,
        )}
    >
        <!-- the latest message's markdown, on one line, as the old trees' rows render it -->
        {#snippet previewText(text: string)}
            <Markdown {text} oneLine suppressLinks />
        {/snippet}
    </ChatListPanel>
{/key}
