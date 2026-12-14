import { ErrorCode, type NamedAccount, type SaveCryptoAccountResponse } from "@client";
import { describe, expect, test, vi } from "vitest";
import {
    addRecipient,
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

describe("saving a recipient", () => {
    const address = "So11111111111111111111111111111111111111112";

    function setup(...answers: SaveCryptoAccountResponse[]) {
        const saveCryptoAccount = vi.fn(
            async (_account: NamedAccount): Promise<SaveCryptoAccountResponse> =>
                answers.shift() ?? { kind: "success" },
        );
        return {
            saveCryptoAccount,
            client: {
                loadSavedCryptoAccounts: async (): Promise<NamedAccount[] | undefined> => saved,
                saveCryptoAccount,
                isAccountOfMultiUserCanisterUserId: isUserIdAccount,
            },
        };
    }

    test("#10825 invariant 3: it's saved as it was sent to, and a failed save can be tried again", async () => {
        // the connection failed, then it was refused for something other than its name
        const { client, saveCryptoAccount } = setup(
            { kind: "failure" },
            { kind: "error", code: ErrorCode.InitiatorSuspended, message: undefined },
        );
        const draft = { name: " Mine ", address: ` ${address} ` };
        const saveFailed = { kind: "failed", reason: { key: "addressBook.saveFailed" } };
        expect(await addRecipient(client, draft)).toMatchObject(saveFailed);
        expect(await addRecipient(client, draft)).toMatchObject(saveFailed);
        const account = { name: "Mine", account: address };
        expect(await addRecipient(client, draft)).toEqual({ kind: "saved", account });
        expect(saveCryptoAccount.mock.calls).toEqual([[account], [account], [account]]);
    });

    test("a taken name says so, whether this device knows of it or only the canister does", async () => {
        const taken = { kind: "failed", reason: { key: "addressBook.nameTaken" } };
        const { client, saveCryptoAccount } = setup({
            kind: "error",
            code: ErrorCode.NameTaken,
            message: undefined,
        });
        expect(await addRecipient(client, { name: "exchange", address })).toMatchObject(taken);
        expect(saveCryptoAccount).not.toHaveBeenCalled();
        expect(await addRecipient(client, { name: "Mine", address })).toMatchObject(taken);
    });

    test("#11058 invariant 2: an address already saved isn't saved again, which would rename it", async () => {
        const { client, saveCryptoAccount } = setup();
        const draft = { name: "Mine", address: saved[0].account };
        expect(await addRecipient(client, draft)).toMatchObject({
            kind: "failed",
            reason: { key: "addressBook.alreadySaved" },
        });
        expect(saveCryptoAccount).not.toHaveBeenCalled();
    });

    test("#11058 invariant 2: nothing is saved when the address book doesn't load", async () => {
        const { client, saveCryptoAccount } = setup();
        client.loadSavedCryptoAccounts = async () => undefined;
        expect(await addRecipient(client, { name: "Mine", address })).toMatchObject({
            kind: "failed",
            reason: { key: "addressBook.saveFailed" },
        });
        expect(saveCryptoAccount).not.toHaveBeenCalled();
    });
});
