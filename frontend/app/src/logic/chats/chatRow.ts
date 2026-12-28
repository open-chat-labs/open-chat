import {
    chatIdentifierToString,
    chatMatchesSearch,
    getDisplayDate,
    getTypingString,
    latestMessageExpired,
    ownGroupAvatarUrl,
    ownUserAvatarUrl,
    unreadMentionCount,
    type ChatIdentifier,
    type ChatListScope,
    type ChatSummary,
    type CommunityIdentifier,
    type CommunitySummary,
    type GroupAvatarLookups,
    type MessageFormatter,
    type OpenChat,
    type TypersByKey,
    type UserLookup,
} from "@client";
import { buildDisplayName } from "@src/utils/user";
import {
    latestMessagePreviewParts,
    type PreviewParts,
    type PreviewText,
} from "./latestMessagePreview";
import { typedMentions, type MentionLookups } from "../conversation/typedMentions";
import { swatchFor, type Swatch } from "../swatch";
import { withUnsent, type UnsentMessage } from "./unsentMessages";
import { externalContentOrigin, isEmbeddedChannel } from "@src/utils/externalContent";

export { swatchFor, type Swatch };

// ChatSummary to a chat list's rows: ChatListPanel's on the web (src/web/DATA.md, ChatListPanel
// rows), ChatRow's in the native Chats tab. The client's lookups (names, avatars, message text,
// dates, unread counts) come in through RowContext, so this stays pure. Who's typing and who's
// online change far more often than the chats do, so they go over a built row (`liveRow`) rather
// than into RowContext, which would build every row again.

/** A chat list row: ChatRow's props, with the chat's id and its section (ChatListPanel's). */
export type ChatListRow = {
    /** The chat's id (chatIdentifierToString). */
    id: string;
    title: string;
    /** The channel's community's name, before the title, in Favourites only (`favouriteCommunity`). */
    community: string | undefined;
    /** The latest message, as markdown: its author's and mentions' names escaped. */
    preview: string;
    /**
     * The latest message's author (in a group or channel) is still being fetched: `preview` leaves
     * their name out and ChatRow shows a shimmer in its place, not "Unknown user".
     */
    previewAuthorLoading: boolean;
    /**
     * Before the preview: `forward`, the latest message was forwarded; `clock`, it's the user's,
     * still on its way or waiting for the connection; `failed`, it's the user's and wasn't
     * delivered (`unsent`).
     */
    previewIcon: "forward" | "clock" | "failed" | undefined;
    time: string;
    kind: "user" | "group" | "channel";
    color: Swatch;
    /**
     * The avatar: the user's for a DM, else the group's or channel's (`chatAvatarUrl`). None when
     * the chat has no picture of its own: ChatRow then shows its swatch.
     */
    avatarUrl: string | undefined;
    locked: boolean;
    unreadCount: number;
    /** Unread mentions of the user (a group or channel only). */
    mentions: number;
    muted: boolean;
    pinned: boolean;
    section: "Pinned" | "Chats";
    liveCall: "" | "voice" | "video";
    selected: boolean;
    /**
     * A DM whose other user's account is suspended (by a platform moderator): ChatRow dims the
     * avatar, marks it and tags the name. Never a group or channel (they're frozen, not suspended).
     */
    suspended: boolean;
    /**
     * A DM whose other user is still being fetched (the chats can show before their users,
     * usersLoadingStore): ChatRow shows a shimmer for the name and the avatar, not "Unknown user".
     */
    titleLoading: boolean;
};

/**
 * What a list needs of every chat in it, to filter it, put it in its section and open its menu. The
 * rest of a row costs far more to work out (its preview's markdown, its date, its picture), so it's
 * built (`chatRow`) only where it's rendered: a list can hold hundreds of chats.
 */
export type ChatListEntry = Pick<
    ChatListRow,
    "id" | "title" | "kind" | "pinned" | "section" | "unreadCount"
>;

export type RowContext = {
    userName: (userId: string) => string;
    /** Whether a user is still being fetched, not yet in the user store (`usersLoading`). */
    userLoading: (userId: string) => boolean;
    /** Whether a user's account is suspended (their UserSummary's `suspended`). */
    userSuspended: (userId: string) => boolean;
    /**
     * The latest message as the row shows it, as markdown, its author left out while they load
     * (logic/chats/latestMessagePreview).
     */
    preview: (chat: ChatSummary) => PreviewParts;
    /** A chat's display date as the list shows it (a time today, else a short date). */
    date: (timestamp: bigint) => string;
    unread: (chat: ChatSummary) => number;
    /**
     * A chat's unread mentions of the user (unreadMentionCount). Only for a list that shows them
     * (`withMentionsAndAvatars`): without it every row has none.
     */
    mentions?: (chat: ChatSummary) => number;
    /** A chat the user can't read into (a preview, while suspended): no unread counts. */
    readOnly: (chat: ChatSummary) => boolean;
    /**
     * A chat's own picture, if it has one (`chatAvatarUrl`). Only for a list that shows them
     * (`withMentionsAndAvatars`): without it every row has its swatch.
     */
    avatar?: (chat: ChatSummary) => string | undefined;
    /**
     * The community a row names before its channel. Only for a list of Favourites
     * (`favouriteCommunity`): without it no row names one.
     */
    community?: (chat: ChatSummary) => string | undefined;
    /** The pinned chats in the list's scope (chatIdentifierToString). */
    pinned: ReadonlySet<string>;
    /** The selected chat (chatIdentifierToString), if any. */
    selected?: string;
};

/** What a list's RowContext is built from: the stores' values the rows read. */
export type RowContextInputs = Pick<
    PreviewText,
    "formatter" | "me" | "translations" | "bridgedUsers"
> & {
    /** The list's scope, and the user's communities, whose names Favourites' rows show. */
    scope?: ChatListScope;
    communities?: Communities;
    users: UserLookup;
    /**
     * The user groups a latest message can mention: every community's (userGroupSummariesStore),
     * as a list can hold any community's channels. Looked up only for a message that mentions one.
     */
    userGroups: MentionLookups["userGroups"];
    /** The list's scope's pinned chats (pinnedChatsStore). */
    pinned: readonly ChatIdentifier[];
    selected?: ChatIdentifier;
    /** The scope's community, for a channel's avatar where the client doesn't know its community. */
    community?: CommunitySummary;
    /**
     * The rows' unread mentions and pictures, which cost a read check per mention and the user,
     * SNS and community look-ups for every row: only a list that shows them asks (the web's and
     * the native Chats tab's).
     */
    withMentionsAndAvatars?: boolean;
    /**
     * The users being fetched for the chat list (usersLoadingStore): a DM with one of them, not yet
     * in `users`, shows as loading. None by default.
     */
    usersLoading?: ReadonlySet<string>;
};

/**
 * The RowContext every chat list builds from the client and the stores: names as the client shows
 * them, the latest message as `latestMessagePreview` has it, as markdown, with its mentions as the
 * @names typed and its names escaped (`typedMentions`; the rows render it through Markdown, as the
 * old trees' do), the list's dates, unread
 * counts, and, for a list that asks (`withMentionsAndAvatars`), the chats' own pictures
 * (`chatAvatarUrl`) and unread mentions. The counts read `messagesRead`'s state, so a list builds
 * its context again as that store changes.
 */
export function rowContext(
    client: Pick<
        OpenChat,
        | "displayName"
        | "getContentAsText"
        | "formatMessageDate"
        | "unreadMessageCount"
        | "isMessageRead"
        | "isChatReadOnly"
        | "tryGetNervousSystem"
        | "getCommunityForChannel"
    >,
    {
        formatter,
        me,
        users,
        userGroups,
        translations,
        bridgedUsers,
        pinned,
        selected,
        community,
        scope,
        communities,
        withMentionsAndAvatars = false,
        usersLoading,
    }: RowContextInputs,
): RowContext {
    const groupAvatars = groupAvatarLookups(client, community);
    // the preview shows its mentions as the @names typed: the list is built again as the users
    // load (it follows allUsersStore), so a mention of someone loaded later gets their name then
    // the rows render it through Markdown (ChatRow's previewText), so the names in it are escaped
    const typed = typedMentions({ users, userGroups }, { markdown: true });
    const extras: Pick<RowContext, "mentions" | "avatar"> = withMentionsAndAvatars
        ? {
              mentions: (chat) =>
                  unreadMentionCount(chat, (index, id) =>
                      client.isMessageRead({ chatId: chat.id }, index, id),
                  ),
              avatar: (chat) => chatAvatarUrl(chat, users, groupAvatars),
          }
        : {};
    return {
        userName: (userId) => client.displayName(users.get(userId)),
        userLoading: (userId) => userLoading(userId, users, usersLoading),
        // the list is built again as allUsersStore changes, so a suspension shows as it loads
        userSuspended: (userId) => users.get(userId)?.suspended ?? false,
        preview: (chat) =>
            latestMessagePreviewParts(chat, {
                formatter,
                me,
                displayName: (userId, kind) => buildDisplayName(users, userId, kind, false),
                translations,
                contentText: (content) => typed(client.getContentAsText(formatter, content)),
                bridgedUsers,
                users,
                markdown: true,
                userLoading: (userId) => userLoading(userId, users, usersLoading),
            }),
        date: (timestamp) =>
            client.formatMessageDate(
                timestamp,
                formatter("today"),
                formatter("yesterday"),
                true,
                true,
            ),
        unread: (chat) =>
            client.unreadMessageCount(chat.id, chat.latestMessage?.event.messageIndex),
        readOnly: (chat) => client.isChatReadOnly(chat.id),
        ...extras,
        community:
            scope !== undefined && communities !== undefined
                ? (chat) => favouriteCommunity(chat, scope, communities)
                : undefined,
        pinned: new Set(pinned.map(chatIdentifierToString)),
        selected: selected && chatIdentifierToString(selected),
    };
}

/**
 * Where a chat list looks up a group's or channel's own picture (ownGroupAvatarUrl): an SNS's logo,
 * and a channel's community's avatar, if the community has one. The community is the client's for
 * the channel, else the list's (`community`). Unlike the client's groupAvatarUrl, a community with
 * no avatar gives none, not its identicon.
 */
export function groupAvatarLookups(
    client: Pick<OpenChat, "tryGetNervousSystem" | "getCommunityForChannel">,
    community?: CommunitySummary,
): GroupAvatarLookups {
    return {
        snsLogo: (governanceCanisterId) =>
            client.tryGetNervousSystem(governanceCanisterId)?.token.logo,
        communityAvatar: (channelId) =>
            (client.getCommunityForChannel(channelId) ?? community)?.avatar.blobUrl,
    };
}

/**
 * A chat's own picture: a DM's user's avatar (ownUserAvatarUrl), else the group's or channel's
 * (ownGroupAvatarUrl: its avatar, a proposals chat's SNS logo, a channel's community's). None when
 * it has none, where the old trees show the client's default pictures and the new web UI's ChatRow
 * shows its swatch (the user's decision).
 */
export function chatAvatarUrl(
    chat: ChatSummary,
    users: UserLookup,
    groups: GroupAvatarLookups,
): string | undefined {
    return chat.kind === "direct_chat"
        ? ownUserAvatarUrl(users.get(chat.them.userId))
        : ownGroupAvatarUrl(chat, groups);
}

/**
 * A conversation header's picture: the chat's row's in a chat list, its own picture
 * (`chatAvatarUrl`) over its swatch. `community`: the selected one, for a channel whose community
 * the client doesn't know (a preview).
 */
export function chatHeaderAvatar(
    client: Pick<OpenChat, "tryGetNervousSystem" | "getCommunityForChannel">,
    chat: ChatSummary,
    users: UserLookup,
    community?: CommunitySummary,
): { url: string | undefined; color: Swatch } {
    return {
        url: chatAvatarUrl(chat, users, groupAvatarLookups(client, community)),
        color: swatchFor(chatIdentifierToString(chat.id)),
    };
}

/**
 * Whether a user is still loading: being fetched (`usersLoading`) and not in the user store yet. A
 * user who has arrived, or whose fetch has finished without them, isn't.
 */
export function userLoading(
    userId: string,
    users: UserLookup,
    usersLoading: ReadonlySet<string> | undefined,
): boolean {
    return (usersLoading?.has(userId) ?? false) && users.get(userId) === undefined;
}

/** A call going on in the chat: voice for an audio call, video for the others. */
function liveCall(chat: ChatSummary): ChatListRow["liveCall"] {
    const call = chat.videoCallInProgress;
    return call === undefined ? "" : call.callType === "audio" ? "voice" : "video";
}

export function chatTitle(chat: ChatSummary, ctx: Pick<RowContext, "userName">): string {
    return chat.kind === "direct_chat" ? ctx.userName(chat.them.userId) : chat.name;
}

/** Where a community is looked up (communitiesStore). */
export type Communities = {
    get(id: CommunityIdentifier): Pick<CommunitySummary, "name"> | undefined;
};

/**
 * The name of the community a channel belongs to, where the channel is shown among the favourites:
 * they mix communities' channels, so two called "general" look the same without it (as the old
 * trees' rows and header). Nothing for any other chat, or in any other scope.
 */
export function favouriteCommunity(
    chat: ChatSummary,
    scope: ChatListScope,
    communities: Communities,
): string | undefined {
    if (scope.kind !== "favourite" || chat.kind !== "channel") return undefined;
    return communities.get({ kind: "community", communityId: chat.id.communityId })?.name;
}

/** The line under a conversation's name, the community (`favouriteCommunity`), if any, first. */
export function underCommunity(community: string | undefined, line: string): string {
    return community === undefined ? line : `${community} · ${line}`;
}

/**
 * A chat's unread count; none once its latest message has disappeared (as the old row), and none
 * for a chat the user can't read into (a preview, while suspended: the old desktop row's).
 */
export function unreadCount(
    chat: ChatSummary,
    ctx: Pick<RowContext, "unread" | "readOnly">,
    now = Date.now(),
): number {
    return latestMessageExpired(chat, now) || ctx.readOnly(chat) ? 0 : ctx.unread(chat);
}

/**
 * A chat's unread mentions, none when it has no unread count (`unreadCount`) or the list doesn't
 * show them (no `mentions` in its context).
 */
export function unreadMentions(
    chat: ChatSummary,
    ctx: Pick<RowContext, "mentions" | "readOnly">,
    now = Date.now(),
): number {
    if (ctx.mentions === undefined) return 0;
    return latestMessageExpired(chat, now) || ctx.readOnly(chat) ? 0 : ctx.mentions(chat);
}

/**
 * An embedded channel has no messages, so its row shows where its page comes from (the URL's host,
 * which has nothing Markdown would format) in place of a latest message.
 */
function externalPreview(chat: ChatSummary): string | undefined {
    if (chat.kind !== "channel" || !isEmbeddedChannel(chat)) return undefined;
    const origin = externalContentOrigin(chat.externalUrl);
    return origin === undefined ? undefined : new URL(origin).host;
}

/** Whether the preview gets the forward icon: the latest message, still there, was forwarded. */
export function latestForwarded(chat: ChatSummary, now = Date.now()): boolean {
    const latest = chat.latestMessage?.event;
    return (
        latest !== undefined &&
        latest.forwarded &&
        latest.content.kind !== "deleted_content" &&
        !latestMessageExpired(chat, now)
    );
}

/** A chat's entry in a list (`ChatListEntry`). */
export function chatListEntry(
    chat: ChatSummary,
    ctx: Pick<RowContext, "userName" | "unread" | "readOnly" | "pinned">,
    now = Date.now(),
): ChatListEntry {
    const id = chatIdentifierToString(chat.id);
    const pinned = ctx.pinned.has(id);
    return {
        id,
        title: chatTitle(chat, ctx),
        kind:
            chat.kind === "direct_chat" ? "user" : chat.kind === "group_chat" ? "group" : "channel",
        pinned,
        section: pinned ? "Pinned" : "Chats",
        // an embedded channel has no messages
        unreadCount: isEmbeddedChannel(chat) ? 0 : unreadCount(chat, ctx, now),
    };
}

/**
 * A chat's row. `unsent`: the user's latest message there that the backend doesn't have yet, newer
 * than the chat's latest (`unsentFor`): the preview and the time are that message's, with its
 * status before it. The unread counts stay the chat's.
 */
export function chatRow(
    chat: ChatSummary,
    ctx: RowContext,
    now = Date.now(),
    unsent?: UnsentMessage,
): ChatListRow {
    const entry = chatListEntry(chat, ctx, now);
    const shown = withUnsent(chat, unsent);
    // an embedded channel has no messages: no time, unread counts or muting (as the old rows)
    const embedded = isEmbeddedChannel(chat);
    const external = externalPreview(chat);
    const preview =
        external === undefined ? ctx.preview(shown) : { text: external, authorLoading: false };
    return {
        ...entry,
        community: ctx.community?.(chat),
        preview: preview.text,
        previewAuthorLoading: preview.authorLoading,
        previewIcon:
            unsent !== undefined
                ? unsent.status === "failed"
                    ? "failed"
                    : "clock"
                : latestForwarded(chat, now)
                  ? "forward"
                  : undefined,
        time: embedded ? "" : ctx.date(getDisplayDate(shown)),
        color: swatchFor(entry.id),
        avatarUrl: ctx.avatar?.(chat),
        // a private group or channel shows a lock
        locked: chat.kind !== "direct_chat" && !chat.public,
        mentions: embedded ? 0 : unreadMentions(chat, ctx, now),
        muted: !embedded && chat.membership.notificationsMuted,
        liveCall: liveCall(chat),
        selected: ctx.selected === entry.id,
        suspended: chat.kind === "direct_chat" && ctx.userSuspended(chat.them.userId),
        titleLoading: chat.kind === "direct_chat" && ctx.userLoading(chat.them.userId),
    };
}

/** Who's typing in a chat and whether a DM's other user is online, which go over its built row. */
export type LiveRow = {
    /** "Lucy is typing" / "3 members are typing" (getTypingString), in place of the preview. */
    typing: string | undefined;
    /** A DM's other user is online (a DM's row only). */
    online: boolean;
};

/** What a chat's live row state is read from. */
export type LiveRowInputs = {
    formatter: MessageFormatter;
    users: UserLookup;
    /** Who's typing where (typing's byContext). */
    typers: TypersByKey;
    /** The users who are online (`OnlineUsers`). */
    online: ReadonlySet<string>;
};

/**
 * Who's typing in a chat (in the chat itself, not its threads) and, for a DM, whether the other
 * user is online. Presence is a DM row's dot only.
 */
export function liveRow(chat: ChatSummary, inputs: LiveRowInputs): LiveRow {
    return {
        typing: typingIn(chat, inputs),
        online: chat.kind === "direct_chat" && inputs.online.has(chat.them.userId),
    };
}

/**
 * Who's typing in a chat (in the chat itself, not its threads), for a list whose rows show no
 * presence (the native Chats tab's): `liveRow`'s typing.
 */
export function typingIn(
    chat: ChatSummary,
    inputs: Pick<LiveRowInputs, "formatter" | "users" | "typers">,
): string | undefined {
    return getTypingString(inputs.formatter, inputs.users, { chatId: chat.id }, inputs.typers);
}

/**
 * Whether a chat is in the list: an archived one only while a search is on, and then a chat only
 * if it matches the search as the old list's does (chatMatchesSearch: a group's name or
 * description, a direct chat's username or display name).
 */
export function listed(chat: ChatSummary, query: string, users: UserLookup): boolean {
    const q = query.trim().toLowerCase();
    return q === "" ? !chat.membership.archived : chatMatchesSearch(q, chat, users);
}
