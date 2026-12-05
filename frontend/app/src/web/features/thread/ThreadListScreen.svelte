<!-- The left column's list of threads (region "threads", `?threads` on a chat list's path, 4c): the
     threads followed in the scope's chats, a group per chat, All / Unread (the library's
     ThreadList). Opening one shows it in the right column at its root's own URL, keeping the list
     (`?threads`); Back, or no followed threads left, goes back to the chat list (DATA.md,
     ThreadList). The ⋯ marks every listed thread read; a thread's menu marks it read or unfollows it. -->
<script lang="ts">
    import {
        allUsersStore,
        chatIdentifierToString,
        chatsInitialisedStore,
        chatSummariesStore,
        messageIndexStore,
        messagesRead,
        numberOfThreadsStore,
        selectedChatIdStore,
        selectedCommunitySummaryStore,
        threadOpenStore,
        threadsByChatStore,
        userGroupSummariesStore,
        i18nKey,
        type ChatIdentifier,
        type OpenChat,
        type ThreadPreview,
    } from "@client";
    import type { MenuItem } from "@openchat/ui/src/lib/types";
    import ThreadList from "@openchat/ui/src/features/components/ThreadList.svelte";
    import { AVATAR_GRADIENTS } from "@openchat/ui/src/lib/components/Avatar.svelte";
    import { ThreadPreviews } from "@src/logic/threads/threadPreviews.svelte";
    import { threadUnreadCount } from "@src/logic/threads/threadRead";
    import { isRouteThread } from "@src/logic/threads/threadUrl";
    import { typedMentions } from "@src/logic/conversation/typedMentions";
    import { openThreadInColumn } from "../app/rightPanel";
    import { toastStore } from "@src/stores/toast";
    import { navigate } from "@src/utils/navigation";
    import { removeQueryStringParam } from "@src/utils/urls";
    import { findUser } from "@src/utils/user";
    import { getContext, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import type { LeftRegion, ScreenProps } from "../app/screens";
    import { markListedThreadsRead, threadListGroups } from "@src/logic/threads/threadRows";
    import { chatAvatarUrl, groupAvatarLookups } from "@src/logic/chats/chatRow";

    let { region, context }: ScreenProps<Extract<LeftRegion, { kind: "threads" }>> = $props();

    const client = getContext<OpenChat>("client");

    const scope = $derived(region.scope);

    // the followed threads' previews, loaded again as they change (logic/threads/threadPreviews,
    // shared with the old lists); a failed load says so and shows none
    const previews = new ThreadPreviews((threadsByChat) => client.threadPreviews(threadsByChat));
    $effect(() => {
        const threadsByChat = $threadsByChatStore;
        untrack(() => void load(threadsByChat));
    });
    $effect(() => () => previews.dispose());

    async function load(threadsByChat: typeof $threadsByChatStore) {
        // an unfollowed thread stays hidden only while the chats still list it as followed: once
        // a sync drops it, its key goes, so following it again shows it
        if (unfollowed.size > 0) {
            const followed = new Set<string>();
            for (const [chatId, threads] of threadsByChat.entries()) {
                for (const t of threads) {
                    followed.add(threadKey(chatId, t.threadRootMessageIndex));
                }
            }
            unfollowed = new Set([...unfollowed].filter((k) => followed.has(k)));
        }
        const failure = await previews.set(threadsByChat);
        if (failure !== undefined) toastStore.showFailureToast(failure);
    }

    // back to the chat list, replacing this entry (Back doesn't depend on history)
    function back() {
        navigate(removeQueryStringParam("threads"), "auto");
    }

    // with no followed threads left, there's no list to show: back to the chats, as the old
    // desktop list does (ROUTES.md)
    $effect(() => {
        if ($chatsInitialisedStore && $numberOfThreadsStore === 0) untrack(back);
    });

    function selected(thread: ThreadPreview): boolean {
        return isRouteThread(
            { open: $threadOpenStore, chatId: $selectedChatIdStore, messageIndex: $messageIndexStore },
            thread.chatId,
            thread.rootMessage.event.messageIndex,
        );
    }

    // opening a thread shows it in the right column (even if it was closed) at its root's own
    // path, keeping the list (4c invariant 5)
    function open(thread: ThreadPreview) {
        openThreadInColumn(
            context.rightColumn,
            scope.kind,
            thread.chatId,
            thread.rootMessage.event.messageIndex,
        );
    }

    // threads unfollowed here leave the list at once, before the chat's next sync drops them
    let unfollowed = $state<ReadonlySet<string>>(new Set<string>());
    const threadKey = (chatId: ChatIdentifier, rootIndex: number) =>
        `${chatIdentifierToString(chatId)}/${rootIndex}`;
    const previewKey = (thread: ThreadPreview) =>
        threadKey(thread.chatId, thread.rootMessage.event.messageIndex);

    const threads = $derived(
        previews.previews.kind === "loaded"
            ? previews.previews.threads.filter((t) => !unfollowed.has(previewKey(t)))
            : [],
    );

    function markRead(list: ThreadPreview[]) {
        markListedThreadsRead(
            list,
            (chatId) => $chatSummariesStore.get(chatId),
            (chatId, rootIndex, readUpTo) => client.markThreadRead(chatId, rootIndex, readUpTo),
        );
    }

    async function unfollow(thread: ThreadPreview) {
        const key = previewKey(thread);
        unfollowed = new Set([...unfollowed, key]);
        if (!(await client.followThread(thread.chatId, thread.rootMessage.event, false))) {
            unfollowed = new Set([...unfollowed].filter((k) => k !== key));
            toastStore.showFailureToast(i18nKey("unfollowThreadFailed"));
        }
    }

    const headerMenu = $derived<MenuItem[]>([
        { label: $_("markAllRead"), icon: "check-double", onSelect: () => markRead(threads) },
    ]);

    const groups = $derived.by(() => {
        if (previews.previews.kind !== "loaded") return [];
        // read so the unread counts follow messages being read
        void $messagesRead;
        const users = $allUsersStore;
        const chats = $chatSummariesStore;
        // the chats' own pictures, as the chat list's rows show them
        const avatars = groupAvatarLookups(
            client,
            scope.kind === "community" ? $selectedCommunitySummaryStore : undefined,
        );
        return threadListGroups(threads, {
            gradient: (swatch) => AVATAR_GRADIENTS[swatch],
            userName: (userId) => client.displayName(findUser(userId, users)),
            contentText: (content) => client.getContentAsText($_, content),
            // the threads can be any community's channels': every community's groups, looked
            // up only for a root that mentions one
            mentionsAsTyped: typedMentions({
                users,
                userGroups: { get: (id) => $userGroupSummariesStore.get(id) },
            }),
            date: (timestamp) =>
                client.formatMessageDate(timestamp, $_("today"), $_("yesterday"), true, true),
            chat: (chatId) => chats.get(chatId),
            replies: (count) => $_("ui.chatBubble.replies", { values: { count } }),
            unread: (thread) =>
                threadUnreadCount(
                    chats.get(thread.chatId),
                    thread.rootMessage.event.messageIndex,
                    (latest) =>
                        client.unreadThreadMessageCount(
                            thread.chatId,
                            thread.rootMessage.event.messageIndex,
                            latest,
                        ),
                ),
            selected,
            open,
            chatAvatar: (chat) => chatAvatarUrl(chat, users, avatars),
            menu: (thread, unread) => [
                ...(unread > 0
                    ? [
                          {
                              label: $_("native.chats.markRead"),
                              icon: "check-double",
                              onSelect: () => markRead([thread]),
                          },
                      ]
                    : []),
                {
                    label: $_("unfollowThread"),
                    icon: "bell-off",
                    onSelect: () => unfollow(thread),
                },
            ],
        });
    });

    // where the threads come from: the chats, the favourites, or the community's channels
    const scopeLabel = $derived(
        scope.kind === "favourite"
            ? $_("communities.favourites")
            : scope.kind === "community"
              ? ($selectedCommunitySummaryStore?.name ?? "")
              : "ui.threadList.scopeChats",
    );
</script>

<!-- the first load shows the list's skeleton under its header (#10705) -->
<ThreadList
    {groups}
    {scopeLabel}
    loading={previews.previews.kind === "loading"}
    headerHeight={scope.kind === "community" ? "62px" : "54px"}
    menuItems={headerMenu}
    onBack={back}
/>
