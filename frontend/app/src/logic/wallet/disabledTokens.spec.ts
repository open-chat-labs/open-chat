import { expect, test } from "vitest";
import { offeredSwapTargets, offeredTokens } from "./disabledTokens";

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
