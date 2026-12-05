import type { AccessGateConfig, CryptocurrencyDetails, NervousSystemDetails } from "@client";
import { describe, expect, test } from "vitest";
import { i18nKey } from "@src/i18n/i18n";
import {
    gateAssets,
    gateConfig,
    gatesProblem,
    gatesState,
    type GateLookups,
} from "./gates.adapter";

const icp = { ledger: "icp-ledger", symbol: "ICP", name: "ICP", decimals: 8, transferFee: 10_000n };
const eth = {
    ledger: "eth-ledger",
    symbol: "ckETH",
    name: "ckETH",
    decimals: 18,
    transferFee: 2_000_000_000_000n,
};
const ns = {
    governanceCanisterId: "gov",
    ledgerCanisterId: "chat-ledger",
    token: {
        ledger: "chat-ledger",
        symbol: "CHAT",
        name: "OpenChat",
        decimals: 8,
        transferFee: 100_000n,
    },
};

const lookups: GateLookups = {
    tokens: new Map([
        [icp.ledger, icp as CryptocurrencyDetails],
        [eth.ledger, eth as CryptocurrencyDetails],
    ]),
    nervousSystems: new Map([[ns.governanceCanisterId, ns as NervousSystemDetails]]),
};

const moneyGates: AccessGateConfig = {
    gate: {
        kind: "composite_gate",
        operator: "or",
        gates: [
            // an amount with every decimal place used, and one with 18 decimals
            {
                kind: "payment_gate",
                ledgerCanister: icp.ledger,
                amount: 123_456_789n,
                fee: 10_000n,
            },
            {
                kind: "token_balance_gate",
                ledgerCanister: eth.ledger,
                minBalance: 1_000_000_000_000_000_001n,
            },
            {
                kind: "neuron_gate",
                governanceCanister: ns.governanceCanisterId,
                minStakeE8s: 2_550_000_000,
                minDissolveDelay: 30 * 24 * 60 * 60 * 1000,
            },
        ],
    },
    expiry: BigInt(84 * 24 * 60 * 60 * 1000),
};

describe("the gates adapter", () => {
    // 4a invariant 7: an amount read into the editor and written back is the same bigint, and a
    // typed amount converts with the token's decimals
    test("reading and writing back keeps every amount exactly, and a typed amount converts with the token's decimals", () => {
        const state = gatesState(moneyGates, lookups);
        expect(state.rules.map((r) => [r.a, r.b])).toEqual([
            ["1.23456789", ""],
            ["1.000000000000000001", ""],
            ["30", "25.50"],
        ]);
        expect(gateConfig(state, moneyGates, lookups)).toEqual(moneyGates);

        // the same rules typed afresh (new ids) convert to the same amounts
        const typed = { ...state, rules: state.rules.map((r, i) => ({ ...r, id: `new${i}` })) };
        const back = gateConfig(typed, moneyGates, lookups).gate;
        expect(back.kind === "composite_gate" && back.gates).toEqual([
            {
                kind: "payment_gate",
                ledgerCanister: icp.ledger,
                amount: 123_456_789n,
                fee: icp.transferFee,
            },
            {
                kind: "token_balance_gate",
                ledgerCanister: eth.ledger,
                minBalance: 1_000_000_000_000_000_001n,
            },
            {
                kind: "neuron_gate",
                governanceCanister: ns.governanceCanisterId,
                minStakeE8s: 2_550_000_000,
                minDissolveDelay: 30 * 24 * 60 * 60 * 1000,
            },
        ]);
    });

    // 4a invariant 7: saving without touching a gate never changes it, even one the editor can't
    // rebuild (a token the app doesn't know, or a fee the token no longer charges)
    test("an untouched gate saves unchanged, on an unknown token or with an old fee", () => {
        const config: AccessGateConfig = {
            gate: {
                kind: "composite_gate",
                operator: "and",
                gates: [
                    { kind: "payment_gate", ledgerCanister: "unknown-ledger", amount: 5n, fee: 1n },
                    {
                        kind: "payment_gate",
                        ledgerCanister: icp.ledger,
                        amount: 100_000_000n,
                        fee: 1n,
                    },
                ],
            },
            expiry: undefined,
        };
        expect(gateConfig(gatesState(config, lookups), config, lookups)).toEqual(config);

        // and an edited one saves the edit
        const state = gatesState(config, lookups);
        const edited = {
            ...state,
            rules: state.rules.map((r) => (r.asset === icp.ledger ? { ...r, a: "2.5" } : r)),
        };
        const back = gateConfig(edited, config, lookups).gate;
        expect(back.kind === "composite_gate" && back.gates[1]).toEqual({
            kind: "payment_gate",
            ledgerCanister: icp.ledger,
            amount: 250_000_000n,
            fee: icp.transferFee,
        });
    });

    // #10706 invariant 3: the web refuses to save a payment gate priced below 100 transfer fees,
    // rather than leaving it out. A gate saved under the minimum before stays savable untouched.
    test("a new or changed price below the minimum stops the save, an untouched one doesn't", () => {
        const config: AccessGateConfig = {
            gate: {
                kind: "payment_gate",
                ledgerCanister: icp.ledger,
                amount: 20_000n,
                fee: 10_000n,
            },
            expiry: undefined,
        };
        const state = gatesState(config, lookups);
        expect(gatesProblem(state, config, lookups)).toBeUndefined();

        const cheap = { ...state, rules: state.rules.map((r) => ({ ...r, a: "0.0099" })) };
        expect(gatesProblem(cheap, config, lookups)).toEqual(
            i18nKey("access.minimumPrice", { n: "0.01", token: "ICP" }),
        );
        const enough = { ...state, rules: state.rules.map((r) => ({ ...r, a: "0.01" })) };
        expect(gatesProblem(enough, config, lookups)).toBeUndefined();
    });

    // #10706 invariant 4: an old cheap payment kept unchanged in an edited composite gate still
    // saves, and saves as it was
    test("an untouched cheap payment in an edited composite gate doesn't stop the save", () => {
        const cheap = {
            kind: "payment_gate" as const,
            ledgerCanister: icp.ledger,
            amount: 20_000n,
            fee: 10_000n,
        };
        const config: AccessGateConfig = {
            gate: {
                kind: "composite_gate",
                operator: "or",
                gates: [cheap, { kind: "diamond_gate" }],
            },
            expiry: undefined,
        };
        const state = gatesState(config, lookups);
        const edited = {
            ...state,
            rules: state.rules.map((r) => (r.type === "diamond" ? { ...r, type: "lifetime" } : r)),
        };
        expect(gatesProblem(edited, config, lookups)).toBeUndefined();
        expect(gateConfig(edited, config, lookups).gate).toEqual({
            kind: "composite_gate",
            operator: "or",
            gates: [cheap, { kind: "lifetime_diamond_gate" }],
        });
    });

    // #10817 invariant 1: a new or changed rule that would be left out of the saved config stops
    // the save with its reason, rather than being dropped
    test("a rule gateConfig would leave out stops the save with its reason", () => {
        const none: AccessGateConfig = { gate: { kind: "no_gate" }, expiry: undefined };
        const state = (a: string) => ({
            ...gatesState(none, lookups),
            count: 2,
            rules: [
                { id: "n1", type: "diamond", asset: "", a: "", b: "" },
                { id: "n2", type: "chit", asset: "", a, b: "" },
            ],
        });
        expect(gatesProblem(state("1.5"), none, lookups)).toEqual(i18nKey("access.chitInvalid"));
        expect(gatesProblem(state("15"), none, lookups)).toBeUndefined();
    });

    // #10817 invariant 3: more than 10 gates, counting a dormant one kept, stops the save
    test("an eleventh gate stops the save", () => {
        const config: AccessGateConfig = {
            gate: { kind: "unique_person_gate" },
            expiry: undefined,
        };
        const rules = (n: number) =>
            Array.from({ length: n }, (_, i) => ({
                id: `n${i}`,
                type: "chit",
                asset: "",
                a: String(i + 1),
                b: "",
            }));
        const state = (n: number) => ({ ...gatesState(config, lookups), rules: rules(n) });
        expect(gatesProblem(state(9), config, lookups)).toBeUndefined();
        expect(gatesProblem(state(10), config, lookups)).toEqual(
            i18nKey("access.tooManyGates", { n: 10 }),
        );
    });

    // 4a invariant 3: never shows a unique-person gate, and keeps a dormant one on the way back
    test("never shows a unique-person gate, and writing back keeps a dormant one", () => {
        const config: AccessGateConfig = {
            gate: {
                kind: "composite_gate",
                operator: "and",
                gates: [{ kind: "diamond_gate" }, { kind: "unique_person_gate" }],
            },
            expiry: undefined,
        };
        const state = gatesState(config, lookups);
        expect(state.rules.map((r) => r.type)).toEqual(["diamond"]);
        expect(gateConfig(state, config, lookups)).toEqual(config);

        // removing the only shown gate still keeps it
        expect(gateConfig({ ...state, rules: [] }, config, lookups).gate).toEqual({
            kind: "unique_person_gate",
        });
        // and a unique-person rule handed back is never written
        const added = {
            ...state,
            rules: [...state.rules, { id: "x", type: "unique", asset: "", a: "", b: "" }],
        };
        expect(
            gateConfig(added, { gate: { kind: "no_gate" }, expiry: undefined }, lookups).gate,
        ).toEqual({
            kind: "diamond_gate",
        });
    });

    // #10817 invariants 2, 3 and 6: what the dialogs are handed for the gate editor (they spread
    // gateAssets): never the unique-person gate, at most 10 gates, and every token for balance gates
    test("the gate editor is handed its types, its limit and every token for balance gates", () => {
        const icrc2 = { ...icp, supportedStandards: ["ICRC-1", "ICRC-2"] } as CryptocurrencyDetails;
        const icrc1 = {
            ...icp,
            ledger: "icrc1-ledger",
            symbol: "OLD",
            supportedStandards: ["ICRC-1"],
        } as CryptocurrencyDetails;
        const assets = gateAssets({
            tokens: new Map([
                [icrc2.ledger, icrc2],
                [icrc1.ledger, icrc1],
            ]),
            nervousSystems: new Map(),
        });
        expect(assets.gateBalanceTokens.map((t) => t.id)).toContain(icrc1.ledger);
        expect(assets.gateTokens.map((t) => t.id)).toEqual([icrc2.ledger]);
        expect(assets.gateTypes).not.toContain("unique");
        expect(assets.gateMax).toBe(10);
    });
});
