import {
    cryptoBalanceStore,
    currentUserStore,
    isCompositeGate,
    isUniquePersonGate,
    type EnhancedAccessGate,
    type EnhancedLeafGate,
    type GateCheckSucceeded,
    type OpenChat,
} from "@client";
import { createSubscriber, SvelteMap, SvelteSet } from "svelte/reactivity";

export type EvaluatedLeafGate = EnhancedLeafGate & {
    satisfied: boolean;
    // the leaf's index in its composite gate, which is what the backend expects as compositeGateIndex
    originalIndex: number;
};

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
    // Re-evaluates the leaves when a balance or the user changes, e.g. a top-up or a Diamond
    // purchase part way through. Both stores emit on subscribe, which is skipped.
    #subscribe = createSubscriber((update) => {
        const unsubs = [cryptoBalanceStore, currentUserStore].map((store) => {
            let first = true;
            return store.subscribe(() => (first ? (first = false) : update()));
        });
        return () => unsubs.forEach((unsub) => unsub());
    });

    constructor(client: Pick<OpenChat, "doesUserMeetAccessGate">, gates: EnhancedAccessGate[]) {
        this.#client = client;
        this.#gates = gates;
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

    /** The current gate's leaves, satisfied ones first */
    get leaves(): EvaluatedLeafGate[] {
        return this.#leaves
            .map((g) => ({ ...g, satisfied: this.#satisfied(g) }))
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
        this.#done.add(leaf.originalIndex);
    }

    addCredential(leaf: EvaluatedLeafGate, credential: string) {
        if (!this.needs(leaf)) return;
        this.#credentials.push(credential);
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
        return () => {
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
        if (isCompositeGate(gate) && gate.operator === "or") {
            this.#compositeGateIndex = this.#leaves.find((g) => this.#satisfied(g))?.originalIndex;
        }
        this.#done.clear();
        this.#index = this.#nextUnmet(this.#index + 1);
        if (this.gate !== undefined) return undefined;
        return {
            credentials: [...this.#credentials],
            paymentApprovals: new Map(this.#paymentApprovals),
            compositeGateIndex: this.#compositeGateIndex,
        };
    }

    #nextUnmet(from: number): number {
        let i = from;
        while (i < this.#gates.length && this.#client.doesUserMeetAccessGate(this.#gates[i])) i++;
        return i;
    }

    #satisfied(leaf: EnhancedLeafGate & { originalIndex: number }): boolean {
        if (this.#done.has(leaf.originalIndex)) return true;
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
