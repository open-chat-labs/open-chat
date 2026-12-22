import {
    i18nKey,
    OPENCHAT_BOT_USER_ID,
    reminderTime,
    routeForChatIdentifier,
    routeForMessage,
    type DirectChatIdentifier,
    type EventWrapper,
    type Message,
    type MessageContext,
    type OpenChat,
    type ReminderPreset,
    type ResourceKey,
} from "@client";

// Setting a reminder about a message (the web's dialog and the native sheet): when it goes off, a
// preset time or one the user picks, and setting it through the OpenChat Bot. Then what the toast
// says: when it goes off. The bot's own confirmation lands in the user's DM with it, which the
// toast's View opens (the view's job).

/** When a reminder goes off: one of the presets, or a time the user picks. */
export type ReminderWhen = ReminderPreset | "custom";

/**
 * When a reminder picked at `now` (ms) goes off (ms): the preset's time, or the custom one as a
 * date and time field holds it (`2026-11-24T09:00`, local time). None for a custom time not given.
 */
export function reminderAt(when: ReminderWhen, custom: string, now: number): number | undefined {
    if (when !== "custom") return reminderTime(when, now);
    const at = custom === "" ? NaN : new Date(custom).getTime();
    return Number.isNaN(at) ? undefined : at;
}

/** The earliest a custom time may be: `now` (ms), as a date and time field's value (local time). */
export function earliestReminder(now: number): string {
    const d = new Date(now);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
}

/** The message a reminder is about: its chat or thread, and its event index (not its message index). */
export type ReminderSubject = MessageContext & { eventIndex: number };

/** The message `evt`, in the chat or thread `where`, as a reminder is about it. */
export function reminderSubject(
    where: MessageContext,
    evt: Pick<EventWrapper<Message>, "index">,
): ReminderSubject {
    return { ...where, eventIndex: evt.index };
}

/**
 * Asks the OpenChat Bot to remind the user about `subject` at `remindAt` (ms), with the note unless
 * it's blank. True once it's set.
 */
export function setMessageReminder(
    client: Pick<OpenChat, "setMessageReminder">,
    subject: ReminderSubject,
    remindAt: number,
    note: string,
): Promise<boolean> {
    const notes = note.trim();
    return client.setMessageReminder(
        subject.chatId,
        subject.eventIndex,
        remindAt,
        notes === "" ? undefined : notes,
        subject.threadRootMessageIndex,
    );
}

/** How a time of day and a date are written in the user's locale (the client's formatters). */
export type ReminderTimeFormat = {
    /** "14:32" (`client.toShortTimeString`). */
    time: (date: Date) => string;
    /** The day, for a reminder after tomorrow (`client.toDateString`). */
    date: (date: Date) => string;
};

/**
 * "I'll remind you today at 14:32", "… tomorrow at 09:00" or "… on 24/11/2026 at 09:00": when a
 * reminder set at `now` (ms) goes off at `remindAt` (ms), by the device's calendar days. A time on
 * an earlier day than `now` (a custom time just before midnight, set just after it) says today.
 */
export function reminderSetText(
    remindAt: number,
    now: number,
    format: ReminderTimeFormat,
): ResourceKey {
    const at = new Date(remindAt);
    const time = format.time(at);
    const days = daysBetween(new Date(now), at);
    if (days <= 0) return i18nKey("reminders.setToday", { time });
    if (days === 1) return i18nKey("reminders.setTomorrow", { time });
    return i18nKey("reminders.setOn", { date: format.date(at), time });
}

// calendar days from `from`'s day to `to`'s (a DST change makes a day 23 or 25 hours long)
function daysBetween(from: Date, to: Date): number {
    const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
    return Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
}

/** The user's DM with the OpenChat Bot, where its "I will remind you…" lands. */
export const OPENCHAT_BOT_DM: DirectChatIdentifier = {
    kind: "direct_chat",
    userId: OPENCHAT_BOT_USER_ID,
};

/** What View reads of the bot DM (a `ChatSummary` is one). */
export type BotDmLatest = { latestMessage?: { event: { messageIndex: number } } };

/**
 * Where the toast's View goes: the OpenChat Bot's DM (`botDm`, as the chat list has it) at its
 * latest message, which is the bot's "I will remind you…" once it has synced, rather than at its
 * first unread (older reminders that went off, confirmations never opened). Before the DM has a
 * message, the DM as a chat opens.
 */
export function reminderConfirmationRoute(botDm: BotDmLatest | undefined): string {
    const latest = botDm?.latestMessage?.event.messageIndex;
    return latest === undefined
        ? routeForChatIdentifier("chats", OPENCHAT_BOT_DM)
        : routeForMessage("chats", { chatId: OPENCHAT_BOT_DM }, latest);
}
