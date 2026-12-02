import { describe, expect, test } from "vitest";
import { walletListLoading } from "./walletListLoading";

describe("walletListLoading", () => {
    test("loading until the tokens are known", () => {
        expect(walletListLoading(0, false, false)).toBe(true);
    });

    test("loading while the balances come with nothing held yet", () => {
        expect(walletListLoading(12, true, false)).toBe(true);
    });

    test("not once something held shows, nor once the balances are in", () => {
        expect(walletListLoading(12, true, true)).toBe(false);
        expect(walletListLoading(12, false, false)).toBe(false);
        expect(walletListLoading(12, false, true)).toBe(false);
    });
});
