import type { ChatEvent, EventWrapper } from "@client";
import { timeLeft } from "./timeLeft";

// Disappearing messages in an open conversation: when one is gone, and how long it has left. The
// conversation's clock (`nextClockTick`) ticks every minute while one is showing and as it goes.
// The chat's own setting (its header's label, its mark in the chat list) is
// `logic/chats/disappearingMessages`.

type Expiring = Pick<EventWrapper<ChatEvent>, "expiresAt">;

/** Whether an event's time is up. */
export function hasExpired(evt: Expiring, now: number): boolean {
    return evt.expiresAt !== undefined && now >= evt.expiresAt;
}

/**
 * The events still to show, without those whose time is up. The client keeps those until the chat
 * is loaded again (its cache drops them as it's read). One that was never sent (`unsent`: it failed,
 * waits for the connection or is still on its way) stays whatever its time, as the client only
 * guessed that when Send was pressed, and its Retry goes with it. The same array while none go.
 */
export function unexpired(
    events: EventWrapper<ChatEvent>[],
    now: number,
    unsent: (messageId: bigint) => boolean,
): EventWrapper<ChatEvent>[] {
    const gone = (evt: EventWrapper<ChatEvent>) =>
        hasExpired(evt, now) && !(evt.event.kind === "message" && unsent(evt.event.messageId));
    return events.some(gone) ? events.filter((evt) => !gone(evt)) : events;
}

/** How far through its life a disappearing message is, 0 to 100 (the old trees' clock face). */
export function percentExpired(timestamp: bigint, expiresAt: number, now: number): number {
    if (hasExpired({ expiresAt }, now)) return 100;
    const sent = Number(timestamp);
    return ((now - sent) / (expiresAt - sent)) * 100;
}

/**
 * How long a disappearing message has left ("5m", "3d"), "" for any other. Never more than its
 * whole life, as `now` can be from a moment before it was sent (the rows' context is made only now
 * and then). Rows key on it (`RowCache`).
 */
export function expiryCountdown(
    evt: Pick<EventWrapper<ChatEvent>, "expiresAt" | "timestamp">,
    now: number,
): string {
    if (evt.expiresAt === undefined || hasExpired(evt, now)) return "";
    return timeLeft(evt.expiresAt - Math.max(now, Number(evt.timestamp)));
}
