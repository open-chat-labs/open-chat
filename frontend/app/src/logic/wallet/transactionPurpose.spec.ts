import { expect, test } from "vitest";
import { transactionPurpose } from "./transactionPurpose";

const text = ({ key }: { key: string }) => key;

// #11237 invariant 3
test("a history row says what the transaction was for, and its id", () => {
    expect(transactionPurpose({ id: 123n, memo: "OC_TIP" }, text)).toBe("TIP · #123");
    expect(transactionPurpose({ id: 7n, memo: "OC_PRZCL" }, text)).toBe("PRIZE CLAIM · #7");
});

test("a transaction OpenChat didn't label shows only its id", () => {
    expect(transactionPurpose({ id: 123n, memo: undefined }, text)).toBe("#123");
    expect(transactionPurpose({ id: 123n, memo: "rent" }, text)).toBe("#123");
});
