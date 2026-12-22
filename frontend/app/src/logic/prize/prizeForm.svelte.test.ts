import { localUpdates, ONE_DAY, type MessageContext } from "@client";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { prizeFundMaximum, prizeStart } from "../builders/prize";
import {
    DEFAULT_PRIZE_CONFIG,
    parsePrizeConfig,
    PrizeForm,
    type PrizeToken,
} from "./prizeForm.svelte";

const icp: PrizeToken = { ledger: "icp", symbol: "ICP", decimals: 8, transferFee: 10_000n };
const context: MessageContext = { chatId: { kind: "group_chat", groupId: "g" } };

describe("the prize settings remembered", () => {
    test("are read however a tree stored them", () => {
        // the old desktop builder's
        expect(
            parsePrizeConfig(
                JSON.stringify({
                    minChitEarned: 5000,
                    diamond: "lifetime",
                    uniquePersonOnly: true,
                    minStreak: 7,
                    distribution: "equal",
                    duration: "oneWeek",
                }),
            ),
        ).toEqual({
            distribution: "equal",
            durationMs: 7 * ONE_DAY,
            diamond: "lifetime",
            minStreak: 7,
            minChitEarned: 5000,
            // stored before prizes had either: no minimum age, nobody excluded
            minAccountAgeMs: 0,
            excludedUsers: [],
        });
        // the mobile builder's bigint, as JSON.stringify wrote it
        expect(parsePrizeConfig('{"duration":"3600000"}').durationMs).toBe(3_600_000);
        // this module's own
        expect(parsePrizeConfig('{"durationMs":21600000}').durationMs).toBe(21_600_000);
    });

    test("fall back to the defaults where they can't be read", () => {
        expect(parsePrizeConfig("not json")).toEqual(DEFAULT_PRIZE_CONFIG);
        expect(parsePrizeConfig("null")).toEqual(DEFAULT_PRIZE_CONFIG);
        expect(parsePrizeConfig('{"duration":"forever","diamond":"gold","minStreak":-1}')).toEqual(
            DEFAULT_PRIZE_CONFIG,
        );
    });
});

describe("a prize from a builder", () => {
    beforeEach(() => localStorage.removeItem("openchat_prize_config"));
    afterEach(() => {
        localUpdates.draftMessages.delete(context);
        localStorage.removeItem("openchat_prize_config");
    });

    const attached = () => localUpdates.draftMessages.value.get(context)?.attachment;

    // Invariant: the builder remembers the last minimum account age and excluded users
    test("remembers its minimum account age and excluded users for the next prize", () => {
        const form = new PrizeForm();
        form.minAccountAgeMs = 30 * ONE_DAY;
        form.exclude("user1");
        form.exclude("user2");
        form.unexclude("user1");
        expect(form.attachTyped(context, icp, 10_000_000_000n, "2")).toBe("attached");
        const content = attached();
        expect(content).toMatchObject({ minAccountAgeMs: 30 * ONE_DAY, excludedUsers: ["user2"] });

        const next = new PrizeForm();
        expect(next.minAccountAgeMs).toBe(30 * ONE_DAY);
        expect(next.excludedUsers).toEqual(["user2"]);
    });

    // 5d invariant 3
    test("an attached prize amount is the typed amount in the token's smallest unit exactly", () => {
        const form = new PrizeForm();
        expect(form.attachTyped(context, icp, 10_000_000_000n, "2.29")).toBe("attached");
        const content = attached();
        expect(content?.kind === "prize_content_initial" && content.amount).toBe(229_000_000n);
    });

    test("is at least 100 transfer fees a winner, and within the balance with its fees", () => {
        const form = new PrizeForm();
        form.winners = 10;
        // 10 winners: at least 0.1 ICP
        expect(form.attachTyped(context, icp, 10_000_000_000n, "0.09")).toBe("invalid");
        expect(form.attachTyped(context, icp, 10_000_000_000n, "0.1")).toBe("attached");
        // 1 ICP held can't fund a 1 ICP prize with its fees
        expect(form.attachTyped(context, icp, 100_000_000n, "1")).toBe("invalid");
        form.winners = 0;
        expect(form.attachTyped(context, icp, 10_000_000_000n, "1")).toBe("invalid");
    });

    // N9 invariant 2 (#10376): the button a builder pins says why it can't attach, and Max is the
    // most the balance funds with every fee, to the unit
    test("says what keeps it from being attached, and Max is the most the balance funds", () => {
        const form = new PrizeForm();
        form.winners = 10;
        const balance = 100_000_000n;
        expect(form.block(icp, balance, 0n)).toBe("amount");
        expect(form.block(icp, balance, 9_999_999n)).toBe("minimum");
        const max = prizeFundMaximum(balance, 10, icp.transferFee);
        expect(form.block(icp, balance, max)).toBeUndefined();
        expect(form.block(icp, balance, max + 1n)).toBe("balance");
        expect(form.attachTyped(context, icp, balance, String(Number(max) / 1e8))).toBe("attached");
        form.winners = 0;
        expect(form.block(icp, balance, max)).toBe("winners");
    });

    // N9 invariant 6 (#10376), #11249 invariant 2: the prize attached runs for the length the
    // builder shows. The old mobile builder's minutes and year are offered, so they're kept; a
    // length no builder offers starts at the nearest one that is.
    test("starts from the remembered length, and ends after the length shown", () => {
        for (const [remembered, shown] of [
            [60_000, 60_000],
            [365 * ONE_DAY, 365 * ONE_DAY],
            [8 * ONE_DAY, 7 * ONE_DAY],
        ]) {
            localStorage.setItem(
                "openchat_prize_config",
                JSON.stringify({ durationMs: remembered, minAccountAgeMs: 1.4 * ONE_DAY }),
            );
            const form = new PrizeForm();
            prizeStart(form, undefined);
            expect(form.durationMs).toBe(shown);
            expect(form.minAccountAgeMs).toBe(ONE_DAY);
            const content = form.content(context.chatId, icp, 100_000_000n, undefined, 0);
            expect(Number(content?.endDate)).toBe(shown);
        }
    });

    test("never in a DM", () => {
        const dm: MessageContext = { chatId: { kind: "direct_chat", userId: "bob" } };
        expect(new PrizeForm().attachTyped(dm, icp, 10_000_000_000n, "1")).toBe("invalid");
        expect(localUpdates.draftMessages.value.get(dm)?.attachment).toBeUndefined();
    });

    test("remembers its split, duration and restrictions for the next prize", () => {
        const form = new PrizeForm();
        form.distribution = "equal";
        form.durationMs = 6 * 60 * 60 * 1000;
        form.toggleDiamond("lifetime");
        form.minStreak = 30;
        expect(form.attachTyped(context, icp, 10_000_000_000n, "1")).toBe("attached");
        const next = new PrizeForm();
        expect([next.distribution, next.durationMs, next.diamond, next.minStreak]).toEqual([
            "equal",
            6 * 60 * 60 * 1000,
            "lifetime",
            30,
        ]);
        next.toggleDiamond("lifetime");
        expect(next.diamond).toBe("none");
    });
});
