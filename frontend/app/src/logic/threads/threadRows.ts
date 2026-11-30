import {
    chatIdentifierToString,
    type ChatIdentifier,
    type ChatSummary,
    type EventWrapper,
    type Message,
    type ThreadPreview,
} from "@client";
import { swatchFor } from "@src/logic/chats/chatRow";
import { senderColor, type ConversationContext } from "@src/logic/conversation/messageRow";
import type { Swatch } from "@src/logic/swatch";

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
};

/** A chat's threads in the list (ThreadList's `groups`). */
export type ThreadListGroup = {
    name: string;
    grad: string;
    radius: string;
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
};

// a group's or channel's mark: the design's rounded square
const CHAT_RADIUS = "11px";

/**
 * The followed threads, a group per chat in the order their threads come (`client.threadPreviews`
 * orders them), each thread its root (who wrote it, when, its text with its mentions as the @names
 * typed) with its reply count and unread replies. A thread whose chat isn't in the list (left
 * since) isn't shown.
 */
export function threadListGroups(
    threads: ThreadPreview[],
    ctx: ThreadListContext,
): ThreadListGroup[] {
    const groups = new Map<string, ThreadListGroup>();
    for (const thread of threads) {
        const chat = ctx.chat(thread.chatId);
        if (chat === undefined || chat.kind === "direct_chat") continue;
        const key = chatIdentifierToString(chat.id);
        let group = groups.get(key);
        if (group === undefined) {
            group = {
                name: chat.name,
                grad: ctx.gradient(swatchFor(key)),
                radius: CHAT_RADIUS,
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
        });
    }
    return [...groups.values()];
}
