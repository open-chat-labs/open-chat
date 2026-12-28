import type { NervousSystemDetails } from "@client";
import { describe, expect, test } from "vitest";
import { TransferSnsFundsForm } from "./transferSnsFunds.svelte";

const OWNER = "rrkah-fqaaa-aaaaa-aaaaq-cai";

// A token whose decimals and fee are neither ICP's
const token = {
    ledger: "ledger",
    symbol: "SIX",
    decimals: 6,
    transferFee: 100n,
} as NervousSystemDetails["token"];

function filled(amount: string): TransferSnsFundsForm {
    const form = new TransferSnsFundsForm(token);
    form.recipientOwner = OWNER;
    form.amountText = amount;
    return form;
}

describe("a transfer of SNS funds", () => {
    // #11199 invariant 6: 0.29 and 1.1 are amounts that a float multiplied up by the decimals gets wrong
    test("carries exactly the amount typed, in the smallest unit of the chosen treasury's token", () => {
        const form = filled("0.29");
        expect(form.action()).toEqual({
            kind: "transfer_sns_funds",
            treasury: "SNS",
            recipient: { owner: OWNER, subaccount: undefined },
            amount: 290_000n,
        });
        expect(form.amountSent).toBe("0.29 SIX");

        form.treasury = "ICP";
        form.recipientSubaccount = "a1";
        expect(form.action()).toEqual({
            kind: "transfer_sns_funds",
            treasury: "ICP",
            recipient: { owner: OWNER, subaccount: "a1".padStart(64, "0") },
            amount: 29_000_000n,
        });
        expect(filled("1.1").action()?.amount).toBe(1_100_000n);
        expect(filled("123456789012.345678").action()?.amount).toBe(123_456_789_012_345_678n);
    });

    // #11199 invariant 7
    test.each([
        ["nothing", ""],
        ["an amount that could be read two ways", "1,000"],
        ["more decimals than the token has", "1.0000001"],
        ["less than the transfer fee", "0.000099"],
        ["more than 64 bits hold, which the ProposalsBot traps on", "18446744073709.551616"],
        ["a negative amount", "-5"],
    ])("gives no action for %s", (_, amount) => {
        const form = filled(amount);
        expect(form.valid).toBe(false);
        expect(form.action()).toBeUndefined();
    });

    test("gives no action for a recipient that isn't an account (#11199 invariant 7)", () => {
        const form = filled("1");
        form.recipientOwner = OWNER.slice(0, -1);
        expect(form.action()).toBeUndefined();
        form.recipientOwner = OWNER;
        form.recipientSubaccount = "xyz";
        expect(form.action()).toBeUndefined();
    });

    test("gives no action for an OpenChat user's id, which would lose the funds (#11199 invariant 10)", () => {
        const form = filled("1");
        form.recipientOwner = "qp43m-xeaaa-aaaaa-qaama-daa";
        expect(form.action()).toBeUndefined();
        expect(form.recipientOwnerError?.key).toBe("cryptoAccount.sendToUserId");
    });
});
