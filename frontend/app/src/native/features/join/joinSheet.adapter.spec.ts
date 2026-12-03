import {
    cryptoBalanceStore,
    type AccessGate,
    type EnhancedAccessGate,
    type EnhancedTokenDetails,
    type LeafGate,
} from "@client";
import { GateEvaluation } from "@src/logic/access/gateEvaluation.svelte";
import { recordGateChoice } from "@src/logic/join/joinGate";
import { afterEach, describe, expect, test } from "vitest";
import { sheetChoice, sheetRows } from "./joinSheet.adapter";

const icp = "ryjl3-tyaaa-aaaaa-aaaba-cai";
const chat = "2ouva-viaaa-aaaaq-aaamq-cai";

function token(ledger: string, symbol: string, balance: bigint): EnhancedTokenDetails {
    return { ledger, symbol, decimals: 8, balance, transferFee: 10_000n } as EnhancedTokenDetails;
}

// payments and neurons always need the user, as they do in the client; Diamond as given
function client(diamond = false) {
    return { doesUserMeetAccessGate: (g: AccessGate) => diamond && g.kind === "diamond_gate" };
}

function enhanced(gate: AccessGate): EnhancedAccessGate {
    return { ...gate, level: "community", collectionName: "DAO Builders", expiry: undefined };
}

const pay = (amount: bigint, ledger = icp): LeafGate => ({
    kind: "payment_gate",
    ledgerCanister: ledger,
    amount,
    fee: 10_000n,
});
const diamond: LeafGate = { kind: "diamond_gate" };

function sheet(
    gate: AccessGate,
    balances: { icp?: bigint; chat?: bigint },
    diamondMember = false,
    store = false,
) {
    // the wallet's balances, as the client keeps them (the tokens' and the evaluation's)
    cryptoBalanceStore.setBalance(icp, balances.icp ?? 0n);
    cryptoBalanceStore.setBalance(chat, balances.chat ?? 0n);
    const evaluation = new GateEvaluation(client(diamondMember), [enhanced(gate)]);
    const tokens = new Map([
        [icp, token(icp, "ICP", balances.icp ?? 0n)],
        [chat, token(chat, "CHAT", balances.chat ?? 0n)],
    ]);
    const rows = sheetRows(evaluation.leaves, tokens, evaluation.shortfalls, false, store);
    const gateNow = evaluation.gate;
    if (gateNow === undefined) throw new Error("no gate");
    return { evaluation, rows, ...sheetChoice(gateNow, rows, false) };
}

describe("the requirements sheet (#10375)", () => {
    afterEach(() => {
        cryptoBalanceStore.setBalance(icp, 0n);
        cryptoBalanceStore.setBalance(chat, 0n);
    });

    test("invariant 3: Join approves the gate's own amount for each payment the sheet shows, and nothing else", () => {
        // more digits than a number holds exactly
        const amount = 12_345_678_901_234_567n;
        const { evaluation, ready, choice, payments } = sheet(
            { kind: "composite_gate", operator: "and", gates: [pay(amount), diamond] },
            { icp: amount * 2n },
            true,
        );
        expect(ready).toBe(true);
        expect(payments).toHaveLength(1);

        const result = recordGateChoice(evaluation, choice, () => 10_000n);
        expect(result).toMatchObject({ kind: "ready" });
        if (result.kind !== "ready") return;
        expect([...result.gateCheck.paymentApprovals]).toEqual([
            [icp, { amount, approvalFee: 10_000n }],
        ]);
    });

    test("invariant 3: an 'any' gate pays nothing when a way in is met already, else one payment", () => {
        const either: AccessGate = {
            kind: "composite_gate",
            operator: "or",
            gates: [pay(300_000_000n), pay(500_000_000n, chat), diamond],
        };

        expect(sheet(either, { icp: 10n ** 12n, chat: 10n ** 12n }, true)).toMatchObject({
            ready: true,
            choice: { paid: [] },
        });
        const paying = sheet(either, { chat: 10n ** 12n });
        expect(paying.ready).toBe(true);
        expect(paying.payments).toEqual([{ amount: "5.00", symbol: "CHAT" }]);
    });

    test("invariant 2: Join can't be pressed while a requirement isn't met or a payment can't be covered", () => {
        expect(sheet(pay(300_000_000n), { icp: 299_999_999n }).ready).toBe(false);
        expect(sheet(diamond, {}).ready).toBe(false);
        expect(sheet(diamond, {}).rows[0].getDiamond).toBe(true);
    });

    // #10714 invariant 1: the payments on one ledger are counted together
    test("Join can't be pressed while the balance covers only one of two payments on a ledger", () => {
        const both: AccessGate = {
            kind: "composite_gate",
            operator: "and",
            gates: [pay(300_000_000n), pay(200_000_000n)],
        };
        const short = sheet(both, { icp: 499_999_999n });
        expect(short.rows.map((r) => r.state)).toEqual(["short", "short"]);
        expect(short.ready).toBe(false);
        expect(sheet(both, { icp: 500_000_000n }).ready).toBe(true);
    });

    test("invariant 8: a store build's sheet never offers Get Diamond, and never pays", () => {
        const all: AccessGate = {
            kind: "composite_gate",
            operator: "and",
            gates: [pay(1n), diamond],
        };
        const unmet = sheet(all, { icp: 10n ** 12n }, false, true);
        const either: AccessGate = {
            kind: "composite_gate",
            operator: "or",
            gates: [pay(1n), diamond],
        };
        const met = sheet(either, { icp: 10n ** 12n }, true, true);
        for (const row of [...unmet.rows, ...met.rows]) {
            expect(row.getDiamond).toBe(false);
            expect(row.payment).toBeUndefined();
        }
        expect(unmet.ready).toBe(false);
        expect(unmet.payments).toEqual([]);
        // a Diamond member still gets in, paying nothing
        expect(met).toMatchObject({ ready: true, choice: { paid: [] } });
    });
});

describe("the requirements sheet after a refused join (#10815)", () => {
    // #10815 invariant 1: the requirements marked unmet are exactly the ones the backend named
    test("the requirement the backend named is not met, saying so, and Join waits", () => {
        const gate = enhanced({
            kind: "composite_gate",
            operator: "and",
            gates: [diamond, { kind: "chit_earned_gate", minEarned: 1 }],
        });
        const evaluation = new GateEvaluation(
            { doesUserMeetAccessGate: () => true },
            [gate],
            "not_diamond",
        );
        const rows = sheetRows(evaluation.leaves, new Map(), evaluation.shortfalls, false, false);

        expect(rows.map((r) => [r.icon, r.state])).toEqual([
            ["chit", "met"],
            ["diamond", "todo"],
        ]);
        expect(rows[1].detail?.key).toBe("access.refusedRequirement");
        expect(sheetChoice(gate, rows, false).ready).toBe(false);
    });
});
