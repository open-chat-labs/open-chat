import {
    formatTokens,
    newPollContent,
    newPrizeContent,
    newSwapOfferContent,
    validateTokenInput,
    type CryptocurrencyContent,
    type EnhancedTokenDetails,
    type UserSummary,
} from "@client";
import type { PollDraft } from "@openchat/ui/src/features/components/PollBuilderDialog.svelte";
import {
    builderLedger,
    builderTokens,
    composerPrize,
    composerSwapOffer,
    composerTransfer,
    newPoll,
    pollLimits,
    prizeChoices,
    prizeDefaults,
    prizeDurationIndex,
    prizeDistribution,
    prizePricing,
    prizeTokens,
    swapDepositFees,
    typedAmount,
    type Translate,
} from "./builders.adapter";

const icp = {
    name: "Internet Computer",
    symbol: "ICP",
    ledger: "icp-ledger",
    decimals: 8,
    transferFee: 10_000n,
    balance: 250_000_000n,
} as EnhancedTokenDetails;
const chat = { ...icp, name: "OpenChat", symbol: "CHAT", ledger: "chat-ledger", balance: 0n };
const rates = new Map([["icp-ledger", { toUSD: 5 }]]);

// the library's copy as its keys and values, so what's built can be checked
const t: Translate = (key, values) => `${key}${JSON.stringify(values ?? {})}`;

describe("the tokens a payment builder offers", () => {
    test("start from the one last sent, then the wallet's order", () => {
        const tokens = builderTokens([icp, chat], rates, "chat-ledger");
        expect(tokens.map((t) => t.ledger)).toEqual(["chat-ledger", "icp-ledger"]);
        expect(builderTokens([icp, chat], rates, undefined)[0].ledger).toBe("icp-ledger");
    });

    test("cost the transfer's fee and its approval's, and at least 10 transfer fees", () => {
        const [{ token }] = builderTokens([icp], rates, undefined);
        expect(token).toMatchObject({
            symbol: "ICP",
            decimals: 8,
            bal: 250_000_000n,
            fee: 20_000n,
            min: 100_000n,
            usd: 5,
        });
    });

    // #10812 invariant 1: a builder's transfer goes to the ledger of the token picked, even when
    // another token shares its symbol
    test("are each known by their ledger, also when two share a symbol", () => {
        const twin = { ...icp, ledger: "other-ledger" };
        const tokens = builderTokens([icp, twin], rates, undefined);
        expect(tokens.map((t) => t.token.id)).toEqual(["icp-ledger", "other-ledger"]);
        expect(builderLedger(tokens, "other-ledger")).toBe("other-ledger");
        expect(builderLedger(tokens, "icp-ledger")).toBe("icp-ledger");
        // a symbol names no token
        expect(builderLedger(tokens, "ICP")).toBeUndefined();
        expect(prizeTokens([icp, twin], rates, undefined).map((t) => t.token.id)).toEqual([
            "icp-ledger",
            "other-ledger",
        ]);
    });

    // #10812 invariant 2: the amount a builder sends is exactly the amount shown, with no rounding
    // past 2^53 units
    test("carry balances exactly, past 2^53 units", () => {
        const eth = { ...icp, symbol: "ckETH", decimals: 18, balance: 9_007_199_254_740_995n };
        const [{ token }] = builderTokens([eth], rates, undefined);
        expect(token.bal).toBe(9_007_199_254_740_995n);
        expect(prizeTokens([eth], rates, undefined)[0].token.bal).toBe(9_007_199_254_740_995n);
    });
});

describe("a staged transfer", () => {
    const bob = { userId: "bob", username: "bob", displayName: "Bob" } as UserSummary;
    const content: CryptocurrencyContent = {
        kind: "crypto_content",
        transfer: {
            kind: "pending",
            ledger: "icp-ledger",
            token: "ICP",
            recipient: "bob",
            amountE8s: 29_000_000n,
            feeE8s: 10_000n,
            createdAtNanos: 0n,
        },
    };

    test("shows its amount, who it's to, its value and what it costs with the fees", () => {
        expect(composerTransfer(content, icp, 5, bob, t)).toMatchObject({
            type: "transfer",
            amountText: "0.29 ICP",
            recipient: { id: "bob", name: "Bob", handle: "@bob" },
            usd: 1.45,
            feeText: "0.0002 ICP",
            totalText: "0.2902 ICP",
            summary: 'ui.sendCryptoDialog.summary{"handle":"@bob","usd":"$1.45"}',
        });
    });

    // 5d invariant 3: edited again, the amount reads back exactly
    test("is edited from the amount it holds, in full", () => {
        const edited = composerTransfer(content, icp, undefined, bob, t);
        // #10812 invariant 1: by its ledger
        expect(edited?.draft).toEqual({ tok: "icp-ledger", amt: "0.29", to: "bob" });
        const amt = edited?.draft.amt ?? "";
        expect(validateTokenInput(amt, 8).amount).toBe(29_000_000n);
        expect(typedAmount(123_456_789_123n, 8)).toBe("1234.56789123");
    });

    // #10812 invariant 2: edited again past 2^53 units, the amount is the one staged, exactly
    test("keeps an amount past 2^53 units exactly", () => {
        const eth = { ...icp, symbol: "ckETH", decimals: 18 };
        const amountE8s = 9_007_199_254_740_995n;
        const big: CryptocurrencyContent = {
            kind: "crypto_content",
            transfer: { ...content.transfer, amountE8s } as typeof content.transfer,
        };
        const edited = composerTransfer(big, eth, undefined, bob, t);
        expect(edited?.amount).toBe(amountE8s);
        expect(validateTokenInput(edited?.draft.amt ?? "", 18).amount).toBe(amountE8s);
    });
});

describe("a poll from the builder", () => {
    const draft: PollDraft = {
        question: "Lunch?",
        options: [
            { label: "Pizza", votes: 0 },
            { label: "Tacos", votes: 0 },
        ],
        multiple: false,
        publicVotes: false,
        canChange: true,
        hideResults: false,
        durationMs: 86_400_000,
        endsIn: "1 day",
        endsAt: 0,
    };

    test("keeps its question, answers and how long it runs", () => {
        expect(newPoll(draft)).toEqual({
            question: "Lunch?",
            answers: ["Pizza", "Tacos"],
            anonymous: true,
            showVotesBeforeEndDate: true,
            allowMultipleVotesPerUser: false,
            allowUserToChangeVote: true,
            durationMs: 86_400_000,
        });
    });

    // 5d invariant 6, through the builder's settings
    test("a poll's vote kind follows its settings: anonymous, visible, or hidden until it ends", () => {
        const kind = (d: Partial<PollDraft>) =>
            newPollContent(newPoll({ ...draft, ...d }), 0).votes.total.kind;
        expect(kind({})).toBe("anonymous_poll_votes");
        expect(kind({ publicVotes: true })).toBe("visible_poll_votes");
        expect(kind({ publicVotes: true, hideResults: true })).toBe("hidden_poll_votes");
    });

    test("is stamped to end when it's published", () => {
        expect(newPollContent(newPoll(draft), 5000).config.endDate).toBe(86_405_000n);
    });

    test("locked votes stay locked only for a single-choice poll", () => {
        const config = (d: Partial<PollDraft>) =>
            newPollContent(newPoll({ ...draft, ...d }), 0).config;
        expect(config({ canChange: false }).allowUserToChangeVote).toBe(false);
        expect(config({ canChange: false, multiple: true }).allowUserToChangeVote).toBe(true);
    });

    // #10707 invariant 1: the dialog measures an answer as the backend does, in bytes of UTF-8
    test("measures an answer in bytes, as the backend does", () => {
        const fits = (answer: string) => pollLimits.answerLength(answer) <= pollLimits.answerMax;
        expect(fits("😀".repeat(25))).toBe(true);
        expect(fits("😀".repeat(26))).toBe(false);
    });
});

describe("a swap offer in the builder", () => {
    const content = newSwapOfferContent({
        token0: { ledger: "icp-ledger", symbol: "ICP", fee: 10_000n, decimals: 8 },
        token1: { ledger: "chat-ledger", symbol: "CHAT", fee: 10_000n, decimals: 8 },
        amount0: 129_000_000n,
        amount1: 5_000_000_000n,
        expiresInMs: 7 * 24 * 60 * 60 * 1000,
    });
    if (content === undefined) throw new Error("no offer");

    // 5d invariant 2, as the dialog prices it
    test("costs two transfer fees and the approval fee on top of what's offered", () => {
        expect(swapDepositFees(icp)).toBe(30_000n);
    });

    test("staged, shows what's offered for what, how long it's open and what it takes", () => {
        expect(composerSwapOffer(content, icp, chat, { give: 5, get: undefined }, t)).toMatchObject(
            {
                type: "swap",
                title: "1.29 ICP → 50.00 CHAT",
                give: { amount: "1.29", usd: "≈ $6.45" },
                get: { amount: "50.00", usd: "" },
                expiresIn: "7d",
                expiresInMs: 7 * 24 * 60 * 60 * 1000,
                summary:
                    'ui.swapOfferDialog.summary{"expires":"ui.swapOfferDialog.durationShort{\\"count\\":7,\\"unit\\":\\"d\\"}","amount":"1.2903","symbol":"ICP"}',
            },
        );
    });

    // 5d invariant 3: edited again, the amounts read back exactly
    test("is edited from what it holds", () => {
        const offer = composerSwapOffer(content, icp, chat, { give: 5, get: 1 }, t);
        expect(offer.draft).toEqual({
            give: "icp-ledger",
            get: "chat-ledger",
            amt: "1.29",
            want: "50.00",
            dur: 3,
            prem: null,
        });
        expect(validateTokenInput(offer.draft.amt, 8).amount).toBe(129_000_000n);
    });
});

describe("a prize in the builder", () => {
    const content = newPrizeContent(
        {
            chatId: { kind: "group_chat", groupId: "g" },
            ledger: "icp-ledger",
            symbol: "ICP",
            transferFee: 10_000n,
            amount: 229_000_000n,
            winners: 4,
            distribution: "equal",
            durationMs: 7 * 24 * 60 * 60 * 1000,
            diamond: "lifetime",
            minStreak: 30,
            minChitEarned: 0,
            minAccountAgeMs: 90 * 24 * 60 * 60 * 1000,
            excludedUsers: ["u1"],
        },
        1_000,
    );
    if (content === undefined) throw new Error("no prize");

    test("is priced as prizeCosts prices it: every fee on top of the fund, and its least", () => {
        // 1 ICP among 4: the fund's transfer and approval, 4 transfer fees and 5%
        expect(prizePricing(icp, 100_000_000n, 4)).toEqual({ fees: 5_060_000n, min: 4_000_000n });
        expect(prizePricing(icp, 0n, 4).fees).toBe(60_000n);
    });

    // #10812 invariant 2
    test("is priced on the amount exactly, past 2^53 units", () => {
        // its 5% is 617283945061728394 units; through a float it would be 617283945061728358
        const amount = 12_345_678_901_234_567_891n;
        expect(prizePricing(icp, amount, 3)).toEqual({
            // the fund's transfer and approval, 3 transfer fees and 5%
            fees: 10_000n + 10_000n + 30_000n + 617_283_945_061_728_394n,
            min: 3_000_000n,
        });
    });

    test("starts from the split, duration and restrictions last used", () => {
        expect(
            prizeDefaults({
                distribution: "equal",
                durationMs: 30 * 24 * 60 * 60 * 1000,
                diamond: "standard",
                minStreak: 0,
                minChitEarned: 5000,
                minAccountAgeMs: 90 * 24 * 60 * 60 * 1000,
                excludedUsers: ["u1"],
            }),
        ).toEqual({
            even: true,
            dur: 4,
            gates: { diamond: true, chit: true, age: true },
            chit: 5000,
            age: 90,
            excluded: ["u1"],
        });
        expect(prizeDurationIndex(60 * 60 * 1000)).toBe(0);
        // one the dialog doesn't offer: the nearest
        expect(prizeDurationIndex(2 * 24 * 60 * 60 * 1000)).toBe(2);
    });

    test("reads its split from its prizes, which a prize of one winner can't tell", () => {
        const prize = (winners: number, distribution: "equal" | "random", draws: number[]) =>
            newPrizeContent(
                {
                    chatId: { kind: "group_chat", groupId: "g" },
                    ledger: "icp-ledger",
                    symbol: "ICP",
                    transferFee: 10_000n,
                    amount: 100_000_001n,
                    winners,
                    distribution,
                    durationMs: 60 * 60 * 1000,
                    diamond: "none",
                    minStreak: 0,
                    minChitEarned: 0,
                    minAccountAgeMs: 0,
                    excludedUsers: [],
                },
                1_000,
                () => draws.shift() ?? 0.5,
            ) ?? content;
        // two winners: the prizes after the first are just one, so they can't show the split
        expect(prizeDistribution(prize(2, "random", [0.2, 0.7]), "equal")).toBe("random");
        expect(prizeDistribution(prize(2, "equal", []), "random")).toBe("equal");
        expect(prizeDistribution(prize(1, "random", []), "equal")).toBe("equal");
        expect(prizeDistribution(prize(1, "equal", []), "random")).toBe("random");
        expect(composerPrize(prize(2, "random", [0.2, 0.7]), icp, t, "equal")?.even).toBe(false);
    });

    test("staged, shows its fund, winners, duration and restrictions, and what it costs", () => {
        expect(composerPrize(content, icp, t)).toMatchObject({
            amountText: "2.29 ICP",
            winners: 4,
            even: true,
            durationMs: 7 * 24 * 60 * 60 * 1000,
            rules: [{ kind: "lifetime" }, { kind: "streak", min: 30 }, { kind: "age", min: 90 }],
            feeText: `${formatTokens(content.fees, 8)} ICP`,
            summary:
                'ui.prizeBuilderDialog.summaryWinners{"count":4} · ui.prizeBuilderDialog.durations.sevenDaysShort{} · ui.prizeBuilderDialog.summaryRules{"count":3}',
        });
    });

    // 5d invariant 3: edited again, the fund reads back exactly, and the choices are kept
    test("is edited from what it holds", () => {
        const prize = composerPrize(content, icp, t);
        expect(prize?.draft).toEqual({
            tok: "icp-ledger",
            amt: "2.29",
            win: "4",
            dur: 3,
            even: true,
            gates: { lifetime: true, streak: true, age: true },
            streak: 30,
            chit: 10000,
            age: 90,
            excluded: ["u1"],
        });
        expect(validateTokenInput(prize?.draft.amt ?? "", 8).amount).toBe(229_000_000n);
        expect(prize === undefined ? undefined : prizeChoices(prize)).toEqual({
            winners: 4,
            distribution: "equal",
            durationMs: 7 * 24 * 60 * 60 * 1000,
            diamond: "lifetime",
            minStreak: 30,
            minChitEarned: 0,
            minAccountAgeMs: 90 * 24 * 60 * 60 * 1000,
            excludedUsers: ["u1"],
        });
    });
});
