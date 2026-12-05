import type {
    AccessGate,
    AccessGateConfig,
    CryptocurrencyDetails,
    NervousSystemDetails,
} from "@client";
import type { AccessGateRule } from "@openchat/ui/src/lib/types";
import { describe, expect, test } from "vitest";
import { i18nKey } from "@src/i18n/i18n";
import {
    canAddGates,
    gateCountProblem,
    MAX_GATES,
    messagesVisibleWithGates,
    OFFERED_GATE_TYPES,
    ruleGate,
    ruleProblem,
} from "./gateRules";
import { gateBalanceTokens, gateTokens, type GateLookups } from "./gateValues";

const icp = {
    ledger: "icp-ledger",
    symbol: "ICP",
    name: "ICP",
    decimals: 8,
    transferFee: 10_000n,
    supportedStandards: ["ICRC-1", "ICRC-2"],
} as CryptocurrencyDetails;
// an ICRC-1 only token: a balance gate can name it, a payment gate can't
const icrc1 = {
    ledger: "icrc1-ledger",
    symbol: "OLD",
    name: "Old",
    decimals: 8,
    transferFee: 10_000n,
    supportedStandards: ["ICRC-1"],
} as CryptocurrencyDetails;
const ns = {
    governanceCanisterId: "gov",
    ledgerCanisterId: "chat-ledger",
    isNns: false,
    token: { ledger: "chat-ledger", symbol: "CHAT", name: "OpenChat", decimals: 8 },
} as NervousSystemDetails;
const lookups: GateLookups = {
    tokens: new Map([
        [icp.ledger, icp],
        [icrc1.ledger, icrc1],
    ]),
    nervousSystems: new Map([[ns.governanceCanisterId, ns]]),
};

const rule = (type: string, asset = "", a = "", b = ""): AccessGateRule => ({
    id: "r",
    type,
    asset,
    a,
    b,
});

const config = (gate: AccessGate): AccessGateConfig => ({ gate, expiry: undefined });

describe("the rules for saving gates", () => {
    // #10817 invariant 1: saving gates never silently drops one the user entered: every rule that
    // makes no gate has a reason, which blocks the save
    test("a rule that makes no gate always has a reason, and one that does has none", () => {
        const bad: [AccessGateRule, ReturnType<typeof i18nKey>][] = [
            [rule("chit", "", "1.5"), i18nKey("access.chitInvalid")],
            [rule("chit", "", "0"), i18nKey("access.chitInvalid")],
            [rule("payment", icp.ledger, "0"), i18nKey("access.priceInvalid")],
            [
                rule("payment", icp.ledger, "0.0099"),
                i18nKey("access.minimumPrice", { n: "0.01", token: "ICP" }),
            ],
            [rule("balance", icp.ledger, "0"), i18nKey("access.minBalanceInvalid")],
            [rule("neuron", ns.governanceCanisterId, "abc", ""), i18nKey("access.neuronInvalid")],
            [rule("neuron", ns.governanceCanisterId, "", "0"), i18nKey("access.neuronInvalid")],
            [rule("balance", "", "5"), i18nKey("access.gateInvalid")],
            [rule("payment", "unknown-ledger", "5"), i18nKey("access.gateInvalid")],
            [rule("unique"), i18nKey("access.gateInvalid")],
        ];
        for (const [r, reason] of bad) {
            expect(ruleGate(r, lookups), r.type).toBeUndefined();
            expect(ruleProblem(r, lookups), `${r.type} ${r.a}`).toEqual(reason);
        }

        const good = [
            rule("chit", "", "100"),
            rule("payment", icp.ledger, "0.01"),
            rule("balance", icrc1.ledger, "5"),
            rule("neuron", ns.governanceCanisterId, "", ""),
            rule("neuron", ns.governanceCanisterId, "30", "2.5"),
            rule("diamond"),
        ];
        for (const r of good) {
            expect(ruleGate(r, lookups), r.type).toBeDefined();
            expect(ruleProblem(r, lookups), r.type).toBeUndefined();
        }
    });

    // #10817 invariant 2: the editor never offers the unique-person gate
    test("the gate types offered to add never include unique-person", () => {
        expect(OFFERED_GATE_TYPES).not.toContain("unique");
    });

    // #10817 invariant 3: the editor never saves more than 10 gates
    test("more than 10 gates can't be saved", () => {
        const gates = (n: number): AccessGate => ({
            kind: "composite_gate",
            operator: "and",
            gates: Array.from({ length: n }, () => ({ kind: "diamond_gate" as const })),
        });
        expect(MAX_GATES).toBe(10);
        expect(gateCountProblem(gates(10))).toBeUndefined();
        expect(gateCountProblem(gates(11))).toEqual(i18nKey("access.tooManyGates", { n: 10 }));
        expect(gateCountProblem({ kind: "diamond_gate" })).toBeUndefined();
    });

    // #10817 invariant 4: Diamond is asked for only when a group or community is created (never a
    // channel), not when an existing one's gates are edited
    test("adding gates needs Diamond only when creating a group or community", () => {
        expect(canAddGates(false, true, "group")).toBe(false);
        expect(canAddGates(false, true, "community")).toBe(false);
        expect(canAddGates(false, true, "channel")).toBe(true);
        expect(canAddGates(false, false, "group")).toBe(true);
        expect(canAddGates(true, true, "group")).toBe(true);
    });

    // #10817 invariant 5: adding or changing a gate turns off non-members previewing messages
    test("adding a gate stops non-members seeing messages; other saves leave it", () => {
        const none = config({ kind: "no_gate" });
        const diamond = config({ kind: "diamond_gate" });
        expect(messagesVisibleWithGates(true, none, diamond)).toBe(false);
        expect(messagesVisibleWithGates(true, diamond, config({ kind: "locked_gate" }))).toBe(
            false,
        );
        // gates unchanged, or all taken off, or only the suspended unique-person gate
        expect(messagesVisibleWithGates(true, diamond, diamond)).toBe(true);
        expect(messagesVisibleWithGates(true, diamond, none)).toBe(true);
        expect(messagesVisibleWithGates(true, none, config({ kind: "unique_person_gate" }))).toBe(
            true,
        );
        expect(messagesVisibleWithGates(false, none, none)).toBe(false);
    });

    // #10817 invariant 6: a minimum balance gate can name any token, not only those a payment
    // gate can take
    test("balance gates are offered every token; payment gates only ICRC-2 ones", () => {
        expect(gateBalanceTokens(lookups).map((t) => t.ledger)).toEqual([icp.ledger, icrc1.ledger]);
        expect(gateTokens(lookups).map((t) => t.ledger)).toEqual([icp.ledger]);
    });
});
