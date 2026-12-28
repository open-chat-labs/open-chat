import {
    indexRangeForChat,
    type ChatEvent,
    type ChatSummary,
    type EventWrapper,
    type Message,
} from "@client";
import DRange from "drange";

/**
 * Whether the chat's list has to go to the message in the URL. It does, unless the URL opens the
 * message's thread and the message is loaded: the client opens the thread from there. One that isn't
 * loaded (an old thread's, from a notification) has to be loaded by the list first (#11352).
 */
export function listGoesToMessage(
    messageIndex: number,
    threadOpen: boolean,
    events: EventWrapper<ChatEvent>[],
): boolean {
    return (
        !threadOpen ||
        !events.some(({ event }) => event.kind === "message" && event.messageIndex === messageIndex)
    );
}

/** What of the selected chat a thread's root is looked for in (`rootChat`). */
export type RootChat = {
    /** The first event the user may see: a group's or channel's history may be hidden. */
    minVisibleEventIndex: number;
    /** The first message the user may see. */
    minVisibleMessageIndex: number;
    /** The chat's latest event, as its summary has it (which may lag behind the events). */
    latestEventIndex: number;
    /** The summary is up to date with the server (`chatsCaughtUpStore`), not one from before now. */
    caughtUp: boolean;
};

export function rootChat(chat: ChatSummary, caughtUp: boolean): RootChat {
    const [minVisibleEventIndex, latestEventIndex] = indexRangeForChat(chat);
    return {
        minVisibleEventIndex,
        minVisibleMessageIndex: chat.kind === "direct_chat" ? 0 : chat.minVisibleMessageIndex,
        latestEventIndex,
        caughtUp,
    };
}

/**
 * The root of a thread the URL opens (`/…/:mi?open=true`, `/…/:mi/:tmi`) before its panel is
 * asked for (#10774):
 * - `thread`: it has replies; ChatEventList opens its thread as it goes to it;
 * - `no_thread`: no replies yet, and the link isn't to one (`/:tmi`); an empty thread is opened on
 *   it, ready for the first reply, as "Reply in thread" opens one (`openThreadFromMessageIndex`,
 *   `initiating`);
 * - `deleted`: deleted, with no replies: there's nothing to open;
 * - `not_found`: no such message for the user: below the first message they may see, or missing
 *   from events loaded all the way between its neighbours (or the chat's ends, for a root past
 *   the first or last message loaded): it expired, or it isn't there. A root past the last message
 *   loaded may be newer than a chat's summary that hasn't caught up with the server, so it's
 *   `loading` until the summary has;
 * - `loading`: none of these yet.
 *
 * Nothing is decided from the chat's summary alone, which may be the cached one or lag behind a
 * message just posted (the usual shared link): only from the events loaded.
 */
export type ThreadRoot =
    | { kind: "loading" }
    | { kind: "thread" }
    | { kind: "no_thread"; rootEvent: EventWrapper<Message> }
    | { kind: "deleted" }
    | { kind: "not_found" };

/**
 * Whether a thread whose root stands at this state has nothing to show, so its screen closes and
 * the user stays in the chat (#11362): the root is deleted with no replies, or not there.
 */
export function threadRootGone(root: ThreadRoot): boolean {
    return root.kind === "deleted" || root.kind === "not_found";
}

/**
 * Where the root at `rootIndex` stands, from the selected chat's events (`eventsStore`), the event
 * indexes loaded, expired ones among them (`eventIndexesLoadedStore`), and the chat (undefined
 * while it loads). `replyLinked`: the link is to a reply in the thread (`/:tmi`), so the root has
 * replies even where the event loaded doesn't say so yet (a cached one).
 */
export function deepLinkedThreadRoot(
    rootIndex: number,
    replyLinked: boolean,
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
            // a reply's link: the thread's there, the event doesn't know it yet
            if (replyLinked) return { kind: "loading" };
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
    if (chat !== undefined && rootIndex < chat.minVisibleMessageIndex) return { kind: "not_found" };
    // past the last message loaded, it may have been posted since the summary: a notification tapped
    // as the app comes back, say
    if (after === undefined && chat?.caughtUp === false) return { kind: "loading" };
    // the events where it would be, between the messages either side of it, or the chat's ends
    // where there's no message loaded on that side
    const low = before?.index ?? chat?.minVisibleEventIndex;
    const high = after?.index ?? chat?.latestEventIndex;
    if (
        low !== undefined &&
        high !== undefined &&
        low <= high &&
        new DRange(low, high).subtract(loaded).length === 0
    ) {
        return { kind: "not_found" };
    }
    return { kind: "loading" };
}
