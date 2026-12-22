import type {
    EnhancedAccessGate,
    EnhancedTokenDetails,
    LeafGate,
    NervousSystemDetails,
    ResourceKey,
} from "@client";
import type { EvaluatedLeafGate } from "@src/logic/access/gateEvaluation.svelte";
import { describe, expect, test } from "vitest";
import { joinGateProps, paidLeaves } from "./joinGate.adapter";

const icp = "ryjl3-tyaaa-aaaaa-aaaba-cai";
const token = {
    symbol: "ICP",
    ledger: icp,
    decimals: 8,
    balance: 250_000_000n,
    logo: "icp.svg",
    transferFee: 10_000n,
    name: "Internet Computer",
} as EnhancedTokenDetails;
const tokens = new Map([[icp, token]]);
const nervousSystems = new Map([
    ["gov", { token: { name: "OpenChat", symbol: "CHAT", decimals: 8 } } as NervousSystemDetails],
]);
const text = (key: ResourceKey) => `t:${key.key}`;

function leaf(gate: LeafGate, originalIndex: number, satisfied = false): EvaluatedLeafGate {
    return {
        ...gate,
        level: "community",
        collectionName: "DAO",
        expiry: undefined,
        originalIndex,
        satisfied,
    };
}

function gate(over: Partial<EnhancedAccessGate> = {}): EnhancedAccessGate {
    return {
        kind: "composite_gate",
        operator: "and",
        gates: [],
        level: "community",
        collectionName: "DAO",
        expiry: undefined,
        ...over,
    } as EnhancedAccessGate;
}

describe("the join gate dialog's props", () => {
    test("each requirement is a row keyed by its leaf, payments in whole tokens", () => {
        const props = joinGateProps(
            gate(),
            [
                leaf(
                    { kind: "payment_gate", ledgerCanister: icp, amount: 150_000_000n, fee: 0n },
                    2,
                ),
                leaf(
                    { kind: "token_balance_gate", ledgerCanister: icp, minBalance: 100_000_000n },
                    0,
                ),
                leaf(
                    {
                        kind: "neuron_gate",
                        governanceCanister: "gov",
                        minStakeE8s: 20_00000000,
                        minDissolveDelay: 100 * 24 * 60 * 60 * 1000,
                    },
                    1,
                ),
                leaf({ kind: "lifetime_diamond_gate" }, 3),
                leaf({ kind: "diamond_gate" }, 4),
            ],
            tokens,
            nervousSystems,
            text,
            new Map(),
        );

        expect(props.community).toEqual({ name: "DAO" });
        expect(props.rule).toBe("all");
        expect(props.gates).toEqual([
            { kind: "pay", id: "2", symbol: "ICP", ledger: icp, amount: 1.5 },
            { kind: "balance", id: "0", symbol: "ICP", ledger: icp, amount: 1 },
            // #11235: the neuron asked for, and what confirming it means
            {
                kind: "neuron",
                id: "1",
                label: "t:access.tokenNeuronHolder",
                detail: "t:native.groupSettings.gates.stakeEntry · t:native.groupSettings.gates.delayEntry",
                confirm: "t:access.confirmNeuron.stakeAndDelay",
            },
            { kind: "diamond", id: "3" },
            { kind: "diamond", id: "4", lifetime: false },
        ]);
        expect(props.tokens).toMatchObject([{ symbol: "ICP", held: 2.5 }]);
    });

    // #10714 invariant 1: a payment the wallet can't cover alongside the join's other payments on
    // its ledger shows as short, so the dialog doesn't offer the join
    test("a payment short of the ledger's other payments says by how much", () => {
        const pay = (amount: bigint, i: number) =>
            leaf({ kind: "payment_gate", ledgerCanister: icp, amount, fee: 0n }, i);
        const props = joinGateProps(
            gate(),
            [pay(150_000_000n, 0), pay(150_000_000n, 1)],
            tokens,
            nervousSystems,
            text,
            new Map([
                [0, 50_000_000n],
                [1, 50_000_000n],
            ]),
        );
        expect(props.gates).toMatchObject([{ short: 0.5 }, { short: 0.5 }]);
    });

    test("an 'or' gate is one of any", () => {
        expect(
            joinGateProps(
                gate({ operator: "or" } as Partial<EnhancedAccessGate>),
                [],
                tokens,
                nervousSystems,
                text,
                new Map(),
            ).rule,
        ).toBe("any");
    });

    test("a requirement with no row of its own shows as the app found it", () => {
        const props = joinGateProps(
            gate(),
            [leaf({ kind: "chit_earned_gate", minEarned: 500 }, 0, true)],
            tokens,
            nervousSystems,
            text,
            new Map(),
        );

        expect(props.gates).toEqual([
            {
                kind: "other",
                id: "0",
                label: "t:access.minimumChitEarned",
                detail: expect.any(String),
                met: true,
                icon: "chit",
            },
        ]);
    });

    // a payment gate on a ledger the registry doesn't carry offers no payment and doesn't crash
    test("a payment on a ledger the registry doesn't carry is offered no payment", () => {
        const props = joinGateProps(
            gate(),
            [leaf({ kind: "payment_gate", ledgerCanister: "unknown", amount: 1n, fee: 0n }, 0)],
            tokens,
            nervousSystems,
            text,
            new Map(),
        );

        expect(props.gates).toMatchObject([{ kind: "other", met: false }]);
        expect(props.tokens).toEqual([]);
    });

    // #10815 invariant 1: after a refused join, the requirements marked unmet are exactly the
    // ones the backend named
    test("only the requirements the backend refused the join for are marked refused", () => {
        const props = joinGateProps(
            gate(),
            [
                leaf({ kind: "diamond_gate" }, 0),
                { ...leaf({ kind: "neuron_gate", governanceCanister: "gov" }, 1), refused: true },
            ],
            tokens,
            nervousSystems,
            text,
            new Map(),
        );

        expect(props.gates.map((g) => g.refused)).toEqual([
            undefined,
            "t:access.refusedRequirement",
        ]);
    });

    // #10815 invariant 2: a balance the join's payments would leave short shows as short
    test("a balance short once the join's payments are made says by how much", () => {
        const props = joinGateProps(
            gate(),
            [
                leaf(
                    { kind: "token_balance_gate", ledgerCanister: icp, minBalance: 200_000_000n },
                    0,
                ),
            ],
            tokens,
            nervousSystems,
            text,
            new Map([[0, 50_000_000n]]),
        );
        expect(props.gates).toMatchObject([{ kind: "balance", short: 0.5 }]);
    });

    test("#11265 invariant 1: a gate that expires hands the dialog the re-check notice, even for a period of under half a day", () => {
        const expiry = BigInt(6 * 60 * 60 * 1000);
        expect(
            joinGateProps(gate({ expiry }), [], tokens, nervousSystems, text, new Map())
                .recheckNotice,
        ).toBe("t:native.community.preview.recheck.hour");
        expect(
            joinGateProps(gate(), [], tokens, nervousSystems, text, new Map()).recheckNotice,
        ).toBeUndefined();
    });

    test("#11227 invariant 1: an any-of gate with a payment that expires hands the dialog the recurring-payment notice", () => {
        const recurs = gate({
            operator: "or",
            gates: [
                { kind: "diamond_gate" },
                { kind: "payment_gate", ledgerCanister: icp, amount: 150_000_000n, fee: 0n },
            ],
            expiry: BigInt(30 * 24 * 60 * 60 * 1000),
        });
        expect(joinGateProps(recurs, [], tokens, nervousSystems, text, new Map()).recurring).toBe(
            "t:access.recurringPayment.day",
        );
        expect(
            joinGateProps(gate(), [], tokens, nervousSystems, text, new Map()).recurring,
        ).toBeUndefined();
    });

    test("the dialog's payments come back as the leaves they're for", () => {
        expect(paidLeaves([{ id: "2" }, {}, { id: "0" }])).toEqual([2, 0]);
    });
});
