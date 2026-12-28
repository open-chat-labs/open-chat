import { achievementList, achievements, type ChitEvent } from "@client";
import {
    achievementItems,
    achievementsCount,
    earnedAchievementGroup,
    latestAchievements,
    partnerAchievementUrl,
} from "./achievements";

const NOW = 10 * 24 * 60 * 60 * 1000;

describe("the ways to earn", () => {
    const quest = {
        id: 7,
        url: "https://partner.example",
        name: "Partner quest",
        chitReward: 5000,
        expires: BigInt(NOW + 1000),
        budgetExhausted: false,
    };
    const user = { userId: "abc-cai", username: "alice" };
    const logo = (id: number) => `logo ${id}`;
    const entries = achievementList(achievements, new Set(["sent_text"]), [quest], NOW);

    test("put each achievement in its group, with its reward, band and the old UI's name", () => {
        const items = achievementItems(entries, (id) => `name of ${id}`, user, logo);
        expect(items.find((a) => a.id === "sent_text")).toEqual({
            id: "sent_text",
            group: "messaging",
            reward: 700,
            done: true,
            band: "quick",
            label: "name of sent_text",
        });
        expect(items.find((a) => a.id === "referred_1st_user")?.group).toBe("referrals");
        expect(items.find((a) => a.id === "streak_30")).toMatchObject({
            group: "streaks",
            band: "big",
        });
        // a partner's, under its name
        expect(items.find((a) => a.id === "Partner quest")).toMatchObject({
            group: "partners",
            reward: 5000,
            label: "Partner quest",
            logo: "logo 7",
        });
    });

    // #11245 invariant 1
    test("a partner's links to their page until it's done", () => {
        const partners = (earned: string[]) =>
            achievementItems(
                achievementList(achievements, new Set(earned), [quest], NOW),
                (id) => id,
                user,
                logo,
            ).find((a) => a.id === quest.name);
        expect(partners([])?.href).toBe(partnerAchievementUrl(quest, user));
        expect(partners([])?.href).toMatch(/^https:\/\/partner\.example\//);
        expect(partners([quest.name])?.href).toBeUndefined();
    });

    // #11245 invariant 2
    test("a partner's page is told the user's id and username, whatever its address has already", () => {
        const url = new URL(
            partnerAchievementUrl({ url: "https://partner.example/quest?ref=oc#go" }, user)!,
        );
        expect(Object.fromEntries(url.searchParams)).toEqual({
            ref: "oc",
            oc_userid: "abc-cai",
            oc_username: "alice",
        });
        expect(url.hash).toBe("#go");
        expect(partnerAchievementUrl({ url: "javascript:alert(1)" }, user)).toBeUndefined();
        expect(partnerAchievementUrl({ url: "partner" }, user)).toBeUndefined();
    });

    test("count what's left for ChitDialog", () => {
        expect(achievementsCount(entries)).toEqual({
            total: entries.length,
            left: entries.length - 1,
        });
    });
});

describe("the latest achievements", () => {
    const event = (ms: number, reason: ChitEvent["reason"], amount = 500): ChitEvent => ({
        amount,
        timestamp: BigInt(ms),
        reason,
    });

    test("are the achievements earned, newest first, at most the count, claims left out", () => {
        const events = [
            event(1, { kind: "achievement_unlocked", type: "sent_text" }),
            event(2, { kind: "daily_claim" }, 200),
            event(3, { kind: "external_achievement_unlocked", name: "Partner quest" }, 5000),
            event(4, { kind: "achievement_unlocked", type: "set_bio" }),
            event(5, { kind: "achievement_unlocked", type: "set_avatar" }),
        ];
        expect(latestAchievements(events, 3)).toEqual([
            { kind: "internal", id: "set_avatar", amount: 500, at: 5 },
            { kind: "internal", id: "set_bio", amount: 500, at: 4 },
            { kind: "external", name: "Partner quest", amount: 5000, at: 3 },
        ]);
    });

    test("show one seen twice once", () => {
        const twice = [
            event(1, { kind: "achievement_unlocked", type: "sent_text" }),
            event(1, { kind: "achievement_unlocked", type: "sent_text" }),
        ];
        expect(latestAchievements(twice, 4)).toHaveLength(1);
    });
});

describe("an earned achievement's group", () => {
    test("is the dialog's group for one of ours", () => {
        expect(
            earnedAchievementGroup({ kind: "internal", id: "sent_image", amount: 250, at: 0 }),
        ).toBe("messaging");
        expect(
            earnedAchievementGroup({ kind: "internal", id: "streak_30", amount: 5000, at: 0 }),
        ).toBe("streaks");
    });

    test("is partners for a partner's", () => {
        expect(
            earnedAchievementGroup({ kind: "external", name: "Taggr", amount: 100, at: 0 }),
        ).toBe("partners");
    });
});
