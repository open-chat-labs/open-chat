import { LEDGER_CANISTER_ICP } from "@client";
import { describe, expect, test } from "vitest";
import {
    enabledLedgers,
    offeredSwapTargets,
    offeredTokens,
    payableLedgers,
    startLedger,
    startUnlessDisabled,
} from "./disabledTokens";

const icp = { ledger: "icp", enabled: true };
const chat = { ledger: "chat", enabled: true };
const dead = { ledger: "dead", enabled: false };
const tokens = new Map([icp, chat, dead].map((t) => [t.ledger, t]));

// #11237 invariant 10
test("a disabled token isn't offered to pay with", () => {
    expect(offeredTokens(tokens.values())).toEqual([icp, chat]);
});

test("a staged payment being edited keeps its token though it's disabled", () => {
    expect(offeredTokens(tokens.values(), [undefined])).toEqual([icp, chat]);
    expect(offeredTokens(tokens.values(), ["dead"])).toEqual([icp, chat, dead]);
});

// #11237 invariant 10
test("a disabled token is never swapped, to or from", () => {
    const swaps = { icp: [], chat: [], dead: [], unknown: [] };
    expect(offeredSwapTargets(swaps, "icp", tokens)).toEqual(["chat"]);
    expect(offeredSwapTargets(swaps, "dead", tokens)).toEqual([]);
});

describe("#11216 invariant 3: a disabled token can't be picked to receive, swap, tip, give or offer", () => {
    const icp = { ledger: "icp", enabled: true, balance: 5n };
    const chat = { ledger: "chat", enabled: true, balance: 0n };
    const old = { ledger: "old", enabled: false, balance: 5n };

    test("it's left out of what can be received or swapped for, held or not", () => {
        expect([...enabledLedgers([old, icp, chat])]).toEqual(["icp", "chat"]);
    });

    test("it's left out of what a payment can be made in, though it's held", () => {
        expect([...payableLedgers([old, icp, chat])]).toEqual(["icp"]);
    });

    test("a staged payment being edited keeps its token", () => {
        expect([...payableLedgers([old, icp, chat], "old")]).toEqual(["old", "icp"]);
    });

    test("a new payment doesn't start on it, though it was the last one sent", () => {
        const payable = payableLedgers([old, icp, chat]);
        expect(startLedger(payable, "old")).toBe("icp");
        expect(startLedger(payable, "icp")).toBe("icp");
    });

    test("nor when it's all the wallet holds", () => {
        expect(startLedger(payableLedgers([old, chat]), "old")).toBe(LEDGER_CANISTER_ICP);
    });

    test("a tip or a transfer starts on the token asked for, held or not, unless it's disabled", () => {
        const tokens = new Map([old, icp, chat].map((t) => [t.ledger, t]));
        const payable = payableLedgers(tokens.values());
        expect(startUnlessDisabled("old", tokens, payable)).toBe("icp");
        expect(startUnlessDisabled("chat", tokens, payable)).toBe("chat");
    });
});
