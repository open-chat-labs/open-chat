import type { DiamondMembershipFees, EnhancedTokenDetails } from "@client";
import { offeredDurations } from "@src/logic/diamond/diamondPayment.svelte";
import {
    diamondApprovalFees,
    diamondShortfall,
    diamondMembershipProps,
    diamondTokenPrices,
    diamondWalletTokens,
    openingPlan,
    planDuration,
    planEnd,
} from "./diamond.adapter";

const E8S = 100_000_000n;

const token = (symbol: string, balance: bigint, dollarBalance?: number): EnhancedTokenDetails => ({
    name: symbol === "CHAT" ? "OpenChat" : "Internet Computer",
    symbol,
    ledger: `${symbol}-ledger`,
    index: undefined,
    decimals: 8,
    transferFee: 100_000n,
    logo: `/${symbol}.svg`,
    infoUrl: "",
    transactionUrlFormat: "",
    supportedStandards: [],
    added: 0n,
    enabled: true,
    oneSecEnabled: false,
    evmContractAddresses: [],
    lastUpdated: 0n,
    balance,
    dollarBalance,
    icpBalance: undefined,
    btcBalance: undefined,
    ethBalance: undefined,
    zero: balance === 0n,
    urlFormat: "",
});

describe("the Diamond dialog's props", () => {
    test("prices each plan in each token the backend prices, as whole tokens", () => {
        const fees: DiamondMembershipFees[] = [
            {
                token: "CHAT",
                oneMonth: 15n * E8S,
                threeMonths: 35n * E8S,
                oneYear: 100n * E8S,
                lifetime: 400n * E8S,
            },
            {
                token: "ICP",
                oneMonth: E8S / 2n,
                threeMonths: E8S,
                oneYear: 3n * E8S,
                lifetime: 12n * E8S,
            },
        ];
        expect(diamondTokenPrices(fees, offeredDurations(false))).toEqual({
            CHAT: { "1m": 15, "3m": 35, "1y": 100, life: 400 },
            ICP: { "1m": 0.5, "3m": 1, "1y": 3, life: 12 },
        });
        // #11226 invariant 1: for a lifetime Diamond gate only the lifetime plan has a price, so
        // the dialog offers no other
        expect(diamondTokenPrices(fees, offeredDurations(true))).toEqual({
            CHAT: { life: 400 },
            ICP: { life: 12 },
        });
    });

    test("a plan buys its membership length", () => {
        expect(["1m", "3m", "1y", "life"].map((p) => planDuration(p as "1m"))).toEqual([
            "one_month",
            "three_months",
            "one_year",
            "lifetime",
        ]);
    });

    test("say what the user's membership is, and open a timed member on the plans", () => {
        expect(diamondMembershipProps({ kind: "inactive" })).toEqual({ isDiamond: false });
        expect(diamondMembershipProps({ kind: "lifetime" })).toEqual({
            isDiamond: true,
            lifetime: true,
        });
        const until = Date.UTC(2026, 11, 1);
        const active = {
            kind: "active" as const,
            payInChat: true,
            subscription: "one_month" as const,
            expiresAt: BigInt(until),
        };
        expect(diamondMembershipProps(active)).toEqual({
            isDiamond: true,
            memberUntil: new Date(until).toISOString(),
        });
        expect(openingPlan(active, offeredDurations(false))).toBe("1m");
        expect(openingPlan(active, offeredDurations(true))).toBe("life");
        expect(openingPlan({ kind: "lifetime" }, offeredDurations(false))).toBeNull();
        expect(openingPlan({ kind: "inactive" }, offeredDurations(false))).toBeNull();
    });

    test("list CHAT and ICP with their balance, fee, price and logo, and the approval fee each costs", () => {
        const [chat] = diamondWalletTokens([token("CHAT", 250n * E8S, 50)]);
        expect(chat).toMatchObject({
            symbol: "CHAT",
            held: 250,
            fee: 0.001,
            price: 0.2,
            payable: true,
        });
        expect(chat.grad).toContain("/CHAT.svg");
        expect(diamondWalletTokens([token("ICP", 0n)])[0].price).toBe(0);
        expect(diamondApprovalFees([token("CHAT", 0n), token("ICP", 0n)])).toEqual({
            CHAT: 0.001,
            ICP: 0.001,
        });
    });
});

/** #11484 invariant 1: the lengths are the backend's (diamond_membership.rs), a month a twelfth of 365.25 days */
describe("the end date shown before paying", () => {
    const now = Date.UTC(2026, 11, 28, 12);
    const until = Date.UTC(2027, 0, 28, 12);

    test.each([
        ["1m", 30.4375, "2027-01-27", "2027-02-27"],
        ["3m", 91.3125, "2027-03-29", "2027-04-29"],
        ["1y", 365.25, "2027-12-28", "2028-01-28"],
    ] as const)("%s is %d days, bought or extending", (plan, days, bought, extended) => {
        const length = days * 24 * 60 * 60 * 1000;
        expect(planEnd(plan, now)).toBe(now + length);
        expect(planEnd(plan, now, until)).toBe(until + length);
        const day = (ms?: number) => new Date(ms!).toISOString().slice(0, 10);
        expect([day(planEnd(plan, now)), day(planEnd(plan, now, until))]).toEqual([
            bought,
            extended,
        ]);
    });

    test("there's none for lifetime", () => {
        expect(planEnd("life", now)).toBeUndefined();
        expect(planEnd("life", now, until)).toBeUndefined();
    });
});

describe("how much a token is short of each plan", () => {
    test("is worked out in e8s with the approval fee: exactly the price and fee can pay, 1 e8 less is short by 1 e8", () => {
        const fees: DiamondMembershipFees[] = [
            {
                token: "ICP",
                oneMonth: E8S / 10n,
                threeMonths: E8S,
                oneYear: 2n * E8S,
                lifetime: 9n * E8S,
            },
        ];
        // 0.1 ICP and the 0.0001 approval fee, exactly: a 0.1 + 0.0001 float sum would say otherwise
        const exact = token("ICP", E8S / 10n + 100_000n);
        expect(diamondShortfall(fees, [exact]).ICP).toEqual({
            "1m": 0,
            "3m": 0.9,
            "1y": 1.9,
            life: 8.9,
        });
        // never "Need 0 more" for a plan it can't pay: 1 e8 short is 0.00000001
        expect(diamondShortfall(fees, [token("ICP", E8S / 10n + 99_999n)]).ICP?.["1m"]).toBe(1e-8);
        // a token the backend doesn't price has no plans
        expect(diamondShortfall(fees, [token("CHAT", 1000n * E8S)]).CHAT).toEqual({});
    });
});
