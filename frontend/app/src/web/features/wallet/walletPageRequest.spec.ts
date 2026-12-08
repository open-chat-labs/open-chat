import { describe, expect, test } from "vitest";
import { walletPageRequest, walletUrlToken, type WalletUrlToken } from "./walletPageRequest";

const loading: WalletUrlToken = { kind: "tokens_loading" };
const unknown: WalletUrlToken = { kind: "unknown" };
const balanceLoading: WalletUrlToken = { kind: "known", balance: "loading" };
const held: WalletUrlToken = { kind: "known", balance: "held" };
const none: WalletUrlToken = { kind: "known", balance: "none" };

describe("walletPageRequest", () => {
    test("a page without a token is asked for straight away", () => {
        expect(walletPageRequest("all", undefined, loading)).toEqual({ view: "all" });
        expect(walletPageRequest("recipients", undefined, loading)).toEqual({ view: "recipients" });
        expect(walletPageRequest("send", undefined, loading)).toEqual({ view: "send" });
        expect(walletPageRequest("swap", undefined, loading)).toEqual({ view: "swap" });
    });

    test("a token's page is asked for straight away, known or not", () => {
        expect(walletPageRequest("token", "l1", loading)).toEqual({ view: "token", token: "l1" });
        expect(walletPageRequest("token", "l1", unknown)).toEqual({ view: "token", token: "l1" });
    });

    test("a flow with a token waits for the tokens", () => {
        expect(walletPageRequest("send", "l1", loading)).toBeUndefined();
        expect(walletPageRequest("receive", "l1", loading)).toBeUndefined();
        expect(walletPageRequest("swap", "l1", loading)).toBeUndefined();
    });

    test("Send waits for the balances; Receive and Swap don't", () => {
        expect(walletPageRequest("send", "l1", balanceLoading)).toBeUndefined();
        expect(walletPageRequest("receive", "l1", balanceLoading)).toEqual({ view: "receive", token: "l1" });
        expect(walletPageRequest("swap", "l1", balanceLoading)).toEqual({ view: "swap", token: "l1" });
    });

    test("Send of a token held opens on it", () => {
        expect(walletPageRequest("send", "l1", held)).toEqual({ view: "send", token: "l1" });
    });

    test("Send of a token you hold none of asks which token, never a blank Send", () => {
        expect(walletPageRequest("send", "l1", none)).toEqual({ view: "send" });
    });

    test("Receive and Swap of a token you hold none of still open on it", () => {
        expect(walletPageRequest("receive", "l1", none)).toEqual({ view: "receive", token: "l1" });
        expect(walletPageRequest("swap", "l1", none)).toEqual({ view: "swap", token: "l1" });
    });

    test("a flow naming a ledger the app doesn't know opens as without one", () => {
        expect(walletPageRequest("send", "nonsense", unknown)).toEqual({ view: "send" });
        expect(walletPageRequest("receive", "nonsense", unknown)).toEqual({ view: "receive" });
        expect(walletPageRequest("swap", "nonsense", unknown)).toEqual({ view: "swap" });
    });
});

describe("walletUrlToken", () => {
    const tokens = new Map([
        ["icp", { balance: 0n }],
        ["chat", { balance: 5n }],
    ]);

    test("loading while the app has no tokens", () => {
        expect(walletUrlToken("icp", new Map(), true)).toEqual(loading);
    });

    test("unknown: a ledger the app doesn't have, or none", () => {
        expect(walletUrlToken("nonsense", tokens, true)).toEqual(unknown);
        expect(walletUrlToken(undefined, tokens, true)).toEqual(unknown);
    });

    test("a known token's balance: loading until the balances are in, then held or none", () => {
        expect(walletUrlToken("chat", tokens, false)).toEqual(balanceLoading);
        expect(walletUrlToken("chat", tokens, true)).toEqual(held);
        expect(walletUrlToken("icp", tokens, true)).toEqual(none);
    });
});
