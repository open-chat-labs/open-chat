import {
    chatIdentifierToString,
    type ChatIdentifier,
    type ChatSummary,
    type EventWrapper,
    type Message,
    type MultiUserChat,
    type ThreadPreview,
} from "@client";
import type { MenuItem } from "@openchat/ui/src/lib/types";
import { swatchFor } from "@src/logic/chats/chatRow";
import { senderColor, type ConversationContext } from "@src/logic/conversation/messageRow";
import type { Swatch } from "@src/logic/swatch";
import { followedThread } from "./threadRead";

// The thread panel's summary of the open thread, and the list of threads, as the library's
// ThreadPanel and ThreadList take them (their `root`, `faces` and `replyCount`, and their
// `groups`): the web's right column and the native thread screen and list (N8a) alike.

/** What the thread panel says about the thread above its replies. */
export type ThreadSummaryProps = {
    root: { author: string; color: string; avatar?: string; text: string; time: string };
    /** Those in the thread, each their picture (an image URL) where they have one, else their swatch. */
    faces: string[];
    replyCount: number;
};

/**
 * The thread's root as the panel's card shows it (who wrote it, with their picture over their
 * colour, its text with its mentions as the @names typed, when), those in the thread (each their
 * picture where they have one, else their colour, as the thread link under a message shows them:
 * `threadFaces`), and how many replies it has.
 */
export function threadSummaryProps(
    root: EventWrapper<Message>,
    ctx: Pick<
        ConversationContext,
        "userName" | "contentText" | "mentionsAsTyped" | "date" | "avatar"
    >,
): ThreadSummaryProps {
    const msg = root.event;
    return {
        root: {
            author: ctx.userName(msg.sender),
            color: senderColor(msg.sender),
            avatar: ctx.avatar(msg.sender),
            text: ctx.mentionsAsTyped(ctx.contentText(msg.content)),
            time: ctx.date(root.timestamp),
        },
        faces: [...(msg.thread?.participantIds ?? [])].map(
            (userId) => ctx.avatar(userId) ?? senderColor(userId),
        ),
        replyCount: msg.thread?.numberOfReplies ?? 0,
    };
}

/** A thread in the list (ThreadList's). */
export type ThreadListRow = {
    author: string;
    grad: string;
    time: string;
    text: string;
    count: string;
    unread?: number;
    selected?: boolean;
    onOpen?: () => void;
    menu?: MenuItem[];
    onLongPress?: (row: HTMLElement) => void;
};

/** A chat's threads in the list (ThreadList's `groups`). */
export type ThreadListGroup = {
    name: string;
    grad: string;
    radius: string;
    /** The chat's own picture (over `grad`), if it has one. */
    avatarUrl?: string;
    threads: ThreadListRow[];
};

/** What the list of threads needs to know about each thread, and the chats they're in. */
export type ThreadListContext = Pick<
    ConversationContext,
    "userName" | "contentText" | "mentionsAsTyped" | "date"
> & {
    /** A swatch's gradient (the library Avatar's `AVATAR_GRADIENTS`). */
    gradient: (swatch: Swatch) => string;
    chat: (chatId: ChatIdentifier) => ChatSummary | undefined;
    /** "N replies", in the app's language. */
    replies: (count: number) => string;
    /** The thread's replies the reader hasn't read (none for a thread they don't follow). */
    unread: (thread: ThreadPreview) => number;
    /** Whether it's the thread open in the right column. */
    selected: (thread: ThreadPreview) => boolean;
    open: (thread: ThreadPreview) => void;
    /** A chat's own picture, if it has one (`chatAvatarUrl`); without it every chat has its swatch. */
    chatAvatar?: (chat: ChatSummary) => string | undefined;
    /** A thread's row menu, given its unread replies; without it the rows have none. */
    menu?: (thread: ThreadPreview, unread: number) => MenuItem[];
    /** A thread's row held down (the native list's menu), given its unread replies. */
    longPress?: (thread: ThreadPreview, unread: number, row: HTMLElement) => void;
};

/** What a thread's row menu can do. */
export type ThreadRowAction = "mark_read" | "unfollow";

/** A thread's row menu, in the web's list and the native one: mark read only with unread replies. */
export function threadRowMenu(unread: number): ThreadRowAction[] {
    return unread > 0 ? ["mark_read", "unfollow"] : ["unfollow"];
}

// a group's or channel's mark: the design's rounded square
const CHAT_RADIUS = "11px";

/**
 * The threads the list shows, each with its chat: those whose chat is a group or channel still in
 * the list (`chat`), and still followed there. A thread just unfollowed isn't listed, though its
 * preview is there until the previews are loaded again.
 */
export function listedThreads(
    threads: readonly ThreadPreview[],
    chat: (chatId: ChatIdentifier) => ChatSummary | undefined,
): { thread: ThreadPreview; chat: MultiUserChat }[] {
    const listed: { thread: ThreadPreview; chat: MultiUserChat }[] = [];
    for (const thread of threads) {
        const c = chat(thread.chatId);
        if (c === undefined || c.kind === "direct_chat") continue;
        if (followedThread(c, thread.rootMessage.event.messageIndex) === undefined) continue;
        listed.push({ thread, chat: c });
    }
    return listed;
}

/**
 * Marks the listed threads among `threads` (`listedThreads`) read, each up to its latest message as
 * its chat's sync last said (what `threadUnreadCount` counts to), and no other thread: "Mark all as
 * read" in the list's menu with every thread it was built from, a row's "Mark as read" with its own.
 */
export function markListedThreadsRead(
    threads: readonly ThreadPreview[],
    chat: (chatId: ChatIdentifier) => ChatSummary | undefined,
    markRead: (chatId: ChatIdentifier, threadRootMessageIndex: number, readUpTo: number) => void,
): void {
    for (const { thread, chat: c } of listedThreads(threads, chat)) {
        const rootIndex = thread.rootMessage.event.messageIndex;
        const followed = followedThread(c, rootIndex);
        if (followed !== undefined) markRead(c.id, rootIndex, followed.latestMessageIndex);
    }
}

/**
 * The followed threads, a group per chat in the order their threads come (`client.threadPreviews`
 * orders them), each thread its root (who wrote it, when, its text with its mentions as the @names
 * typed) with its reply count and unread replies. Only those still listed show (`listedThreads`).
 */
export function threadListGroups(
    threads: ThreadPreview[],
    ctx: ThreadListContext,
): ThreadListGroup[] {
    const groups = new Map<string, ThreadListGroup>();
    const longPress = ctx.longPress;
    for (const { thread, chat } of listedThreads(threads, ctx.chat)) {
        const key = chatIdentifierToString(chat.id);
        let group = groups.get(key);
        if (group === undefined) {
            group = {
                name: chat.name,
                grad: ctx.gradient(swatchFor(key)),
                radius: CHAT_RADIUS,
                avatarUrl: ctx.chatAvatar?.(chat),
                threads: [],
            };
            groups.set(key, group);
        }
        const root = thread.rootMessage;
        const unread = ctx.unread(thread);
        group.threads.push({
            author: ctx.userName(root.event.sender),
            grad: ctx.gradient(swatchFor(root.event.sender)),
            time: ctx.date(root.timestamp),
            text: ctx.mentionsAsTyped(ctx.contentText(root.event.content)),
            count: ctx.replies(thread.totalReplies),
            unread: unread > 0 ? unread : undefined,
            selected: ctx.selected(thread),
            onOpen: () => ctx.open(thread),
            menu: ctx.menu?.(thread, unread),
            onLongPress:
                longPress === undefined ? undefined : (row) => longPress(thread, unread, row),
        });
    }
    return [...groups.values()];
}
