import {
    LEDGER_CANISTER_CKBTC,
    LEDGER_CANISTER_ICP,
    type CryptoTransferOutcome,
    type OpenChat,
    type WithdrawOutcome,
} from "@client";
import { describe, expect, test, vi } from "vitest";
import { sendFromWallet, walletAddressCheck } from "./walletSendFlow";

const icp = {
    ledger: "icp-ledger",
    symbol: "ICP",
    decimals: 8,
    transferFee: 10_000n,
    oneSecEnabled: false,
    evmContractAddresses: [],
};

function client(transfer: CryptoTransferOutcome, withdrawal: WithdrawOutcome) {
    return {
        sendCryptoTransfer: vi.fn<OpenChat["sendCryptoTransfer"]>(async () => transfer),
        withdraw: vi.fn<OpenChat["withdraw"]>(async () => withdrawal),
    };
}

describe("a send from the wallet", () => {
    test("to a person: a transfer in their DM, with the note", async () => {
        const c = client(
            { kind: "sent" } as CryptoTransferOutcome,
            { kind: "sent" } as WithdrawOutcome,
        );
        const out = await sendFromWallet(
            c,
            icp,
            100_000_000n,
            {
                amountText: "0.5",
                max: false,
                userId: "u1",
                to: "u1",
                network: "ledger",
                memo: "lunch",
            },
            {},
        );
        expect(out).toEqual({ kind: "sent" });
        expect(c.sendCryptoTransfer).toHaveBeenCalledOnce();
        expect(c.sendCryptoTransfer.mock.calls[0][0]).toEqual({
            chatId: { kind: "direct_chat", userId: "u1" },
        });
        expect(c.sendCryptoTransfer.mock.calls[0][2]).toBe("lunch");
        expect(c.withdraw).not.toHaveBeenCalled();
    });

    test("to an address: a withdrawal over the ledger paying its fee", async () => {
        const c = client(
            { kind: "sent" } as CryptoTransferOutcome,
            { kind: "cancelled" } as WithdrawOutcome,
        );
        const out = await sendFromWallet(
            c,
            icp,
            100_000_000n,
            { amountText: "0.5", max: false, to: "2vxsx-fae", network: "ledger" },
            {},
        );
        expect(out).toEqual({ kind: "not_sent" });
        expect(c.withdraw).toHaveBeenCalledWith({
            ledger: "icp-ledger",
            symbol: "ICP",
            route: { kind: "ledger" },
            to: "2vxsx-fae",
            amount: 50_000_000n,
            fee: 10_000n,
        });
    });

    test("too little to a person, or nothing at all, sends nothing", async () => {
        const c = client(
            { kind: "sent" } as CryptoTransferOutcome,
            { kind: "sent" } as WithdrawOutcome,
        );
        const base = { max: false, userId: "u1", to: "u1", network: "ledger" };
        expect(
            await sendFromWallet(c, icp, 1n, { ...base, amountText: "0.00001" }, {}),
        ).toEqual({
            kind: "too_small",
            minimum: 100_000n,
        });
        expect(await sendFromWallet(c, icp, 1n, { ...base, amountText: "" }, {})).toEqual({
            kind: "nothing",
        });
        expect(c.sendCryptoTransfer).not.toHaveBeenCalled();
    });

    test("a send's block comes back where the ledger named it", async () => {
        const c = client(
            { kind: "sent" } as CryptoTransferOutcome,
            { kind: "sent", blockIndex: 42n } as WithdrawOutcome,
        );
        const out = await sendFromWallet(
            c,
            icp,
            100_000_000n,
            { amountText: "0.5", max: false, to: "2vxsx-fae", network: "ledger" },
            {},
        );
        expect(out).toEqual({ kind: "sent", blockIndex: 42n });
    });

    test("a refused PIN says so", async () => {
        const c = client(
            { kind: "pin_failed" } as CryptoTransferOutcome,
            { kind: "sent" } as WithdrawOutcome,
        );
        const out = await sendFromWallet(
            c,
            icp,
            100_000_000n,
            { amountText: "0.5", max: false, userId: "u1", to: "u1", network: "ledger" },
            {},
        );
        expect(out).toEqual({ kind: "failed", reason: "pin" });
    });
});

describe("the addresses Send takes", () => {
    const owner = {
        cryptoAccount: "a".repeat(64),
        userId: "rrkah-fqaaa-aaaaa-aaaaq-cai",
        principal: () => "2vxsx-fae",
    };
    const token = (ledger: string, symbol: string) => ({
        ledger,
        symbol,
        oneSecEnabled: false,
        evmContractAddresses: [],
    });
    const btcAddress = "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq";

    test("never an account of a MultiUser user id, and only on the token's networks", () => {
        const check = walletAddressCheck(
            owner,
            (address) => address === "ryjl3-tyaaa-aaaaa-aaaba-cai",
        );
        expect(check("ryjl3-tyaaa-aaaaa-aaaba-cai", token(LEDGER_CANISTER_ICP, "ICP"))).toBe(false);
        expect(check(btcAddress, token(LEDGER_CANISTER_ICP, "ICP"))).toBe(false);
        expect(check(btcAddress, token(LEDGER_CANISTER_CKBTC, "BTC"))).toBe(true);
        expect(check("qoctq-giaaa-aaaaa-aaaea-cai", token("chat-ledger", "CHAT"))).toBe(true);
    });

    test("a Bitcoin address only on ckBTC's own ledger, whatever the symbol", () => {
        const check = walletAddressCheck(owner, () => false);
        expect(check(btcAddress, token("another-ledger", "BTC"))).toBe(false);
    });

    test("only the networks a Send reaches, when it reaches fewer", () => {
        const check = walletAddressCheck(owner, () => false, () => ["icrc"]);
        expect(check(btcAddress, token(LEDGER_CANISTER_CKBTC, "BTC"))).toBe(false);
        expect(check("qoctq-giaaa-aaaaa-aaaea-cai", token(LEDGER_CANISTER_CKBTC, "BTC"))).toBe(
            true,
        );
    });
});
