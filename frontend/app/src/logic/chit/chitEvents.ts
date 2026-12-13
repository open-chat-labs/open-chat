import { i18nKey, parseDailyPuzzleChitKey, type ChitEvent, type ResourceKey } from "@client";
import { calendarDay, isClaimEvent, type OffsetMinutes } from "./claimDays";

// The user's CHIT events besides their daily claims, for the claim calendar's days: what each was
// for, moved from the old calendars' ChitEventsForDay, which use it too.

/** What a CHIT event was for: an emoji (the old calendars') and its name. */
export function chitEventText({ reason }: ChitEvent): { emoji: string; label: ResourceKey } {
    switch (reason.kind) {
        case "daily_claim":
        case "daily_claim_reinstated":
        case "streak_insurance_claim":
            return { emoji: "🚀", label: i18nKey("Daily claim") };
        case "achievement_unlocked":
            return { emoji: "🥳", label: i18nKey(`learnToEarn.${reason.type}`) };
        case "purchased_premium_item":
            return { emoji: "🤑", label: i18nKey("premiumItem.purchased") };
        case "referral":
            return { emoji: "🤝", label: i18nKey(`chitReferralRewardReason.${reason.type}`) };
        case "meme_contest_winner":
            return { emoji: "🏆️", label: i18nKey("dailyChit.memeContestWin") };
        case "game": {
            const kind = parseDailyPuzzleChitKey(reason.key)?.kind ?? "entry";
            return { emoji: "🧩", label: i18nKey(`dailyPuzzle.chitEvent.${kind}`) };
        }
        // a partner's, by its own name
        case "external_achievement_unlocked":
            return { emoji: "🔓", label: i18nKey(reason.name) };
    }
}

/** A CHIT event on one of the claim calendar's days, as ClaimCalendar lists it. */
export type CalendarEvent = {
    /** The user's own date, YYYY-MM-DD, as a ClaimDay's. */
    day: string;
    label: string;
    /** The CHIT earned, or spent (below 0). */
    amount: number;
    /** When, in ms. */
    at: number;
};

/**
 * The claim calendar's events from the user's CHIT events (any order), oldest first: the
 * achievements, referrals, puzzles, purchases and prizes, each on the user's own day. The claims
 * are left out, as the calendar draws them itself (claimDays). `text` is a name in the user's
 * language.
 */
export function calendarEvents(
    events: readonly ChitEvent[],
    text: (label: ResourceKey) => string,
    offsetMinutes?: OffsetMinutes,
): CalendarEvent[] {
    return events
        .filter(({ reason }) => !isClaimEvent(reason.kind))
        .map((event) => {
            const at = Number(event.timestamp);
            return {
                day: new Date(calendarDay(at, offsetMinutes)).toISOString().slice(0, 10),
                label: text(chitEventText(event).label),
                amount: event.amount,
                at,
            };
        })
        .sort((a, b) => a.at - b.at);
}
