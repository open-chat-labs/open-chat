import { badgeData, badgeKeeper, type BadgeUser } from "./userBadges";

function user(fields: Partial<BadgeUser> = {}): BadgeUser {
    return { diamondStatus: "inactive", streak: 0, totalChitEarned: 0, ...fields };
}

describe("someone's badges", () => {
    test("are none for nobody known", () => {
        expect(badgeData(undefined, false)).toBeNull();
    });

    test("are none without Diamond, a streak of 3 days or 10k CHIT earned", () => {
        expect(badgeData(user({ streak: 2, totalChitEarned: 9_999 }), false)).toBeNull();
    });

    test("are their Diamond membership, active or lifetime", () => {
        expect(badgeData(user({ diamondStatus: "active" }), false)).toEqual({
            diamond: "active",
            streak: 0,
            chit: 0,
        });
        expect(badgeData(user({ diamondStatus: "lifetime" }), false)?.diamond).toBe("lifetime");
    });

    test("are their streak and the CHIT they've earned", () => {
        expect(badgeData(user({ streak: 400, totalChitEarned: 250_000 }), false)).toEqual({
            diamond: "",
            streak: 400,
            chit: 250_000,
        });
    });

    test("leave out the streak and CHIT while the viewer has turned CHIT off", () => {
        expect(badgeData(user({ streak: 400, totalChitEarned: 250_000 }), true)).toBeNull();
        expect(
            badgeData(
                user({ diamondStatus: "active", streak: 400, totalChitEarned: 250_000 }),
                true,
            ),
        ).toEqual({ diamond: "active", streak: 0, chit: 0 });
    });
});

describe("the badge keeper", () => {
    test("gives someone's badges back as they were while they're the same", () => {
        const keep = badgeKeeper();
        const first = keep("a", { diamond: "active", streak: 10, chit: 0 });
        expect(keep("a", { diamond: "active", streak: 10, chit: 0 })).toBe(first);
        expect(keep("a", { diamond: "active", streak: 11, chit: 0 })).toEqual({
            diamond: "active",
            streak: 11,
            chit: 0,
        });
        expect(keep("a", { diamond: "active", streak: 11, chit: 0 })).not.toBe(first);
    });

    test("keeps each person's apart, and none as none", () => {
        const keep = badgeKeeper();
        const a = keep("a", { diamond: "active", streak: 0, chit: 0 });
        expect(keep("b", { diamond: "active", streak: 0, chit: 0 })).not.toBe(a);
        expect(keep("a", null)).toBeNull();
    });
});
