// A prize from the composer's Prize builder (both trees): its durations, what it costs, and how
// it's staged in the composer, as the composer's chip shows it and as the builder edits it again.
import {
    formatExactTokens,
    generatePrizes,
    ONE_DAY,
    ONE_HOUR,
    ONE_WEEK,
    PRIZE_FEE_PERCENT,
    prizeCosts,
    type AttachmentContent,
    type PrizeContentInitial,
    type PrizeDiamond,
    type PrizeDistribution,
} from "@client";
import type { Prize, PrizeDraft } from "@openchat/ui/src/lib/types";
import type { PrizeConfig, PrizeForm } from "@src/logic/prize/prizeForm.svelte";
import { nearest, tokenRef, typedAmount, type TokenFacts, type Translate } from "./payment";

/** A prize's durations, in the builders' order, each with its name (its labels' keys). */
export const PRIZE_DURATIONS: [ms: number, key: string][] = [
    [ONE_HOUR, "oneHour"],
    [6 * ONE_HOUR, "sixHours"],
    [ONE_DAY, "oneDay"],
    [ONE_WEEK, "sevenDays"],
    [30 * ONE_DAY, "thirtyDays"],
    [90 * ONE_DAY, "ninetyDays"],
];

/** The index of the dialog's duration nearest `ms`. */
export function prizeDurationIndex(ms: number): number {
    return nearest(
        PRIZE_DURATIONS.map(([d]) => d),
        ms,
    );
}

/**
 * What a prize of `amount` (in the ledger's units, exactly as the dialog holds it) among `winners`
 * costs, as the dialog shows it (`prizeCosts`): every fee on top of the fund, and the least the
 * fund can be, in the same units.
 */
export function prizePricing(
    token: Pick<TokenFacts, "transferFee">,
    amount: bigint,
    winners: number,
): { fees: bigint; min: bigint } {
    const costs = prizeCosts(amount > 0n ? amount : 0n, winners, token.transferFee);
    return { fees: costs.totalFees, min: costs.minAmount };
}

/** The restrictions a prize has, as the dialog's draft holds them. */
export function prizeGates(
    diamond: PrizeDiamond,
    minStreak: number,
    minChitEarned: number,
    minAccountAgeMs: number,
): PrizeDraft["gates"] {
    return {
        ...(diamond === "standard" ? { diamond: true } : {}),
        ...(diamond === "lifetime" ? { lifetime: true } : {}),
        ...(minStreak > 0 ? { streak: true } : {}),
        ...(minChitEarned > 0 ? { chit: true } : {}),
        ...(minAccountAgeMs > 0 ? { age: true } : {}),
    };
}

/** A minimum account age as the dialog holds it, in whole days (at least 1). */
export function ageDays(ms: number): number {
    return Math.max(1, Math.round(ms / ONE_DAY));
}

/** A new prize's starting point in the dialog: the split, duration and restrictions last used. */
export function prizeDefaults(config: PrizeConfig): Partial<PrizeDraft> {
    return {
        even: config.distribution === "equal",
        dur: prizeDurationIndex(config.durationMs),
        gates: prizeGates(
            config.diamond,
            config.minStreak,
            config.minChitEarned,
            config.minAccountAgeMs,
        ),
        ...(config.minStreak > 0 ? { streak: config.minStreak } : {}),
        ...(config.minChitEarned > 0 ? { chit: config.minChitEarned } : {}),
        ...(config.minAccountAgeMs > 0 ? { age: ageDays(config.minAccountAgeMs) } : {}),
        excluded: config.excludedUsers,
    };
}

/** What `PrizeBuilderDialog`'s prize asks for, as `PrizeForm` holds it (its amount aside). */
export function prizeChoices(prize: Prize): PrizeConfig & { winners: number } {
    const rule = (kind: string) => prize.rules.find((r) => r.kind === kind);
    const distribution: PrizeDistribution = prize.even ? "equal" : "random";
    return {
        winners: prize.winners,
        distribution,
        durationMs: prize.durationMs,
        diamond: rule("lifetime") ? "lifetime" : rule("diamond") ? "standard" : "none",
        minStreak: rule("streak")?.min ?? 0,
        minChitEarned: rule("chit")?.min ?? 0,
        minAccountAgeMs: (rule("age")?.min ?? 0) * ONE_DAY,
        excludedUsers: prize.draft.excluded ?? [],
    };
}

/**
 * How a prize's fund was split, from its prizes: even when they're the equal split of its fund
 * (`generatePrizes`'). A prize of one winner can't tell, and is read as `unknown`.
 */
export function prizeDistribution(
    content: PrizeContentInitial,
    unknown: PrizeDistribution,
): PrizeDistribution {
    const winners = content.prizes.length;
    if (winners < 2) return unknown;
    const equal = generatePrizes(content.amount, winners, "equal", content.transfer.feeE8s ?? 0n);
    return content.prizes.every((p, i) => p === equal[i]) ? "equal" : "random";
}

/**
 * A prize staged in the composer, as the composer's chip shows it and as `PrizeBuilderDialog`
 * edits it again: its fund, winners, how long it runs and how many restrictions it has, and what
 * it costs with the fees. Its split is `prizeDistribution`'s, a prize of one winner's read as
 * `distribution` (the one the builder remembers). None for one whose transfer isn't pending.
 */
export function composerPrize(
    content: PrizeContentInitial,
    token: TokenFacts,
    t: Translate,
    distribution: PrizeDistribution = "random",
): Prize | undefined {
    const transfer = content.transfer;
    if (transfer.kind !== "pending") return undefined;
    const winners = content.prizes.length;
    const durationMs = Number(content.endDate) - Number(transfer.createdAtNanos / 1_000_000n);
    const dur = prizeDurationIndex(durationMs);
    const [ms, key] = PRIZE_DURATIONS[dur];
    const even = prizeDistribution(content, distribution) === "equal";
    const diamond: PrizeDiamond = content.lifetimeDiamondOnly
        ? "lifetime"
        : content.diamondOnly
          ? "standard"
          : "none";
    const gates = prizeGates(
        diamond,
        content.streakOnly,
        content.minChitEarned,
        content.minAccountAgeMs,
    );
    const rules: Prize["rules"] = [
        ...(diamond === "standard" ? [{ kind: "diamond" as const }] : []),
        ...(diamond === "lifetime" ? [{ kind: "lifetime" as const }] : []),
        ...(content.minChitEarned > 0
            ? [{ kind: "chit" as const, min: content.minChitEarned }]
            : []),
        ...(content.streakOnly > 0 ? [{ kind: "streak" as const, min: content.streakOnly }] : []),
        ...(content.minAccountAgeMs > 0
            ? [{ kind: "age" as const, min: ageDays(content.minAccountAgeMs) }]
            : []),
    ];
    const short = t(`ui.prizeBuilderDialog.durations.${key}Short`);
    const amountText = formatExactTokens(content.amount, token);
    return {
        token: tokenRef(token),
        amount: content.amount,
        amountText,
        winners,
        even,
        endsIn: short,
        endsInLabel: t(`ui.prizeBuilderDialog.durations.${key}`),
        endsAt: Number(content.endDate),
        durationMs: ms,
        gates: [],
        rules,
        fee: content.fees,
        feeText: formatExactTokens(content.fees, token),
        totalText: formatExactTokens(content.amount + content.fees, token),
        summary: [
            t("ui.prizeBuilderDialog.summaryWinners", { count: winners }),
            short,
            ...(rules.length > 0
                ? [t("ui.prizeBuilderDialog.summaryRules", { count: rules.length })]
                : []),
        ].join(" · "),
        draft: {
            tok: token.ledger,
            amt: typedAmount(content.amount, token.decimals),
            win: String(winners),
            dur,
            even,
            gates,
            streak: content.streakOnly > 0 ? content.streakOnly : 7,
            chit: content.minChitEarned > 0 ? content.minChitEarned : 10000,
            age: content.minAccountAgeMs > 0 ? ageDays(content.minAccountAgeMs) : 30,
            excluded: content.excludedUsers,
        },
    };
}

/**
 * The draft's attachment as the composer's chip shows it, when it's a prize in a token the
 * registry carries (`tokens`, by ledger); none for anything else. A prize of one winner's split
 * reads as `distribution` (the one the builder remembers).
 */
export function stagedPrize(
    content: AttachmentContent | undefined,
    tokens: { get(ledger: string): TokenFacts | undefined },
    t: Translate,
    distribution: PrizeDistribution = "random",
): (Prize & { type: "prize" }) | undefined {
    if (content?.kind !== "prize_content_initial") return undefined;
    const token = tokens.get(content.transfer.ledger);
    const prize = token === undefined ? undefined : composerPrize(content, token, t, distribution);
    return prize === undefined ? undefined : { ...prize, type: "prize" };
}

/**
 * The largest fund `balance` pays for among `winners` with every fee it then costs (the fund's
 * transfer and its approval, a transfer fee a winner and OpenChat's share): the builder's Max.
 */
export function prizeFundMaximum(balance: bigint, winners: number, transferFee: bigint): bigint {
    const fixed = prizeCosts(0n, winners, transferFee).totalFees;
    if (balance <= fixed) return 0n;
    let max = ((balance - fixed) * 100n) / (100n + PRIZE_FEE_PERCENT);
    // OpenChat's share is rounded down, so the estimate can be a unit or two either side
    const fits = (fund: bigint) =>
        fund + prizeCosts(fund, winners, transferFee).totalFees <= balance;
    while (max > 0n && !fits(max)) max -= 1n;
    while (fits(max + 1n)) max += 1n;
    return max;
}

/**
 * Where the Prize builder starts: a staged prize being edited keeps what it holds (the web's reading
 * of it); a new one starts from the settings last used. Either way its length is the builder's
 * nearest and its account age whole days, so the prize attached is the one the builder shows (another
 * tree may have remembered a length the builders don't offer: v2's minutes, a year).
 */
export function prizeStart(form: PrizeForm, staged: Prize | undefined): void {
    if (staged !== undefined) form.choose(prizeChoices(staged));
    form.durationMs = PRIZE_DURATIONS[prizeDurationIndex(form.durationMs)][0];
    form.minAccountAgeMs = form.minAccountAgeMs > 0 ? ageDays(form.minAccountAgeMs) * ONE_DAY : 0;
}
