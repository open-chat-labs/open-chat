import { ErrorCode, type P2PSwapContent } from "@client";
import { SwapOfferFlow } from "./swapOffer.svelte";

const token = (symbol: string, fee: bigint) => ({
    symbol,
    ledger: symbol.toLowerCase(),
    decimals: 8,
    fee,
});

const content = {
    kind: "p2p_swap_content",
    token0: token("CHAT", 100_000n),
    token1: token("ICP", 10_000n),
    token0Amount: 5_000_000_000n,
    token1Amount: 100_000_000n,
    expiresAt: BigInt(Date.now() + 60_000),
    status: { kind: "p2p_swap_open" },
    swapId: 1,
    token0TxnIn: 1n,
} as P2PSwapContent;

const registry = new Map([
    ["chat", { symbol: "CHAT", decimals: 8, transferFee: 100_000n, enabled: true }],
    // not the fee the offer's message gives
    ["icp", { symbol: "ICP", decimals: 8, transferFee: 20_000n, enabled: true }],
]);

const context = {
    chatId: { kind: "group_chat" as const, groupId: "g1" },
    threadRootMessageIndex: 3,
};
const msg = { sender: "alice", messageId: 7n };

function client(balance: bigint | undefined = 1_000_000_000n) {
    return {
        refreshAccountBalance: vi.fn(async (_ledger: string) => balance),
        acceptP2PSwap: vi.fn(async () => ({ kind: "success" as const, token1TxnIn: 1n })),
        cancelP2PSwap: vi.fn(async () => ({ kind: "success" as const })),
    };
}

const bob = { me: "bob", diamond: true, readonly: false };
const alice = { me: "alice", diamond: false, readonly: false };

describe("a swap offer's accept and cancel", () => {
    test("an accept is confirmed once the wallet covers it, then paid in the offer's place", async () => {
        const c = client();
        const flow = new SwapOfferFlow(c);
        expect(flow.start(context, msg, content, "accept", bob, registry)).toBe("asked");
        // not before the balance is read
        expect(flow.question?.canConfirm).toBe(false);
        await vi.waitFor(() => expect(flow.question?.canConfirm).toBe(true));
        // the balance read is the token paid, and the cost told is the amount and its three fees
        expect(c.refreshAccountBalance).toHaveBeenCalledWith("icp");
        expect(flow.question?.message).toMatchObject({
            key: "p2pSwap.confirmAccept",
            // "includes 3 transaction fees": how many, not how much (#11046)
            params: { amount: "1.0006", token: "ICP", fees: 3, tokenOther: "CHAT" },
        });
        // Invariant: confirmed twice (a double tap), it's paid once
        const [first] = await Promise.all([flow.confirm(), flow.confirm()]);
        expect(first).toBeUndefined();
        expect(c.acceptP2PSwap).toHaveBeenCalledTimes(1);
        expect(c.acceptP2PSwap).toHaveBeenCalledWith(context.chatId, 3, 7n, content);
        expect(flow.question).toBeUndefined();
    });

    // #11083 invariant 1: the confirmation and the PIN prompt (`pays`) say what's taken
    test("an accept says all of what it takes, and of what it's for", () => {
        const flow = new SwapOfferFlow(client());
        const precise = { ...content, token0Amount: 987_654_321n, token1Amount: 123_456_789n };
        flow.start(context, msg, precise, "accept", bob, registry);
        expect(flow.question?.message.params).toMatchObject({
            amount: "1.23516789",
            amountOther: "9.87654321",
        });
        expect(flow.asked).toMatchObject({ pays: "1.23516789 ICP" });
    });

    test("an accept the wallet can't cover says what it needs and can't be confirmed", async () => {
        const c = client(0n);
        const flow = new SwapOfferFlow(c);
        flow.start(context, msg, content, "accept", bob, registry);
        await vi.waitFor(() => expect(flow.question?.short).toBe(true));
        expect(flow.question?.message.key).toBe("p2pSwap.insufficientBalanceMessage");
        await flow.confirm();
        expect(c.acceptP2PSwap).not.toHaveBeenCalled();
    });

    test("only a Diamond member accepts, and only the offer's author cancels", () => {
        const flow = new SwapOfferFlow(client());
        const basic = { ...bob, diamond: false };
        expect(flow.start(context, msg, content, "accept", basic, registry)).toBe("upgrade");
        expect(flow.start(context, msg, content, "cancel", bob, registry)).toBe("unavailable");
        expect(flow.start(context, msg, content, "accept", alice, registry)).toBe("unavailable");
        expect(flow.question).toBeUndefined();
        expect(flow.start(context, msg, content, "cancel", alice, registry)).toBe("asked");
        expect(flow.question?.dismiss?.key).toBe("p2pSwap.keepOffer");
    });

    test("a failure says which one failed; a PIN given up says nothing", async () => {
        const c = client();
        c.cancelP2PSwap.mockResolvedValueOnce({ kind: "internal_error" } as never);
        const flow = new SwapOfferFlow(c);
        flow.start(context, msg, content, "cancel", alice, registry);
        expect((await flow.confirm())?.key).toBe("p2pSwap.unknown_cancel_error");
        expect(c.cancelP2PSwap).toHaveBeenCalledWith(context.chatId, 3, 7n);

        c.acceptP2PSwap.mockResolvedValueOnce({ kind: "internal_error" } as never);
        flow.start(context, msg, content, "accept", bob, registry);
        await vi.waitFor(() => expect(flow.question?.canConfirm).toBe(true));
        expect((await flow.confirm())?.key).toBe("p2pSwap.unknown_accept_error");

        // the reason, where the answer has one (#11046)
        const code = ErrorCode.SwapStatusCancelled;
        c.acceptP2PSwap.mockResolvedValueOnce({ kind: "error", code } as never);
        flow.start(context, msg, content, "accept", bob, registry);
        await vi.waitFor(() => expect(flow.question?.canConfirm).toBe(true));
        expect((await flow.confirm())?.key).toBe("p2pSwap.swap_cancelled");

        c.acceptP2PSwap.mockRejectedValueOnce("cancelled");
        flow.start(context, msg, content, "accept", bob, registry);
        await vi.waitFor(() => expect(flow.question?.canConfirm).toBe(true));
        expect(await flow.confirm()).toBeUndefined();
    });
});
