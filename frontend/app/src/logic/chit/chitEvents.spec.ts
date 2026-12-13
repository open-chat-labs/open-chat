import type { ChitEvent, ChitEventType, ResourceKey } from "@client";
import { describe, expect, test } from "vitest";
import { calendarEvents } from "./chitEvents";
import { claimDays } from "./claimDays";

const HOUR = 60 * 60 * 1000;
// 2026-03-01T00:00Z
const MARCH_1 = Date.UTC(2026, 2, 1);
const text = ({ key }: ResourceKey) => key;

const event = (reason: ChitEventType, ms: number, amount = 500): ChitEvent => ({
    amount,
    timestamp: BigInt(ms),
    reason,
});

describe("the claim calendar's events", () => {
    // #11032 invariant 1
    test("every CHIT event is on the calendar once: a claim as its day's, anything else in the day's list", () => {
        const others: ChitEventType[] = [
            { kind: "achievement_unlocked", type: "sent_text" },
            { kind: "external_achievement_unlocked", name: "A partner's" },
            { kind: "referral", type: "diamond" },
            { kind: "purchased_premium_item", item: 1 },
            { kind: "meme_contest_winner" },
            { kind: "game", gameId: "bridges", key: "unknown" },
        ];
        const events = [
            event({ kind: "daily_claim" }, MARCH_1 + HOUR, 200),
            ...others.map((reason, i) => event(reason, MARCH_1 + (2 + i) * HOUR)),
            // the day after, missed but insured
            event({ kind: "streak_insurance_claim" }, MARCH_1 + 48 * HOUR - 1, 0),
        ];

        expect(calendarEvents(events, text, () => 0)).toHaveLength(others.length);
        expect(claimDays(events, () => 0)).toHaveLength(2);
    });

    // #11032 invariant 2
    test("an event is on the user's own day, with what it earned or cost", () => {
        const late = event({ kind: "purchased_premium_item", item: 1 }, MARCH_1 + 23 * HOUR, -900);
        const twoHoursEast = () => 120;
        expect(calendarEvents([late], text, twoHoursEast)).toEqual([
            {
                day: "2026-03-02",
                label: "premiumItem.purchased",
                amount: -900,
                at: MARCH_1 + 23 * HOUR,
            },
        ]);
    });
});
