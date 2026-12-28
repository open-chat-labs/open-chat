import {
    cryptoBalanceStore,
    type AccessGate,
    type EnhancedAccessGate,
    type LeafGate,
    type PaymentGate,
} from "@client";
import { afterEach, describe, expect, test } from "vitest";
import { GateEvaluation, refusalNamesRequirement } from "./gateEvaluation.svelte";

const ledger = "ryjl3-tyaaa-aaaaa-aaaba-cai";

// Payment and credential gates always need the user, as they do in the client
const client = { doesUserMeetAccessGate: () => false };

function payment(amount: bigint): PaymentGate {
    return { kind: "payment_gate", ledgerCanister: ledger, amount, fee: 10n };
}

const credential: LeafGate = {
    kind: "credential_gate",
    credential: {
        credentialName: "c",
        issuerCanisterId: "i",
        issuerOrigin: "o",
        credentialType: "t",
    },
};

function enhanced(
    gate: AccessGate,
    level: "community" | "channel" = "community",
): EnhancedAccessGate {
    return { ...gate, level, collectionName: "c", expiry: undefined };
}

function leaf(evaluation: GateEvaluation, kind: LeafGate["kind"]) {
    const found = evaluation.leaves.find((g) => g.kind === kind);
    if (found === undefined) throw new Error(`no ${kind} leaf`);
    return found;
}

describe("evaluating access gates", () => {
    afterEach(() => cryptoBalanceStore.setBalance(ledger, 0n));

    test("payments on the same ledger are sent as one approval with a single fee", () => {
        const evaluation = new GateEvaluation(client, [
            enhanced(payment(100n)),
            enhanced(payment(50n), "channel"),
        ]);

        const approval = { ledger, approvalFee: 10n };
        evaluation.approvePayment(leaf(evaluation, "payment_gate"), { ...approval, amount: 100n });
        expect(evaluation.next()).toBeUndefined();
        // the channel's payment is not satisfied by the community's
        expect(leaf(evaluation, "payment_gate").satisfied).toBe(false);
        evaluation.approvePayment(leaf(evaluation, "payment_gate"), { ...approval, amount: 50n });

        expect(evaluation.next()?.paymentApprovals).toEqual(
            new Map([[ledger, { amount: 150n, approvalFee: 10n }]]),
        );
    });

    test("an 'or' gate sends the index of the branch the user satisfied, counting hidden unique person branches", () => {
        const evaluation = new GateEvaluation(client, [
            enhanced({
                kind: "composite_gate",
                operator: "or",
                gates: [{ kind: "unique_person_gate" }, credential, payment(100n)],
            }),
        ]);
        expect(evaluation.leaves.map((g) => g.kind)).toEqual(["credential_gate", "payment_gate"]);

        evaluation.approvePayment(leaf(evaluation, "payment_gate"), {
            ledger,
            amount: 100n,
            approvalFee: 10n,
        });

        expect(evaluation.next()?.compositeGateIndex).toBe(2);
    });

    test("an 'or' gate sends the approval for one branch only", () => {
        const otherLedger = "mxzaz-hqaaa-aaaar-qaada-cai";
        const evaluation = new GateEvaluation(client, [
            enhanced({
                kind: "composite_gate",
                operator: "or",
                gates: [payment(100n), { ...payment(50n), ledgerCanister: otherLedger }],
            }),
        ]);
        const [first, second] = evaluation.leaves;

        evaluation.approvePayment(first, { ledger, amount: 100n, approvalFee: 10n });
        evaluation.approvePayment(second, { ledger: otherLedger, amount: 50n, approvalFee: 10n });

        expect(evaluation.next()?.paymentApprovals).toEqual(
            new Map([[ledger, { amount: 100n, approvalFee: 10n }]]),
        );
    });

    test("approving the same payment gate twice sends it once", () => {
        const evaluation = new GateEvaluation(client, [
            enhanced({
                kind: "composite_gate",
                operator: "and",
                gates: [payment(100n), credential],
            }),
        ]);
        const approval = { ledger, amount: 100n, approvalFee: 10n };

        evaluation.approvePayment(leaf(evaluation, "payment_gate"), approval);
        evaluation.approvePayment(leaf(evaluation, "payment_gate"), approval);
        evaluation.addCredential(leaf(evaluation, "credential_gate"), "jwt");

        expect(evaluation.next()?.paymentApprovals).toEqual(
            new Map([[ledger, { amount: 100n, approvalFee: 10n }]]),
        );
    });

    test("a balance gate counts payments the user already approved in this evaluation", () => {
        cryptoBalanceStore.setBalance(ledger, 100n);
        const evaluation = new GateEvaluation(client, [
            enhanced({
                kind: "composite_gate",
                operator: "and",
                gates: [
                    payment(60n),
                    { kind: "token_balance_gate", ledgerCanister: ledger, minBalance: 50n },
                ],
            }),
        ]);
        expect(leaf(evaluation, "token_balance_gate").satisfied).toBe(true);

        evaluation.approvePayment(leaf(evaluation, "payment_gate"), {
            ledger,
            amount: 60n,
            approvalFee: 10n,
        });

        expect(leaf(evaluation, "token_balance_gate").satisfied).toBe(false);
        expect(evaluation.complete).toBe(false);
        expect(evaluation.next()).toBeUndefined();
    });

    test("an 'and' gate sends nothing until every leaf is satisfied, then sends what the user produced", () => {
        const evaluation = new GateEvaluation(client, [
            enhanced({
                kind: "composite_gate",
                operator: "and",
                gates: [payment(100n), credential],
            }),
        ]);

        evaluation.approvePayment(leaf(evaluation, "payment_gate"), {
            ledger,
            amount: 100n,
            approvalFee: 10n,
        });
        expect(evaluation.complete).toBe(false);
        expect(evaluation.next()).toBeUndefined();

        evaluation.addCredential(leaf(evaluation, "credential_gate"), "jwt");
        expect(evaluation.next()).toEqual({
            credentials: ["jwt"],
            paymentApprovals: new Map([[ledger, { amount: 100n, approvalFee: 10n }]]),
            compositeGateIndex: undefined,
        });
    });
});

// #11454: a community and its channel are joined one after the other, each with its own check
describe("what each level is met with", () => {
    const anyOf = (level: "community" | "channel", ...gates: LeafGate[]) =>
        enhanced({ kind: "composite_gate", operator: "or", gates }, level);

    test("#11454 invariant 1: each level has the payment picked for it, on one ledger too", () => {
        const evaluation = new GateEvaluation(client, [
            anyOf("community", payment(20n), payment(200n)),
            anyOf("channel", payment(300n), payment(30n)),
        ]);
        const pick = (amount: bigint) => {
            const picked = evaluation.leaves.find(
                (l) => l.kind === "payment_gate" && l.amount === amount,
            );
            if (picked === undefined) throw new Error(`no payment of ${amount}`);
            evaluation.approvePayment(picked, { ledger, amount, approvalFee: 10n });
            return evaluation.next();
        };
        const check = (amount: bigint, compositeGateIndex: number) => ({
            credentials: [],
            paymentApprovals: new Map([[ledger, { amount, approvalFee: 10n }]]),
            compositeGateIndex,
        });

        pick(200n);
        // a join that doesn't go through puts the channel's level back, to pick again
        const putBack = evaluation.checkpoint();
        pick(30n);
        putBack();
        pick(300n);

        expect(evaluation.checksByLevel).toEqual({
            community: check(200n, 1),
            channel: check(300n, 0),
        });
    });

    test("#11454 invariant 1: two payments in one token at a level are approved together", () => {
        const evaluation = new GateEvaluation(client, [
            enhanced({
                kind: "composite_gate",
                operator: "and",
                gates: [payment(100n), payment(50n)],
            }),
            enhanced(payment(30n), "channel"),
        ]);
        const pay = (...amounts: bigint[]) => {
            for (const amount of amounts) {
                const due = evaluation.leaves.find(
                    (l) => l.kind === "payment_gate" && l.amount === amount,
                );
                if (due === undefined) throw new Error(`no payment of ${amount}`);
                evaluation.approvePayment(due, { ledger, amount, approvalFee: 10n });
            }
            evaluation.next();
        };

        pay(100n, 50n);
        pay(30n);

        const { community, channel } = evaluation.checksByLevel;
        expect(community?.paymentApprovals.get(ledger)?.amount).toBe(150n);
        expect(channel?.paymentApprovals.get(ledger)?.amount).toBe(30n);
    });

    test("#11454 invariant 2: an 'any' gate met already names the way in, so no payment is taken for it", () => {
        const diamond = { doesUserMeetAccessGate: (g: AccessGate) => g.kind !== "payment_gate" };
        const evaluation = new GateEvaluation(diamond, [
            enhanced(payment(100n)),
            anyOf(
                "channel",
                payment(50n),
                { kind: "token_balance_gate", ledgerCanister: ledger, minBalance: 1n },
                { kind: "diamond_gate" },
            ),
        ]);
        // the channel's gate is passed over
        evaluation.approvePayment(leaf(evaluation, "payment_gate"), {
            ledger,
            amount: 100n,
            approvalFee: 10n,
        });
        expect(evaluation.next()).toBeDefined();

        // Diamond rather than the balance, which the community's payment may leave short
        expect(evaluation.checksByLevel.channel).toEqual({
            credentials: [],
            paymentApprovals: new Map(),
            compositeGateIndex: 2,
        });
    });
});

describe("Diamond bought for a join", () => {
    const diamond: LeafGate = { kind: "diamond_gate" };
    const lifetime: LeafGate = { kind: "lifetime_diamond_gate" };
    const neededFrom = (row: number, ...gates: EnhancedAccessGate[]) =>
        new GateEvaluation(client, gates).diamondOffer(row) === "lifetime_only";
    const needed = (...gates: EnhancedAccessGate[]) => neededFrom(0, ...gates);

    test("#11226 invariant 3: has to be lifetime when a gate still to meet asks for lifetime Diamond", () => {
        expect(needed(enhanced(diamond))).toBe(false);
        expect(needed(enhanced(lifetime))).toBe(true);
        // beside other requirements, and at the level after the one showing
        expect(
            needed(
                enhanced({ kind: "composite_gate", operator: "and", gates: [diamond, lifetime] }),
            ),
        ).toBe(true);
        // as one of several ways in: the Diamond row there is still the lifetime one
        expect(
            needed(
                enhanced({
                    kind: "composite_gate",
                    operator: "or",
                    gates: [lifetime, payment(1n)],
                }),
            ),
        ).toBe(true);
        expect(needed(enhanced(diamond), enhanced(lifetime, "channel"))).toBe(true);
    });

    test("#11264 invariants 1 and 2: in an 'any' gate with both, the requirement pressed decides", () => {
        const either = enhanced({
            kind: "composite_gate",
            operator: "or",
            gates: [lifetime, diamond],
        });
        expect(neededFrom(1, either)).toBe(false);
        expect(neededFrom(0, either)).toBe(true);
        // a later level that asks for lifetime still needs it, whichever is pressed
        expect(neededFrom(1, either, enhanced(lifetime, "channel"))).toBe(true);
    });

    test("#11264 invariants 3 and 4: a later gate that takes lifetime or something else leaves every plan, and says so", () => {
        const offer = (later: AccessGate) =>
            new GateEvaluation(client, [
                enhanced(diamond),
                enhanced(later, "channel"),
            ]).diamondOffer(0);
        const either = [lifetime, payment(1n)];

        expect(offer({ kind: "composite_gate", operator: "or", gates: either })).toBe(
            "lifetime_accepted",
        );
        expect(offer({ kind: "composite_gate", operator: "and", gates: either })).toBe(
            "lifetime_only",
        );
        expect(offer(lifetime)).toBe("lifetime_only");
        expect(offer(payment(1n))).toBe("every_plan");
        // something else that lets nobody in, or that the user isn't shown, is no way in
        for (const kind of ["locked_gate", "unique_person_gate"] as const) {
            const gates = [lifetime, { kind }];
            expect(offer({ kind: "composite_gate", operator: "or", gates })).toBe("lifetime_only");
        }
        // the gate showing isn't a later one
        const showing = enhanced({
            kind: "composite_gate",
            operator: "or",
            gates: [lifetime, diamond],
        });
        expect(new GateEvaluation(client, [showing]).diamondOffer(1)).toBe("every_plan");
    });
});

describe("a join the backend refused at a gate", () => {
    // the app finds every requirement met, as it does when it sends the join without asking
    const meets = { doesUserMeetAccessGate: () => true };
    const gate = enhanced({
        kind: "composite_gate",
        operator: "and",
        gates: [
            { kind: "diamond_gate" },
            { kind: "chit_earned_gate", minEarned: 10 },
            { kind: "neuron_gate", governanceCanister: "gov" },
        ],
    });

    // #10815 invariant 1: after a refused join, the requirements marked unmet are exactly the
    // ones the backend named
    test("marks unmet exactly the requirements the backend named", () => {
        expect(new GateEvaluation(meets, [gate]).gate).toBeUndefined();

        const evaluation = new GateEvaluation(meets, [gate], "min_stake_not_met");

        expect(evaluation.gate).toBe(gate);
        expect(evaluation.leaves.filter((l) => l.refused).map((l) => l.kind)).toEqual([
            "neuron_gate",
        ]);
        expect(evaluation.leaves.filter((l) => !l.satisfied).map((l) => l.kind)).toEqual([
            "neuron_gate",
        ]);
        expect(evaluation.complete).toBe(false);
    });

    test("a refusal naming nothing shown has nothing to mark", () => {
        expect(refusalNamesRequirement([gate], "not_diamond")).toBe(true);
        expect(refusalNamesRequirement([gate], "no_unique_person_proof")).toBe(false);
    });

    test("checking again drops the refusal", () => {
        const evaluation = new GateEvaluation(meets, [gate], "not_diamond");
        evaluation.clearRefusal();
        expect(evaluation.leaves.some((l) => l.refused)).toBe(false);
        expect(evaluation.complete).toBe(true);
    });
});

describe("a balance gate on a ledger the join also pays from", () => {
    afterEach(() => cryptoBalanceStore.setBalance(ledger, 0n));

    const balance: LeafGate = {
        kind: "token_balance_gate",
        ledgerCanister: ledger,
        minBalance: 100n,
    };

    function balanceShortfall(operator: "and" | "or"): bigint | undefined {
        const evaluation = new GateEvaluation(client, [
            enhanced({ kind: "composite_gate", operator, gates: [payment(50n), balance] }),
        ]);
        return evaluation.shortfalls.get(1);
    }

    // #10815 invariant 2: a balance gate on a ledger the same join also pays from is checked
    // against the balance left after that payment
    test("is checked against the balance left after the payment", () => {
        cryptoBalanceStore.setBalance(ledger, 120n);
        expect(balanceShortfall("and")).toBe(30n);
        cryptoBalanceStore.setBalance(ledger, 150n);
        expect(balanceShortfall("and")).toBeUndefined();
    });

    test("is a way in of its own in an 'any' gate, with nothing paid", () => {
        cryptoBalanceStore.setBalance(ledger, 120n);
        expect(balanceShortfall("or")).toBeUndefined();
    });

    test("counts a payment approved at an earlier level", () => {
        cryptoBalanceStore.setBalance(ledger, 120n);
        const evaluation = new GateEvaluation(client, [
            enhanced(payment(50n)),
            enhanced(balance, "channel"),
        ]);
        evaluation.approvePayment(leaf(evaluation, "payment_gate"), {
            ledger,
            amount: 50n,
            approvalFee: 10n,
        });
        evaluation.next();
        expect(evaluation.shortfalls.get(0)).toBe(30n);
    });
});
