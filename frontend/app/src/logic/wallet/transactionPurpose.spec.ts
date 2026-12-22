import type { AccountTransaction } from "@client";
import { describe, expect, test } from "vitest";
import { transactionPurpose } from "./transactionPurpose";
import { tokenActivity, type ActivityContext } from "./walletTokens";

describe("#11216 invariant 8: a transaction in a token's history says what it was for", () => {
    const tx = (memo: string | undefined): AccountTransaction => ({
        id: 1n,
        timestamp: new Date(0),
        amount: 100_000_000n,
        memo,
        kind: "mint",
    });
    const ctx: ActivityContext = {
        me: { userId: "aaaaa-aa", cryptoAccount: "" },
        users: new Map(),
        saved: [],
        unknown: "Unknown",
    };
    const icp = { ledger: "icp", symbol: "ICP", decimals: 8 };
    const context = (memo: string | undefined, purpose?: ActivityContext["purpose"]) =>
        tokenActivity([tx(memo)], icp, undefined, { ...ctx, purpose })[0].context;
    const purpose = (memo: string | undefined) => transactionPurpose(memo)?.key;

    test("a tip and a prize say so; a memo OpenChat didn't write says nothing", () => {
        expect(context("OC_TIP", purpose)).toBe("TIP");
        expect(context("OC_PRZ", purpose)).toBe("PRIZE");
        expect(context("rent", purpose)).toBeUndefined();
        expect(context(undefined, purpose)).toBeUndefined();
    });

    test("a wallet that doesn't ask for it lists rows as before", () => {
        expect(context("OC_TIP")).toBeUndefined();
    });
});
