import {
    walletApprovalFee,
    type DiamondMembershipDuration,
    type DiamondMembershipFees,
    type DiamondMembershipStatus,
    type EnhancedTokenDetails,
} from "@client";
import type { PlanKey } from "@openchat/ui/src/features/components/DiamondContent.svelte";
import {
    diamondPriceE8s,
    membershipEnd,
    walletCostE8s,
} from "@src/logic/diamond/diamondPayment.svelte";
import type { WalletToken } from "@openchat/ui/src/lib/types";

// DiamondDialog's props from the backend's fees, the user's membership and their CHAT and ICP.

const PLAN_DURATIONS: Record<PlanKey, DiamondMembershipDuration> = {
    "1m": "one_month",
    "3m": "three_months",
    "1y": "one_year",
    life: "lifetime",
};

/** The membership length a plan buys. */
export function planDuration(plan: PlanKey): DiamondMembershipDuration {
    return PLAN_DURATIONS[plan];
}

/**
 * When a plan bought now ends, in ms, as the backend will work it out (logic/diamond's
 * `membershipEnd`): from the running membership's end when it's extended. Undefined for lifetime.
 */
export function planEnd(plan: PlanKey, now: number, memberUntil?: number): number | undefined {
    return membershipEnd(planDuration(plan), now, memberUntil);
}

/** An amount in a token's smallest units as whole tokens, for a component that takes numbers. */
export function units(e8s: bigint, decimals: number): number {
    return Number(e8s) / 10 ** decimals;
}

/** The plans for the membership lengths a purchase offers (logic/diamond's `offeredDurations`), shortest first. */
function offeredPlans(offered: DiamondMembershipDuration[]): PlanKey[] {
    return (Object.keys(PLAN_DURATIONS) as PlanKey[]).filter((plan) =>
        offered.includes(PLAN_DURATIONS[plan]),
    );
}

/**
 * Each offered plan's price per token, the backend's own (whole tokens, 8 decimals for CHAT and
 * ICP): the dialog offers only these tokens and plans (one without a price isn't offered), at these
 * prices, and the price sent is looked up again from the fees, never taken from the dialog
 * (logic/diamond).
 */
export function diamondTokenPrices(
    fees: DiamondMembershipFees[],
    offered: DiamondMembershipDuration[],
): Record<string, Partial<Record<PlanKey, number>>> {
    const plans = offeredPlans(offered);
    return Object.fromEntries(
        fees.map((f) => [
            f.token,
            Object.fromEntries(
                plans.flatMap((plan) => {
                    const price = diamondPriceE8s(fees, f.token, PLAN_DURATIONS[plan]);
                    return price === undefined ? [] : [[plan, units(price, 8)]];
                }),
            ),
        ]),
    );
}

/** The dialog's membership props: not a member, a lifetime member, or a member until a date. */
export function diamondMembershipProps(
    status: DiamondMembershipStatus,
):
    | { isDiamond: false }
    | { isDiamond: true; lifetime: true }
    | { isDiamond: true; memberUntil: string } {
    if (status.kind === "lifetime") return { isDiamond: true, lifetime: true };
    if (status.kind === "active") {
        return { isDiamond: true, memberUntil: new Date(Number(status.expiresAt)).toISOString() };
    }
    return { isDiamond: false };
}

/** A member whose membership ends opens straight on the plans, to extend it: on the shortest one offered. */
export function openingPlan(
    status: DiamondMembershipStatus,
    offered: DiamondMembershipDuration[],
): PlanKey | null {
    return status.kind === "active" ? (offeredPlans(offered)[0] ?? null) : null;
}

/**
 * The tokens Diamond can be paid in, as the dialog lists them: their balance and fee in whole tokens,
 * and their logo as the mark's background.
 */
export function diamondWalletTokens(tokens: EnhancedTokenDetails[]): WalletToken[] {
    return tokens.map((t) => {
        const held = units(t.balance, t.decimals);
        return {
            symbol: t.symbol,
            name: t.name,
            mark: "",
            grad: `url("${t.logo}") center / cover`,
            held,
            price: held > 0 && t.dollarBalance !== undefined ? t.dollarBalance / held : 0,
            dp: Math.min(t.decimals, 8),
            fee: units(t.transferFee, t.decimals),
            payable: true,
        };
    });
}

/** The approval a payment from the user's wallet makes before the price is pulled, per token (whole tokens). */
export function diamondApprovalFees(tokens: EnhancedTokenDetails[]): Record<string, number> {
    return Object.fromEntries(
        tokens.map((t) => [t.symbol, units(walletApprovalFee(t.transferFee), t.decimals)]),
    );
}

/**
 * How much each token's balance is short of each plan's price and the approval fee (whole tokens,
 * 0 when it can pay), worked out in e8s (logic/diamond), so the dialog neither compares floating
 * point sums nor shows "Need 0 … more" for a plan it can't pay: a balance of exactly the price and
 * fee can pay.
 */
export function diamondShortfall(
    fees: DiamondMembershipFees[],
    tokens: EnhancedTokenDetails[],
): Record<string, Partial<Record<PlanKey, number>>> {
    const plans = Object.keys(PLAN_DURATIONS) as PlanKey[];
    return Object.fromEntries(
        tokens.map((t) => [
            t.symbol,
            Object.fromEntries(
                plans.flatMap((plan) => {
                    const price = diamondPriceE8s(fees, t.symbol, PLAN_DURATIONS[plan]);
                    if (price === undefined) return [];
                    const short = walletCostE8s(price, t.transferFee) - t.balance;
                    return [[plan, short > 0n ? units(short, t.decimals) : 0]];
                }),
            ),
        ]),
    );
}
