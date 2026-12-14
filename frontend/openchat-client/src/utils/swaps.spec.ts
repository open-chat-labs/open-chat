import { ErrorCode, type P2PSwapContent, type P2PSwapStatus } from "@shared";
import {
    swapAcceptCost,
    swapActions,
    swapFailureMessage,
    swapLeg,
    swapPayment,
    swapStatusWithLocal,
    swapTokens,
} from "./swaps";

const token = (symbol: string, fee: bigint) => ({
    symbol,
    ledger: symbol.toLowerCase(),
    decimals: 8,
    fee,
});

function swap(status: P2PSwapContent["status"] = { kind: "p2p_swap_open" }): P2PSwapContent {
    return {
        kind: "p2p_swap_content",
        token0: token("CHAT", 100_000n),
        token1: token("ICP", 10_000n),
        token0Amount: 5_000_000_000n,
        token1Amount: 100_000_000n,
        expiresAt: 1000n,
        status,
        swapId: 1,
        token0TxnIn: 1n,
    } as P2PSwapContent;
}

// the token registry, by ledger
const registry = new Map([
    ["chat", { symbol: "CHAT", decimals: 8, transferFee: 100_000n, enabled: true }],
    ["icp", { symbol: "ICP", decimals: 8, transferFee: 10_000n, enabled: true }],
    ["old", { symbol: "OLD", decimals: 8, transferFee: 1n, enabled: false }],
]);

describe("a swap offer", () => {
    test("can be cancelled by its sender and accepted by anyone else, only while open and not read-only", () => {
        const ok = { acceptable: true };
        expect(swapActions(swap(), { mine: true, now: 0, readonly: false }, ok)).toEqual({
            canAccept: false,
            canCancel: true,
        });
        expect(swapActions(swap(), { mine: false, now: 0, readonly: false }, ok)).toEqual({
            canAccept: true,
            canCancel: false,
        });
        expect(swapActions(swap(), { mine: false, now: 1000, readonly: false }, ok).canAccept).toBe(
            false,
        );
        expect(swapActions(swap(), { mine: true, now: 1000, readonly: false }, ok).canCancel).toBe(
            false,
        );
        expect(swapActions(swap(), { mine: false, now: 0, readonly: true }, ok).canAccept).toBe(
            false,
        );
        expect(
            swapActions(
                swap({ kind: "p2p_swap_reserved", reservedBy: "bob" }),
                { mine: false, now: 0, readonly: false },
                ok,
            ).canAccept,
        ).toBe(false);
    });

    // invariant: the amount and symbol a swap shows, and the fee accepting it costs, are the
    // registry's for the offer's ledgers, never the message's own; an offer naming a ledger the
    // registry doesn't carry or has disabled, or giving a token another symbol or other decimals
    // than the registry's, can't be accepted
    test("shows and costs what the registry says of its ledgers, and can be accepted only when its own token info agrees", () => {
        const reader = { mine: false, now: 0, readonly: false };
        const offer = (token1: P2PSwapContent["token1"]): P2PSwapContent => ({ ...swap(), token1 });

        const agreed = swapTokens(swap(), registry);
        expect(agreed.acceptable).toBe(true);
        expect(swapActions(swap(), reader, agreed).canAccept).toBe(true);

        // the ICP ledger in other decimals, with another fee
        const differs = offer({ ledger: "icp", symbol: "ICP", decimals: 12, fee: 1n });
        const tokens = swapTokens(differs, registry);
        expect(tokens.token1).toEqual({ ledger: "icp", symbol: "ICP", decimals: 8, fee: 10_000n });
        expect(swapLeg(tokens.token1, differs.token1Amount, "?")).toEqual({
            amount: "1.00",
            symbol: "ICP",
        });
        expect(swapActions(differs, reader, tokens).canAccept).toBe(false);
        // its sender can still take it back
        expect(swapActions(differs, { ...reader, mine: true }, tokens).canCancel).toBe(true);

        const unknown = offer({ ledger: "nowhere", symbol: "ICP", decimals: 8, fee: 10_000n });
        const none = swapTokens(unknown, registry);
        expect(none.token1).toBeUndefined();
        expect(swapLeg(none.token1, unknown.token1Amount, "?")).toEqual({
            amount: "",
            symbol: "?",
        });
        expect(swapActions(unknown, reader, none).canAccept).toBe(false);

        // the ICP ledger, called something else
        const renamed = offer({ ledger: "icp", symbol: "ckBTC", decimals: 8, fee: 10_000n });
        expect(swapTokens(renamed, registry).token1?.symbol).toBe("ICP");
        expect(swapTokens(renamed, registry).acceptable).toBe(false);

        const disabled = offer({ ledger: "old", symbol: "OLD", decimals: 8, fee: 1n });
        expect(swapTokens(disabled, registry).acceptable).toBe(false);

        // accepting pays in the registry's token, and pays nothing for an offer that can't be accepted
        expect(swapPayment(swap(), registry)).toEqual({
            token1: { ledger: "icp", symbol: "ICP", decimals: 8, fee: 10_000n },
            token1Amount: 100_000_000n,
        });
        // the registry's fee, whatever fee the offer gives
        const otherFee = offer({ ledger: "icp", symbol: "ICP", decimals: 8, fee: 1n });
        expect(swapPayment(otherFee, registry)?.token1.fee).toBe(10_000n);
        for (const refused of [differs, unknown, renamed, disabled]) {
            expect(swapPayment(refused, registry)).toBeUndefined();
        }
    });

    test("costs its amount plus the two deposit fees and the approval fee to accept", () => {
        expect(swapAcceptCost(100_000_000n, 10_000n)).toEqual({
            fees: 30_000n,
            feeCount: 3,
            total: 100_030_000n,
        });
    });

    test("that can't be accepted says why, where the backend or this client knows", () => {
        const says = (accepting: boolean, code: ErrorCode) =>
            swapFailureMessage(accepting, { kind: "error", code, message: undefined }).key;
        expect(says(true, ErrorCode.SwapStatusCancelled)).toBe("p2pSwap.swap_cancelled");
        expect(says(true, ErrorCode.SwapStatusExpired)).toBe("p2pSwap.swap_expired");
        expect(says(true, ErrorCode.SwapStatusReserved)).toBe("p2pSwap.already_accepted");
        expect(says(false, ErrorCode.SwapStatusCompleted)).toBe("p2pSwap.already_accepted");
        expect(says(true, ErrorCode.ChatFrozen)).toBe("p2pSwap.unknown_accept_error");
        expect(says(false, ErrorCode.ChatFrozen)).toBe("p2pSwap.unknown_cancel_error");
    });
});

describe("a swap's status with the one this client set", () => {
    const open: P2PSwapStatus = { kind: "p2p_swap_open" };
    const reserved: P2PSwapStatus = { kind: "p2p_swap_reserved", reservedBy: "me" };
    const accepted: P2PSwapStatus = {
        kind: "p2p_swap_accepted",
        acceptedBy: "me",
        token1TxnIn: 7n,
    };
    const completed: P2PSwapStatus = {
        kind: "p2p_swap_completed",
        acceptedBy: "me",
        token1TxnIn: 7n,
        token0TxnOut: 8n,
        token1TxnOut: 9n,
    };
    const cancelled: P2PSwapStatus = { kind: "p2p_swap_cancelled" };

    test("is the message's own when this client set none", () => {
        expect(swapStatusWithLocal(open, undefined)).toBe(open);
    });

    test("is the local one while the message hasn't caught up with the accept or cancel", () => {
        expect(swapStatusWithLocal(open, reserved)).toBe(reserved);
        expect(swapStatusWithLocal(open, accepted)).toBe(accepted);
        expect(swapStatusWithLocal(reserved, accepted)).toBe(accepted);
        expect(swapStatusWithLocal(open, cancelled)).toBe(cancelled);
    });

    test("is the message's once it has got as far, so a settled swap doesn't stay pending", () => {
        expect(swapStatusWithLocal(completed, accepted)).toBe(completed);
        expect(swapStatusWithLocal(accepted, reserved)).toBe(accepted);
        const theirs: P2PSwapStatus = { ...accepted, token1TxnIn: 11n };
        expect(swapStatusWithLocal(theirs, accepted)).toBe(theirs);
        expect(swapStatusWithLocal(cancelled, cancelled)).toBe(cancelled);
    });
});
