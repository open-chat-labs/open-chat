import {
    cryptoBalanceStore,
    ROLE_MEMBER,
    ROLE_NONE,
    type AccessGate,
    type CommunitySummary,
    type EnhancedAccessGate,
    type EnhancedTokenDetails,
    type LeafGate,
    type MultiUserChat,
    type NervousSystemDetails,
} from "@client";
import { GateEvaluation } from "@src/logic/access/gateEvaluation.svelte";
import { recordGateChoice } from "@src/logic/join/joinGate";
import { previewBar } from "@src/logic/join/previewBar";
import { afterEach, describe, expect, test } from "vitest";
import {
    joinsTogether,
    sheetChoice,
    sheetCopy,
    sheetRows,
    type SheetRow,
} from "./joinSheet.adapter";

const icp = "ryjl3-tyaaa-aaaaa-aaaba-cai";
const chat = "2ouva-viaaa-aaaaq-aaamq-cai";

const nervousSystems = new Map([
    ["gov", { token: { name: "OpenChat", symbol: "CHAT", decimals: 8 } } as NervousSystemDetails],
]);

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
    pick?: { together: boolean; picked: (rows: SheetRow[]) => number | undefined },
) {
    // the wallet's balances, as the client keeps them (the tokens' and the evaluation's)
    cryptoBalanceStore.setBalance(icp, balances.icp ?? 0n);
    cryptoBalanceStore.setBalance(chat, balances.chat ?? 0n);
    const evaluation = new GateEvaluation(client(diamondMember), [enhanced(gate)]);
    const tokens = new Map([
        [icp, token(icp, "ICP", balances.icp ?? 0n)],
        [chat, token(chat, "CHAT", balances.chat ?? 0n)],
    ]);
    const rows = sheetRows(
        evaluation.leaves,
        tokens,
        nervousSystems,
        evaluation.shortfalls,
        [],
        store,
    );
    const gateNow = evaluation.gate;
    if (gateNow === undefined) throw new Error("no gate");
    const how = pick === undefined ? undefined : { ...pick, picked: pick.picked(rows) };
    return { evaluation, rows, ...sheetChoice(gateNow, rows, [], how) };
}

// an "any" gate with two payments, both affordable, and Diamond (not held)
const either: AccessGate = {
    kind: "composite_gate",
    operator: "or",
    gates: [pay(300_000_000n), pay(500_000_000n, chat), diamond],
};
const rich = { icp: 10n ** 12n, chat: 10n ** 12n };
const byLedger = (symbol: string) => (rows: SheetRow[]) =>
    rows.find((r) => r.payment?.symbol === symbol)?.id;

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

    test("#11348 invariant 2: confirming one neuron requirement leaves the other to confirm", () => {
        const gate = enhanced({
            kind: "composite_gate",
            operator: "and",
            gates: [
                { kind: "neuron_gate", governanceCanister: "gov" },
                { kind: "neuron_gate", governanceCanister: "other" },
            ],
        });
        const { leaves } = new GateEvaluation(client(), [gate]);
        const rows = sheetRows(leaves, new Map(), nervousSystems, new Map(), [1], false);

        expect(rows.map((r) => [r.id, r.state])).toEqual([
            [0, "todo"],
            [1, "met"],
        ]);
        expect(sheetChoice(gate, rows, [1])).toMatchObject({
            ready: false,
            choice: { neurons: [1] },
        });
    });

    // #11205: the user confirms the neuron by tapping its row, so the row says what that means
    test("a neuron requirement names its nervous system and says what confirming it means", () => {
        const { rows } = sheet(
            { kind: "neuron_gate", governanceCanister: "gov", minStakeE8s: 20_00000000 },
            {},
        );
        expect(rows).toMatchObject([
            {
                label: { key: "access.tokenNeuronHolder", params: { token: "OpenChat" } },
                detail: { key: "access.confirmNeuron.stake", params: { amount: "20.00" } },
                confirmable: true,
            },
        ]);
    });

    // #10844 invariant 3 (#8980): on a single-level join, with two payments the user can afford,
    // Join waits for a pick, then approves that branch's payment and no other
    test("#10844 invariant 3: on a single-level join's 'any' gate, the payment made is the one the user picked", () => {
        const unpicked = sheet(either, rich, false, false, {
            together: false,
            picked: () => undefined,
        });
        expect(unpicked).toMatchObject({ ready: false, payments: [], chosen: undefined });
        expect(unpicked.pickable).toHaveLength(2);

        for (const [symbol, ledger, amount, index] of [
            ["CHAT", chat, 500_000_000n, 1],
            ["ICP", icp, 300_000_000n, 0],
        ] as const) {
            const picked = sheet(either, rich, false, false, {
                together: false,
                picked: byLedger(symbol),
            });
            expect(picked.ready).toBe(true);
            const result = recordGateChoice(picked.evaluation, picked.choice, () => 10_000n);
            expect(result).toMatchObject({ kind: "ready" });
            if (result.kind !== "ready") return;
            expect([...result.gateCheck.paymentApprovals]).toEqual([
                [ledger, { amount, approvalFee: 10_000n }],
            ]);
            expect(result.gateCheck.compositeGateIndex).toBe(index);
        }
    });

    // #10844 invariant 4: joining a community with its channel, the community canister ignores
    // compositeGateIndex and pulls each "any" gate's first payment with an allowance
    // (c2c_join_channel), so the sheet offers no pick there and approves that payment
    test("#10844 invariant 4: on a community and channel joined together, the payment approved is the first affordable branch, the one the backend pulls", () => {
        const channel = {
            kind: "channel",
            id: { kind: "channel", communityId: "c", channelId: 1 },
            name: "general",
            level: "channel",
            public: true,
        } as MultiUserChat;
        const community = (role: number) =>
            ({
                kind: "community",
                id: { kind: "community", communityId: "c" },
                name: "DAO Builders",
                membership: { role, lapsed: false },
                gateConfig: { gate: { kind: "no_gate" }, expiry: undefined },
            }) as CommunitySummary;
        const bar = (c: CommunitySummary) =>
            previewBar({
                chat: channel,
                community: c,
                lapsed: false,
                gates: [],
                guest: false,
                origin: undefined,
                meets: () => false,
            });
        const together = joinsTogether(bar(community(ROLE_NONE)));
        expect(together).toBe(true);
        expect(joinsTogether(bar(community(ROLE_MEMBER)))).toBe(false);

        // the user's tap on CHAT changes nothing: ICP, the first branch they can afford, is paid
        const joint = sheet(either, rich, false, false, { together, picked: byLedger("CHAT") });
        expect(joint.pickable).toEqual([]);
        expect(joint.ready).toBe(true);
        const result = recordGateChoice(joint.evaluation, joint.choice, () => 10_000n);
        expect(result).toMatchObject({ kind: "ready" });
        if (result.kind !== "ready") return;
        expect([...result.gateCheck.paymentApprovals]).toEqual([
            [icp, { amount: 300_000_000n, approvalFee: 10_000n }],
        ]);
        expect(result.gateCheck.compositeGateIndex).toBe(0);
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

describe("a requirement the wallet can't cover (#11038)", () => {
    afterEach(() => {
        cryptoBalanceStore.setBalance(icp, 0n);
        cryptoBalanceStore.setBalance(chat, 0n);
    });

    const hold: LeafGate = {
        kind: "token_balance_gate",
        ledgerCanister: chat,
        minBalance: 200_000_000n,
    };
    const both: AccessGate = {
        kind: "composite_gate",
        operator: "and",
        gates: [pay(300_000_000n), hold],
    };
    const receives = (balances: { icp?: bigint; chat?: bigint }, store = false) =>
        sheet(both, balances, false, store).rows.flatMap((r) => (r.receive ? [r.receive] : []));

    test("invariant 1: Receive is offered for the requirement's own token, only while it's short", () => {
        const icpToken = { ledger: icp, symbol: "ICP" };
        const chatToken = { ledger: chat, symbol: "CHAT" };
        expect(receives({})).toEqual(expect.arrayContaining([icpToken, chatToken]));
        expect(receives({ chat: 10n ** 12n })).toEqual([icpToken]);
        expect(receives({ icp: 10n ** 12n })).toEqual([chatToken]);
        expect(receives(rich)).toEqual([]);
    });

    test("invariant 2: a store build never offers Receive", () => {
        expect(receives({}, true)).toEqual([]);
    });
});

describe("a gate that expires (#11205)", () => {
    afterEach(() => {
        cryptoBalanceStore.setBalance(icp, 0n);
        cryptoBalanceStore.setBalance(chat, 0n);
    });

    const HOUR = 60 * 60 * 1000;
    const expiring = (gate: AccessGate, hours: number): EnhancedAccessGate => ({
        ...enhanced(gate),
        expiry: BigInt(hours * HOUR),
    });
    const payOrDiamond: AccessGate = {
        kind: "composite_gate",
        operator: "or",
        gates: [pay(300_000_000n), diamond],
    };

    test("#11205 invariant 1: while Join pays through a gate that expires, the sheet says the payment recurs and how often", () => {
        const monthly = expiring(payOrDiamond, 30 * 24);
        // not a Diamond member: the payment is their way in
        const paying = sheet(payOrDiamond, rich);
        expect(paying.payments).toHaveLength(1);
        expect(sheetCopy(monthly, paying.payments, false).recurring).toMatchObject({
            key: "access.recurringPayment.day",
            params: { count: 30 },
        });
        // two payments through one gate recur as one does
        const payBoth: AccessGate = {
            kind: "composite_gate",
            operator: "and",
            gates: [pay(300_000_000n), pay(200_000_000n, chat)],
        };
        const two = sheet(payBoth, rich);
        expect(two.payments).toHaveLength(2);
        expect(sheetCopy(expiring(payBoth, 30 * 24), two.payments, false).recurring).toBeDefined();
        // a Diamond member pays nothing, so nothing recurs for them
        const member = sheet(payOrDiamond, rich, true);
        expect(member.payments).toEqual([]);
        expect(sheetCopy(monthly, member.payments, false).recurring).toBeUndefined();
        // nor does a payment through a gate that never expires
        expect(sheetCopy(enhanced(payOrDiamond), paying.payments, false).recurring).toBeUndefined();
    });

    test("#11205 invariant 2: a gate with an expiry gives its period in the unit that fits it, with or without a payment", () => {
        expect(sheetCopy(expiring(diamond, 24), [], false).recheck).toMatchObject({
            key: "native.community.preview.recheck.day",
            params: { count: 1 },
        });
        expect(sheetCopy(expiring(payOrDiamond, 12), [], false).recheck).toMatchObject({
            key: "native.community.preview.recheck.hour",
            params: { count: 12 },
        });
        expect(sheetCopy(enhanced(diamond), [], false).recheck).toBeUndefined();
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
        const rows = sheetRows(
            evaluation.leaves,
            new Map(),
            nervousSystems,
            evaluation.shortfalls,
            [],
            false,
        );

        expect(rows.map((r) => [r.icon, r.state])).toEqual([
            ["chit", "met"],
            ["diamond", "todo"],
        ]);
        expect(rows[1].detail?.key).toBe("access.refusedRequirement");
        expect(sheetChoice(gate, rows, []).ready).toBe(false);
    });
});
