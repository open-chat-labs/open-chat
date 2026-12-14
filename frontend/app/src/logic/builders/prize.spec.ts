import {
    formatTokens,
    newPrizeContent,
    validateTokenInput,
    type EnhancedTokenDetails,
} from "@client";
import type { Translate } from "./payment";
import {
    composerPrize,
    prizeChoices,
    prizeDefaults,
    prizeDistribution,
    prizeDurationIndex,
    prizePricing,
} from "./prize";

const icp = {
    name: "Internet Computer",
    symbol: "ICP",
    ledger: "icp-ledger",
    decimals: 8,
    transferFee: 10_000n,
    balance: 250_000_000n,
} as EnhancedTokenDetails;

// the library's copy as its keys and values, so what's built can be checked
const t: Translate = (key, values) => `${key}${JSON.stringify(values ?? {})}`;

describe("a prize in the builder", () => {
    const content = newPrizeContent(
        {
            chatId: { kind: "group_chat", groupId: "g" },
            ledger: "icp-ledger",
            symbol: "ICP",
            transferFee: 10_000n,
            amount: 229_000_000n,
            winners: 4,
            distribution: "equal",
            durationMs: 7 * 24 * 60 * 60 * 1000,
            diamond: "lifetime",
            minStreak: 30,
            minChitEarned: 0,
            minAccountAgeMs: 90 * 24 * 60 * 60 * 1000,
            excludedUsers: ["u1"],
        },
        1_000,
    );
    if (content === undefined) throw new Error("no prize");

    test("is priced as prizeCosts prices it: every fee on top of the fund, and its least", () => {
        // 1 ICP among 4: the fund's transfer and approval, 4 transfer fees and 5%
        expect(prizePricing(icp, 100_000_000n, 4)).toEqual({ fees: 5_060_000n, min: 4_000_000n });
        expect(prizePricing(icp, 0n, 4).fees).toBe(60_000n);
    });

    // #10812 invariant 2
    test("is priced on the amount exactly, past 2^53 units", () => {
        // its 5% is 617283945061728394 units; through a float it would be 617283945061728358
        const amount = 12_345_678_901_234_567_891n;
        expect(prizePricing(icp, amount, 3)).toEqual({
            // the fund's transfer and approval, 3 transfer fees and 5%
            fees: 10_000n + 10_000n + 30_000n + 617_283_945_061_728_394n,
            min: 3_000_000n,
        });
    });

    test("starts from the split, duration and restrictions last used", () => {
        expect(
            prizeDefaults({
                distribution: "equal",
                durationMs: 30 * 24 * 60 * 60 * 1000,
                diamond: "standard",
                minStreak: 0,
                minChitEarned: 5000,
                minAccountAgeMs: 90 * 24 * 60 * 60 * 1000,
                excludedUsers: ["u1"],
            }),
        ).toEqual({
            even: true,
            dur: 4,
            gates: { diamond: true, chit: true, age: true },
            chit: 5000,
            age: 90,
            excluded: ["u1"],
        });
        expect(prizeDurationIndex(60 * 60 * 1000)).toBe(0);
        // one the dialog doesn't offer: the nearest
        expect(prizeDurationIndex(2 * 24 * 60 * 60 * 1000)).toBe(2);
    });

    test("reads its split from its prizes, which a prize of one winner can't tell", () => {
        const prize = (winners: number, distribution: "equal" | "random", draws: number[]) =>
            newPrizeContent(
                {
                    chatId: { kind: "group_chat", groupId: "g" },
                    ledger: "icp-ledger",
                    symbol: "ICP",
                    transferFee: 10_000n,
                    amount: 100_000_001n,
                    winners,
                    distribution,
                    durationMs: 60 * 60 * 1000,
                    diamond: "none",
                    minStreak: 0,
                    minChitEarned: 0,
                    minAccountAgeMs: 0,
                    excludedUsers: [],
                },
                1_000,
                () => draws.shift() ?? 0.5,
            ) ?? content;
        // two winners: the prizes after the first are just one, so they can't show the split
        expect(prizeDistribution(prize(2, "random", [0.2, 0.7]), "equal")).toBe("random");
        expect(prizeDistribution(prize(2, "equal", []), "random")).toBe("equal");
        expect(prizeDistribution(prize(1, "random", []), "equal")).toBe("equal");
        expect(prizeDistribution(prize(1, "equal", []), "random")).toBe("random");
        expect(composerPrize(prize(2, "random", [0.2, 0.7]), icp, t, "equal")?.even).toBe(false);
    });

    // #11082: what the chip and the PIN prompt say is what's sent
    test("staged, says all of its fund and of what it takes", () => {
        const amount = 123_456_789n;
        const fees = 1_234_567n;
        expect(composerPrize({ ...content, amount, fees }, icp, t)).toMatchObject({
            amountText: "1.23456789 ICP",
            totalText: "1.24691356 ICP",
        });
    });

    test("staged, shows its fund, winners, duration and restrictions, and what it costs", () => {
        expect(composerPrize(content, icp, t)).toMatchObject({
            amountText: "2.29 ICP",
            winners: 4,
            even: true,
            durationMs: 7 * 24 * 60 * 60 * 1000,
            rules: [{ kind: "lifetime" }, { kind: "streak", min: 30 }, { kind: "age", min: 90 }],
            feeText: `${formatTokens(content.fees, 8)} ICP`,
            summary:
                'ui.prizeBuilderDialog.summaryWinners{"count":4} · ui.prizeBuilderDialog.durations.sevenDaysShort{} · ui.prizeBuilderDialog.summaryRules{"count":3}',
        });
    });

    // 5d invariant 3: edited again, the fund reads back exactly, and the choices are kept
    test("is edited from what it holds", () => {
        const prize = composerPrize(content, icp, t);
        expect(prize?.draft).toEqual({
            tok: "icp-ledger",
            amt: "2.29",
            win: "4",
            dur: 3,
            even: true,
            gates: { lifetime: true, streak: true, age: true },
            streak: 30,
            chit: 10000,
            age: 90,
            excluded: ["u1"],
        });
        expect(validateTokenInput(prize?.draft.amt ?? "", 8).amount).toBe(229_000_000n);
        expect(prize === undefined ? undefined : prizeChoices(prize)).toEqual({
            winners: 4,
            distribution: "equal",
            durationMs: 7 * 24 * 60 * 60 * 1000,
            diamond: "lifetime",
            minStreak: 30,
            minChitEarned: 0,
            minAccountAgeMs: 90 * 24 * 60 * 60 * 1000,
            excludedUsers: ["u1"],
        });
    });

    // N9 invariant 5 (#10376): Edit keeps every restriction, a standard Diamond and CHIT too
    test("is edited with its standard Diamond and minimum CHIT", () => {
        const other = newPrizeContent(
            {
                chatId: { kind: "group_chat", groupId: "g" },
                ledger: "icp-ledger",
                symbol: "ICP",
                transferFee: 10_000n,
                amount: 100_000_000n,
                winners: 2,
                distribution: "random",
                durationMs: 60 * 60 * 1000,
                diamond: "standard",
                minStreak: 0,
                minChitEarned: 50_000,
                minAccountAgeMs: 0,
                excludedUsers: [],
            },
            1_000,
        );
        const prize = other === undefined ? undefined : composerPrize(other, icp, t);
        expect(prize === undefined ? undefined : prizeChoices(prize)).toMatchObject({
            diamond: "standard",
            minChitEarned: 50_000,
            minStreak: 0,
            minAccountAgeMs: 0,
        });
    });
});
