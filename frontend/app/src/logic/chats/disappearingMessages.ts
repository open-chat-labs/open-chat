import type { ChatSummary, MessageFormatter } from "@client";
import { DISAPPEARING_DURATIONS, durationMs } from "@openchat/ui/src/lib/durations";

// The lengths and their milliseconds are the library's (the web's picker's, TimedToggle), so the
// native details offer what the web does and read it the same way.
export { DISAPPEARING_DURATIONS, durationMs };

/**
 * The length disappearing messages start at when first switched on (native plan 10: "Default
 * when first enabled: 1 day"), on every screen built on this module: the web's DM panel and user
 * dialog, and the native details and conversation menu. (The legacy trees keep the client's
 * DEFAULT_EVENTS_TTL, a week, until they go.)
 */
export const DISAPPEARING_START = "1 day";

// the duration's units, largest first: a TTL reads in the largest one that divides it
const UNITS: [DurationUnit, number][] = [
    ["week", 7 * 24 * 60 * 60 * 1000],
    ["day", 24 * 60 * 60 * 1000],
    ["hour", 60 * 60 * 1000],
    ["minute", 60 * 1000],
];

/**
 * The lengths to offer for a chat whose TTL is `ttl`: the usual ones, and the chat's own too
 * where it's another (set from another app), in order of length, so it shows and stays picked.
 */
export function disappearingChoices(ttl: bigint | undefined): string[] {
    return disappearingChoicesWith(ttlDurationId(ttl));
}

/** The lengths to offer when `after` is the one picked: the usual ones, with it among them by length. */
export function disappearingChoicesWith(after: string): string[] {
    if (DISAPPEARING_DURATIONS.includes(after) || durationMs(after) === 0) {
        return [...DISAPPEARING_DURATIONS];
    }
    return [...DISAPPEARING_DURATIONS, after].sort((a, b) => durationMs(a) - durationMs(b));
}

/** A duration id's unit and count ("8 hours" → hour, 8), for words in the app's language. */
export function durationParts(id: string): { unit: DurationUnit; count: number } | undefined {
    const m = id.match(/^(\d+) (minute|hour|day|week)s?$/);
    return m === null ? undefined : { unit: m[2] as DurationUnit, count: Number(m[1]) };
}

export type DurationUnit = "minute" | "hour" | "day" | "week";

/**
 * A disappearing-message TTL as a duration id ("1 week", "8 hours", "30 days"): the length a
 * settings panel shows and converts back to the same milliseconds. Off reads as the length they
 * start at when turned on (DISAPPEARING_START).
 */
export function ttlDurationId(ttl: bigint | undefined): string {
    if (ttl === undefined || ttl <= 0n) return DISAPPEARING_START;
    const ms = Number(ttl);
    const [unit, size] = UNITS.find(([, size]) => ms % size === 0) ?? UNITS[UNITS.length - 1];
    const n = Math.round(ms / size);
    return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

/** A duration id ("8 hours") in the app's language; `t` translates a key with its values. */
export function durationLabel(
    id: string,
    t: (key: string, values?: Record<string, string | number>) => string,
): string {
    const parts = durationParts(id);
    return parts === undefined
        ? id
        : t(`native.details.duration.${parts.unit}`, { count: parts.count });
}

/** Whether a chat's messages disappear, which its row in a chat list marks. */
export function messagesDisappear(chat: Pick<ChatSummary, "eventsTTL">): boolean {
    return chat.eventsTTL !== undefined && chat.eventsTTL > 0n;
}

/**
 * What a chat's header says of its disappearing messages: after how long ("1 day"), and in full
 * ("Messages will disappear after 1 day"). None while they're off. The length is the chat's own,
 * whether or not it's one the settings offer.
 */
export function disappearingLabel(
    chat: Pick<ChatSummary, "eventsTTL">,
    formatter: MessageFormatter,
): { label: string; hint: string } | undefined {
    if (!messagesDisappear(chat)) return undefined;
    const label = durationLabel(ttlDurationId(chat.eventsTTL), (key, values) =>
        formatter(key, { values }),
    );
    return {
        label,
        hint: formatter("disappearingMessages.summary", { values: { duration: label } }),
    };
}
