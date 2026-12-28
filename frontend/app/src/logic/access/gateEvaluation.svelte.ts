import {
    cryptoBalanceStore,
    currentUserStore,
    isBalanceGate,
    isCompositeGate,
    isUniquePersonGate,
    type EnhancedAccessGate,
    type EnhancedLeafGate,
    type GateCheckFailedReason,
    type GateCheckSucceeded,
    type GateChecksByLevel,
    type LeafGate,
    type OpenChat,
} from "@client";
import { createSubscriber, SvelteMap, SvelteSet } from "svelte/reactivity";

export type EvaluatedLeafGate = EnhancedLeafGate & {
    satisfied: boolean;
    // the leaf's index in its composite gate, which is what the backend expects as compositeGateIndex
    originalIndex: number;
    // the backend refused the join for this requirement (GateEvaluation's `refusal`), so it isn't
    // satisfied, whatever the app's own figures say
    refused?: boolean;
};

// The requirements each reason the backend refuses a join for names
const REFUSED: Record<GateCheckFailedReason, LeafGate["kind"][]> = {
    not_diamond: ["diamond_gate"],
    not_lifetime_diamond: ["lifetime_diamond_gate"],
    no_sns_neuron_found: ["neuron_gate"],
    dissolve_delay_not_met: ["neuron_gate"],
    min_stake_not_met: ["neuron_gate"],
    payment_failed: ["payment_gate"],
    insufficient_balance: ["token_balance_gate"],
    failed_verified_credential_check: ["credential_gate"],
    no_unique_person_proof: ["unique_person_gate"],
    locked: ["locked_gate"],
    not_referred_by_member: ["referred_by_member_gate"],
    chit_earned_too_low: ["chit_earned_gate"],
};

/** Whether the backend's reason for refusing a join (`refusal`) names this requirement. */
export function refusedBy(
    leaf: { kind: LeafGate["kind"] },
    refusal: GateCheckFailedReason | undefined,
): boolean {
    return refusal !== undefined && REFUSED[refusal].includes(leaf.kind);
}

/**
 * Whether a refusal names any requirement of the gates a join asks for that the user is shown
 * (not unique person, which is hidden): without one there's nothing to mark unmet.
 */
export function refusalNamesRequirement(
    gates: EnhancedAccessGate[],
    refusal: GateCheckFailedReason,
): boolean {
    return gates.some((gate) => gateLeaves(gate).some((leaf) => refusedBy(leaf, refusal)));
}

/**
 * Which plans Diamond bought from a join offers: lifetime alone, when the join asks for it and a
 * membership that ends would leave it unmet (#11226), else every plan. `lifetime_accepted`: every
 * plan, though a later gate takes lifetime Diamond as one of its ways in, which the user is told
 * (#11264).
 */
export type DiamondOffer = "every_plan" | "lifetime_accepted" | "lifetime_only";

/** Whether a requirement lets in someone without lifetime Diamond: the backend refuses these two always */
function otherWayIn({ kind }: LeafGate): boolean {
    return !["lifetime_diamond_gate", "locked_gate", "credential_gate"].includes(kind);
}

/** Whether a gate takes lifetime Diamond: not at all, as one of several ways in, or no other way. */
function lifetimeDiamond(gate: EnhancedAccessGate): "no" | "accepted" | "required" {
    const leaves = gateLeaves(gate);
    const lifetime = leaves.filter((l) => l.kind === "lifetime_diamond_gate");
    if (lifetime.length === 0) return "no";
    const any = isCompositeGate(gate) && gate.operator === "or";
    return any && leaves.some(otherWayIn) ? "accepted" : "required";
}

/**
 * Walks the user through the gates they must meet before a join, one gate per level (community, then channel),
 * and collects the credentials and payment approvals to send with the join. Both trees render it.
 */
export class GateEvaluation {
    #client: Pick<OpenChat, "doesUserMeetAccessGate">;
    #gates: EnhancedAccessGate[];
    #index = $state(0);
    // originalIndex of the current gate's leaves the user has satisfied in this evaluation
    #done = new SvelteSet<number>();
    #credentials: string[] = [];
    #paymentApprovals = new SvelteMap<string, { amount: bigint; approvalFee: bigint }>();
    #compositeGateIndex: number | undefined;
    // what each level done so far was met with, and what has been collected for the current one
    #levels: GateChecksByLevel = {};
    #level = collected();
    // why the backend refused the join last time, until the user checks again (clearRefusal)
    #refusal = $state<GateCheckFailedReason | undefined>();
    // Re-evaluates the leaves when a balance or the user changes, e.g. a top-up or a Diamond
    // purchase part way through. Both stores emit on subscribe, which is skipped.
    #subscribe = createSubscriber((update) => {
        const unsubs = [cryptoBalanceStore, currentUserStore].map((store) => {
            let first = true;
            return store.subscribe(() => (first ? (first = false) : update()));
        });
        return () => unsubs.forEach((unsub) => unsub());
    });

    /**
     * `refusal`: why the backend refused this join, when it did. The requirements it names aren't
     * satisfied (`refused` leaves), and a gate with one is evaluated even if the app finds it met.
     */
    constructor(
        client: Pick<OpenChat, "doesUserMeetAccessGate">,
        gates: EnhancedAccessGate[],
        refusal?: GateCheckFailedReason,
    ) {
        this.#client = client;
        this.#gates = gates;
        this.#refusal = refusal;
        this.#index = this.#nextUnmet(0);
    }

    /** The gate being evaluated, or undefined once every gate is done */
    get gate(): EnhancedAccessGate | undefined {
        return this.#gates[this.#index];
    }

    #leaves = $derived.by(() => {
        const gate = this.gate;
        return gate === undefined ? [] : gateLeaves(gate);
    });

    /**
     * The plans for Diamond bought from a requirement of the gate under way (its leaf's
     * `originalIndex`). In an "any" gate each requirement is a way in by itself, so the one
     * pressed decides; a later gate counts only when it takes nothing but lifetime.
     */
    diamondOffer(originalIndex: number): DiamondOffer {
        const pressed = this.#leaves.find((l) => l.originalIndex === originalIndex);
        const [current, ...later] = this.#gates.slice(this.#index).map(lifetimeDiamond);
        if (
            pressed?.kind === "lifetime_diamond_gate" ||
            current === "required" ||
            later.includes("required")
        ) {
            return "lifetime_only";
        }
        return later.includes("accepted") ? "lifetime_accepted" : "every_plan";
    }

    /** The current gate's leaves, satisfied ones first */
    get leaves(): EvaluatedLeafGate[] {
        return this.#leaves
            .map((g) => ({ ...g, satisfied: this.#satisfied(g), refused: this.#refused(g) }))
            .toSorted((a, b) => Number(b.satisfied) - Number(a.satisfied));
    }

    get satisfiedCount(): number {
        return this.leaves.filter((g) => g.satisfied).length;
    }

    get complete(): boolean {
        const gate = this.gate;
        if (gate === undefined) return false;
        return isCompositeGate(gate) && gate.operator === "or"
            ? this.satisfiedCount >= 1
            : this.satisfiedCount === this.leaves.length;
    }

    /**
     * Whether the user still has to satisfy this leaf. Once the leaf, or the gate it belongs to, is satisfied nothing
     * more is collected for it, so the user never pays twice for one gate or for a second branch of an "or" gate.
     */
    needs(leaf: EvaluatedLeafGate): boolean {
        return !this.complete && !this.#done.has(leaf.originalIndex);
    }

    /** The user checks again (fresh balances, a Diamond membership): the refusal no longer stands. */
    clearRefusal(): void {
        this.#refusal = undefined;
    }

    balanceAfterCurrentCommitments(ledger: string, balance: bigint): bigint {
        return balance - (this.#paymentApprovals.get(ledger)?.amount ?? 0n);
    }

    /**
     * How far the wallet falls short of each of the current gate's payments (`paymentShortfalls`),
     * counting the payments approved at an earlier level against the balance.
     */
    get paymentShortfalls(): Map<number, bigint> {
        const gate = this.gate;
        if (gate === undefined) return new Map();
        this.#subscribe();
        return paymentShortfalls(gate, this.leaves, (ledger) =>
            this.balanceAfterCurrentCommitments(ledger, cryptoBalanceStore.value.get(ledger) ?? 0n),
        );
    }

    /**
     * How far the wallet falls short of each of the current gate's payments (`paymentShortfalls`)
     * and balance requirements (`balanceShortfalls`: a balance counts what the join pays from its
     * ledger), by the leaf's originalIndex.
     */
    get shortfalls(): Map<number, bigint> {
        const gate = this.gate;
        if (gate === undefined) return new Map();
        this.#subscribe();
        return gateShortfalls(gate, this.leaves, (ledger) =>
            this.balanceAfterCurrentCommitments(ledger, cryptoBalanceStore.value.get(ledger) ?? 0n),
        );
    }

    approvePayment(
        leaf: EvaluatedLeafGate,
        { ledger, amount, approvalFee }: { ledger: string; amount: bigint; approvalFee: bigint },
    ) {
        if (!this.needs(leaf)) return;
        // A second payment on the same ledger adds to the approval, which only carries one fee
        const existing = this.#paymentApprovals.get(ledger);
        this.#paymentApprovals.set(ledger, {
            amount: (existing?.amount ?? 0n) + amount,
            approvalFee: existing?.approvalFee ?? approvalFee,
        });
        const atLevel = this.#level.paymentApprovals.get(ledger);
        this.#level.paymentApprovals.set(ledger, {
            amount: (atLevel?.amount ?? 0n) + amount,
            approvalFee: atLevel?.approvalFee ?? approvalFee,
        });
        this.#done.add(leaf.originalIndex);
    }

    addCredential(leaf: EvaluatedLeafGate, credential: string) {
        if (!this.needs(leaf)) return;
        this.#credentials.push(credential);
        this.#level.credentials.push(credential);
        this.#done.add(leaf.originalIndex);
    }

    /** The user confirms a gate only the backend can check, e.g. holding a neuron */
    confirm(leaf: EvaluatedLeafGate) {
        if (!this.needs(leaf)) return;
        this.#done.add(leaf.originalIndex);
    }

    /**
     * Where the evaluation stands (the gate, and what has been collected so far), to put back with
     * the function returned: a choice that doesn't meet the gate, or a join that doesn't go
     * through, leaves nothing behind (no approval, no leaf marked done, no gate moved past).
     */
    checkpoint(): () => void {
        const index = this.#index;
        const compositeGateIndex = this.#compositeGateIndex;
        const done = [...this.#done];
        const credentials = [...this.#credentials];
        const approvals = [...this.#paymentApprovals];
        const levels = this.#levels;
        const level = collected(this.#level);
        return () => {
            this.#levels = levels;
            this.#level = collected(level);
            this.#index = index;
            this.#compositeGateIndex = compositeGateIndex;
            this.#done.clear();
            done.forEach((i) => this.#done.add(i));
            this.#credentials = credentials;
            this.#paymentApprovals.clear();
            approvals.forEach(([ledger, approval]) => this.#paymentApprovals.set(ledger, approval));
        };
    }

    /**
     * Moves on from the current gate once it is complete. Returns what to send with the join after the last gate,
     * otherwise undefined.
     */
    next(): GateCheckSucceeded | undefined {
        const gate = this.gate;
        if (gate === undefined || !this.complete) return undefined;
        let compositeGateIndex: number | undefined;
        if (isCompositeGate(gate) && gate.operator === "or") {
            compositeGateIndex = this.#leaves.find((g) => this.#satisfied(g))?.originalIndex;
            this.#compositeGateIndex = compositeGateIndex;
        }
        this.#levels = { ...this.#levels, [gate.level]: { ...this.#level, compositeGateIndex } };
        this.#level = collected();
        this.#done.clear();
        this.#index = this.#nextUnmet(this.#index + 1);
        if (this.gate !== undefined) return undefined;
        return {
            credentials: [...this.#credentials],
            paymentApprovals: new Map(this.#paymentApprovals),
            compositeGateIndex: this.#compositeGateIndex,
        };
    }

    /**
     * What each level is met with, to join them one at a time (`joinCommunityThenChannel`), where
     * `next` has it all together. An "any" gate passed over because the user meets it already
     * names the way in they meet, so its join can't take a payment instead.
     */
    get checksByLevel(): GateChecksByLevel {
        const checks = { ...this.#levels };
        for (const gate of this.#gates) {
            if (checks[gate.level] !== undefined) continue;
            const met =
                isCompositeGate(gate) && gate.operator === "or"
                    ? gateLeaves(gate)
                          .filter((leaf) => this.#client.doesUserMeetAccessGate(leaf))
                          // an earlier level's payment can leave a balance short
                          .toSorted(
                              (a, b) => Number(isBalanceGate(a)) - Number(isBalanceGate(b)),
                          )[0]
                    : undefined;
            checks[gate.level] = {
                ...collected(),
                compositeGateIndex: met?.originalIndex,
            };
        }
        return checks;
    }

    #nextUnmet(from: number): number {
        let i = from;
        while (
            i < this.#gates.length &&
            !gateLeaves(this.#gates[i]).some((leaf) => refusedBy(leaf, this.#refusal)) &&
            this.#client.doesUserMeetAccessGate(this.#gates[i])
        )
            i++;
        return i;
    }

    // refused, until the user satisfies it here (a credential verified …)
    #refused(leaf: EnhancedLeafGate & { originalIndex: number }): boolean {
        return !this.#done.has(leaf.originalIndex) && refusedBy(leaf, this.#refusal);
    }

    #satisfied(leaf: EnhancedLeafGate & { originalIndex: number }): boolean {
        if (this.#done.has(leaf.originalIndex)) return true;
        if (this.#refused(leaf)) return false;
        this.#subscribe();
        if (leaf.kind === "token_balance_gate") {
            const balance = cryptoBalanceStore.value.get(leaf.ledgerCanister) ?? 0n;
            return (
                this.balanceAfterCurrentCommitments(leaf.ledgerCanister, balance) >= leaf.minBalance
            );
        }
        return this.#client.doesUserMeetAccessGate(leaf);
    }
}

// what a level is met with: nothing yet, or a copy of `from`
function collected(
    from: Pick<GateCheckSucceeded, "credentials" | "paymentApprovals"> = {
        credentials: [],
        paymentApprovals: new Map(),
    },
): Pick<GateCheckSucceeded, "credentials" | "paymentApprovals"> {
    return {
        credentials: [...from.credentials],
        paymentApprovals: new Map(from.paymentApprovals),
    };
}

/**
 * A gate's requirements, one per leaf, in the gate's order, without unique person (DecideAI
 * verification is suspended, so it's hidden). `originalIndex` is the leaf's place in its composite
 * gate, taken before the filtering, so compositeGateIndex still maps to the real gate.
 */
export function gateLeaves(
    gate: EnhancedAccessGate,
): (EnhancedLeafGate & { originalIndex: number })[] {
    const leaves = isCompositeGate(gate)
        ? gate.gates.map((g, i) => ({
              ...g,
              level: gate.level,
              collectionName: gate.collectionName,
              expiry: gate.expiry,
              originalIndex: i,
          }))
        : [{ ...gate, originalIndex: 0 }];
    return leaves.filter((g) => !isUniquePersonGate(g));
}

/**
 * How far the wallet falls short of each of a gate's payments still to make, by the leaf's
 * originalIndex; a payment it can make isn't in it. `available` is what a ledger's balance has
 * left for this gate. The payments a join takes from one ledger come out of one balance, so an
 * "all" gate's payments on a ledger are counted together. A payment's amount covers its own fees
 * (the approval's and the transfer's), so their sum is what the join costs.
 */
export function paymentShortfalls(
    gate: EnhancedAccessGate,
    leaves: EvaluatedLeafGate[],
    available: (ledger: string) => bigint,
): Map<number, bigint> {
    const any = isCompositeGate(gate) && gate.operator === "or";
    const payments = leaves.filter(
        (l): l is Extract<EvaluatedLeafGate, { kind: "payment_gate" }> =>
            l.kind === "payment_gate" && !l.satisfied,
    );
    const owed = new Map<string, bigint>();
    for (const p of payments) {
        owed.set(p.ledgerCanister, (owed.get(p.ledgerCanister) ?? 0n) + p.amount);
    }
    const shortfalls = new Map<number, bigint>();
    for (const p of payments) {
        const needed = any ? p.amount : (owed.get(p.ledgerCanister) ?? 0n);
        const left = available(p.ledgerCanister);
        if (needed > left) shortfalls.set(p.originalIndex, needed - left);
    }
    return shortfalls;
}

/** A gate's payment and balance shortfalls together, by the leaf's originalIndex. */
export function gateShortfalls(
    gate: EnhancedAccessGate,
    leaves: EvaluatedLeafGate[],
    available: (ledger: string) => bigint,
): Map<number, bigint> {
    return new Map([
        ...paymentShortfalls(gate, leaves, available),
        ...balanceShortfalls(gate, leaves, available),
    ]);
}

/**
 * How far each of a gate's balance requirements is short, by the leaf's originalIndex; one the
 * wallet meets isn't in it. `available` is what a ledger's balance has left for this gate (after
 * an earlier level's payments). An "all" gate's payments still to make come out of the same
 * balance, so they're counted against it; in an "any" gate the balance is a way in of its own,
 * with nothing paid.
 */
export function balanceShortfalls(
    gate: EnhancedAccessGate,
    leaves: EvaluatedLeafGate[],
    available: (ledger: string) => bigint,
): Map<number, bigint> {
    const any = isCompositeGate(gate) && gate.operator === "or";
    const paying = new Map<string, bigint>();
    if (!any) {
        for (const l of leaves) {
            if (l.kind !== "payment_gate" || l.satisfied) continue;
            paying.set(l.ledgerCanister, (paying.get(l.ledgerCanister) ?? 0n) + l.amount);
        }
    }
    const shortfalls = new Map<number, bigint>();
    for (const l of leaves) {
        if (l.kind !== "token_balance_gate") continue;
        const left = available(l.ledgerCanister) - (paying.get(l.ledgerCanister) ?? 0n);
        if (left < l.minBalance) shortfalls.set(l.originalIndex, l.minBalance - left);
    }
    return shortfalls;
}
