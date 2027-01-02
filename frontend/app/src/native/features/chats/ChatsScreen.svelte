<!-- The Chats tab's root (native design notes §3.2): the title row with the CHIT button and the
     kebab (New group, Mark all as read), the search field that lifts into a search, the compact
     filter, and the chats, pinned first; the filter scrolls away with them. A row opens its conversation; a long-press opens its menu
     (Pin, Favourite, Mute, Mark as read, Archive, Leave group / Delete chat / Remove bot, the destructive ones
     with Undo). The search has the whole window: the tab bar slides down while it's open
     (context.hideTabBar). The FAB opens New chat, and fades out while the list scrolls down. It lists the
     scope it's the root of (Chats, or Favourites), whatever the route's scope is while another tab
     shows. A new account has the Getting started card above the chats (gettingStarted.adapter). -->
<script lang="ts">
    import {
        allChatsStore,
        allServerChatsStore,
        chatListSearchResults,
        failedMessagesStore,
        queuedMessagesStore,
        unconfirmedStore,
        allUsersStore,
        anonUserStore,
        botState,
        bridgedUsersStore,
        byContext as typersByContext,
        canRemoveFromList,
        chatIdentifierToString,
        chatListOrder,
        chatsInitialisedStore,
        chatsInScope,
        chitStateStore,
        communitiesStore,
        currentUserIdStore,
        currentUserStore,
        directChatBotsStore,
        favouritesStore,
        latestSuccessfulUpdatesLoop,
        messagesRead,
        ownGroupAvatarUrl,
        pinnedChatsStore,
        routeForChatIdentifier,
        translationsStore,
        unrestrictedChats,
        userGroupSummariesStore,
        usersLoadingStore,
        withEqCheck,
        type ChatListSearchResults,
        type ChatSummary,
        type DirectChatIdentifier,
        type GroupChatIdentifier,
        type OpenChat,
    } from "@client";
    import { interpolateNewUi } from "@i18n/i18n";
    import ChatRow from "@openchat/ui/src/lib/components/ChatRow.svelte";
    import EmptyState from "@openchat/ui/src/lib/components/EmptyState.svelte";
    import GettingStartedCard from "@openchat/ui/src/native/GettingStartedCard.svelte";
    import SegmentedTabs from "@openchat/ui/src/lib/components/SegmentedTabs.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import { keepSame, sameFields } from "@openchat/ui/src/lib/keepSame";
    import VirtualList from "@openchat/ui/src/lib/virtual/VirtualList.svelte";
    import AnchoredMenu from "@openchat/ui/src/native/AnchoredMenu.svelte";
    import LongPressMenu from "@openchat/ui/src/native/LongPressMenu.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import { longPress } from "@openchat/ui/src/native/longPress";
    import { Presence } from "@openchat/ui/src/native/presence.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import { chatWithRoute } from "@src/logic/appEvents/appEvents";
    import { directBotStatus } from "@src/logic/bots/directBotInstall";
    import { chatRowActionLabel, chatRowMenu, type ChatRowAction } from "@src/logic/chats/chatMenu";
    import {
        CHAT_LIST_FILTERS,
        chatListFilterFrom,
        passesChatListFilter,
    } from "@src/logic/chats/chatListFilter";
    import {
        chatListEntry,
        chatRow,
        groupAvatarLookups,
        rowContext,
        typingIn,
        type ChatListEntry,
    } from "@src/logic/chats/chatRow";
    import {
        latestUnsentByChat,
        orderWithUnsent,
        unsentFor,
    } from "@src/logic/chats/unsentMessages";
    import { matchingChats, searchTerm } from "@src/logic/chats/chatSearch";
    import { TermSearch } from "@src/logic/chats/termSearch.svelte";
    import { chitButton } from "@src/logic/chit/chitButton";
    import { badgeData, badgeKeeper } from "@src/logic/profile/userBadges";
    import { chatListFilterStore, disableChit, hideChitIcon } from "@src/stores/settings";
    import { now500 } from "@src/stores/time";
    import { navigate } from "@src/utils/navigation";
    import { getContext, onDestroy, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import type { NativeScreen } from "../../router/locations";
    import { useOverlay } from "../../shell/overlays.svelte";
    import type { ScreenProps } from "../app/screens";
    import ChatSearch, { SEARCH_LEAVE_MS, type SearchSection } from "./ChatSearch.svelte";
    import { runRowAction } from "./rowActions";
    import {
        chatResult,
        foundResults,
        HEADER_MENU_ACTIONS,
        headerMenuItems,
        nativeChatRow,
        type NativeChatRow,
        rowMenuItems,
        searchSections,
        type FoundResults,
        type SearchSectionId,
    } from "./chats.adapter";
    import {
        closeGettingStarted,
        GETTING_STARTED_STEPS,
        gettingStarted,
        gettingStartedClosed,
        hasOwnPhoto,
        type GettingStarted,
    } from "./gettingStarted.adapter";

    let { screen, context }: ScreenProps<Extract<NativeScreen, { kind: "chats" }>> = $props();

    const client = getContext<OpenChat>("client");
    // the shell's, the same for the screen's life
    const overlays = untrack(() => context.overlays);

    const scope = $derived(screen.scope);

    // Leaving a group or deleting a DM can't be undone by the backend, so it waits for the Undo
    // (the shell's PendingRemovals, which outlast this screen; opening the chat takes it back)
    const removals = untrack(() => context.removals);

    // ---- the list: the scope's chats, pinned first, then the latest (chatListOrder, as
    // chatSummariesListStore has them for the route's scope)

    // the user's messages the backend doesn't have yet (sending, queued, failed): a row shows its
    // chat's latest, and the list's order follows it (#10591)
    const unsent = $derived(
        latestUnsentByChat($unconfirmedStore, $failedMessagesStore, $queuedMessagesStore),
    );
    const chats = $derived(
        orderWithUnsent(
            chatListOrder(
                $pinnedChatsStore.get(scope.kind) ?? [],
                // a store build lists no restricted group or channel
                unrestrictedChats(chatsInScope(scope, $allChatsStore, $favouritesStore)),
            ),
            new Set(($pinnedChatsStore.get(scope.kind) ?? []).map(chatIdentifierToString)),
            unsent,
        ),
    );

    const rowCtx = $derived.by(() => {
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
            scope,
            communities: { get: (id) => $communitiesStore.get(id) },
            withMentionsAndAvatars: true,
            usersLoading: $usersLoadingStore,
        });
    });

    // a chat waiting to be left or deleted is gone already, from the list and the search alike
    const kept = $derived(chats.filter((chat) => !removals.has(chatIdentifierToString(chat.id))));

    type Listed = { chat: ChatSummary; entry: ChatListEntry };

    const listed = $derived(
        kept.flatMap((chat): Listed[] => {
            // archived chats show only in a search
            if (chat.membership.archived) return [];
            return [{ chat, entry: chatListEntry(chat, rowCtx) }];
        }),
    );

    const filter = $derived(chatListFilterFrom($chatListFilterStore));
    const shown = $derived(
        listed.filter(({ chat, entry }) => passesChatListFilter(chat, filter, entry.unreadCount)),
    );
    const anyUnread = $derived(listed.some(({ entry }) => entry.unreadCount > 0));

    const filterLabels = CHAT_LIST_FILTERS.map((f) => `ui.chatListPanel.filters.${f}`);
    const unreadIndex = CHAT_LIST_FILTERS.indexOf("unread");

    function selectFilter(i: number) {
        chatListFilterStore.set(CHAT_LIST_FILTERS[i] ?? "all");
    }

    // a chat's row, worked out only while it's rendered, again at almost any change: one that comes
    // out the same isn't rendered again
    const keep = keepSame<NativeChatRow>();
    const keepBadges = badgeKeeper();
    function rowProps({ chat, entry }: Listed) {
        const them = chat.kind === "direct_chat" ? chat.them.userId : undefined;
        return keep(
            entry.id,
            nativeChatRow(
                chatRow(chat, rowCtx, undefined, unsentFor(chat, unsent)),
                $favouritesStore.has(chat.id),
                typingIn(chat, { formatter: $_, users: $allUsersStore, typers: $typersByContext }),
                them === undefined
                    ? null
                    : keepBadges(them, badgeData($allUsersStore.get(them), $disableChit)),
            ),
        );
    }

    function open(chat: ChatSummary) {
        navigate(routeForChatIdentifier(scope.kind, chat.id));
    }

    // ---- the Getting started card: a new account's, until it's closed on this device

    const closedStorage = () => localStorage;
    // closed just now, by this user (storage that throws can't remember it)
    let closedBy = $state<string | undefined>(undefined);

    // the recovery step's: how many ways to sign in the account has, looked up only while the card
    // shows, and again when the screen is come back to (from Account, where one is added)
    let signInMethods = $state<number>();

    const start = $derived.by((): GettingStarted => {
        const me = $currentUserIdStore;
        return gettingStarted({
            // an anonymous user's dateCreated is 0: never a new account
            user: $currentUserStore,
            now: Date.now(),
            closed: closedBy === me || gettingStartedClosed(closedStorage, me),
            hasPhoto: () => hasOwnPhoto($allUsersStore.get(me)),
            chats: () => $allChatsStore.values(),
            chit: $chitStateStore,
            signInMethods,
        });
    });

    const startShown = $derived(start.kind === "shown");
    $effect(() => {
        if (startShown && context.onTop()) void loadSignInMethods();
    });
    async function loadSignInMethods() {
        try {
            signInMethods = (await client.getAuthenticationPrincipals()).length;
        } catch (err) {
            console.warn("Unable to load the sign-in methods", err);
        }
    }

    const startText = $derived.by(() => {
        if (start.kind === "hidden") return undefined;
        const key = "native.chats.gettingStarted";
        return {
            title: start.allDone
                ? $_(`${key}.allSet`)
                : $_(`${key}.welcome`, { values: { username: $currentUserStore.username } }),
            sub: start.allDone
                ? $_(`${key}.allSetSub`)
                : $_(`${key}.progress`, {
                      values: { done: start.done, total: start.steps.length },
                  }),
            steps: start.steps.map(({ id, done }) => {
                const step = GETTING_STARTED_STEPS[id];
                return { id, done, icon: step.icon, label: $_(step.label), sub: $_(step.sub) };
            }),
        };
    });

    function startStep(id: string) {
        const step = start.kind === "shown" ? start.steps.find((s) => s.id === id) : undefined;
        if (step !== undefined) context.push(GETTING_STARTED_STEPS[step.id].screen);
    }

    function closeStart() {
        const me = $currentUserIdStore;
        closeGettingStarted(closedStorage, me);
        closedBy = me;
    }

    // ---- what the list scrolls: the filter, then the chats, under the card while it shows

    // what shows under the filter in place of the chats
    const listState = $derived.by(() => {
        if (!$chatsInitialisedStore) return "loading";
        if (listed.length === 0) return startText !== undefined ? undefined : "no_chats";
        return shown.length === 0 ? "none_match" : undefined;
    });

    type ListItem = Listed | { entry: { id: "filters" | "getting_started" | "start_empty" } };
    const listItems = $derived.by((): ListItem[] => {
        const items: ListItem[] = [{ entry: { id: "filters" } }];
        if (listState !== undefined) return items;
        if (startText !== undefined) items.push({ entry: { id: "getting_started" } });
        // no chats yet: where they'll show
        if (listed.length === 0) items.push({ entry: { id: "start_empty" } });
        return items.concat(shown);
    });

    // The first item rendered: the filter's, unless it has scrolled away
    let listStart = $state(0);
    let listKey = $state(0);

    // The chats can change altogether while the filter is scrolled away: another tab's list has
    // the same filter, and "Mark all as read" empties Unread. The virtual list would stay where it
    // was, past the end of a shorter list, so it starts again from the top. With the filter in
    // view it's the same list, and the picked tab's plate slides.
    $effect.pre(() => {
        void [filter, listState];
        untrack(() => {
            if (listStart === 0) return;
            listStart = 0;
            listKey += 1;
            lastScroll = 0;
            fabHidden = false;
        });
    });

    // ---- the header: CHIT, and the kebab's menu

    // it's read on the clock, so it stays the object it was while nothing in it changes
    const chit = $derived.by(
        withEqCheck(
            () =>
                chitButton(
                    {
                        chit: $chitStateStore,
                        lastSync: $latestSuccessfulUpdatesLoop,
                        disabled: $disableChit,
                        now: $now500,
                    },
                    $hideChitIcon,
                ),
            sameFields,
        ),
    );

    let menuAnchor = $state<HTMLElement | null>(null);
    useOverlay(
        overlays,
        () => menuAnchor !== null,
        () => (menuAnchor = null),
    );

    const menuItems = $derived(
        headerMenuItems((action) => $_(action === "new_group" ? "newGroup" : "markAllRead")),
    );

    function onHeaderMenu(id: string) {
        switch (HEADER_MENU_ACTIONS.find((a) => a === id)) {
            case "new_group":
                context.push({ kind: "new_group" });
                break;
            case "mark_all_read": {
                // read first: marking them changes it
                const hadUnread = anyUnread;
                // what the tab lists, whatever the route's scope
                for (const { chat } of listed) client.markAllRead(chat);
                context.toast(
                    $_(hadUnread ? "native.chats.toast.allRead" : "native.chats.toast.caughtUp"),
                );
                break;
            }
        }
    }

    // ---- a row's long-press menu

    type Pressed = { listed: Listed; target: HTMLElement };
    let pressed = $state<Pressed | null>(null);
    let rowMenuOpen = $state(false);
    useOverlay(
        overlays,
        () => rowMenuOpen,
        () => (rowMenuOpen = false),
    );

    function pressRow(item: Listed, target: HTMLElement) {
        pressed = { listed: item, target };
        rowMenuOpen = true;
    }

    const pressedActions = $derived.by((): ChatRowAction[] => {
        if (pressed === null) return [];
        const { chat, entry } = pressed.listed;
        const community =
            chat.kind === "channel"
                ? $communitiesStore.get({ kind: "community", communityId: chat.id.communityId })
                : undefined;
        return chatRowMenu(chat, {
            pinned: entry.pinned,
            favourite: $favouritesStore.has(chat.id),
            unread: entry.unreadCount,
            canLeave: chat.kind !== "direct_chat" && client.canLeaveGroup(chat.id),
            canRemove: canRemoveFromList(chat, community),
            bot: directBotStatus(chat, botState.externalBots, $directChatBotsStore),
        });
    });

    const pressedItems = $derived.by(() => {
        const chat = pressed?.listed.chat;
        return chat === undefined
            ? []
            : rowMenuItems(pressedActions, (action) => actionLabel(action, chat));
    });

    // the words every tree's row menu has (chatRowActionLabel), but native's own "Mark as read"
    function actionLabel(action: ChatRowAction, chat: ChatSummary): string {
        return action === "mark_read"
            ? $_("native.chats.markRead")
            : interpolateNewUi($_, chatRowActionLabel(action, chat));
    }

    function onRowMenu(id: string) {
        const item = pressed?.listed;
        const action = pressedActions.find((a) => a === id);
        if (item === undefined || action === undefined) return;
        const { chat, entry } = item;
        void runRowAction(action, { chat, title: entry.title, key: entry.id }, client, context, $_);
    }

    // ---- search: the user's chats that match, and the people and public groups found on
    // OpenChat that aren't a chat yet

    let searchOpen = $state(false);
    // the list's field stays hidden while the search's moves back down onto it: one timer, so
    // a quick open again takes the field back and a later close starts it afresh
    const field = new Presence(SEARCH_LEAVE_MS);
    onDestroy(() => field.dispose());
    const fieldHidden = $derived(field.mounted);
    let query = $state("");
    let expanded = $state<Record<string, boolean>>({});
    useOverlay(
        overlays,
        () => searchOpen,
        () => closeSearch(),
    );

    // the search has the whole window: the tab bar goes down from the field's tap until Cancel
    // or back (and comes back if the screen goes)
    $effect(() => {
        if (!searchOpen) return;
        const hide = context.hideTabBar;
        hide(true);
        return () => hide(false);
    });

    // people, bots that take direct chats and public groups on OpenChat (the client's
    // searchChatList, as the web's chat list search; the groups at the user's request of
    // 2026-11-23): each kind shows as it arrives, the people not waiting for the group index
    const found = new TermSearch<ChatListSearchResults>((term, soFar) =>
        chatListSearchResults(client.searchChatList(term, { groups: true }), soFar),
    );
    onDestroy(() => found.dispose());

    const term = $derived(searchTerm(query));

    function onQuery(next: string) {
        query = next;
        expanded = {};
        found.set(searchTerm(next));
    }

    function openSearch() {
        searchOpen = true;
        field.set(true);
    }

    function closeSearch() {
        searchOpen = false;
        onQuery("");
        field.set(false);
    }

    const chatResults = $derived(searchOpen ? matchingChats(kept, term, $allUsersStore) : []);
    const foundRows = $derived.by((): FoundResults => {
        const results = found.results;
        // what has arrived: all of it, or the kinds in so far while the rest is on its way
        const arrived =
            results.kind === "found"
                ? results.found
                : results.kind === "searching"
                  ? results.soFar
                  : undefined;
        if (results.kind === "idle" || results.term !== term || arrived === undefined) {
            return { people: [], groups: [] };
        }
        return foundResults({
            found: arrived,
            // the user's DMs, groups and group previews in every scope, less those waiting to be
            // left or deleted (opening one takes that back)
            chats: [
                ...kept,
                ...[...$allServerChatsStore.values()].filter(
                    (chat) => !removals.has(chatIdentifierToString(chat.id)),
                ),
            ],
            me: $currentUserIdStore,
            term,
            userName: (user) => client.displayName(user),
            members: (count) => $_("native.explore.members", { values: { count } }),
            // their own pictures, else the rows' swatches, as the web's search
            groupAvatar: (group) =>
                ownGroupAvatarUrl(
                    { id: group.chatId, blobUrl: group.blobUrl, subtype: group.subtype },
                    groupAvatarLookups(client),
                ),
        });
    });

    const SECTION_LABELS: Record<SearchSectionId, string> = {
        chats: "native.chats.search.chatsCount",
        people: "native.chats.search.peopleCount",
        groups: "native.chats.search.publicGroupsCount",
    };

    const sections = $derived.by((): SearchSection[] => {
        const username = (userId: string) => $allUsersStore.get(userId)?.username;
        const chatRows = chatResults.map((chat) =>
            chatResult(chat, chatRow(chat, rowCtx), term, username),
        );
        return searchSections(
            { chats: chatRows, people: foundRows.people, groups: foundRows.groups },
            expanded,
        ).map(({ id, section }) => ({
            id,
            label: $_(SECTION_LABELS[id], { values: { count: section.total } }),
            rows: section.rows,
            more: section.more,
            expanded: expanded[id] ?? false,
        }));
    });

    const searchText = $derived({
        placeholder: $_("native.chats.search.placeholder"),
        cancel: $_("cancel"),
        clear: $_("native.chats.search.clear"),
        searchFor: $_("native.chats.search.searchFor"),
        kinds: [
            { label: $_("native.chats.search.chats"), icon: "chat" },
            { label: $_("native.chats.search.people"), icon: "user" },
            { label: $_("publicGroups"), icon: "users" },
        ],
        showAll: $_("native.chats.search.showAll"),
        showLess: $_("native.chats.search.showLess"),
        noResults: $_("native.chats.search.noResults", { values: { query: query.trim() } }),
        noResultsHint: $_("native.chats.search.noResultsHint"),
    });

    function onSearchSelect(sectionId: string, rowId: string) {
        if (sectionId === "chats") {
            const chat = chatResults.find((c) => chatIdentifierToString(c.id) === rowId);
            if (chat === undefined) return;
            closeSearch();
            open(chat);
        } else if (sectionId === "groups") {
            // a public group the user isn't in: its page, which previews it with Join, as a link
            // to it does (not a favourite, so the Chats route whatever the scope)
            const chatId: GroupChatIdentifier = { kind: "group_chat", groupId: rowId };
            closeSearch();
            navigate(routeForChatIdentifier("chats", chatId));
        } else {
            // a person or bot; someone whose DM is waiting to be deleted: opening it takes the
            // delete back (Shell)
            const chatId: DirectChatIdentifier = { kind: "direct_chat", userId: rowId };
            closeSearch();
            navigate(chatWithRoute(chatId, chats, scope));
        }
    }

    // ---- the FAB: New chat, out of the way while the list scrolls down

    let fabHidden = $state(false);
    let lastScroll = 0;

    function onListScroll(e: Event) {
        if (!(e.target instanceof HTMLElement)) return;
        const y = e.target.scrollTop;
        const delta = y - lastScroll;
        lastScroll = y;
        if (delta > 6 && y > 40) fabHidden = true;
        else if (delta < -6) fabHidden = false;
    }

    // and while the search is still closing, with the tab bar coming back up: the screen reaches
    // the window's bottom until it's up, and the FAB would come in there, then jump
    const fabShown = $derived(!fabHidden && !fieldHidden);
</script>

{#snippet filters()}
    <div class="filters">
        <SegmentedTabs
            size="sm"
            labels={filterLabels}
            selectedIndex={CHAT_LIST_FILTERS.indexOf(filter)}
            dotIndexes={anyUnread ? [unreadIndex] : []}
            onSelect={selectFilter}
        />
    </div>
{/snippet}

{#snippet startCard()}
    {#if startText !== undefined}
        <GettingStartedCard
            label={$_("native.chats.gettingStarted.label")}
            title={startText.title}
            sub={startText.sub}
            steps={startText.steps}
            doneLabel={$_("native.chats.gettingStarted.done")}
            closeLabel={$_("close")}
            onStep={startStep}
            onClose={start.kind === "shown" && start.allDone ? closeStart : undefined}
        />
    {/if}
{/snippet}

<!-- the latest message's markdown, on one line, as the old trees' rows render it -->
{#snippet previewText(text: string)}
    <Markdown {text} oneLine suppressLinks />
{/snippet}

<div class="chats">
    <NativePageHeader
        title={scope.kind === "favourite" ? $_("communities.favourites") : $_("native.tabs.chats")}
        size="lg"
        onMore={(anchor) => (menuAnchor = anchor)}
        moreLabel={$_("native.chats.options")}
    >
        {#if chit.shown && !$anonUserStore}
            <button
                type="button"
                class="chit"
                class:claimable={chit.claimable}
                aria-label={$_(chit.claimable ? "native.chats.chitClaimable" : "native.chats.chit")}
                onclick={() => context.push({ kind: "chit" })}
            >
                <span class="chit-icon"></span>
            </button>
        {/if}
    </NativePageHeader>

    <div class="search-slot" class:hidden={fieldHidden}>
        <button type="button" class="search-field" onclick={openSearch}>
            <span class="search-icon"></span>
            <span class="search-placeholder">{$_("native.chats.search.placeholder")}</span>
        </button>
    </div>

    <div class="list" onscrollcapture={onListScroll}>
        {#key listKey}
            <VirtualList
                items={listItems}
                keyFn={(item) => item.entry.id}
                bind:start={listStart}
            >
                {#snippet children(item)}
                    {#if "chat" in item}
                        {@const row = rowProps(item)}
                        <div class="row" use:longPress={(el) => pressRow(item, el)}>
                            <ChatRow {...row} {previewText} onClick={() => open(item.chat)} />
                        </div>
                    {:else if item.entry.id === "filters"}
                        {@render filters()}
                    {:else if item.entry.id === "getting_started"}
                        {@render startCard()}
                    {:else}
                        <p class="start-empty">{$_("native.chats.empty")}</p>
                    {/if}
                {/snippet}
            </VirtualList>
        {/key}
        {#if listState !== undefined}
            <div class="state">
                {#if listState === "loading"}
                    <Spinner />
                {:else if listState === "no_chats"}
                    <EmptyState
                        preset="no-conversations"
                        body={$_("native.chats.empty")}
                        actionLabel=""
                    />
                {:else}
                    <EmptyState
                        preset="no-results"
                        title={$_("native.chats.noneMatch")}
                        body=" "
                        actionLabel={$_("native.chats.showAllChats")}
                        actionHandler={() => selectFilter(0)}
                    />
                {/if}
            </div>
        {/if}
    </div>

    <button
        type="button"
        class="fab"
        class:hidden={!fabShown}
        aria-label={$_("newChat")}
        aria-hidden={fabShown ? undefined : "true"}
        tabindex={fabShown ? 0 : -1}
        onclick={() => context.push({ kind: "new_chat" })}
    >
        <span class="fab-icon"></span>
    </button>

    <ChatSearch
        open={searchOpen}
        {query}
        {sections}
        searching={found.results.kind === "searching"}
        text={searchText}
        {onQuery}
        onCancel={closeSearch}
        onToggle={(id) => (expanded = { ...expanded, [id]: !(expanded[id] ?? false) })}
        onSelect={onSearchSelect}
    />
</div>

<AnchoredMenu
    anchor={menuAnchor}
    items={menuItems}
    label={$_("native.chats.options")}
    onSelect={onHeaderMenu}
    onClose={() => (menuAnchor = null)}
/>

<LongPressMenu
    open={rowMenuOpen}
    target={pressed?.target ?? null}
    items={pressedItems}
    label={$_("native.chats.rowOptions", { values: { name: pressed?.listed.entry.title ?? "" } })}
    onSelect={onRowMenu}
    onClose={() => (rowMenuOpen = false)}
>
    {#snippet row()}
        {#if pressed !== null}
            <ChatRow {...rowProps(pressed.listed)} {previewText} />
        {/if}
    {/snippet}
</LongPressMenu>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .chats {
        --fab-size: 56px;
        // The FAB's distance from the screen's bottom. The tab bar hidden, or coming back up (the
        // search open, and closing): the screen reaches the window's bottom (the shell's
        // --tab-bar-room), so the FAB stays where it was as it fades, rather than dropping
        --fab-bottom: calc(var(--space-16) + var(--tab-bar-room, 0px));
        position: relative;
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    // CHIT: the bolt in CHIT's colour, with a dot while today's claim is there to make
    .chit {
        position: relative;
        flex: none;
        width: var(--touch-target);
        height: var(--touch-target);
        @include flex-center;
        padding: 0;
        border: 0;
        background: none;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;

        &:focus-visible {
            @include focus-ring;
        }
    }

    .chit-icon {
        position: relative;
        @include icon(zap, 20px, var(--ink-3));

        .claimable & {
            background: var(--status-chit);
        }
    }

    .claimable::after {
        content: "";
        position: absolute;
        top: calc(50% - 12px);
        inset-inline-end: calc(50% - 14px);
        width: 8px;
        height: 8px;
        border-radius: var(--radius-circle);
        background: var(--accent);
        box-shadow: 0 0 0 2.5px var(--surface-0);
    }

    .search-slot {
        flex: none;
        padding: 10px var(--space-16) var(--space-12);

        // the field has lifted into the search
        &.hidden {
            visibility: hidden;
        }
    }

    .search-field {
        box-sizing: border-box;
        display: flex;
        align-items: center;
        gap: var(--space-10);
        width: 100%;
        height: 44px;
        padding: 0 var(--space-14);
        border: 0;
        border-radius: var(--radius-md);
        background: var(--overlay-1);
        color: var(--ink-4);
        text-align: start;
        cursor: text;

        &:focus-visible {
            @include focus-ring;
        }
    }

    .search-icon {
        @include icon(search, 16px, var(--ink-4));
    }

    .search-placeholder {
        flex: 1;
        min-width: 0;
        font: var(--weight-medium) text-size(15px) / 1 var(--font-sans);
        @include truncate;
        // a line-height of 1 clips the descenders (p, g) at the box's bottom: room for them,
        // given back as margin so the field and the text stay where they are
        @include glyph-room;
    }

    // in the list, whose own inline padding makes up the rest of the search field's 16px
    .filters {
        padding: 0 var(--space-10) var(--space-14);
    }

    .list {
        position: relative;
        flex: 1;
        min-height: 0;

        // the list scrolls clear of the FAB: its own height and place, and 32px over it (notes
        // §3.2: 104px at the end). The virtual list is 100% high, so without border-box the
        // padding would make it taller than the screen, and its end would be cut off
        :global(svelte-virtual-list-viewport) {
            position: absolute;
            inset: 0;
            // sideways is the swipe between tabs, which the root's touch-action doesn't reach in
            // here (Shell)
            touch-action: pan-y pinch-zoom;
            box-sizing: border-box;
            padding: 0 var(--space-6) calc(var(--fab-bottom) + var(--fab-size) + var(--space-32));
            scrollbar-width: none;
        }
    }

    .start-empty {
        margin: 0;
        padding: var(--space-12) var(--space-24);
        text-align: center;
        font: var(--weight-medium) text-size(13px) / 1.45 var(--font-sans);
        color: var(--ink-4);
    }

    // under the filter: its 40px bar and the gap below it
    .state {
        position: absolute;
        inset: calc(var(--control-lg) + var(--space-14)) 0 0;
        display: grid;
        place-items: center;
        padding: calc(var(--space-24) * 2) var(--space-16) 0;
    }

    .fab {
        position: absolute;
        inset-inline-end: var(--space-16);
        bottom: var(--fab-bottom);
        z-index: 2;
        width: var(--fab-size);
        height: var(--fab-size);
        @include flex-center;
        padding: 0;
        border: 0;
        border-radius: var(--radius-xl);
        background: var(--accent);
        box-shadow: var(--shadow-fab);
        cursor: pointer;
        transition: opacity 0.2s ease;
        -webkit-tap-highlight-color: transparent;

        &.hidden {
            opacity: 0;
            pointer-events: none;
        }

        &:focus-visible {
            @include focus-ring;
        }
    }

    .fab-icon {
        @include icon(plus, 24px, var(--on-accent));
    }

    @include reduced-motion {
        .fab {
            transition: none;
        }
    }
</style>
