import {
    i18nKey,
    isCompositeGate,
    isPaymentGate,
    type EnhancedAccessGate,
    type GateCheckSucceeded,
    type LeafGate,
    type NeuronGate,
    type ResourceKey,
} from "@client";
import { neuronGateText, type GateLookups } from "../access/gateValues";
import type { EvaluatedLeafGate, GateEvaluation } from "../access/gateEvaluation.svelte";
import { durationParts, ttlDurationId, type DurationUnit } from "../chats/disappearingMessages";

// The join gate dialog's answer, recorded on the gates' evaluation (GateEvaluation), one level at a
// time: what the user agreed to pay and confirmed. The amounts approved are the gates' own, never
// the dialog's numbers.

/** What the user chose in the dialog for the gate being evaluated. */
export type GateChoice = {
    /** The `originalIndex` of each payment leaf the user agreed to pay. */
    paid: number[];
    /** The `originalIndex` of each neuron leaf the user confirmed they hold a neuron for (#11348). */
    neurons: number[];
};

export type GateChoiceResult =
    // the gate isn't met yet: nothing moves on, and nothing of the choice is kept. `balanceShort`:
    // a payment chosen comes out of a balance the gate also asks for, leaving it short.
    // `paymentsShort`: the wallet can't cover a payment chosen alongside the join's other payments
    // on its ledger (GateEvaluation's paymentShortfalls), so nothing is approved or charged
    | { kind: "incomplete"; balanceShort: boolean; paymentsShort: boolean }
    // this level's gate is met, and the next level's is up (a gated channel in a gated community)
    | { kind: "next_level" }
    // every level is met: join with this
    | { kind: "ready"; gateCheck: GateCheckSucceeded };

/**
 * Records the user's choice for the current gate and moves on. An "any" gate takes one way in: a
 * payment if one was chosen, else the neuron confirmed, else the branch already met; GateEvaluation
 * never takes a second payment for a gate once it's met. `approvalFee` is the ledger's transfer fee
 * (undefined for a ledger the registry doesn't carry, whose payment is never approved).
 */
export function recordGateChoice(
    evaluation: GateEvaluation,
    choice: GateChoice,
    approvalFee: (ledger: string) => bigint | undefined,
): GateChoiceResult {
    const gate = evaluation.gate;
    if (gate === undefined)
        return { kind: "incomplete", balanceShort: false, paymentsShort: false };
    const any = isCompositeGate(gate) && gate.operator === "or";
    const leaves = evaluation.leaves;
    const rollBack = evaluation.checkpoint();
    const paidLedgers = new Set<string>();
    const shortfalls = evaluation.paymentShortfalls;

    for (const leaf of leaves) {
        if (leaf.kind !== "payment_gate" || !choice.paid.includes(leaf.originalIndex)) continue;
        const fee = approvalFee(leaf.ledgerCanister);
        if (fee === undefined) continue;
        if (evaluation.needs(leaf) && shortfalls.has(leaf.originalIndex)) {
            rollBack();
            return { kind: "incomplete", balanceShort: false, paymentsShort: true };
        }
        evaluation.approvePayment(leaf, {
            ledger: leaf.ledgerCanister,
            amount: leaf.amount,
            approvalFee: fee,
        });
        paidLedgers.add(leaf.ledgerCanister);
    }
    if (!(any && choice.paid.length > 0)) {
        for (const leaf of leaves) {
            if (leaf.kind === "neuron_gate" && choice.neurons.includes(leaf.originalIndex)) {
                evaluation.confirm(leaf);
            }
        }
    }

    if (!evaluation.complete) {
        const balanceShort = evaluation.leaves.some(
            (l) =>
                l.kind === "token_balance_gate" &&
                !l.satisfied &&
                paidLedgers.has(l.ledgerCanister),
        );
        rollBack();
        return { kind: "incomplete", balanceShort, paymentsShort: false };
    }
    const gateCheck = evaluation.next();
    return gateCheck === undefined ? { kind: "next_level" } : { kind: "ready", gateCheck };
}

/** How the dialog names a requirement it has no row of its own for, and its icon. */
export type Requirement = { label: ResourceKey; detail: ResourceKey | undefined; icon: string };

/**
 * A requirement the join gate dialog shows as the app checked it (met or not): the gates it has no
 * row for (CHIT earned, a credential, locked, referred by a member, an NFT), and a payment on a
 * ledger the registry doesn't carry, which is offered no payment. A credential can't be met: the
 * backend verifies none at present (gated_groups' check_verified_credential_gate), so the row says
 * so and offers nothing.
 */
export function otherRequirement(leaf: EvaluatedLeafGate | LeafGate): Requirement {
    const level = "level" in leaf ? leaf.level : undefined;
    switch (leaf.kind) {
        case "chit_earned_gate":
            return {
                label: i18nKey("access.minimumChitEarned"),
                detail: i18nKey(leaf.minEarned.toLocaleString()),
                icon: "chit",
            };
        case "credential_gate":
            return {
                label: i18nKey("access.credential.label"),
                detail: i18nKey("access.credential.unavailable", {
                    credential: leaf.credential.credentialName,
                }),
                icon: "credential",
            };
        case "locked_gate":
            return {
                label: i18nKey("access.lockedGate"),
                detail: i18nKey("access.lockedGateInfo", undefined, level, true),
                icon: "lock",
            };
        case "referred_by_member_gate":
            return {
                label: i18nKey("access.referredByMember"),
                detail: i18nKey("access.referredByMemberInfo"),
                icon: "invite",
            };
        case "nft_gate":
            return { label: i18nKey("access.nftHolder"), detail: undefined, icon: "nft" };
        case "payment_gate":
            return {
                label: i18nKey("access.payment"),
                detail: i18nKey("access.unknownTokenPayment"),
                icon: "payment",
            };
        case "token_balance_gate":
            return {
                label: i18nKey("access.minimumBalance"),
                detail: i18nKey("access.unknownTokenPayment"),
                icon: "balance",
            };
        default:
            return { label: i18nKey("access.gate"), detail: undefined, icon: "gate" };
    }
}

/**
 * What a neuron requirement asks for: whose neuron, the least stake and dissolve delay when the gate
 * sets them (`limits`), and what the user says by confirming it. The app can't check a neuron, so
 * these words are all the user has to go on. A nervous system the registry doesn't carry has no name
 * or token to show, so there's no `confirm` for it: the view has its own general words.
 */
export function neuronRequirement(
    gate: NeuronGate,
    nervousSystems: GateLookups["nervousSystems"],
): { label: ResourceKey; limits: ResourceKey[]; confirm: ResourceKey | undefined } {
    const token = nervousSystems.get(gate.governanceCanister)?.token;
    const { days, stake } = neuronGateText(gate, { nervousSystems });
    const values = { name: token?.name, amount: stake, symbol: token?.symbol, count: Number(days) };
    const limits: ResourceKey[] = [];
    if (stake !== "") limits.push(i18nKey("native.groupSettings.gates.stakeEntry", values));
    if (days !== "") limits.push(i18nKey("native.groupSettings.gates.delayEntry", values));
    if (token === undefined) {
        return { label: i18nKey("access.neuronHolder"), limits, confirm: undefined };
    }
    const asked =
        stake !== "" ? (days !== "" ? "stakeAndDelay" : "stake") : days !== "" ? "delay" : "any";
    return {
        label: i18nKey("access.tokenNeuronHolder", { token: token.name }),
        limits,
        confirm: i18nKey(`access.confirmNeuron.${asked}`, values),
    };
}

/**
 * How often `gate` is checked again, as a count and a unit in the largest unit that divides it
 * (30 days, 1 week, 12 hours), for words in the app's language. Undefined for a gate that never
 * expires.
 */
export function gatePeriod(
    gate: Pick<EnhancedAccessGate, "expiry">,
): { unit: DurationUnit; count: number } | undefined {
    if (gate.expiry === undefined || gate.expiry <= 0n) return undefined;
    return durationParts(ttlDurationId(gate.expiry));
}

/**
 * What someone is told before paying to join through `gate`: that the payment recurs, and how
 * often. A gate with an expiry is checked again each time it passes, and a payment is met again
 * only by paying again. It covers a payment that stands alone, or in an "all" or an "any" set.
 * Undefined for a gate that never expires, or that asks for no payment.
 */
export function recurringPaymentNotice(gate: EnhancedAccessGate): ResourceKey | undefined {
    const period = gatePeriod(gate);
    const asked = isCompositeGate(gate) ? gate.gates : [gate];
    if (period === undefined || !asked.some(isPaymentGate)) return undefined;
    return i18nKey(`access.recurringPayment.${period.unit}`, { count: period.count });
}

/**
 * What someone joining through `gate` is told of its expiry: that members are checked again, and
 * how often, in the unit that fits the period ("Members are re-checked every 30 days."). The web's
 * join dialog, the native join sheet and its community preview's card say it. Undefined for a gate
 * that never expires.
 */
export function recheckNotice(gate: Pick<EnhancedAccessGate, "expiry">): ResourceKey | undefined {
    const period = gatePeriod(gate);
    return (
        period &&
        i18nKey(`native.community.preview.recheck.${period.unit}`, { count: period.count })
    );
}
