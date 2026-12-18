import {
    chatIdentifierToString,
    messageContextToChatListScope,
    messageContextToString,
    routeForMessage,
    routeForMessageContext,
    type Message,
    type MessageActivityEvent,
    type MessageContent,
    type MessageContext,
    type ResourceKey,
} from "@client";
import type { ActivityFeedEntry, ActivityItem } from "@openchat/ui/src/lib/activityFeed.svelte";
import { activitySummary, isByRelayedAuthor } from "@src/logic/activity/activitySummary";
import {
    reactionChips,
    tipChips,
    type ConversationContext,
    type TipChipContext,
} from "@src/logic/conversation/messageRow";
import { swatchFor } from "@src/logic/swatch";

// The activity feed's events to ActivityPanel's items (web DATA.md, ActivityPanel), in the old
// feed's words (ActivityEvent.svelte): the web's feed and the native Activity tab both show these.
// The client's lookups and wording come in through ActivityContext (`activityContext` builds it
// from the stores), so this stays pure.

export type ActivityContext = {
    /** The signed-in user's id. */
    me: string;
    /** "you", in the app's language, for the reader among the others. */
    you: string;
    /** "An anonymous user", for an event without a user. */
    anon: string;
    /** "Message content unavailable", for an event without its message. */
    missing: string;
    userName: (userId: string) => string;
    /** Who reacted, as a conversation's reaction chips name them (`reactorsLabel`). */
    reactors: ConversationContext["reactors"];
    /** A person's own picture (`ownUserAvatarUrl`); none, and their swatch shows alone. */
    avatar: (userId: string) => string | undefined;
    /** A ledger's token, for a tip's chips; undefined for one the registry doesn't carry. */
    token: TipChipContext["token"];
    /** Who a message is shown as from, which for one a bridge bot relayed isn't its sender. */
    author: (message: Message) => string;
    /** The chat an event happened in: as the old feed named it ("Community > channel"), or native's
        "Community / #channel". */
    chatName: (context: MessageContext) => string | undefined;
    contentText: (content: MessageContent) => string;
    /** A text shown as it is with its mentions as the @names typed (`typedMentions`). */
    mentionsAsTyped: (text: string) => string;
    /** A key in the app's language. */
    text: (key: ResourceKey) => string;
    /** A day heading ("Today", "Yesterday", a date) and a time, as the app formats them. */
    day: (timestamp: bigint) => string;
    time: (timestamp: bigint) => string;
    /** Events after this have not been read. */
    readUpTo: bigint;
};

const TYPES: Record<MessageActivityEvent["activity"], ActivityItem["type"]> = {
    mention: "mention",
    reaction: "reaction",
    quote_reply: "reply",
    tip: "payment",
    crypto: "payment",
    p2p_swap_accepted: "payment",
    // no tab of its own, on the web or native: under All only (the user's decision, web L3)
    poll_vote: undefined,
};

// the old feed's icons (ActivityIcon.svelte), by the library's names for them
const ICONS: Record<MessageActivityEvent["activity"], NonNullable<ActivityItem["icon"]>> = {
    mention: "at",
    reaction: "emoji",
    quote_reply: "reply",
    tip: "coins",
    crypto: "coins",
    p2p_swap_accepted: "swap",
    poll_vote: "poll",
};

/**
 * An event's id: its message, where in the chat, what happened (the old feed's key), and when.
 * Another reaction, tip or vote on the same message replaces its event under a later time, and
 * that is a new item: a read mark on the one before mustn't cover it.
 */
export function activityId(event: MessageActivityEvent): string {
    return `${messageContextToString(event.messageContext)}_${event.eventIndex}_${event.activity}_${event.timestamp}`;
}

/**
 * What the feed's tabs, badges, day headings and read marks need of an event. It's cheap, so a
 * long feed can have one for every event and make the rest of an item (`activityItem`: the names,
 * preview and chips) only for the rows on screen.
 */
export type ActivityEntry = ActivityFeedEntry & { event: MessageActivityEvent };

export function activityEntry(
    event: MessageActivityEvent,
    ctx: Pick<ActivityContext, "day" | "readUpTo">,
): ActivityEntry {
    return {
        id: activityId(event),
        day: ctx.day(event.timestamp),
        unread: event.timestamp > ctx.readUpTo,
        type: TYPES[event.activity],
        event,
    };
}

export function activityItem(event: MessageActivityEvent, ctx: ActivityContext): ActivityItem {
    const { id, day, unread, type } = activityEntry(event, ctx);
    const message = event.message;
    return {
        id,
        day,
        title: ctx.text(
            activitySummary(event, message, {
                me: ctx.me,
                username:
                    message !== undefined && isByRelayedAuthor(event, message)
                        ? ctx.author(message)
                        : event.userId === undefined
                          ? ctx.anon
                          : name(event.userId, ctx),
                displayName: (userId) => name(userId, ctx),
            }),
        ),
        context: ctx.chatName(event.messageContext) ?? "",
        preview:
            message === undefined
                ? ctx.missing
                : `${ctx.author(message)}: ${ctx.mentionsAsTyped(ctx.contentText(message.content))}`,
        time: ctx.time(event.timestamp),
        unread,
        // their swatch, as everywhere (swatchFor), under their own picture if they have one (the
        // event's user, as the old rows showed)
        color: swatchFor(event.userId ?? id),
        avatarUrl: event.userId === undefined ? undefined : ctx.avatar(event.userId),
        kind: "user",
        icon: ICONS[event.activity],
        // the message's reactions as its chips in the conversation show them (a custom emoji's image)
        reactions:
            event.activity === "reaction" && message !== undefined
                ? reactionChips(message.reactions, ctx)
                : [],
        // only a tip shows the message's tips, as the old rows did
        tips: event.activity === "tip" && message !== undefined ? tipChips(message.tips, ctx) : [],
        type,
        chatId: chatIdentifierToString(event.messageContext.chatId),
        messageId: String(event.messageId),
    };
}

/**
 * Where opening an event goes: its message, with the feed still open beside it (`?panel=activity`),
 * unless the screen is narrow, where only one column shows and the message is what was asked for.
 * The native tree reads the same URL as the message pushed over its Activity tab, so Back returns
 * to the feed.
 */
export function activityLink(event: MessageActivityEvent, keepFeed = true): string {
    const route = routeForMessage(
        messageContextToChatListScope(event.messageContext).kind,
        event.messageContext,
        event.messageIndex,
    );
    return keepFeed ? `${route}${route.includes("?") ? "&" : "?"}panel=activity` : route;
}

/**
 * Where an event's chat name goes: the chat itself, or the thread it happened in, open, with the
 * feed closed (as the old feed's did).
 */
export function activityChatLink(event: MessageActivityEvent): string {
    return routeForMessageContext(
        messageContextToChatListScope(event.messageContext).kind,
        event.messageContext,
        true,
    );
}

function name(userId: string, ctx: ActivityContext): string {
    return userId === ctx.me ? ctx.you : ctx.userName(userId);
}

/** The newest of these events' times: marking them read marks everything up to it. */
export function readUpTo(events: MessageActivityEvent[]): bigint | undefined {
    return events.reduce<bigint | undefined>(
        (latest, ev) => (latest === undefined || ev.timestamp > latest ? ev.timestamp : latest),
        undefined,
    );
}
