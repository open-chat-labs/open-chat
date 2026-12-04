import { describe, expect, test } from "vitest";
import {
    checkRecipientAddress,
    checkRecipientName,
    recipientAddressError,
    recipientToAdd,
} from "./addressBook";

const saved = [{ name: "Exchange", account: "ryjl3-tyaaa-aaaaa-aaaba-cai" }];
const isUserIdAccount = (a: string) => a === "qp43m-xeaaa-aaaaa-qaama-daa";

describe("the addresses the address book saves", () => {
    test("6d invariant 1: only an address addressNetwork recognises, never a MultiUser user id's account", () => {
        expect(checkRecipientAddress("", saved, isUserIdAccount)).toEqual({ kind: "empty" });
        expect(checkRecipientAddress("hello", saved, isUserIdAccount)).toEqual({
            kind: "unsupported",
        });
        expect(
            checkRecipientAddress("qp43m-xeaaa-aaaaa-qaama-daa", saved, isUserIdAccount),
        ).toEqual({ kind: "user_id" });
        expect(
            checkRecipientAddress(
                "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh",
                saved,
                isUserIdAccount,
            ),
        ).toEqual({ kind: "valid", network: "btc" });
        expect(checkRecipientAddress(" 2vxsx-fae ", saved, isUserIdAccount)).toEqual({
            kind: "valid",
            network: "icrc",
        });
    });

    test("an address already saved is refused, unless it's the one being renamed", () => {
        const address = "ryjl3-tyaaa-aaaaa-aaaba-cai";
        const check = checkRecipientAddress(address, saved, isUserIdAccount);
        expect(check).toEqual({ kind: "saved", name: "Exchange" });
        expect(recipientAddressError(check)).toMatchObject({ key: "addressBook.alreadySaved" });
        expect(checkRecipientAddress(address, saved, isUserIdAccount, address)).toMatchObject({
            kind: "valid",
        });
    });

    test("a name is needed, and not another recipient's in any case", () => {
        expect(checkRecipientName("  ", saved)).toEqual({ kind: "empty" });
        expect(checkRecipientName("exchange", saved)).toEqual({ kind: "taken" });
        // compared as the canister keeps it: a longer name is cut to 25 characters
        const long = [{ name: "Cold storage wallet numbe", account: "ccc" }];
        expect(checkRecipientName("cold storage wallet number two", long)).toEqual({
            kind: "taken",
        });
        expect(checkRecipientName("EXCHANGE", saved, "ryjl3-tyaaa-aaaaa-aaaba-cai")).toEqual({
            kind: "valid",
        });
    });
});

describe("adding a recipient", () => {
    test("#10825 invariant 3: an address just sent to is saved exactly as it was sent to", () => {
        // an ICP account identifier in capitals, a Solana address (case matters), an EVM address
        const sentTo = [
            "517A929E03DE7038888D2CF7370AB7BF605405CE5795EFA87464EC0E7A03BEAA",
            "So11111111111111111111111111111111111111112",
            "0x4e2a9f07c1b3dd58e7a9b2c06f1d3e8a5c7b9d21",
        ];
        for (const address of sentTo) {
            expect(
                recipientToAdd(
                    { name: " Mine ", address: ` ${address}\n` },
                    saved,
                    isUserIdAccount,
                ),
            ).toEqual({ name: "Mine", account: address });
        }
    });

    test("nothing when the address or the name can't be saved", () => {
        const draft = (address: string, name = "New") => ({ address, name });
        expect(recipientToAdd(draft("hello"), saved, isUserIdAccount)).toBeUndefined();
        expect(recipientToAdd(draft(saved[0].account), saved, isUserIdAccount)).toBeUndefined();
        expect(
            recipientToAdd(draft("qp43m-xeaaa-aaaaa-qaama-daa"), saved, isUserIdAccount),
        ).toBeUndefined();
        expect(
            recipientToAdd(draft("2vxsx-fae", "exchange"), saved, isUserIdAccount),
        ).toBeUndefined();
    });
});
