<!-- A community's page for its members (native plan 12, Design Notes §3.8): the Communities tab's root at
     /community/x. The header (its 42px avatar, name and "Public · 1,284 members", which open the community's
     details, and the kebab: Invite people, Mute all channels (Unmute all once they all are), Mute @everyone in all
     channels, Mark all as read, Manage, Leave; a platform moderator's Freeze or Unfreeze community); the Threads row,
     which pushes the threads followed in its channels (?threads); its channels as ChatRows, the user's (a tap opens
     one, a long-press its menu) and then those they're not in ("Not joined · tap to read": a tap opens it to read
     with the join bar); and the switcher at the bottom (CommunitySwitcher: the strip of the user's communities, which
     grows into the sheet). All avatars sit 18px from the edge.
     An owner also gets the private channels they're not in and can't read (#11215): a tap or a long-press on one
     opens a menu with Delete channel alone, confirmed by typing its name (DeleteByNameSheet), with Undo, as deleting
     one from its details. TODO(design): no place for these in the design. -->
<script lang="ts">
    import {
        allChatsStore,
        allUsersStore,
        bridgedUsersStore,
        byContext as typersByContext,
        canDeleteGroup,
        canRemoveFromList,
        chatIdentifierToString,
        chatListOrder,
        chatsInScope,
        currentUserIdStore,
        deletedChannelsStore,
        favouritesStore,
        failedMessagesStore,
        followedThreadsByChat,
        messagesRead,
        pinnedChatsStore,
        queuedMessagesStore,
        routeForChatIdentifier,
        sortedCommunitiesStore,
        translationsStore,
        unconfirmedStore,
        unreadCommunityChannelCountsStore,
        unrestrictedCommunities,
        userGroupSummariesStore,
        usersLoadingStore,
        platformModeratorStore,
        type ChannelMatch,
        type ChatListScope,
        type ChatSummary,
        type CommunityIdentifier,
        type CommunitySummary,
        type OpenChat,
    } from "@client";
    import { interpolateNewUi } from "@i18n/i18n";
    import Avatar from "@openchat/ui/src/lib/components/Avatar.svelte";
    import Badge from "@openchat/ui/src/lib/components/Badge.svelte";
    import ChatRow from "@openchat/ui/src/lib/components/ChatRow.svelte";
    import { keepSame } from "@openchat/ui/src/lib/keepSame";
    import { PAGE, pageEnd } from "@openchat/ui/src/lib/pageEnd";
    import AnchoredMenu from "@openchat/ui/src/native/AnchoredMenu.svelte";
    import LongPressMenu from "@openchat/ui/src/native/LongPressMenu.svelte";
    import { longPress } from "@openchat/ui/src/native/longPress";
    import Markdown from "@src/core/Markdown.svelte";
    import { chatRowActionLabel, chatRowMenu, type ChatRowAction } from "@src/logic/chats/chatMenu";
    import { chatRow, rowContext, typingIn, type ChatListRow } from "@src/logic/chats/chatRow";
    import {
        latestUnsentByChat,
        orderWithUnsent,
        unsentFor,
    } from "@src/logic/chats/unsentMessages";
    import { communityMenuPermissions } from "@src/logic/groupOrCommunity/detailsPermissions";
    import { previewingCommunity } from "@src/logic/join/previewBar";
    import { freezeItem, freezeLabel } from "@src/logic/moderation/freeze";
    import FreezeSheet, { type FreezeRequest } from "../moderation/FreezeSheet.svelte";
    import { runInPendingToast } from "../moderation/moderationToast";
    import { swatchFor } from "@src/logic/swatch";
    import { navigate } from "@src/utils/navigation";
    import { getContext, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { useOverlay } from "../../shell/overlays.svelte";
    import type { ScreenContext } from "../app/screens";
    import {
        nativeChatRow,
        rowMenuItems as chatMenuItems,
        type NativeChatRow,
    } from "../chats/chats.adapter";
    import { removeWithUndo } from "../chats/removeWithUndo";
    import { runRowAction } from "../chats/rowActions";
    import DeleteByNameSheet from "../details/DeleteByNameSheet.svelte";
    import {
        communityAction,
        headerMenuItems,
        notJoinedRow,
        rowMenuItems,
        switcherCommunities,
        type CommunityAction,
        type CommunityMenuState,
        type NotJoinedRow,
        type SwitcherCommunity,
    } from "./community.adapter";
    import {
        allChannelsMuted,
        everyoneMutedInAll,
        muteAll,
        type MuteAllAction,
    } from "@src/logic/communities/muteAll";
    import { otherChannels } from "@src/logic/communities/otherChannels";
    import CommunitySwitcher from "./CommunitySwitcher.svelte";
    import { removeCommunityWithUndo } from "./leaveCommunity";

    type Props = { community: CommunitySummary; context: ScreenContext };

    let { community, context }: Props = $props();

    const client = getContext<OpenChat>("client");
    // the shell's, the same for the screen's life
    const overlays = untrack(() => context.overlays);
    const removals = untrack(() => context.removals);

    const scope = $derived<ChatListScope>({ kind: "community", id: community.id });

    // ---- the channels the user is in: pinned first, then the latest (chatListOrder), as the
    // Chats tab lists its chats, whatever the route's scope is while another tab shows

    const unsent = $derived(
        latestUnsentByChat($unconfirmedStore, $failedMessagesStore, $queuedMessagesStore),
    );
    const pinned = $derived($pinnedChatsStore.get("community") ?? []);
    const channels = $derived(
        orderWithUnsent(
            chatListOrder(pinned, chatsInScope(scope, $allChatsStore, $favouritesStore)),
            new Set(pinned.map(chatIdentifierToString)),
            unsent,
        ).filter((chat) => !removals.has(chatIdentifierToString(chat.id))),
    );

    const rowCtx = $derived.by(() => {
        // read so unread counts follow messages being read
        void $messagesRead;
        return rowContext(client, {
            formatter: $_,
            me: $currentUserIdStore,
            users: $allUsersStore,
            userGroups: { get: (id) => $userGroupSummariesStore.get(id) },
            translations: $translationsStore,
            bridgedUsers: { get: (key) => $bridgedUsersStore.get(key) },
            pinned,
            community,
            withMentionsAndAvatars: true,
            usersLoading: $usersLoadingStore,
        });
    });

    type Listed = { chat: ChatSummary; key: string };

    const listed = $derived(
        channels.map((chat): Listed => ({ chat, key: chatIdentifierToString(chat.id) })),
    );

    // a page of channels at a time, from the first again in another community (communityId, below)
    let limit = $derived.by(() => {
        void communityId;
        return PAGE;
    });

    // a channel's row, worked out only while it's rendered, as the Chats tab's
    function rowOf(chat: ChatSummary): ChatListRow {
        return chatRow(chat, rowCtx, undefined, unsentFor(chat, unsent));
    }

    // a row that comes out the same isn't rendered again
    const keep = keepSame<NativeChatRow>();
    function rowProps({ chat, key }: Listed) {
        // who's typing goes over the built row (typingIn), as the Chats tab's
        return keep(
            key,
            nativeChatRow(
                rowOf(chat),
                $favouritesStore.has(chat.id),
                typingIn(chat, { formatter: $_, users: $allUsersStore, typers: $typersByContext }),
            ),
        );
    }

    function open(chat: ChatSummary) {
        navigate(routeForChatIdentifier("community", chat.id));
    }

    // ---- the channels the user isn't in, which they can read, or as an owner delete: found once per community (the old
    // lists' first page), and listed while they're still not in them

    // keyed on the id's string: the summary is a new object whenever it's rebuilt (a message in
    // one of its channels, a reorder), which isn't another community
    const communityId = $derived(community.id.communityId);
    let found = $state<ChannelMatch[]>([]);
    $effect(() => {
        const id: CommunityIdentifier = { kind: "community", communityId };
        let current = true;
        found = [];
        void (async () => {
            const response = await client.exploreChannels(id, undefined, 0, 100);
            if (current && response.kind === "success") found = response.matches;
        })();
        return () => {
            current = false;
        };
    });
    const notJoined = $derived(
        otherChannels(
            found,
            (id) => {
                const key = chatIdentifierToString(id);
                return $allChatsStore.has(id) || $deletedChannelsStore.has(key) || removals.has(key);
            },
            canDeleteGroup(community),
        ).map((c) => notJoinedRow(c, community.avatar.blobUrl)),
    );
    const foundById = $derived(
        new Map(found.map((c) => [notJoinedRow(c, community.avatar.blobUrl).key, c])),
    );

    function openNotJoined(key: string) {
        const channel = foundById.get(key);
        if (channel !== undefined) navigate(routeForChatIdentifier("community", channel.id));
    }

    // an owner's delete of one they can't read, once its name is typed. The channel is kept as the
    // sheet closes, which it does before it deletes
    let deleting = $state<ChannelMatch>();
    let deleteOpen = $state(false);
    useOverlay(
        overlays,
        () => deleteOpen,
        () => (deleteOpen = false),
    );

    function deleteChannel(channel: ChannelMatch) {
        removeWithUndo(
            client,
            context,
            chatIdentifierToString(channel.id),
            { kind: "delete", chatId: channel.id },
            $_("native.details.deleted", { values: { name: channel.name } }),
        );
    }

    // ---- the Threads row, while the user follows a thread in one of its channels (the user's
    // decision, 2026-11-24: none, no row), with its badge, the community's unread threads

    const followsThreads = $derived(
        followedThreadsByChat(chatsInScope(scope, $allChatsStore, $favouritesStore)).size > 0,
    );
    const threadsUnread = $derived(
        $unreadCommunityChannelCountsStore.get(community.id)?.threads.unmuted ?? 0,
    );

    function openThreads() {
        // its own entry in the history, as the You tab's (YouScreen)
        navigate(`/community/${community.id.communityId}?threads`, "overlay");
    }

    // ---- the header's kebab, and a community's long-press menu in the switcher

    function menuState(c: CommunitySummary): CommunityMenuState {
        const permissions = communityMenuPermissions(client, c);
        const own = chatsInScope({ kind: "community", id: c.id }, $allChatsStore, $favouritesStore);
        return {
            canInvite: permissions.canInvite,
            canManage: permissions.canEdit,
            canLeave: permissions.canLeave,
            muted: allChannelsMuted(own.values()),
            everyoneMuted: everyoneMutedInAll(own.values()),
            moderation: $platformModeratorStore ? { frozen: c.frozen } : undefined,
        };
    }

    // what each mute says once it's gone through, and when it hasn't
    const MUTE_TOASTS: Record<MuteAllAction, [string, string]> = {
        mute_all: ["native.community.toast.mutedAll", "native.community.toast.muteFailed"],
        unmute_all: ["native.communityDetails.unmutedAll", "native.communityDetails.unmuteFailed"],
        mute_everyone: [
            "native.community.toast.mutedEveryone",
            "native.community.toast.muteEveryoneFailed",
        ],
        unmute_everyone: [
            "native.community.toast.unmutedEveryone",
            "native.community.toast.unmuteEveryoneFailed",
        ],
    };

    function actionLabel(action: CommunityAction): string {
        switch (action) {
            case "move_to_top":
                return $_("native.community.menu.moveToTop");
            case "invite":
                return $_("native.community.menu.invite");
            case "mute_all":
                return $_("native.communityDetails.muteAll");
            case "unmute_all":
                return $_("native.community.menu.unmuteAll");
            case "mute_everyone":
                return $_("native.community.menu.muteEveryone");
            case "unmute_everyone":
                return $_("native.community.menu.unmuteEveryone");
            case "mark_all_read":
                return $_("markAllRead");
            case "manage":
                return $_("native.community.menu.manage");
            case "leave":
                return $_("communities.leave");
            case "freeze_community":
            case "unfreeze_community":
                return interpolateNewUi(
                    $_,
                    freezeLabel("community", action === "unfreeze_community"),
                );
        }
    }

    let menuAnchor = $state<HTMLElement | null>(null);
    useOverlay(
        overlays,
        () => menuAnchor !== null,
        () => (menuAnchor = null),
    );
    const headerItems = $derived(headerMenuItems(menuState(community), actionLabel));

    function onHeaderMenu(id: string) {
        const action = communityAction(id);
        if (action !== undefined) void act(action, community);
    }

    async function act(action: CommunityAction, target: CommunitySummary) {
        switch (action) {
            case "move_to_top": {
                const order = switcher.map((c) => c.id.communityId);
                const at = order.indexOf(target.id.communityId);
                if (at > 0) reorder([switcher[at], ...switcher.filter((_, i) => i !== at)]);
                break;
            }
            case "invite":
                context.push({
                    kind: "community_settings",
                    communityId: target.id,
                    page: "invite",
                });
                break;
            case "mute_all":
            case "unmute_all":
            case "mute_everyone":
            case "unmute_everyone": {
                // said once it has gone through (the client shows the mute meanwhile)
                const done = await muteAll(client, target.id, action);
                context.toast($_(MUTE_TOASTS[action][done ? 0 : 1]));
                break;
            }
            case "mark_all_read": {
                const own = chatsInScope(
                    { kind: "community", id: target.id },
                    $allChatsStore,
                    $favouritesStore,
                );
                for (const chat of own.values()) client.markAllRead(chat);
                context.toast($_("native.chats.toast.allRead"));
                break;
            }
            case "manage":
                context.push({ kind: "community_details", communityId: target.id });
                break;
            case "leave":
                leave(target);
                break;
            // a platform moderator's (#11014): freezing asks first, unfreezing goes ahead
            case "freeze_community":
            case "unfreeze_community": {
                const picked = freezeItem(
                    client,
                    { kind: "community", id: target.id },
                    target.name,
                    action === "freeze_community",
                );
                if (picked.kind === "confirm") {
                    freezing = { target: picked.target, name: target.name };
                } else {
                    void runInPendingToast(context, picked.action, $_);
                }
                break;
            }
        }
    }

    let freezing = $state<FreezeRequest>();
    useOverlay(
        overlays,
        () => freezing !== undefined,
        () => (freezing = undefined),
    );

    // Leaving with Undo (notes §1), as the details' Leave after its confirm (removeCommunityWithUndo)
    function leave(target: CommunitySummary) {
        removeCommunityWithUndo(
            client,
            context,
            target,
            "leave",
            community.id,
            switcher,
            $_("native.community.toast.left", { values: { name: target.name } }),
        );
    }

    // ---- a channel's long-press menu: the Chats tab's (chatRowMenu, runRowAction)

    type PressedRow =
        | { kind: "channel"; listed: Listed; target: HTMLElement }
        | { kind: "delete_only"; row: NotJoinedRow; target: HTMLElement }
        | { kind: "community"; community: SwitcherCommunity; target: HTMLElement };
    let pressed = $state<PressedRow | null>(null);
    let pressOpen = $state(false);
    useOverlay(
        overlays,
        () => pressOpen,
        () => (pressOpen = false),
    );

    function pressChannel(item: Listed, target: HTMLElement) {
        pressed = { kind: "channel", listed: item, target };
        pressOpen = true;
    }

    function pressDeleteOnly(row: NotJoinedRow, target: HTMLElement) {
        pressed = { kind: "delete_only", row, target };
        pressOpen = true;
    }

    function pressCommunity(item: SwitcherCommunity, target: HTMLElement) {
        pressed = { kind: "community", community: item, target };
        pressOpen = true;
    }

    const pressedRow = $derived(
        pressed?.kind === "channel" ? rowOf(pressed.listed.chat) : undefined,
    );

    const channelActions = $derived.by((): ChatRowAction[] => {
        if (pressed?.kind !== "channel" || pressedRow === undefined) return [];
        const chat = pressed.listed.chat;
        const row = pressedRow;
        return chatRowMenu(chat, {
            pinned: row.pinned,
            favourite: $favouritesStore.has(chat.id),
            unread: row.unreadCount,
            canLeave: chat.kind !== "direct_chat" && client.canLeaveGroup(chat.id),
            canRemove: canRemoveFromList(chat, community),
            bot: "not_installed",
        });
    });

    const pressedItems = $derived.by(() => {
        if (pressed === null) return [];
        if (pressed.kind === "channel") {
            const chat = pressed.listed.chat;
            return chatMenuItems(channelActions, (action) =>
                action === "mark_read"
                    ? $_("native.chats.markRead")
                    : interpolateNewUi($_, chatRowActionLabel(action, chat)),
            );
        }
        if (pressed.kind === "delete_only") {
            return [
                {
                    id: "delete",
                    label: $_("native.details.deleteChannel"),
                    icon: "trash",
                    danger: true,
                },
            ];
        }
        const held = pressed.community;
        const target = $sortedCommunitiesStore.find(
            (c) => c.id.communityId === held.id.communityId,
        );
        return target === undefined
            ? []
            : rowMenuItems(menuState(target), switcher[0]?.key === held.key, actionLabel);
    });

    const pressedName = $derived.by(() => {
        switch (pressed?.kind) {
            case "channel":
                return pressedRow?.title;
            case "delete_only":
                return pressed.row.title;
            case "community":
                return pressed.community.name;
        }
    });
    const pressedLabel = $derived(
        pressed === null ? "" : $_("native.chats.rowOptions", { values: { name: pressedName } }),
    );

    function onPressMenu(id: string) {
        const now = pressed;
        if (now === null) return;
        if (now.kind === "channel") {
            const action = channelActions.find((a) => a === id);
            const { chat, key } = now.listed;
            if (action !== undefined && pressedRow !== undefined) {
                void runRowAction(action, { chat, title: pressedRow.title, key }, client, context, $_);
            }
            return;
        }
        if (now.kind === "delete_only") {
            deleting = foundById.get(now.row.key);
            deleteOpen = deleting !== undefined;
            return;
        }
        const action = communityAction(id);
        const target = $sortedCommunitiesStore.find(
            (c) => c.id.communityId === now.community.id.communityId,
        );
        if (action !== undefined && target !== undefined) void act(action, target);
    }

    // ---- the switcher: the user's communities, less those previewed or waiting to be left, and
    // in a store build those restricted

    const switcher = $derived(
        switcherCommunities(
            unrestrictedCommunities($sortedCommunitiesStore),
            community.id,
            $unreadCommunityChannelCountsStore,
            previewingCommunity,
            (key) => removals.has(key),
            (c) =>
                $_("native.conversation.members", {
                    values: {
                        visibility: $_(c.public ? "access.public" : "access.private"),
                        count: c.memberCount,
                    },
                }),
        ),
    );

    function pick(target: SwitcherCommunity) {
        if (target.id.communityId !== community.id.communityId) {
            navigate(`/community/${target.id.communityId}`);
        }
    }

    // the new order, kept by the client (its index per community, as the old lists' drag)
    function reorder(order: SwitcherCommunity[]) {
        const byId = new Map($sortedCommunitiesStore.map((c) => [c.id.communityId, c]));
        client.updateCommunityIndexes(
            order.flatMap((c) => {
                const summary = byId.get(c.id.communityId);
                return summary === undefined ? [] : [summary];
            }),
        );
    }

    // ---- the header

    const sub = $derived(
        $_("native.conversation.members", {
            values: {
                visibility: $_(community.public ? "access.public" : "access.private"),
                count: community.memberCount,
            },
        }),
    );
    const avatarColor = $derived(swatchFor(community.id.communityId));

    function openDetails() {
        context.push({ kind: "community_details", communityId: community.id });
    }
</script>

<!-- the latest message's markdown, on one line, as the Chats tab's rows render it -->
{#snippet previewText(text: string)}
    <Markdown {text} oneLine suppressLinks />
{/snippet}

<div class="community">
    <header class="header">
        <button
            type="button"
            class="heading"
            aria-label={$_("native.community.details")}
            onclick={openDetails}
        >
            <Avatar
                size={42}
                shape="squircle"
                color={avatarColor}
                url={community.avatar.blobUrl}
            />
            <span class="texts">
                <span class="name-line">
                    <span class="name">{community.name}</span>
                    {#if community.verified}<Badge variant="verified" label="ui.exploreCommunities.verified" />{/if}
                </span>
                <span class="sub">{sub}</span>
            </span>
        </button>
        <button
            type="button"
            class="kebab"
            aria-label={$_("native.community.options")}
            aria-haspopup="menu"
            onclick={(e) => (menuAnchor = e.currentTarget)}
        >
            <span class="more-icon"></span>
        </button>
    </header>

    {#if followsThreads}
        <button type="button" class="threads" onclick={openThreads}>
            <span class="threads-mark"><span class="threads-icon"></span></span>
            <span class="threads-label">{$_("native.community.threads")}</span>
            <span class="chevron"></span>
            {#if threadsUnread > 0}
                <span class="badge">{threadsUnread}</span>
            {/if}
        </button>
    {/if}

    <div class="list">
        {#each listed.slice(0, limit) as item (item.key)}
            {@const row = rowProps(item)}
            <div class="row" use:longPress={(el) => pressChannel(item, el)}>
                <ChatRow {...row} {previewText} onClick={() => open(item.chat)} />
            </div>
        {/each}
        {#if listed.length > limit}
            <div {@attach pageEnd(limit, (next) => (limit = next))}></div>
        {/if}
        <!-- after the last of the channels the user is in -->
        {#each listed.length > limit ? [] : notJoined as channel (channel.key)}
            {#if channel.readable}
                <div class="row">
                    {@render otherRow(channel, () => openNotJoined(channel.key))}
                </div>
            {:else}
                <!-- the row inside is the button: a tap on it comes up to here, which has the
                     element the menu lifts -->
                <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
                <div
                    class="row"
                    use:longPress={(el) => pressDeleteOnly(channel, el)}
                    onclick={(e) => pressDeleteOnly(channel, e.currentTarget)}
                >
                    {@render otherRow(channel)}
                </div>
            {/if}
        {/each}
    </div>

    <CommunitySwitcher
        communities={switcher}
        {overlays}
        onPick={pick}
        onPress={pressCommunity}
        onReorder={reorder}
        onExplore={() => navigate("/communities")}
        onCreate={() => context.push({ kind: "new_community" })}
    />
</div>

<!-- a channel the user isn't in; one that doesn't open says who it's for, not "tap to read" -->
{#snippet otherRow(channel: NotJoinedRow, onClick?: () => void)}
    <ChatRow
        title={channel.title}
        preview={channel.readable
            ? $_("native.community.notJoined")
            : $_("native.conversation.members", {
                  values: { visibility: $_("access.private"), count: channel.members },
              })}
        time=""
        kind="channel"
        color={channel.color}
        avatarUrl={channel.avatarUrl}
        locked={channel.locked}
        {onClick}
    />
{/snippet}

<DeleteByNameSheet
    open={deleteOpen}
    name={deleting?.name ?? ""}
    message={$_("native.details.deleteMessage")}
    onClose={() => (deleteOpen = false)}
    onDelete={() => deleting !== undefined && deleteChannel(deleting)}
/>

<FreezeSheet request={freezing} {context} onClose={() => (freezing = undefined)} />

<AnchoredMenu
    anchor={menuAnchor}
    items={headerItems}
    label={$_("native.community.options")}
    onSelect={onHeaderMenu}
    onClose={() => (menuAnchor = null)}
/>

<LongPressMenu
    open={pressOpen}
    target={pressed?.target ?? null}
    items={pressedItems}
    label={pressedLabel}
    onSelect={onPressMenu}
    onClose={() => (pressOpen = false)}
    row={pressedCopy}
/>

<!-- what lifts over the blur, as the Chats tab's rows: the pressed channel's row, or the pressed
     community as its sheet row has it (its avatar, name and "Public · N members"), over its strip
     avatar (as a card) or its row -->
{#snippet pressedCopy()}
    {#if pressed?.kind === "channel"}
        <ChatRow {...rowProps(pressed.listed)} {previewText} />
    {:else if pressed?.kind === "delete_only"}
        {@render otherRow(pressed.row)}
    {:else if pressed?.kind === "community"}
        <div class="community-copy">
            <Avatar
                size={42}
                shape="squircle"
                color={pressed.community.color}
                url={pressed.community.avatarUrl}
            />
            <span class="texts">
                <span class="name">{pressed.community.name}</span>
                <span class="sub">{pressed.community.sub}</span>
            </span>
        </div>
    {/if}
{/snippet}

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .community {
        position: relative;
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    // a community lifted by its long-press: its sheet row's look
    .community-copy {
        display: flex;
        align-items: center;
        gap: var(--space-12);
        min-height: 58px;
        padding: var(--space-8);
        box-sizing: border-box;
        color: var(--ink);

        .name {
            font: var(--weight-bold) text-size(15px) / 1.2 var(--font-sans);
            @include truncate;
        }
    }

    // the avatar 18px from the edge, as the channels' (notes §3.8)
    .header {
        flex: none;
        display: flex;
        align-items: center;
        gap: var(--space-12);
        padding: calc(var(--safe-top) + var(--space-8)) var(--space-4) var(--space-10) 18px;
    }

    .heading {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: var(--space-12);
        padding: 0;
        border: 0;
        background: none;
        color: var(--ink);
        text-align: start;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;

        &:focus-visible {
            @include focus-ring;
        }
    }

    .texts {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
    }

    // the verified check after the name, which is cut short before it
    .name-line {
        display: flex;
        align-items: center;
        gap: var(--space-6);
        min-width: 0;

        .name {
            min-width: 0;
        }
    }

    .name {
        font: var(--weight-bold) text-size(17px) / 1.2 var(--font-sans);
        @include truncate;
    }

    .sub {
        font: var(--weight-medium) text-size(12.5px) / 1 var(--font-sans);
        color: var(--ink-4);
        @include truncate;
        @include glyph-room;
    }

    .kebab {
        flex: none;
        width: var(--touch-target);
        height: var(--touch-target);
        @include flex-center;
        padding: 0;
        border: 0;
        border-radius: var(--radius-circle);
        background: none;
        color: var(--ink);
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;

        &:focus-visible {
            @include focus-ring;
        }
    }

    // horizontal dots on iOS, vertical on Android (notes §2), as the kit's header
    .more-icon {
        @include icon(more, 20px);

        :global([data-os="android"]) & {
            mask: var(--icon-kebab) center/contain no-repeat;
        }
    }

    // no background, its icon in the avatars' column (notes §3.8)
    .threads {
        flex: none;
        display: flex;
        align-items: center;
        gap: var(--space-12);
        height: 48px;
        margin: 0 var(--space-16) var(--space-8);
        padding: 0 2px;
        border: 0;
        background: none;
        color: var(--ink);
        text-align: start;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;

        &:focus-visible {
            @include focus-ring;
        }
    }

    .threads-mark {
        flex: none;
        width: 42px;
        display: flex;
        justify-content: center;
    }

    .threads-icon {
        @include icon(threads, 18px, var(--ink-3));
    }

    .threads-label {
        flex: 1;
        font: var(--weight-semibold) text-size(14.5px) / 1 var(--font-sans);
    }

    .chevron {
        @include icon(chevron-right, 14px, var(--ink-4));
    }

    .badge {
        min-width: 18px;
        height: 18px;
        padding: 0 5px;
        box-sizing: border-box;
        border-radius: 9px;
        background: var(--accent);
        color: var(--on-accent);
        font: var(--weight-bold) text-size(10.5px) / 18px var(--font-sans);
        text-align: center;
    }

    // the strip's room at the end, so the last channel scrolls clear of it
    .list {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        // sideways is the swipe between tabs, which the root's touch-action doesn't reach in here (Shell)
        touch-action: pan-y pinch-zoom;
        scrollbar-width: none;
        display: flex;
        flex-direction: column;
        padding: 0 var(--space-6) 96px;
    }
</style>
