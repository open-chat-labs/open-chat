import { describe, expect, test } from "vitest";
import { YearCelebration } from "./yearCelebration.svelte";

describe("a streak year's celebration", () => {
    test("plays nothing till one is asked for", () => {
        expect(new YearCelebration().playing).toBeUndefined();
    });

    test("plays an earned year, with the streak as it was asked for", () => {
        const celebration = new YearCelebration();
        expect(celebration.replay(2, 812)).toEqual({
            kind: "playing",
            celebration: { tier: 2, streak: 812 },
        });
        expect(celebration.playing).toEqual({ tier: 2, streak: 812 });
    });

    test("plays a year reached today", () => {
        expect(new YearCelebration().replay(1, 365).kind).toBe("playing");
    });

    test("doesn't play a year the streak hasn't reached", () => {
        const celebration = new YearCelebration();
        expect(celebration.replay(3, 812)).toEqual({ kind: "not_reached" });
        expect(celebration.replay(1, 364)).toEqual({ kind: "not_reached" });
        expect(celebration.playing).toBeUndefined();
    });

    test("doesn't play while the streak isn't known", () => {
        const celebration = new YearCelebration();
        expect(celebration.replay(1, undefined)).toEqual({ kind: "streak_unknown" });
        expect(celebration.playing).toBeUndefined();
    });

    test("plays one at a time: another replaces it, and closing ends it", () => {
        const celebration = new YearCelebration();
        celebration.replay(1, 812);
        celebration.replay(2, 812);
        expect(celebration.playing).toEqual({ tier: 2, streak: 812 });
        celebration.close();
        expect(celebration.playing).toBeUndefined();
    });

    test("keeps what's playing when a year can't be played", () => {
        const celebration = new YearCelebration();
        celebration.replay(2, 812);
        celebration.replay(5, 812);
        expect(celebration.playing).toEqual({ tier: 2, streak: 812 });
    });
});
