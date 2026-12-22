import { describe, expect, test } from "vitest";
import { enabledLedgers, payableLedgers, startLedger, startUnlessDisabled } from "./enabledTokens";

const icp = { ledger: "icp", enabled: true, balance: 5n };
const chat = { ledger: "chat", enabled: true, balance: 0n };
const old = { ledger: "old", enabled: false, balance: 5n };

describe("#11216 invariant 3: a disabled token can't be picked to receive, swap, tip, give or offer", () => {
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
        expect(startLedger(payableLedgers([]), "icp")).toBe("icp");
    });

    test("a tip or a transfer starts on the token asked for, held or not, unless it's disabled", () => {
        const tokens = new Map([old, icp, chat].map((t) => [t.ledger, t]));
        const payable = payableLedgers(tokens.values());
        expect(startUnlessDisabled("old", tokens, payable)).toBe("icp");
        expect(startUnlessDisabled("chat", tokens, payable)).toBe("chat");
    });
});
