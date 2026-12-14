import {
    BASE_NETWORK,
    ETHEREUM_NETWORK,
    i18nKey,
    LEDGER_CANISTER_CKBTC,
    LEDGER_CANISTER_CKSOL,
    type EvmChain,
    type OneSecTransferFees,
} from "@client";
import { describe, expect, test } from "vitest";
import { pendingTransfer } from "../cryptoTransfer/cryptoTransferForm.svelte";
import { userWalletAddress } from "./receiveAddress";
import {
    acceptsAddress,
    amountUnits,
    canonicalAccount,
    chainRoutes,
    ownAccounts,
    sendAnswer,
    sendCost,
    oneSecNetworkFee,
    sendMaximum,
    sendMinimum,
    sendNetworks,
    sendPlan,
    type SendToken,
} from "./walletSend";

const chat: SendToken = {
    ledger: "chat-ledger",
    symbol: "CHAT",
    decimals: 8,
    transferFee: 100_000n,
    oneSecEnabled: false,
    evmContractAddresses: [],
};
// ckBTC, which the wallet calls BTC
const ckbtc: SendToken = {
    ...chat,
    ledger: LEDGER_CANISTER_CKBTC,
    symbol: "BTC",
};
const eth: SendToken = {
    ledger: "cketh",
    symbol: "ckETH",
    decimals: 18,
    transferFee: 2_000_000_000_000n,
    oneSecEnabled: false,
    evmContractAddresses: [],
};
const cksol: SendToken = {
    ledger: LEDGER_CANISTER_CKSOL,
    symbol: "ckSOL",
    decimals: 9,
    transferFee: 10_000n,
    oneSecEnabled: false,
    evmContractAddresses: [],
};
const usdc: SendToken = {
    ledger: "ckusdc",
    symbol: "USDC",
    decimals: 6,
    transferFee: 10_000n,
    oneSecEnabled: true,
    evmContractAddresses: [
        { token: "USDC", chain: ETHEREUM_NETWORK, address: "0x1" },
        { token: "USDC", chain: BASE_NETWORK, address: "0x2" },
    ],
};
const btc = { fee: 5_000n, minimum: 10_000n };
const sol = { minWithdrawalAmount: 1_000_000n, withdrawalFee: 5_000n };
const oneSecFee = (chain: EvmChain, minAmount: bigint): OneSecTransferFees => ({
    sourceToken: "USDC",
    sourceChain: "ICP",
    destinationToken: "USDC",
    destinationChain: chain,
    minAmount,
    maxAmount: 10n ** 12n,
    latestTransferFee: 300_000n,
    protocolFeePercent: 0.1,
});
const minters = {
    btc,
    sol,
    oneSec: [oneSecFee(ETHEREUM_NETWORK, 2_000_000n), oneSecFee(BASE_NETWORK, 500_000n)],
};
const SOLANA = "So11111111111111111111111111111111111111112";
const EVM = "0x4e2a9f07c1b3dd58e7a9b2c06f1d3e8a5c7b9d21";
const request = (over: Partial<Parameters<typeof sendPlan>[0]> = {}) => ({
    amountText: "1.5",
    max: false,
    to: "",
    network: "icp",
    ...over,
});

describe("the amount sent", () => {
    test("invariant 1: the amount entered in ledger units, without float rounding, for 8 and 18 decimals", () => {
        expect(amountUnits("1.5", 8)).toBe(150_000_000n);
        expect(amountUnits("0.1", 8)).toBe(10_000_000n);
        expect(amountUnits("0.00000001", 8)).toBe(1n);
        // 0.1 + 0.2 as floats is 0.30000000000000004; as digits, exactly 0.3
        expect(amountUnits("0.3", 18)).toBe(300_000_000_000_000_000n);
        expect(amountUnits("123456789.123456789123456789", 18)).toBe(
            123_456_789_123_456_789_123_456_789n,
        );
        expect(amountUnits("2", 18)).toBe(2_000_000_000_000_000_000n);
        // a comma decimal, digits past the token's decimals dropped, junk is nothing
        expect(amountUnits("0,5", 8)).toBe(50_000_000n);
        expect(amountUnits("0.123456789", 8)).toBe(12_345_678n);
        expect(amountUnits("abc", 8)).toBe(0n);
        expect(amountUnits("", 8)).toBe(0n);
    });

    test("Max sends what's left after the fees: one to an address, plus the approval for a person or Bitcoin", () => {
        const balance = 1_000_000_000n;
        expect(sendPlan(request({ max: true, to: "abc" }), chat, balance)).toMatchObject({
            amount: balance - 100_000n,
        });
        expect(sendPlan(request({ max: true, userId: "u1" }), chat, balance)).toMatchObject({
            amount: balance - 200_000n,
        });
        // to Bitcoin, Max burns all but the fee and the approval; the minter's fee comes out of it
        expect(
            sendPlan(request({ max: true, to: "bc1", network: "btc" }), ckbtc, balance, { btc }),
        ).toMatchObject({ amount: balance - 200_000n });
        // nothing left to send: no plan
        expect(sendPlan(request({ max: true, to: "abc" }), chat, 50_000n)).toBeUndefined();
        expect(sendPlan(request({ amountText: "0" }), chat, balance)).toBeUndefined();
    });
});

describe("where a send goes", () => {
    test("invariant 2: the fee is the ledger's, never the form's", () => {
        expect(sendPlan(request({ to: "abc" }), eth, 10n ** 19n)).toMatchObject({
            fee: 2_000_000_000_000n,
        });
        expect(pendingTransfer(eth, "u1", 1n).feeE8s).toBe(2_000_000_000_000n);
    });

    test("invariant 3: a person gets a transfer in their DM; an address a withdrawal, over the network the form chose", () => {
        expect(sendPlan(request({ userId: "u1", to: "u1" }), chat, 10n ** 10n)).toEqual({
            kind: "transfer",
            userId: "u1",
            amount: 150_000_000n,
        });
        expect(sendPlan(request({ to: "abc" }), chat, 10n ** 10n)).toMatchObject({
            kind: "withdraw",
            to: "abc",
            route: { kind: "ledger" },
        });
        expect(
            sendPlan(request({ to: "bc1", network: "btc" }), ckbtc, 10n ** 10n, { btc }),
        ).toMatchObject({
            kind: "withdraw",
            route: { kind: "btc" },
            amount: 150_000_000n,
        });
    });

    // As the old WithdrawForm sends it: the minter's fee is never burnt on top of the amount
    test("#10827 invariant 1: a Bitcoin withdrawal burns the amount typed, and the minter takes its fee out of it", () => {
        expect(sendPlan(request({ to: "bc1", network: "btc" }), ckbtc, 10n ** 10n)).toBeUndefined();
        const btc = { fee: 5_000n, minimum: 50_000n };
        // the minimum is the minter's own, on the amount typed
        expect(
            sendPlan(
                request({ amountText: "0.00049999", to: "bc1", network: "btc" }),
                ckbtc,
                10n ** 10n,
                { btc },
            ),
        ).toEqual({ kind: "too_small", minimum: 50_000n });
        expect(
            sendPlan(
                request({ amountText: "0.0005", to: "bc1", network: "btc" }),
                ckbtc,
                10n ** 10n,
                { btc },
            ),
        ).toEqual({
            kind: "withdraw",
            to: "bc1",
            route: { kind: "btc" },
            amount: 50_000n,
            fee: ckbtc.transferFee,
        });
        // what Send shows on top is the ledger's fee and the approval, not the minter's fee
        expect(sendCost(ckbtc, "btc")).toBe(200_000n);
    });

    test("#10825 invariant 2: a Solana or EVM address goes over its network's route, for exactly the amount typed", () => {
        expect(
            sendPlan(
                request({ amountText: "0.123456789", to: SOLANA }),
                cksol,
                10n ** 10n,
                minters,
            ),
        ).toEqual({
            kind: "withdraw",
            to: SOLANA,
            route: { kind: "sol" },
            amount: 123_456_789n,
            fee: 10_000n,
        });
        expect(
            sendPlan(
                request({ amountText: "2.5", to: EVM, network: BASE_NETWORK }),
                usdc,
                10n ** 10n,
                minters,
            ),
        ).toEqual({
            kind: "withdraw",
            to: EVM,
            route: { kind: "one_sec", chain: BASE_NETWORK },
            amount: 2_500_000n,
            fee: 10_000n,
        });
        // Max: all but the ledger fee and the approval, the minter's fee coming out of what arrives
        expect(
            sendPlan(request({ max: true, to: SOLANA }), cksol, 10n ** 10n, minters),
        ).toMatchObject({
            amount: 10n ** 10n - 20_000n,
        });
    });

    test("#10825 invariant 2: a Solana or EVM address the token can't reach, or a chain it doesn't go to, sends nothing", () => {
        // Solana only from ckSOL (by ledger, not symbol)
        expect(sendPlan(request({ to: SOLANA }), chat, 10n ** 10n, minters)).toBeUndefined();
        expect(
            sendPlan(request({ to: SOLANA }), { ...chat, symbol: "ckSOL" }, 10n ** 10n, minters),
        ).toBeUndefined();
        // an EVM address only from a token oneSec takes there, and only to a chain it goes to
        expect(
            sendPlan(request({ to: EVM, network: BASE_NETWORK }), chat, 10n ** 10n, minters),
        ).toBeUndefined();
        expect(
            sendPlan(request({ to: EVM, network: "Arbitrum" }), usdc, 10n ** 10n, minters),
        ).toBeUndefined();
        expect(
            sendPlan(request({ to: EVM, network: "eth" }), usdc, 10n ** 10n, minters),
        ).toBeUndefined();
        // not before the minter has answered
        expect(sendPlan(request({ to: SOLANA }), cksol, 10n ** 10n, {})).toBeUndefined();
        expect(
            sendPlan(request({ to: EVM, network: BASE_NETWORK }), usdc, 10n ** 10n, {}),
        ).toBeUndefined();
    });

    test("#10825 invariant 1: the minimum Send shows is the one a send under it is refused at, for each route", () => {
        const cases: [Parameters<typeof request>[0], SendToken, bigint][] = [
            [{ userId: "u1", to: "u1" }, chat, 1_000_000n],
            [{ to: "bc1", network: "btc" }, ckbtc, 10_000n],
            [{ to: SOLANA }, cksol, 1_000_000n],
            [{ to: EVM, network: ETHEREUM_NETWORK }, usdc, 2_000_000n],
            [{ to: EVM, network: BASE_NETWORK }, usdc, 500_000n],
        ];
        for (const [over, token, expected] of cases) {
            const minimum = sendMinimum(request(over), token, minters);
            expect(minimum).toBe(expected);
            const text = (units: bigint) =>
                (Number(units) / 10 ** token.decimals).toFixed(token.decimals);
            expect(
                sendPlan(
                    request({ ...over, amountText: text(expected - 1n) }),
                    token,
                    10n ** 12n,
                    minters,
                ),
            ).toEqual({ kind: "too_small", minimum: expected });
            expect(
                sendPlan(
                    request({ ...over, amountText: text(expected) }),
                    token,
                    10n ** 12n,
                    minters,
                ),
            ).toMatchObject({ kind: expect.stringMatching(/^(transfer|withdraw)$/) });
        }
        // an IC address over the ledger has none
        expect(sendMinimum(request({ to: "abc" }), chat, minters)).toBe(0n);
    });

    test("#11055 invariant 1: over the most oneSec takes to the chain picked, nothing is planned to send", () => {
        const answered = {
            oneSec: [
                { ...oneSecFee(ETHEREUM_NETWORK, 1n), maxAmount: 50_000_000n },
                { ...oneSecFee(BASE_NETWORK, 1n), maxAmount: 20_000_000n },
            ],
        };
        const base = request({ to: EVM, network: BASE_NETWORK });
        const plan = (over: Partial<typeof base>) =>
            sendPlan({ ...base, ...over }, usdc, 30_000_000n, answered);
        const refused = { kind: "too_large", maximum: 20_000_000n };
        expect(sendMaximum(base, usdc, answered)).toBe(20_000_000n);
        expect(plan({ amountText: "20" })).toMatchObject({ kind: "withdraw" });
        expect(plan({ amountText: "20.000001" })).toEqual(refused);
        expect(plan({ max: true })).toEqual(refused);
        expect(plan({ amountText: "20.000001", network: ETHEREUM_NETWORK })).toMatchObject({
            kind: "withdraw",
        });
        // the other routes have none
        expect(sendMaximum(request({ to: SOLANA }), cksol, minters)).toBeUndefined();
    });

    test("#11055 invariant 2: any percentage gives oneSec's fee", () => {
        const fee = (protocolFeePercent: number) =>
            oneSecNetworkFee(
                { ...oneSecFee(BASE_NETWORK, 1n), protocolFeePercent },
                1_000_000_000n,
            ) - 300_000n;
        expect(fee(0)).toBe(0n);
        expect(fee(0.07)).toBe(700_000n);
        expect(fee(0.125)).toBe(1_250_000n);
        expect(fee(1 / 3)).toBe(3_333_330n);
    });

    test("the routes Send offers for a Solana or EVM address, priced once the minter has answered", () => {
        expect(chainRoutes(cksol, "sol", 1_000_000n, minters)).toEqual([
            { id: "sol", label: "Solana", cost: 20_000n, deducted: 5_000n },
        ]);
        expect(chainRoutes(cksol, "sol", 1_000_000n, {})).toEqual([{ id: "sol", label: "Solana" }]);
        // oneSec takes its transfer fee and 0.1%
        expect(chainRoutes(usdc, "eth", 10_000_000n, minters)).toEqual([
            { id: ETHEREUM_NETWORK, label: ETHEREUM_NETWORK, cost: 20_000n, deducted: 310_000n },
            { id: BASE_NETWORK, label: BASE_NETWORK, cost: 20_000n, deducted: 310_000n },
        ]);
        expect(chainRoutes(chat, "eth", 1n, minters)).toEqual([]);
        expect(chainRoutes(chat, "sol", 1n, minters)).toEqual([]);
    });

    test("a transfer to a person under ten fees is refused, as the old in-chat transfer does; an address has no minimum", () => {
        expect(
            sendPlan(request({ amountText: "0.000001", userId: "u1" }), chat, 10n ** 10n),
        ).toEqual({ kind: "too_small", minimum: 1_000_000n });
        expect(
            sendPlan(request({ amountText: "0.01", userId: "u1" }), chat, 10n ** 10n),
        ).toMatchObject({ kind: "transfer", amount: 1_000_000n });
        expect(
            sendPlan(request({ amountText: "0.0005", to: "abc" }), chat, 10n ** 10n),
        ).toMatchObject({ kind: "withdraw", amount: 50_000n });
    });

    test("a Bitcoin address only over Bitcoin's own network: the ledger can't send there", () => {
        const bitcoin = "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh";
        expect(
            sendPlan(request({ to: bitcoin, network: "ckbtc" }), ckbtc, 10n ** 10n, { btc }),
        ).toBeUndefined();
        expect(
            sendPlan(request({ to: bitcoin, network: "btc" }), ckbtc, 10n ** 10n, { btc }),
        ).toMatchObject({
            route: { kind: "btc" },
        });
    });

    test("#10825 invariant 4: only the ckBTC ledger can take the Bitcoin route; any other token with network btc gets no plan", () => {
        const bitcoin = "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh";
        // another registry token that the wallet also calls BTC, and an ordinary one
        const otherBtc: SendToken = { ...ckbtc, ledger: "other-btc-ledger" };
        for (const token of [otherBtc, chat]) {
            expect(
                sendPlan(request({ to: bitcoin, network: "btc" }), token, 10n ** 10n, { btc }),
            ).toBeUndefined();
            expect(
                sendMinimum(request({ to: bitcoin, network: "btc" }), token, { btc }),
            ).toBeUndefined();
            expect(sendNetworks(token)).not.toContain("btc");
        }
        expect(sendNetworks(ckbtc)).toContain("btc");
    });

    test("what Send shows on top: a fee to an address, the approval too for a person or a minter", () => {
        expect(sendCost(chat, "address")).toBe(100_000n);
        expect(sendCost(chat, "person")).toBe(200_000n);
        expect(sendCost(chat, "btc")).toBe(200_000n);
    });
});

describe("the addresses a send accepts", () => {
    const ctx = {
        ownAccounts: ["aaaaa-aa"],
        isUserIdAccount: (a: string) => a === "user-id-account",
    };
    const principal = "ryjl3-tyaaa-aaaaa-aaaba-cai";
    const accountId = "517a929e03de7038888d2cf7370ab7bf605405ce5795efa87464ec0e7a03beaa";

    test("an IC account for any token; an ICP account identifier only for ICP; never the user's own or a user id's", () => {
        expect(acceptsAddress(principal, sendNetworks(chat), ctx)).toBe(true);
        expect(acceptsAddress(accountId, sendNetworks(chat), ctx)).toBe(false);
        expect(acceptsAddress(accountId, sendNetworks({ ...chat, symbol: "ICP" }), ctx)).toBe(true);
        expect(acceptsAddress("aaaaa-aa", sendNetworks(chat), ctx)).toBe(false);
        expect(
            acceptsAddress("user-id-account", sendNetworks(chat), {
                ...ctx,
                isUserIdAccount: () => true,
            }),
        ).toBe(false);
    });

    test("a Solana address only for ckSOL, an EVM address only for a token oneSec takes there", () => {
        expect(acceptsAddress(SOLANA, sendNetworks(cksol), ctx)).toBe(true);
        expect(acceptsAddress(SOLANA, sendNetworks(chat), ctx)).toBe(false);
        expect(acceptsAddress(EVM, sendNetworks(usdc), ctx)).toBe(true);
        expect(acceptsAddress(EVM, sendNetworks(chat), ctx)).toBe(false);
        expect(acceptsAddress(EVM, sendNetworks({ ...usdc, oneSecEnabled: false }), ctx)).toBe(
            false,
        );
    });
});

describe("the user's own wallet", () => {
    test("for ICP, both its account identifier and its ICRC account; for another token, the ICRC account", () => {
        const owner = {
            cryptoAccount: "icp-account-identifier",
            userId: "qp43m-xeaaa-aaaaa-qaama-daa",
            principal: () => "2vxsx-fae",
        };
        const icrc = userWalletAddress(owner.userId, owner.principal);
        expect(ownAccounts("ICP", owner)).toEqual(["icp-account-identifier", icrc]);
        expect(ownAccounts("CHAT", owner)).toEqual([icrc]);
    });

    test("another spelling of the user's own account is still theirs", () => {
        const ctx = {
            ownAccounts: ownAccounts("ICP", {
                cryptoAccount: "517a929e03de7038888d2cf7370ab7bf605405ce5795efa87464ec0e7a03beaa",
                userId: "qp43m-xeaaa-aaaaa-qaama-daa",
                principal: () => "2vxsx-fae",
            }),
            isUserIdAccount: () => false,
        };
        const upper = "517A929E03DE7038888D2CF7370AB7BF605405CE5795EFA87464EC0E7A03BEAA";
        expect(acceptsAddress(upper, sendNetworks({ ...chat, symbol: "ICP" }), ctx)).toBe(false);
        expect(canonicalAccount(upper)).toBe(upper.toLowerCase());
        expect(canonicalAccount(" not-an-account ")).toBe("not-an-account");
    });
});

describe("what Send hears", () => {
    test("invariant 5: a dismissed or refused PIN sends nothing and never reads as sent", () => {
        expect(sendAnswer({ kind: "sent" })).toEqual({ kind: "sent" });
        expect(sendAnswer({ kind: "cancelled" })).toEqual({ kind: "not_sent" });
        expect(sendAnswer({ kind: "pin_failed" })).toEqual({ kind: "failed", reason: "pin" });
        const message = i18nKey("cryptoAccount.sendFailed");
        expect(sendAnswer({ kind: "failed", message })).toEqual({
            kind: "failed",
            reason: message,
        });
    });
});
