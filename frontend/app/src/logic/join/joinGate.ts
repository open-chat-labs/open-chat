import {
    i18nKey,
    isCompositeGate,
    type GateCheckSucceeded,
    type LeafGate,
    type OpenChat,
    type ResourceKey,
} from "@client";
import type { EvaluatedLeafGate, GateEvaluation } from "../access/gateEvaluation.svelte";

// The join gate dialog's answer, recorded on the gates' evaluation (GateEvaluation), one level at a
// time: what the user agreed to pay and confirmed. The amounts approved are the gates' own, never
// the dialog's numbers.

/** What the user chose in the dialog for the gate being evaluated. */
export type GateChoice = {
    /** The `originalIndex` of each payment leaf the user agreed to pay. */
    paid: number[];
    /** The user confirmed they hold a qualifying neuron. */
    neuronConfirmed: boolean;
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
    if (choice.neuronConfirmed && !(any && choice.paid.length > 0)) {
        for (const leaf of leaves) {
            if (leaf.kind === "neuron_gate") evaluation.confirm(leaf);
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

/**
 * What came of verifying a credential the join asks for: verified (recorded on the evaluation, so
 * the join carries it), no Internet Identity linked to the account to verify it with, or the
 * issuer didn't confirm it.
 */
export type CredentialOutcome =
    | { kind: "verified" }
    | { kind: "no_internet_identity" }
    | { kind: "failed" };

/**
 * Verifies a credential requirement with its issuer through the Internet Identity linked to the
 * account (as the old CredentialGateEvaluator did), recording the credential on the evaluation.
 * Until it's recorded the requirement isn't met, so no join is sent for its gate.
 */
export async function verifyCredential(
    client: Pick<OpenChat, "getLinkedIIPrincipal" | "verifyAccessGate">,
    evaluation: GateEvaluation,
    leaf: EvaluatedLeafGate,
): Promise<CredentialOutcome> {
    if (leaf.kind !== "credential_gate") return { kind: "failed" };
    try {
        const iiPrincipal = await client.getLinkedIIPrincipal();
        if (iiPrincipal === undefined) return { kind: "no_internet_identity" };
        const credential = await client.verifyAccessGate(leaf, iiPrincipal);
        if (credential === undefined) return { kind: "failed" };
        evaluation.addCredential(leaf, credential);
        return { kind: "verified" };
    } catch (err) {
        console.warn("Verifying a credential failed", err);
        return { kind: "failed" };
    }
}

/** How the dialog names a requirement it has no row of its own for, and its icon. */
export type Requirement = { label: ResourceKey; detail: ResourceKey | undefined; icon: string };

/**
 * A requirement the join gate dialog shows as the app checked it (met or not): the gates it has no
 * row for (CHIT earned, a credential, locked, referred by a member, an NFT), and a payment on a
 * ledger the registry doesn't carry, which is offered no payment.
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
                detail: i18nKey(leaf.credential.credentialName),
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
