import {
    cryptoBalanceStore,
    type AccessGate,
    type EnhancedAccessGate,
    type LeafGate,
    type NervousSystemDetails,
    type NeuronGate,
    type PaymentGate,
} from "@client";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { GateEvaluation } from "../access/gateEvaluation.svelte";
import {
    neuronRequirement,
    otherRequirement,
    recheckNotice,
    recordGateChoice,
    recurringPaymentNotice,
} from "./joinGate";

const icp = "ryjl3-tyaaa-aaaaa-aaaba-cai";
const chat = "2ouva-viaaa-aaaaq-aaamq-cai";
const unknown = "unknown-ledger";
const fees: Record<string, bigint> = { [icp]: 10_000n, [chat]: 100_000n };
const fee = (ledger: string) => fees[ledger];

// payments and neurons always need the user, as they do in the client
const client = { doesUserMeetAccessGate: () => false };

function payment(amount: bigint, ledger = icp): PaymentGate {
    return { kind: "payment_gate", ledgerCanister: ledger, amount, fee: 10n };
}

const neuron: LeafGate = { kind: "neuron_gate", governanceCanister: "gov" };

function enhanced(
    gate: AccessGate,
    level: "community" | "channel" = "community",
): EnhancedAccessGate {
    return { ...gate, level, collectionName: "c", expiry: undefined };
}

function indexOf(evaluation: GateEvaluation, amount: bigint): number {
    const leaf = evaluation.leaves.find((l) => l.kind === "payment_gate" && l.amount === amount);
    if (leaf === undefined) throw new Error("no such payment");
    return leaf.originalIndex;
}

// not 8 decimals, so a stake read as if every token had 8 comes out wrong
const nervousSystems = new Map([
    ["gov", { token: { name: "OpenChat", symbol: "CHAT", decimals: 6 } } as NervousSystemDetails],
]);

// #11205, #11235: the app can't check a neuron, so the words are all the user has to go on
describe("a neuron requirement's words", () => {
    const words = (gate: Partial<NeuronGate>, governanceCanister = "gov") => {
        const { label, limits, confirm } = neuronRequirement(
            { kind: "neuron_gate", governanceCanister, ...gate },
            nervousSystems,
        );
        return { label, limits: limits.map((l) => l.key), confirm };
    };
    const stake = { minStakeE8s: 20_500000 };
    const delay = { minDissolveDelay: 100 * 24 * 60 * 60 * 1000 };

    test("name the nervous system, the stake and the dissolve delay, and what confirming means", () => {
        expect(words({ ...stake, ...delay })).toMatchObject({
            label: { key: "access.tokenNeuronHolder", params: { token: "OpenChat" } },
            limits: [
                "native.groupSettings.gates.stakeEntry",
                "native.groupSettings.gates.delayEntry",
            ],
            confirm: {
                key: "access.confirmNeuron.stakeAndDelay",
                params: { name: "OpenChat", amount: "20.50", symbol: "CHAT", count: 100 },
            },
        });
    });

    test("ask for no stake or delay the gate doesn't set", () => {
        expect(words(stake).confirm?.key).toBe("access.confirmNeuron.stake");
        expect(words(delay).confirm?.key).toBe("access.confirmNeuron.delay");
        expect(words({})).toMatchObject({
            limits: [],
            confirm: { key: "access.confirmNeuron.any" },
        });
    });

    test("claim nothing about a nervous system the registry doesn't carry", () => {
        expect(words({ ...stake, ...delay }, "unknown")).toMatchObject({
            label: { key: "access.neuronHolder" },
            limits: ["native.groupSettings.gates.delayEntry"],
            confirm: undefined,
        });
    });
});

describe("recording the join gate dialog's choice", () => {
    // a wallet that covers every payment below, unless a test says otherwise
    beforeEach(() => {
        cryptoBalanceStore.setBalance(icp, 1_000_000_000_000_000_000n);
        cryptoBalanceStore.setBalance(chat, 1_000_000_000_000_000_000n);
    });
    afterEach(() => {
        cryptoBalanceStore.setBalance(icp, 0n);
        cryptoBalanceStore.setBalance(chat, 0n);
    });

    // 8b invariant 3: the payment approved for a gate is the gate's own bigint amount, never a
    // value rebuilt from the dialog's number
    test("the payment approved for a gate is the gate's own bigint amount", () => {
        // more digits than a number holds exactly
        const amount = 12_345_678_901_234_567n;
        const evaluation = new GateEvaluation(client, [enhanced(payment(amount))]);

        const result = recordGateChoice(
            evaluation,
            { paid: [indexOf(evaluation, amount)], neurons: [] },
            fee,
        );

        expect(result).toMatchObject({ kind: "ready" });
        if (result.kind !== "ready") return;
        expect(result.gateCheck.paymentApprovals.get(icp)).toEqual({
            amount,
            approvalFee: 10_000n,
        });
    });

    // 8b invariant 4: nothing is approved or sent until every level's gate is complete
    test("nothing is ready until every level's gate is complete", () => {
        const evaluation = new GateEvaluation(client, [
            enhanced(payment(100n)),
            enhanced(payment(50n), "channel"),
        ]);

        expect(recordGateChoice(evaluation, { paid: [], neurons: [] }, fee)).toEqual({
            kind: "incomplete",
            balanceShort: false,
            paymentsShort: false,
        });
        expect(recordGateChoice(evaluation, { paid: [0], neurons: [] }, fee)).toEqual({
            kind: "next_level",
        });
        // the community's payment doesn't carry over to the channel's
        expect(evaluation.gate?.level).toBe("channel");
        expect(evaluation.leaves[0].satisfied).toBe(false);

        const last = recordGateChoice(evaluation, { paid: [0], neurons: [] }, fee);
        expect(last).toMatchObject({ kind: "ready" });
        if (last.kind !== "ready") return;
        expect(last.gateCheck.paymentApprovals.get(icp)).toEqual({
            amount: 150n,
            approvalFee: 10_000n,
        });
    });

    // a join that doesn't go through puts the last level back (the dialog's checkpoint), so the
    // user's next choice is recorded afresh, not the one that failed
    test("a checkpoint puts the evaluation back on the level it was taken on", () => {
        const evaluation = new GateEvaluation(client, [
            enhanced({ kind: "composite_gate", operator: "or", gates: [payment(100n), neuron] }),
        ]);
        const putBack = evaluation.checkpoint();

        const neuronOnly = recordGateChoice(evaluation, { paid: [], neurons: [1] }, fee);
        expect(neuronOnly).toMatchObject({ kind: "ready" });
        expect(evaluation.gate).toBeUndefined();

        putBack();
        expect(evaluation.gate?.kind).toBe("composite_gate");
        expect(evaluation.satisfiedCount).toBe(0);
        const paying = recordGateChoice(evaluation, { paid: [0], neurons: [] }, fee);
        expect(paying).toMatchObject({ kind: "ready" });
        if (paying.kind !== "ready") return;
        expect(paying.gateCheck.compositeGateIndex).toBe(0);
        expect(paying.gateCheck.paymentApprovals.get(icp)?.amount).toBe(100n);
    });

    // never pays for a second branch of a met "or" gate; it sends the branch's original index
    test("an 'any' gate takes one payment, and sends that branch's index", () => {
        const evaluation = new GateEvaluation(client, [
            enhanced({
                kind: "composite_gate",
                operator: "or",
                gates: [{ kind: "unique_person_gate" }, payment(100n), payment(200n, chat)],
            }),
        ]);

        const result = recordGateChoice(
            evaluation,
            { paid: [indexOf(evaluation, 200n), indexOf(evaluation, 100n)], neurons: [] },
            fee,
        );

        expect(result).toMatchObject({ kind: "ready" });
        if (result.kind !== "ready") return;
        expect([...result.gateCheck.paymentApprovals.keys()]).toHaveLength(1);
        expect(result.gateCheck.compositeGateIndex).toBe(1);
    });

    test("an 'any' gate met by the neuron confirmed pays nothing", () => {
        const evaluation = new GateEvaluation(client, [
            enhanced({ kind: "composite_gate", operator: "or", gates: [payment(100n), neuron] }),
        ]);

        const result = recordGateChoice(evaluation, { paid: [], neurons: [1] }, fee);

        expect(result).toMatchObject({ kind: "ready" });
        if (result.kind !== "ready") return;
        expect(result.gateCheck.paymentApprovals.size).toBe(0);
        expect(result.gateCheck.compositeGateIndex).toBe(1);
    });

    // v3 desktop sends both when a neuron was confirmed before the payment was picked
    test("an 'any' gate the user chose to pay is paid, whatever neuron they confirmed", () => {
        const evaluation = new GateEvaluation(client, [
            enhanced({ kind: "composite_gate", operator: "or", gates: [neuron, payment(100n)] }),
        ]);

        const result = recordGateChoice(evaluation, { paid: [1], neurons: [0] }, fee);

        expect(result).toMatchObject({ kind: "ready", gateCheck: { compositeGateIndex: 1 } });
        if (result.kind !== "ready") return;
        expect(result.gateCheck.paymentApprovals.get(icp)?.amount).toBe(100n);
    });

    // two nervous systems' neurons, behind a hidden requirement so a row's place isn't its index
    const neurons = (operator: "and" | "or") =>
        new GateEvaluation(client, [
            enhanced({
                kind: "composite_gate",
                operator,
                gates: [
                    { kind: "unique_person_gate" },
                    neuron,
                    { kind: "neuron_gate", governanceCanister: "other" },
                ],
            }),
        ]);

    test("#11348 invariant 1: an 'any' gate sends the neuron requirement the user confirmed", () => {
        expect(recordGateChoice(neurons("or"), { paid: [], neurons: [2] }, fee)).toMatchObject({
            kind: "ready",
            gateCheck: { compositeGateIndex: 2 },
        });
    });

    test("#11348 invariant 2: an 'all' gate needs each neuron requirement confirmed", () => {
        const evaluation = neurons("and");
        expect(recordGateChoice(evaluation, { paid: [], neurons: [1] }, fee)).toMatchObject({
            kind: "incomplete",
        });
        expect(recordGateChoice(evaluation, { paid: [], neurons: [1, 2] }, fee)).toMatchObject({
            kind: "ready",
        });
    });

    // a payment gate on a ledger the registry doesn't carry offers no payment
    test("a payment on a ledger the registry doesn't carry is never approved", () => {
        const evaluation = new GateEvaluation(client, [enhanced(payment(100n, unknown))]);

        expect(recordGateChoice(evaluation, { paid: [0], neurons: [] }, fee)).toEqual({
            kind: "incomplete",
            balanceShort: false,
            paymentsShort: false,
        });
    });

    describe("a payment out of a balance the gate also asks for", () => {
        // pay 10 CHAT + hold 50 CHAT with 55: paying leaves 45, so the gate isn't met
        test("leaves nothing approved, and says the balance is what falls short", () => {
            cryptoBalanceStore.setBalance(chat, 55n);
            const evaluation = new GateEvaluation(client, [
                enhanced({
                    kind: "composite_gate",
                    operator: "and",
                    gates: [
                        payment(10n, chat),
                        { kind: "token_balance_gate", ledgerCanister: chat, minBalance: 50n },
                    ],
                }),
            ]);
            const paid = [indexOf(evaluation, 10n)];

            expect(recordGateChoice(evaluation, { paid, neurons: [] }, fee)).toEqual({
                kind: "incomplete",
                balanceShort: true,
                paymentsShort: false,
            });
            // nothing kept: the balance counts in full again, and the payment is still to choose
            expect(evaluation.balanceAfterCurrentCommitments(chat, 55n)).toBe(55n);
            expect(evaluation.satisfiedCount).toBe(1);

            // topped up, the same choice goes through, with the one payment approved
            cryptoBalanceStore.setBalance(chat, 60n);
            const result = recordGateChoice(evaluation, { paid, neurons: [] }, fee);
            expect(result).toMatchObject({ kind: "ready" });
            if (result.kind !== "ready") return;
            expect(result.gateCheck.paymentApprovals.get(chat)).toEqual({
                amount: 10n,
                approvalFee: 100_000n,
            });
        });
    });
});

// #10714: two payments on one ledger are paid from one balance, so they're counted together
describe("payments on one ledger", () => {
    afterEach(() => cryptoBalanceStore.setBalance(icp, 0n));

    const both = () =>
        new GateEvaluation(client, [
            enhanced({
                kind: "composite_gate",
                operator: "and",
                gates: [payment(100n), payment(50n)],
            }),
        ]);

    // invariant 1: a join with several payment gates is only offered when the balance covers all
    // of them together, per ledger. A payment's amount includes its fees (the approval's and the
    // transfer's), so the sum is what the join costs.
    test("an 'all' gate's payments are short unless the balance covers them together", () => {
        cryptoBalanceStore.setBalance(icp, 149n);
        expect(both().paymentShortfalls).toEqual(
            new Map([
                [0, 1n],
                [1, 1n],
            ]),
        );

        cryptoBalanceStore.setBalance(icp, 150n);
        expect(both().paymentShortfalls.size).toBe(0);
    });

    test("an 'any' gate's payment needs only its own amount", () => {
        cryptoBalanceStore.setBalance(icp, 100n);
        const evaluation = new GateEvaluation(client, [
            enhanced({
                kind: "composite_gate",
                operator: "or",
                gates: [payment(100n), payment(150n)],
            }),
        ]);
        expect(evaluation.paymentShortfalls).toEqual(new Map([[1, 50n]]));
    });

    test("a channel's payment counts the community's payment on the same ledger", () => {
        cryptoBalanceStore.setBalance(icp, 149n);
        const evaluation = new GateEvaluation(client, [
            enhanced(payment(100n)),
            enhanced(payment(50n), "channel"),
        ]);
        expect(recordGateChoice(evaluation, { paid: [0], neurons: [] }, fee)).toEqual({
            kind: "next_level",
        });
        expect(evaluation.paymentShortfalls).toEqual(new Map([[0, 1n]]));
    });

    // invariant 2: a joiner is never charged for a join the backend then refuses for lack of
    // funds. Nothing is approved (the approval is what charges them) when the payments don't fit.
    test("a choice the balance can't cover approves nothing", () => {
        cryptoBalanceStore.setBalance(icp, 149n);
        const evaluation = both();

        expect(recordGateChoice(evaluation, { paid: [0, 1], neurons: [] }, fee)).toEqual({
            kind: "incomplete",
            balanceShort: false,
            paymentsShort: true,
        });
        expect(evaluation.balanceAfterCurrentCommitments(icp, 149n)).toBe(149n);

        cryptoBalanceStore.setBalance(icp, 150n);
        expect(recordGateChoice(evaluation, { paid: [0, 1], neurons: [] }, fee)).toMatchObject({
            kind: "ready",
        });
    });
});

// The backend verifies no credential at present (check_verified_credential_gate)
describe("a credential the join asks for (#11024)", () => {
    const credential: LeafGate = {
        kind: "credential_gate",
        credential: {
            credentialName: "Verified",
            issuerCanisterId: "issuer",
            issuerOrigin: "https://issuer",
            credentialType: "t",
        },
    };
    const choice = { paid: [], neurons: [1] };

    test("invariant 1: can't be met, says so, and no join is sent for it", () => {
        const evaluation = new GateEvaluation(client, [enhanced(credential)]);

        expect(otherRequirement(evaluation.leaves[0]).detail).toEqual({
            kind: "resource_key",
            key: "access.credential.unavailable",
            params: { credential: "Verified" },
            level: undefined,
            lowercase: false,
        });
        expect(recordGateChoice(evaluation, choice, fee)).toMatchObject({ kind: "incomplete" });
    });

    test("invariant 2: doesn't stop a join by another of an 'any' gate's requirements", () => {
        const evaluation = new GateEvaluation(client, [
            enhanced({ kind: "composite_gate", operator: "or", gates: [credential, neuron] }),
        ]);

        expect(recordGateChoice(evaluation, choice, fee)).toMatchObject({
            kind: "ready",
            gateCheck: { credentials: [], compositeGateIndex: 1 },
        });
    });
});

describe("a requirement the dialog has no row for", () => {
    test("is named, with an icon", () => {
        expect(otherRequirement({ kind: "chit_earned_gate", minEarned: 500 })).toMatchObject({
            label: { key: "access.minimumChitEarned" },
            icon: "chit",
        });
        expect(otherRequirement({ kind: "locked_gate" })).toMatchObject({
            label: { key: "access.lockedGate" },
            icon: "lock",
        });
        expect(otherRequirement(payment(1n, unknown))).toMatchObject({
            detail: { key: "access.unknownTokenPayment" },
        });
    });
});

describe("a payment that recurs (#11227)", () => {
    const DAY = 24 * 60 * 60 * 1000;
    const expiring = (gate: AccessGate, days: number): EnhancedAccessGate => ({
        ...enhanced(gate),
        expiry: BigInt(days * DAY),
    });
    const set = (operator: "and" | "or"): AccessGate => ({
        kind: "composite_gate",
        operator,
        gates: [neuron, payment(5n)],
    });

    test("#11227 invariant 1: a payment gate that expires says how often the payment recurs, alone, in an all-of set and in an any-of set", () => {
        const monthly = { key: "access.recurringPayment.day", params: { count: 30 } };
        expect(recurringPaymentNotice(expiring(payment(5n), 30))).toMatchObject(monthly);
        expect(recurringPaymentNotice(expiring(set("and"), 30))).toMatchObject(monthly);
        expect(recurringPaymentNotice(expiring(set("or"), 30))).toMatchObject(monthly);
        // a period in whole weeks reads in weeks
        expect(recurringPaymentNotice(expiring(set("or"), 7))).toMatchObject({
            key: "access.recurringPayment.week",
            params: { count: 1 },
        });
    });

    test("#11227 invariant 2: a payment gate with no expiry has no recurring-payment notice, nor has an expiring gate that takes no payment", () => {
        expect(recurringPaymentNotice(enhanced(payment(5n)))).toBeUndefined();
        expect(recurringPaymentNotice(enhanced(set("or")))).toBeUndefined();
        expect(recurringPaymentNotice(expiring(neuron, 30))).toBeUndefined();
    });
});

describe("a gate that is checked again (#11265)", () => {
    const HOUR = 60 * 60 * 1000;
    const every = (hours: number): EnhancedAccessGate => ({
        ...enhanced(neuron),
        expiry: BigInt(hours * HOUR),
    });
    const notice = (unit: string, count: number) => ({
        key: `native.community.preview.recheck.${unit}`,
        params: { count },
    });

    test("#11265 invariant 1: a gate that expires says it is checked again, in the unit that fits the period, however short", () => {
        // under half a day used to round to no days, and so to no notice
        expect(recheckNotice(every(6))).toMatchObject(notice("hour", 6));
        expect(recheckNotice(every(0.25))).toMatchObject(notice("minute", 15));
        // a day and a half is not "2 days"
        expect(recheckNotice(every(36))).toMatchObject(notice("hour", 36));
        expect(recheckNotice(enhanced(neuron))).toBeUndefined();
    });

    test("#11265 invariant 2: a period of one day is a count of one, for the copy's plural form", () => {
        expect(recheckNotice(every(24))).toMatchObject(notice("day", 1));
    });
});
