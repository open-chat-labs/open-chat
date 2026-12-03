import type { ChatEvent, ChatSummary, EventWrapper, Message } from "@client";
import DRange from "drange";

/**
 * Whether the right column shows the thread's loading state (#10705): the URL has a thread open,
 * but rightPanelView has nothing to show yet. On a deep link or a reload on `/…/:mi/:tmi` the
 * chat, its community and the thread's root event are still loading, and the thread's panel isn't
 * even asked for until ChatEventList finds the root (the panel is `no_panel` meanwhile); or the
 * root has gone from the chat's events while they're loaded again. The column showed nothing at all
 * then. A link to a root with no thread yet, or to no root at all, ends it (`deepLinkedThreadRoot`).
 */
export function threadLoading(
    threadOpen: boolean,
    panel: { kind: string },
    view: { kind: string },
): boolean {
    return (
        threadOpen &&
        view.kind === "none" &&
        (panel.kind === "message_thread_panel" || panel.kind === "no_panel")
    );
}

/** What of the selected chat a thread's root is looked for in (`rootChat`). */
export type RootChat = {
    /** The chat's latest message; undefined while it has none. */
    latestMessageIndex: number | undefined;
    /** The first message the user may see: a group's or channel's history may be hidden. */
    minVisibleMessageIndex: number;
};

export function rootChat(chat: ChatSummary): RootChat {
    return {
        latestMessageIndex: chat.latestMessage?.event.messageIndex,
        minVisibleMessageIndex: chat.kind === "direct_chat" ? 0 : chat.minVisibleMessageIndex,
    };
}

/**
 * The root of a thread the URL opens (`/…/:mi?open=true`, `/…/:mi/:tmi`) before its panel is
 * asked for (#10774):
 * - `thread`: it has replies; ChatEventList opens its thread as it goes to it;
 * - `no_thread`: no replies yet; an empty thread is opened on it, ready for the first reply, as
 *   "Reply in thread" opens one (`openThreadFromMessageIndex`, `initiating`);
 * - `deleted`: deleted, with no replies: there's nothing to open;
 * - `not_found`: no such message for the user: past the chat's latest, in its hidden history,
 *   or missing (expired) from the stretch of events loaded around it;
 * - `loading`: not among the events loaded yet.
 */
export type ThreadRoot =
    | { kind: "loading" }
    | { kind: "thread" }
    | { kind: "no_thread"; rootEvent: EventWrapper<Message> }
    | { kind: "deleted" }
    | { kind: "not_found" };

/**
 * Where the root at `rootIndex` stands, from the selected chat's events (`eventsStore`), the event
 * indexes loaded, expired ones among them (`eventIndexesLoadedStore`), and the chat (undefined
 * while it loads).
 */
export function deepLinkedThreadRoot(
    rootIndex: number,
    events: readonly EventWrapper<ChatEvent>[],
    loaded: DRange,
    chat: RootChat | undefined,
): ThreadRoot {
    let before: EventWrapper<ChatEvent> | undefined;
    let after: EventWrapper<ChatEvent> | undefined;
    let beforeIndex = -Infinity;
    let afterIndex = Infinity;
    for (const e of events) {
        if (e.event.kind !== "message") continue;
        const index = e.event.messageIndex;
        if (index === rootIndex) {
            const message = e.event;
            if (message.thread !== undefined) return { kind: "thread" };
            if (message.content.kind === "deleted_content") return { kind: "deleted" };
            return { kind: "no_thread", rootEvent: e as EventWrapper<Message> };
        }
        if (index < rootIndex && index > beforeIndex) {
            before = e;
            beforeIndex = index;
        }
        if (index > rootIndex && index < afterIndex) {
            after = e;
            afterIndex = index;
        }
    }
    if (rootIndex < 0) return { kind: "not_found" };
    if (chat !== undefined) {
        if (chat.latestMessageIndex === undefined || rootIndex > chat.latestMessageIndex) {
            return { kind: "not_found" };
        }
        if (rootIndex < chat.minVisibleMessageIndex) return { kind: "not_found" };
    }
    // the messages either side of it are loaded, and every event between them: it isn't there
    if (
        before !== undefined &&
        after !== undefined &&
        new DRange(before.index, after.index).subtract(loaded).length === 0
    ) {
        return { kind: "not_found" };
    }
    return { kind: "loading" };
}
