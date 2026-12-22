import {
    BASE_NETWORK,
    BTC_SYMBOL,
    ETHEREUM_NETWORK,
    LEDGER_CANISTER_CKBTC,
    LEDGER_CANISTER_CKSOL,
    LEDGER_CANISTER_ICP,
    USDC_SYMBOL,
    walletApprovalFee,
    type OneSecTransferFees,
} from "@client";
import { i18nKey } from "@src/i18n/i18n";
import { amountUnits, sendPlan } from "@src/logic/wallet/walletSend";
import { describe, expect, test } from "vitest";
import {
    addressParts,
    amountChangeDropsQuote,
    cleanAmount,
    currentQuote,
    decimalPoint,
    offersSave,
    plainUnits,
    quickAmount,
    recipientSheet,
    sendAvailable,
    sendChain,
    sendCheck,
    receiptLine,
    sendCtaLabel,
    sendNetworkName,
    sendRequest,
    sendRoute,
    failedSwap,
    savedAddressLine,
    showsSwapSteps,
    swapCheck,
    swapRate,
    swapStepState,
    type SendFlowToken,
    type SendTo,
} from "./flows.adapter";

const icp: SendFlowToken = {
    ledger: LEDGER_CANISTER_ICP,
    symbol: "ICP",
    decimals: 8,
    transferFee: 10_000n,
    balance: 100_000_000n,
    oneSecEnabled: false,
    evmContractAddresses: [],
};
const btc: SendFlowToken = {
    ...icp,
    ledger: LEDGER_CANISTER_CKBTC,
    symbol: BTC_SYMBOL,
    transferFee: 10n,
    balance: 1_000_000n,
};
const sol: SendFlowToken = {
    ...icp,
    ledger: LEDGER_CANISTER_CKSOL,
    symbol: "SOL",
    decimals: 9,
    balance: 1_000_000_000n,
};
const usdc: SendFlowToken = {
    ...icp,
    ledger: "usdc-ledger",
    symbol: USDC_SYMBOL,
    decimals: 6,
    oneSecEnabled: true,
    evmContractAddresses: [
        { token: USDC_SYMBOL, chain: ETHEREUM_NETWORK, address: "0x1" },
        { token: USDC_SYMBOL, chain: BASE_NETWORK, address: "0x2" },
    ],
};
const julian: SendTo = { kind: "person", userId: "u1", name: "Julian", handle: "@julian" };
const principal: SendTo = { kind: "address", address: "2vxsx-fae" };
const bitcoin: SendTo = { kind: "address", address: "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq" };
const solana: SendTo = { kind: "address", address: "So11111111111111111111111111111111111111112" };
const evm: SendTo = { kind: "address", address: "0x4e2a9f07c1b3dd58e7a9b2c06f1d3e8a5c7b9d21" };

describe("Receive's address", () => {
    test("the middle dimmed between the first and last six", () => {
        expect(addressParts("abcdef123456789uvwxyz")).toEqual({
            head: "abcdef",
            middle: "123456789",
            tail: "uvwxyz",
        });
    });

    test("a short one isn't split", () => {
        expect(addressParts("abc")).toEqual({ head: "abc", middle: "", tail: "" });
    });
});

describe("amounts in ledger units", () => {
    test("as plain decimals, exactly", () => {
        expect(plainUnits(150_000_000n, 8)).toBe("1.5");
        expect(plainUnits(1n, 8)).toBe("0.00000001");
        expect(plainUnits(0n, 8)).toBe("0");
        expect(plainUnits(12n, 0)).toBe("12");
    });

    test("typed: digits and one point (a comma is one), no more decimals than the token has", () => {
        expect(cleanAmount("1,5", 8)).toBe("1.5");
        expect(cleanAmount("1.2.3", 8)).toBe("1.23");
        expect(cleanAmount("a1b2", 8)).toBe("12");
        expect(cleanAmount("0.123456789", 8)).toBe("0.12345678");
        expect(cleanAmount(".", 8)).toBe(".");
    });

    test("pasted with thousands separators: they're dropped, the other mark the decimal point", () => {
        expect(cleanAmount("1,234.5", 8)).toBe("1234.5");
        expect(cleanAmount("1.234,5", 8)).toBe("1234.5");
        expect(cleanAmount("1,000,000", 8)).toBe("1000000");
        expect(cleanAmount("1.000.000", 8, ",")).toBe("1000000");
        expect(cleanAmount("12,345,678.9", 8)).toBe("12345678.9");
        expect(cleanAmount("1 234,50 ICP", 8)).toBe("1234.50");
    });

    test("one group with no decimal point: a comma groups only where it isn't the point", () => {
        // English: "," groups
        expect(cleanAmount("1,000", 8, ".")).toBe("1000");
        expect(cleanAmount("1.000", 8, ".")).toBe("1.000");
        // German: "," is the point
        expect(cleanAmount("1,000", 8, ",")).toBe("1.000");
        // a point never groups alone: the field writes 1 as "1.000" while it's typed
        expect(cleanAmount("1.000", 8, ",")).toBe("1.000");
        expect(cleanAmount("1.0001", 8, ",")).toBe("1.0001");
    });

    test("anything else keeps the first mark as the point, so a slip never multiplies it", () => {
        expect(cleanAmount("0,500", 8)).toBe("0.500");
        expect(cleanAmount("0,5", 8)).toBe("0.5");
        expect(cleanAmount("1.5,", 8)).toBe("1.5");
        expect(cleanAmount("1.5.", 8)).toBe("1.5");
        expect(cleanAmount("1,000,", 8)).toBe("1.000");
        expect(cleanAmount("1,0000", 8)).toBe("1.0000");
        // the field already reads 1.000, and a comma typed after it
        expect(cleanAmount("1.000,", 8)).toBe("1.000");
    });

    test("a locale's decimal point", () => {
        expect(decimalPoint("en")).toBe(".");
        expect(decimalPoint("de")).toBe(",");
        expect(decimalPoint(undefined)).toMatch(/^[.,]$/);
    });

    test("quick picks round down to a unit; Max is all of it", () => {
        expect(quickAmount(99_990_000n, 25, 8)).toBe("0.249975");
        expect(quickAmount(3n, 50, 8)).toBe("0.00000001");
        expect(quickAmount(99_990_000n, 100, 8)).toBe("0.9999");
        expect(quickAmount(-5n, 75, 8)).toBe("0");
    });
});

describe("Send's route", () => {
    test("a person is a transfer in the DM; an address goes over its own network", () => {
        expect(sendRoute(icp, julian)).toBe("person");
        expect(sendRoute(icp, principal)).toBe("address");
        expect(sendRoute(btc, bitcoin)).toBe("btc");
        expect(sendRoute(btc, principal)).toBe("address");
        expect(sendRoute(sol, solana)).toBe("sol");
        expect(sendRoute(usdc, evm)).toBe("one_sec");
        expect(sendNetworkName("address", undefined)).toBeUndefined();
        expect(sendNetworkName("sol", undefined)).toBe("Solana");
        expect(sendNetworkName("one_sec", BASE_NETWORK)).toBe(BASE_NETWORK);
    });

    // #11056 invariant 1
    test("the receipt never says a send through a minter has been delivered", () => {
        for (const route of ["btc", "sol", "one_sec"] as const) {
            expect(receiptLine(route, false, "")).toBeUndefined();
            expect(receiptLine(route, true, "")).toEqual({
                key: "native.walletFlows.onItsWayToAddress",
            });
        }
        expect(receiptLine("address", true, "")).toEqual({
            key: "native.walletFlows.sentToAddress",
        });
    });
});

describe("the recipient sheet", () => {
    const people = [
        { userId: "u1", name: "Julian", handle: "@julian" },
        { userId: "u2", name: "Lucy", handle: "@lucy" },
    ];
    const saved = [{ id: "a", name: "Cold storage", address: "2vxsx-fae" }];
    const refusal = (a: string) =>
        a === "user-id" ? i18nKey("cryptoAccount.sendToUserId") : undefined;
    const takes = (a: string) => a === "2vxsx-fae" || a === "aaaaa-aa";

    test("everyone with no search: the saved addresses and the people", () => {
        expect(recipientSheet("", people, saved, takes, refusal)).toEqual({
            address: undefined,
            refused: undefined,
            saved,
            people,
        });
    });

    // #11180: the sheet renders a page at a time, but holds and searches everyone
    test("everyone, however many: none are left out, and a search finds the last", () => {
        const many = Array.from({ length: 50 }, (_, i) => ({
            userId: `u${i}`,
            name: `Person ${i}`,
            handle: `@person_${i}`,
        }));
        expect(recipientSheet("", many, [], takes, refusal).people).toHaveLength(50);
        expect(recipientSheet("person_49", many, [], takes, refusal).people).toEqual([many[49]]);
    });

    test("a search narrows both; an address the token takes is offered itself", () => {
        expect(
            recipientSheet("@lu", people, saved, takes, refusal).people.map((p) => p.name),
        ).toEqual(["Lucy"]);
        expect(recipientSheet("cold", people, saved, takes, refusal).saved).toEqual(saved);
        const typed = recipientSheet(" aaaaa-aa ", people, saved, takes, refusal);
        expect(typed.address).toBe("aaaaa-aa");
        expect(typed.people).toEqual([]);
        expect(
            recipientSheet("not-an-address", people, saved, takes, refusal).address,
        ).toBeUndefined();
    });

    test("#11216 invariant 7: a user id typed is refused, saying why", () => {
        const typed = recipientSheet(" user-id ", people, saved, takes, refusal);
        expect(typed.address).toBeUndefined();
        expect(typed.refused?.key).toBe("cryptoAccount.sendToUserId");
    });

    test("#11216 invariant 5: a saved address says which network it's on", () => {
        const address = "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4";
        expect(savedAddressLine({ address, networkName: "Bitcoin" })).toMatch(/^Bitcoin · bc1q/);
        expect(savedAddressLine({ address: "2vxsx-fae" })).toBe("2vxsx-fae");
    });
});

describe("Send's button label", () => {
    const ctx = {
        symbol: "ICP",
        toName: "Julian",
        unnamedAddress: false,
        amountOf: (u: bigint) => `${u} ICP`,
    };

    test("with no token it says to choose one first", () => {
        expect(sendCtaLabel({ kind: "choose_token" }, ctx)).toEqual({
            key: "native.walletFlows.chooseTokenFirst",
        });
    });

    test("then asks for who to pay, and an amount", () => {
        expect(sendCtaLabel({ kind: "choose_recipient" }, ctx).key).toBe(
            "native.walletFlows.chooseRecipient",
        );
        expect(sendCtaLabel({ kind: "enter_amount" }, ctx).key).toBe(
            "native.walletFlows.enterAmount",
        );
    });

    test("too much or too little says so, with the symbol or the minimum", () => {
        expect(sendCtaLabel({ kind: "over_balance" }, ctx)).toEqual({
            key: "native.walletFlows.notEnough",
            values: { symbol: "ICP" },
        });
        expect(sendCtaLabel({ kind: "too_small", minimum: 5n }, ctx)).toEqual({
            key: "native.walletFlows.atLeast",
            values: { amount: "5 ICP" },
        });
    });

    test("the send names who it goes to, or an address with no name", () => {
        expect(sendCtaLabel({ kind: "send", amount: 7n }, ctx)).toEqual({
            key: "native.walletFlows.sendToName",
            values: { amount: "7 ICP", name: "Julian" },
        });
        expect(
            sendCtaLabel({ kind: "send", amount: 7n }, { ...ctx, unnamedAddress: true }),
        ).toEqual({
            key: "native.walletFlows.sendToAnAddress",
            values: { amount: "7 ICP" },
        });
    });
});

describe("Send's button", () => {
    const check = (over: Partial<Parameters<typeof sendCheck>[0]>) =>
        sendCheck({
            token: icp,
            to: julian,
            pickedChain: undefined,
            amountText: "",
            max: false,
            minters: {},
            ...over,
        });

    test("asks for what's missing, in order", () => {
        expect(check({ token: undefined }).cta).toEqual({ kind: "choose_token" });
        expect(check({ to: undefined }).cta).toEqual({ kind: "choose_recipient" });
        expect(check({ amountText: "" }).cta).toEqual({ kind: "enter_amount" });
        expect(check({ amountText: "0" }).cta).toEqual({ kind: "enter_amount" });
    });

    test("a person costs the fee and the approval; the total is what leaves", () => {
        const fee = 10_000n + walletApprovalFee(10_000n);
        expect(check({ amountText: "0.5" })).toEqual({
            cta: { kind: "send", amount: 50_000_000n },
            fee,
            total: 50_000_000n + fee,
        });
    });

    test("an address costs one fee", () => {
        expect(check({ to: principal, amountText: "0.5" }).fee).toBe(10_000n);
    });

    test("more than the balance, the fee included, can't go", () => {
        expect(check({ to: principal, amountText: "1" }).cta).toEqual({ kind: "over_balance" });
    });

    test("Max is the balance less the fee, exactly", () => {
        expect(check({ to: principal, max: true }).cta).toEqual({
            kind: "send",
            amount: 99_990_000n,
        });
        expect(sendAvailable(icp, "address")).toBe(99_990_000n);
    });

    test("under ten fees to a person can't go (the in-chat transfer's minimum)", () => {
        expect(check({ amountText: "0.0009" }).cta).toEqual({
            kind: "too_small",
            minimum: 100_000n,
        });
        expect(check({ to: principal, amountText: "0.0009" }).cta.kind).toBe("send");
    });

    test("BTC to a Bitcoin address waits for the minter, whose fee comes out of what arrives", () => {
        const minter = { fee: 1_000n, minimum: 50_000n };
        expect(check({ token: btc, to: bitcoin, amountText: "0.001" }).cta).toEqual({
            kind: "waiting_fee",
        });
        const cost = 10n + walletApprovalFee(10n);
        const ok = check({
            token: btc,
            to: bitcoin,
            amountText: "0.001",
            minters: { btc: minter },
        });
        expect(ok.cta).toEqual({ kind: "send", amount: 100_000n });
        // the network's whole take is shown, but only the cost on top leaves the wallet with it
        expect(ok.fee).toBe(cost + 1_000n);
        expect(ok.total).toBe(100_000n + cost);
        expect(check({ token: btc, to: bitcoin, max: true, minters: { btc: minter } }).cta).toEqual(
            {
                kind: "send",
                amount: 1_000_000n - cost,
            },
        );
    });

    test("BTC under the minter's minimum can't go (the amount typed, as sendPlan has it)", () => {
        const minter = { fee: 1_000n, minimum: 50_000n };
        expect(
            check({ token: btc, to: bitcoin, amountText: "0.00049", minters: { btc: minter } }).cta,
        ).toEqual({
            kind: "too_small",
            minimum: 50_000n,
        });
        expect(
            check({ token: btc, to: bitcoin, amountText: "0.0005", minters: { btc: minter } }).cta
                .kind,
        ).toBe("send");
    });

    const minters = {
        sol: { minWithdrawalAmount: 10_000_000n, withdrawalFee: 5_000n },
        oneSec: ([ETHEREUM_NETWORK, BASE_NETWORK] as const).map(
            (chain): OneSecTransferFees => ({
                sourceToken: USDC_SYMBOL,
                sourceChain: "ICP",
                destinationToken: USDC_SYMBOL,
                destinationChain: chain,
                minAmount: chain === BASE_NETWORK ? 500_000n : 5_000_000n,
                maxAmount: 10n ** 12n,
                latestTransferFee: chain === BASE_NETWORK ? 300_000n : 2_000_000n,
                protocolFeePercent: 0.1,
            }),
        ),
    };
    const cost = 10_000n + walletApprovalFee(10_000n);

    test("#11021 invariants 2 and 4: Solana or the chain picked, for the amount typed, with the minter's fee shown", () => {
        // the first chain until one's picked
        const cases = [
            {
                token: sol,
                to: solana,
                picked: undefined,
                chain: undefined,
                amountText: "0.5",
                fee: 5_000n,
            },
            {
                token: usdc,
                to: evm,
                picked: BASE_NETWORK,
                chain: BASE_NETWORK,
                amountText: "20",
                fee: 320_000n,
            },
            {
                token: usdc,
                to: evm,
                picked: undefined,
                chain: ETHEREUM_NETWORK,
                amountText: "20",
                fee: 2_020_000n,
            },
        ] as const;
        for (const { token, to, picked, chain, amountText, fee } of cases) {
            const form = {
                token: { ...token, balance: 1_000_000_000n },
                to,
                pickedChain: picked,
                amountText,
                max: false,
            };
            const amount = amountUnits(amountText, token.decimals);
            expect(sendChain(token, picked)).toBe(chain);
            expect(sendCheck({ ...form, minters })).toEqual({
                cta: { kind: "send", amount },
                fee: cost + fee,
                total: amount + cost,
            });
            // what's shown is what's sent
            const address = to.kind === "address" ? to.address : "";
            expect(
                sendPlan(sendRequest(form), form.token, form.token.balance, minters),
            ).toMatchObject({
                kind: "withdraw",
                to: address,
                amount,
                route: chain === undefined ? { kind: "sol" } : { kind: "one_sec", chain },
            });
        }
    });

    test("#11021 invariant 3: it waits for the minter, and under its minimum can't go", () => {
        for (const [token, to, pickedChain, under, minimum] of [
            [sol, solana, undefined, "0.009", 10_000_000n],
            [usdc, evm, BASE_NETWORK, "0.4", 500_000n],
            [usdc, evm, ETHEREUM_NETWORK, "0.4", 5_000_000n],
        ] as const) {
            expect(check({ token, to, pickedChain, amountText: "0.5" }).cta.kind).toBe(
                "waiting_fee",
            );
            expect(check({ token, to, pickedChain, amountText: under, minters }).cta).toEqual({
                kind: "too_small",
                minimum,
            });
        }
    });

    test("#11055 invariant 1: over the most oneSec takes, it can't go", () => {
        const capped = {
            ...minters,
            oneSec: minters.oneSec.map((f) => ({ ...f, maxAmount: 20_000_000n })),
        };
        const at = (amountText: string) =>
            check({
                token: { ...usdc, balance: 1_000_000_000n },
                to: evm,
                amountText,
                minters: capped,
            }).cta;
        expect(at("20").kind).toBe("send");
        expect(at("20.000001")).toEqual({ kind: "too_large", maximum: 20_000_000n });
    });
});

describe("Swap's button", () => {
    const check = (over: Partial<Parameters<typeof swapCheck>[0]>) =>
        swapCheck({
            from: icp,
            toChosen: true,
            amountText: "0.5",
            restricted: false,
            quoting: false,
            quoted: false,
            warning: false,
            warningConfirmed: false,
            ...over,
        });

    test("never offers a quote where swapping is restricted", () => {
        expect(check({ restricted: true })).toEqual({ kind: "restricted" });
    });

    test("asks for the tokens and an amount", () => {
        expect(check({ from: undefined })).toEqual({ kind: "choose_tokens" });
        expect(check({ toChosen: false })).toEqual({ kind: "choose_tokens" });
        expect(check({ amountText: "" })).toEqual({ kind: "enter_amount" });
    });

    test("the amount is all that leaves: the whole balance may go, more may not", () => {
        expect(check({ amountText: "1" })).toEqual({ kind: "get_quote" });
        expect(check({ amountText: "1.00000001" })).toEqual({ kind: "over_balance" });
    });

    test("under ten fees is too little to swap (SwapForm's minimum)", () => {
        expect(check({ amountText: "0.00099999" })).toEqual({
            kind: "too_small",
            minimum: 100_000n,
        });
        expect(check({ amountText: "0.001", quoted: false }).kind).toBe("get_quote");
    });

    test("quote, then swap; a value warning waits to be confirmed", () => {
        expect(check({ quoting: true })).toEqual({ kind: "getting_quote" });
        expect(check({ quoted: true })).toEqual({ kind: "swap" });
        expect(check({ quoted: true, warning: true })).toEqual({ kind: "confirm_warning" });
        expect(check({ quoted: true, warning: true, warningConfirmed: true })).toEqual({
            kind: "swap",
        });
    });

    test("the rate is per whole token in", () => {
        expect(swapRate(100_000_000n, 8, 5_000_000_000n, 8)).toBe(50);
        expect(swapRate(0n, 8, 1n, 8)).toBe(0);
    });
});

describe("the quote Swap goes by", () => {
    const quote = { ledgerIn: "icp", ledgerOut: "chat", amountIn: 1_000_000_000n, amountOut: 5n };
    const ask = { payLedger: "icp", getLedger: "chat", amountText: "10", decimals: 8 };

    test("is the one for the tokens and the amount the form asks now", () => {
        expect(currentQuote(quote, ask)).toBe(quote);
        expect(currentQuote(quote, { ...ask, amountText: "10.0" })).toBe(quote);
        expect(currentQuote(undefined, ask)).toBeUndefined();
    });

    test("an amount changed while the quote was on its way leaves no quote", () => {
        // 10 asked for, then 100 typed (or Max) before the exchanges answered
        expect(currentQuote(quote, { ...ask, amountText: "100" })).toBeUndefined();
    });

    test("a quote for other tokens isn't one either", () => {
        expect(currentQuote(quote, { ...ask, getLedger: "ckbtc" })).toBeUndefined();
        expect(currentQuote(quote, { ...ask, payLedger: "ckbtc" })).toBeUndefined();
    });

    test("a changed amount drops the quote shown and one still coming, never a swap running", () => {
        expect(amountChangeDropsQuote("confirm", false)).toBe(true);
        expect(amountChangeDropsQuote("quote", true)).toBe(true);
        expect(amountChangeDropsQuote("done", false)).toBe(true);
        expect(amountChangeDropsQuote("quote", false)).toBe(false);
        expect(amountChangeDropsQuote("swapping", true)).toBe(false);
    });
});

describe("Save address on the receipt", () => {
    test("only for an address that isn't saved and can be, never for a person", () => {
        const none = () => false;
        expect(offersSave(principal, [], none)).toBe(true);
        expect(offersSave(julian, [], none)).toBe(false);
        // saved, though it was typed rather than picked by its name
        expect(offersSave(principal, [{ name: "Cold", account: "2vxsx-fae" }], none)).toBe(false);
        // a MultiUser user id's account: no one can sign for it
        expect(offersSave(principal, [], (a) => a === "2vxsx-fae")).toBe(false);
    });

    test("#11058 invariant 1: not while the address book hasn't loaded", () => {
        expect(offersSave(principal, undefined, () => false)).toBe(false);
    });
});

describe("Swap's steps", () => {
    test("show only once the swap has started, after the PIN, and once it's done", () => {
        expect(showsSwapSteps({ kind: "form" })).toBe(false);
        // the client checking the balances, then asking for the PIN: the form stays
        expect(showsSwapSteps({ kind: "starting" })).toBe(false);
        expect(showsSwapSteps({ kind: "swapping", step: 0 })).toBe(true);
        expect(showsSwapSteps({ kind: "swapped", out: "5 CHAT" })).toBe(true);
    });

    test("#11216 invariant 1: a failed swap keeps its reason and the step it failed on, shown", () => {
        const failed = failedSwap({ kind: "swapping", step: 1 }, "The rate changed");
        expect(failed).toEqual({ kind: "failed", step: 1, reason: "The rate changed" });
        expect(showsSwapSteps(failed)).toBe(true);
        expect([0, 1, 2].map((i) => swapStepState(failed, i))).toEqual([
            "done",
            "failed",
            "pending",
        ]);
    });

    test("#11216 invariant 1: one that failed before its first step marks none, and says why", () => {
        const failed = failedSwap({ kind: "starting" }, "Pin incorrect");
        expect(showsSwapSteps(failed)).toBe(true);
        expect(failed.reason).toBe("Pin incorrect");
        expect([0, 1, 2].map((i) => swapStepState(failed, i))).toEqual([
            "pending",
            "pending",
            "pending",
        ]);
    });
});
