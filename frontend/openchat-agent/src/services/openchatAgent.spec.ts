import { AnonymousIdentity, HttpAgent } from "@icp-sdk/core/agent";
import { Principal } from "@icp-sdk/core/principal";
import {
    anonymousUser,
    APPROVAL_VALIDITY_MS,
    ErrorCode,
    indexedUserId,
    LEDGER_CANISTER_CHAT,
    LEDGER_CANISTER_CKBTC,
    LEDGER_CANISTER_CKSOL,
    Lazy,
    spenderSubaccount,
    Stream,
    type ChatStateFull,
    type CreatedUser,
    type CryptocurrencyContent,
    type CryptocurrencyDetails,
    type DexSwapResult,
    type EventWrapper,
    type Message,
    type MessageContent,
    type P2PSwapContentInitial,
    type PendingCryptocurrencyTransfer,
    type PendingCryptocurrencyWithdrawal,
    type PrizeContentInitial,
    type TokenInfo,
    type RecordedTokenSwap,
    type RegisterUserResponse,
    setConnectionUnusable,
} from "@shared";
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from "vitest";
import { CkbtcMinterClient } from "./ckbtcMinter/ckbtcMinter.client";
import { CksolMinterClient } from "./cksolMinter/cksolMinter.client";
import { OneSecMinterClient } from "./oneSecMinter/oneSecMinter.client";
import { IcpSwapClient } from "./icpSwap/icpSwapClient";
import { exchangeRateClient, OpenChatAgent } from "./openchatAgent";
import { PriceServiceClient } from "./priceService/priceServiceClient";
import { chatRowsToWrite, type SyncTouched } from "../utils/sync";

const ICP_LEDGER = "ryjl3-tyaaa-aaaaa-aaaba-cai";
// The device's clock while a payment is made, which is also the time on the IC unless a test says
// otherwise, so a payment is stamped with it
const NOW_MS = 1_791_565_000_000;
const NOW_NANOS = BigInt(NOW_MS) * 1_000_000n;
const FEE = 10n;
const CHAT_FEE = 1_000n;
const ICP: TokenInfo = { ledger: ICP_LEDGER, symbol: "ICP", decimals: 8, fee: FEE };
const ME = Principal.fromText("2vxsx-fae");
const AVATAR_ID = 9n;
const THEM = "rrkah-fqaaa-aaaaa-aaaaq-cai";
const MULTI_USER_CANISTER = Principal.fromText("dfdal-2uaaa-aaaaa-qaama-cai");
const MULTI_USER_CANISTER_USER = indexedUserId(MULTI_USER_CANISTER, 3);
const OTHER_MULTI_USER_CANISTER_USER = indexedUserId(MULTI_USER_CANISTER, 4);
const OLD_USER_ID = "renrk-eyaaa-aaaaa-aaada-cai";
const EXTERNAL_ACCOUNT = "rno2w-sqaaa-aaaaa-aaacq-cai";
const DIRECT = { kind: "direct_chat", userId: THEM } as const;
const GROUP = { kind: "group_chat", groupId: "rdmx6-jaaaa-aaaaa-aaadq-cai" } as const;
const CHANNEL = {
    kind: "channel",
    communityId: "rdmx6-jaaaa-aaaaa-aaadq-cai",
    channelId: 1,
} as const;

function transfer(fromAccount?: string): PendingCryptocurrencyTransfer {
    return {
        kind: "pending",
        ledger: ICP_LEDGER,
        token: "ICP",
        recipient: THEM,
        amountE8s: 100n,
        feeE8s: FEE,
        createdAtNanos: NOW_NANOS,
        fromAccount,
    };
}

function crypto(fromAccount?: string, recipient = THEM): CryptocurrencyContent {
    return {
        kind: "crypto_content",
        caption: undefined,
        transfer: { ...transfer(fromAccount), recipient },
    };
}

function swapOffer(fromAccount?: string): P2PSwapContentInitial {
    return {
        kind: "p2p_swap_content_initial",
        token0: ICP,
        token1: { ledger: LEDGER_CANISTER_CHAT, symbol: "CHAT", decimals: 8, fee: CHAT_FEE },
        token0Amount: 100n,
        token1Amount: 5_000n,
        expiresIn: 1_000n,
        fromAccount,
    };
}

function prize(fromAccount?: string): PrizeContentInitial {
    return {
        kind: "prize_content_initial",
        diamondOnly: false,
        lifetimeDiamondOnly: false,
        uniquePersonOnly: false,
        streakOnly: 0,
        minChitEarned: 0,
        minAccountAgeMs: 0,
        excludedUsers: [],
        endDate: 0n,
        transfer: transfer(fromAccount),
        prizes: [50n, 40n],
        fees: 10n,
        amount: 90n,
    };
}

function message(content: MessageContent): EventWrapper<Message> {
    return { event: { content } } as EventWrapper<Message>;
}

const PIN_INCORRECT = { kind: "error", code: ErrorCode.PinIncorrect, message: "0" } as const;

// The payments the user's canister pulls from the user's wallet, each of which the user has to
// approve it for first
describe("OpenChatAgent paying from the user's wallet", () => {
    let approvals: unknown[][];
    let approveResponse: "success" | "insufficient_funds" | "failure";
    // Each PIN checked, with how many approvals had been made by then
    let pinChecks: [string, number][];
    let pinCheckResponse: "success" | "incorrect";
    let calls: string[];
    let callArgs: unknown[][];
    // How far the IC's clock is ahead of the device's, and each ledger whose subnet it was read from
    let timeDiffMsecs: number;
    let syncedWith: string[];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let agent: any;

    function setup(userId: string) {
        const called =
            (name: string) =>
            (...args: unknown[]) => {
                calls.push(name);
                callArgs.push(args);
                return Promise.resolve({ kind: "success" });
            };
        agent = Object.create(OpenChatAgent.prototype);
        agent.identity = { getPrincipal: () => ME };
        agent._agent = {
            syncTime: (canisterId: Principal) => {
                syncedWith.push(canisterId.toText());
                return Promise.resolve();
            },
            getTimeDiffMsecs: () => timeDiffMsecs,
        };
        agent._registryValue = {
            tokenDetails: [
                { ledger: ICP_LEDGER, transferFee: FEE },
                { ledger: LEDGER_CANISTER_CHAT, transferFee: CHAT_FEE },
            ],
        };
        agent._ledgerClient = {
            approveSpending: (...args: unknown[]) => {
                approvals.push(args);
                return Promise.resolve(approveResponse);
            },
        };
        agent._userClient = {
            userId,
            checkPinNumber: (pin: string) => {
                pinChecks.push([pin, approvals.length]);
                switch (pinCheckResponse) {
                    case "success":
                        return Promise.resolve({ kind: "success" });
                    case "incorrect":
                        return Promise.resolve(PIN_INCORRECT);
                }
            },
            sendMessage: called("sendMessage"),
            tipMessage: called("tipMessage"),
            acceptP2PSwap: called("acceptP2PSwap"),
            payForStreakInsurance: called("payForStreakInsurance"),
        };
        agent._groupClient = {
            acceptP2PSwap: called("groupAcceptP2PSwap"),
            sendMessage: called("groupSendMessage"),
            tipMessage: called("groupTipMessage"),
        };
        agent._communityClient = {
            acceptP2PSwap: called("communityAcceptP2PSwap"),
            sendMessage: called("communitySendMessage"),
            tipMessage: called("communityTipMessage"),
        };
        agent._userIndexClient = { payForDiamondMembership: called("payForDiamondMembership") };
        agent._proposalsBotClient = { get: () => ({ submitProposal: called("submitProposal") }) };
    }

    // Sends a message to a group or channel, giving the response once it is final
    const send = (
        chatId: typeof DIRECT | typeof GROUP | typeof CHANNEL,
        content: MessageContent,
        threadRootMessageIndex?: number,
        acceptedRules?: { chat: number; community: number },
        pin?: string,
    ) =>
        new Promise((resolve, reject) =>
            agent
                .sendMessage(
                    { chatId, threadRootMessageIndex },
                    {
                        username: "me",
                        displayName: undefined,
                        blobReference: { blobId: AVATAR_ID, canisterId: "avatar-canister" },
                    },
                    [],
                    message(content),
                    acceptedRules,
                    undefined,
                    pin,
                    false,
                )
                .subscribe({
                    onResult: (response: unknown, final: boolean) => final && resolve(response),
                    onError: reject,
                }),
        );

    // Each kind of message holding a transfer, with what it takes from the wallet
    const transferMessages: [string, () => MessageContent, bigint][] = [
        ["crypto", crypto, 110n],
        ["a prize", prize, 110n],
        ["a swap offer", swapOffer, 120n],
    ];

    const sendDirectMessage = (content: MessageContent, pin?: string) =>
        agent.sendDirectMessage(DIRECT, message(content), undefined, undefined, pin, () => {});

    // Every payment, with what it takes from the wallet
    const payments: [string, (fromAccount?: string) => Promise<unknown>, string, bigint][] = [
        [
            "crypto sent in a direct chat",
            (from) => sendDirectMessage(crypto(from)),
            ICP_LEDGER,
            110n,
        ],
        [
            "swap offered in a direct chat",
            (from) => sendDirectMessage(swapOffer(from)),
            ICP_LEDGER,
            120n,
        ],
        [
            "tip in a direct chat",
            (from) => agent.tipMessage({ chatId: DIRECT }, 1n, transfer(from), 8, undefined),
            ICP_LEDGER,
            110n,
        ],
        ...(
            [
                ["a direct chat", DIRECT],
                ["a group", GROUP],
                ["a channel", CHANNEL],
            ] as const
        ).map(([where, chat]): (typeof payments)[number] => [
            `swap accepted in ${where}`,
            (from) => agent.acceptP2PSwap(chat, undefined, 1n, ICP, 100n, undefined, false, from),
            ICP_LEDGER,
            120n,
        ]),
        [
            "Diamond membership",
            (from) => agent.payForDiamondMembership("", ICP_LEDGER, "one_month", false, 100n, from),
            ICP_LEDGER,
            100n,
        ],
    ];

    // Every payment made with a PIN, and whether the PIN is passed on to the canister which pulls
    // the payment, so that it checks it again. A group or community has no way to check it.
    const paymentsWithPin: [string, (pin: string) => Promise<unknown>, boolean][] = [
        ["crypto sent in a direct chat", (pin) => sendDirectMessage(crypto(), pin), true],
        ["swap offered in a direct chat", (pin) => sendDirectMessage(swapOffer(), pin), true],
        [
            "tip in a direct chat",
            (pin) => agent.tipMessage({ chatId: DIRECT }, 1n, transfer(), 8, pin),
            true,
        ],
        [
            "swap accepted in a group",
            (pin) => agent.acceptP2PSwap(GROUP, undefined, 1n, ICP, 100n, pin, false, undefined),
            true,
        ],
        ["streak insurance", (pin) => agent.payForStreakInsurance(1, 5_000n, pin), true],
        [
            "Diamond membership",
            (pin) =>
                agent.payForDiamondMembership(
                    "",
                    ICP_LEDGER,
                    "one_month",
                    false,
                    100n,
                    undefined,
                    pin,
                ),
            false,
        ],
        ...transferMessages.flatMap(([what, content]) =>
            (
                [
                    ["a group", GROUP],
                    ["a channel", CHANNEL],
                ] as const
            ).map(([where, chatId]): (typeof paymentsWithPin)[number] => [
                `${what} sent in ${where}`,
                (pin) => send(chatId, content(), undefined, undefined, pin),
                false,
            ]),
        ),
        ...(
            [
                ["a group", GROUP],
                ["a channel", CHANNEL],
            ] as const
        ).map(([where, chatId]): (typeof paymentsWithPin)[number] => [
            `tip in ${where}`,
            (pin) => agent.tipMessage({ chatId }, 1n, transfer(), 8, pin, "me", undefined, true),
            false,
        ]),
    ];

    beforeEach(() => {
        approvals = [];
        approveResponse = "success";
        pinChecks = [];
        pinCheckResponse = "success";
        calls = [];
        callArgs = [];
        timeDiffMsecs = 0;
        syncedWith = [];
        vi.spyOn(Date, "now").mockReturnValue(NOW_MS);
        vi.spyOn(console, "warn").mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    describe("by a user", () => {
        beforeEach(() => setup(MULTI_USER_CANISTER_USER));

        const spender = { owner: MULTI_USER_CANISTER, subaccount: spenderSubaccount(ME) };

        test.each(payments)("%s is approved first", async (_, pay, ledger, amount) => {
            await pay();

            expect(approvals).toEqual([[ledger, spender, amount, FEE, APPROVAL_VALIDITY_MS]]);
            expect(calls.length).toEqual(1);
            expect(pinChecks).toEqual([]);
        });

        test.each(paymentsWithPin)(
            "%s has its PIN checked before it is approved",
            async (_, pay, passedOn) => {
                await pay("1234");

                expect(pinChecks).toEqual([["1234", 0]]);
                expect(approvals.length).toEqual(1);
                expect(calls.length).toEqual(1);
                if (passedOn) {
                    expect(callArgs[0]).toContain("1234");
                }
            },
        );

        test("a payment is neither approved nor made with the wrong PIN", async () => {
            pinCheckResponse = "incorrect";

            const response = await sendDirectMessage(crypto(), "0000");

            expect([response].flat()[0]).toEqual({ ...PIN_INCORRECT, notApproved: true });
            expect(approvals).toEqual([]);
            expect(calls).toEqual([]);
        });

        test("nothing has its PIN checked while the ledger's fee isn't known", async () => {
            agent._registryValue = undefined;

            await agent.payForDiamondMembership(
                "",
                ICP_LEDGER,
                "one_month",
                false,
                100n,
                undefined,
                "1234",
            );

            expect(pinChecks).toEqual([]);
            expect(approvals).toEqual([]);
        });

        test("a payment from another account has no PIN checked, since it isn't approved", async () => {
            await agent.tipMessage({ chatId: DIRECT }, 1n, transfer(EXTERNAL_ACCOUNT), 8, "1234");

            expect(pinChecks).toEqual([]);
            expect(calls).toEqual(["tipMessage"]);
        });

        test("streak insurance is approved first, with no fee since it is burned", async () => {
            await agent.payForStreakInsurance(1, 5_000n, undefined);

            expect(approvals).toEqual([
                [LEDGER_CANISTER_CHAT, spender, 5_000n, CHAT_FEE, APPROVAL_VALIDITY_MS],
            ]);
            expect(calls).toEqual(["payForStreakInsurance"]);
        });

        test.each(payments)("%s from another account is not", async (_, pay) => {
            await pay(EXTERNAL_ACCOUNT);

            expect(approvals).toEqual([]);
            expect(calls.length).toEqual(1);
        });

        test.each(payments)("%s is not made if it can't be approved", async (_, pay) => {
            approveResponse = "failure";

            const response = await pay();

            expect([response].flat()[0]).toEqual({
                kind: "error",
                code: ErrorCode.ApprovalFailed,
                message: undefined,
                notApproved: true,
            });
            expect(calls).toEqual([]);
        });

        test("streak insurance is not paid for if it can't be approved", async () => {
            approveResponse = "failure";

            expect(await agent.payForStreakInsurance(1, 5_000n, undefined)).toEqual({
                kind: "error",
                code: ErrorCode.ApprovalFailed,
                message: undefined,
                notApproved: true,
            });
            expect(calls).toEqual([]);
        });

        test("nothing is approved while the ledger's fee isn't known", async () => {
            agent._registryValue = undefined;

            const response = await agent.payForDiamondMembership(
                "",
                ICP_LEDGER,
                "one_month",
                false,
                100n,
                undefined,
            );

            expect(response).toEqual({
                kind: "error",
                code: ErrorCode.ApprovalFailed,
                message: undefined,
                notApproved: true,
            });
            expect(approvals).toEqual([]);
            expect(calls).toEqual([]);
        });

        test("crypto for another user in the same canister is approved and sent like any other", async () => {
            await sendDirectMessage(crypto(undefined, OTHER_MULTI_USER_CANISTER_USER));

            expect(approvals).toEqual([[ICP_LEDGER, spender, 110n, FEE, APPROVAL_VALIDITY_MS]]);
            expect(calls).toEqual(["sendMessage"]);
        });

        test("a payment the wallet can't afford is reported as such", async () => {
            approveResponse = "insufficient_funds";

            expect(
                await agent.tipMessage({ chatId: DIRECT }, 1n, transfer(), 8, undefined),
            ).toEqual({
                kind: "error",
                code: ErrorCode.InsufficientFunds,
                message: undefined,
                notApproved: true,
            });
        });

        describe("in a group or channel", () => {
            const spender = (canisterId: string) => ({
                owner: Principal.fromText(canisterId),
                subaccount: spenderSubaccount(ME),
            });

            test.each(transferMessages)(
                "%s in a group is pulled from their wallet by the group, once approved to",
                async (_, content, amount) => {
                    await send(GROUP, content());

                    expect(approvals).toEqual([
                        [ICP_LEDGER, spender(GROUP.groupId), amount, FEE, APPROVAL_VALIDITY_MS],
                    ]);
                    expect(calls).toEqual(["groupSendMessage"]);
                    expect(callArgs[0].at(-1)).toEqual(ME.toText());
                },
            );

            test.each(transferMessages)(
                "%s in a channel is pulled from their wallet by the community, once approved to",
                async (_, content, amount) => {
                    await send(CHANNEL, content());

                    expect(approvals).toEqual([
                        [
                            ICP_LEDGER,
                            spender(CHANNEL.communityId),
                            amount,
                            FEE,
                            APPROVAL_VALIDITY_MS,
                        ],
                    ]);
                    expect(calls).toEqual(["communitySendMessage"]);
                    expect(callArgs[0].at(-1)).toEqual(ME.toText());
                },
            );

            // #11050 invariant 2: refused before anything was paid, it says so (`notApproved`),
            // for the composer to tell from the same codes sent by the group after paying
            test("a message isn't sent if its transfer can't be approved", async () => {
                approveResponse = "failure";

                const [response] = (await send(GROUP, crypto())) as unknown[];

                expect(response).toEqual({
                    kind: "error",
                    code: ErrorCode.ApprovalFailed,
                    message: undefined,
                    notApproved: true,
                });
                expect(calls).toEqual([]);
            });

            test("a transfer in a thread is sent to the group in that thread, with the rules accepted", async () => {
                await send(GROUP, crypto(), 7, { chat: 2, community: 3 });

                expect(callArgs[0]).toEqual([
                    GROUP.groupId,
                    "me",
                    undefined,
                    AVATAR_ID,
                    [],
                    message(crypto()),
                    7,
                    2,
                    undefined,
                    false,
                    expect.any(Function),
                    ME.toText(),
                ]);
            });

            test("a transfer in a thread is sent to the community in that thread, with the rules accepted", async () => {
                await send(CHANNEL, crypto(), 7, { chat: 2, community: 3 });

                expect(callArgs[0]).toEqual([
                    CHANNEL,
                    "me",
                    undefined,
                    AVATAR_ID,
                    [],
                    message(crypto()),
                    7,
                    3,
                    2,
                    undefined,
                    false,
                    expect.any(Function),
                    ME.toText(),
                ]);
            });

            // The wallet isn't asked to approve anything, since the transfer isn't from it
            test("a transfer from another account is left to the group to pull", async () => {
                await send(GROUP, crypto(EXTERNAL_ACCOUNT));

                expect(approvals).toEqual([]);
                expect(calls).toEqual(["groupSendMessage"]);
            });

            test("a message without a transfer needs no approval", async () => {
                await send(GROUP, { kind: "text_content", text: "hello" });

                expect(approvals).toEqual([]);
                expect(calls).toEqual(["groupSendMessage"]);
                expect(callArgs[0].length).toEqual(11);
            });

            // So the notification of it shows the sender's own avatar rather than the group's
            test.each([
                [GROUP, "groupSendMessage"],
                [CHANNEL, "communitySendMessage"],
            ] as const)("a message carries the sender's avatar id (%#)", async (chatId, call) => {
                await send(chatId, { kind: "text_content", text: "hello" });

                expect(calls).toEqual([call]);
                expect(callArgs[0][3]).toEqual(AVATAR_ID);
            });

            test.each([
                ["group", GROUP, GROUP.groupId, "groupTipMessage"],
                ["channel", CHANNEL, CHANNEL.communityId, "communityTipMessage"],
            ] as const)(
                "a tip in a %s is pulled from their wallet by it, once approved to",
                async (_, chatId, canisterId, call) => {
                    await agent.tipMessage(
                        { chatId },
                        1n,
                        transfer(),
                        8,
                        undefined,
                        "me",
                        undefined,
                        true,
                    );

                    expect(approvals).toEqual([
                        [ICP_LEDGER, spender(canisterId), 110n, FEE, APPROVAL_VALIDITY_MS],
                    ]);
                    expect(calls).toEqual([call]);
                    expect(callArgs[0][3]).toEqual({ ...transfer(), fromAccount: ME.toText() });
                },
            );

            test.each([
                ["group", GROUP, GROUP.groupId, "groupTipMessage"],
                ["channel", CHANNEL, CHANNEL, "communityTipMessage"],
            ] as const)(
                "a tip in a thread in a %s is given in that thread",
                async (_, chatId, to, call) => {
                    await agent.tipMessage(
                        { chatId, threadRootMessageIndex: 7 },
                        1n,
                        transfer(),
                        8,
                        undefined,
                        "me",
                        "Me",
                        true,
                    );

                    expect(calls).toEqual([call]);
                    expect(callArgs[0]).toEqual([
                        to,
                        7,
                        1n,
                        { ...transfer(), fromAccount: ME.toText() },
                        8,
                        "me",
                        "Me",
                        true,
                    ]);
                },
            );

            test("a tip from another account is left to the group to pull", async () => {
                await agent.tipMessage(
                    { chatId: GROUP },
                    1n,
                    transfer(EXTERNAL_ACCOUNT),
                    8,
                    undefined,
                    "me",
                    undefined,
                    true,
                );

                expect(approvals).toEqual([]);
                expect(calls).toEqual(["groupTipMessage"]);
                expect(callArgs[0][3]).toEqual(transfer(EXTERNAL_ACCOUNT));
            });

            test("a tip isn't given if it can't be approved", async () => {
                approveResponse = "insufficient_funds";

                expect(
                    await agent.tipMessage(
                        { chatId: GROUP },
                        1n,
                        transfer(),
                        8,
                        undefined,
                        "me",
                        undefined,
                        true,
                    ),
                ).toEqual({
                    kind: "error",
                    code: ErrorCode.InsufficientFunds,
                    message: undefined,
                    notApproved: true,
                });
                expect(calls).toEqual([]);
            });
        });

        test("a message which sends no crypto needs no approval", async () => {
            await sendDirectMessage({ kind: "text_content", text: "hello" });

            expect(approvals).toEqual([]);
            expect(calls).toEqual(["sendMessage"]);
        });
    });

    // A ledger rejects a transfer created more than a minute in its future, which each transfer
    // stamped by a device whose clock is fast would be
    describe("from a device whose clock is ahead of the IC's", () => {
        const AHEAD_MS = 160_000;
        const icNow = BigInt(NOW_MS - AHEAD_MS) * 1_000_000n;

        // The stamp on the transfer in the message sent
        const stampSent = () => {
            const event = callArgs[0].find(
                (arg) => (arg as EventWrapper<Message> | undefined)?.event?.content !== undefined,
            ) as EventWrapper<Message>;
            return (event.event.content as { transfer: PendingCryptocurrencyTransfer }).transfer
                .createdAtNanos;
        };

        beforeEach(() => {
            timeDiffMsecs = -AHEAD_MS;
        });

        test.each([
            ["crypto in a direct chat", MULTI_USER_CANISTER_USER, DIRECT, crypto],
            ["crypto in a group", MULTI_USER_CANISTER_USER, GROUP, crypto],
            ["a prize in a channel", MULTI_USER_CANISTER_USER, CHANNEL, prize],
        ] as const)(
            "%s is stamped with the time on the ledger's subnet",
            async (_, userId, chatId, content) => {
                setup(userId);

                await send(chatId, content());

                expect(stampSent()).toEqual(icNow);
                expect(syncedWith).toEqual([ICP_LEDGER]);
            },
        );

        // #11249 invariant 1: the end sent moves with the stamp
        test("a prize runs for the length picked from when it's sent", async () => {
            setup(MULTI_USER_CANISTER_USER);
            const attached = prize();
            const length = 60_000n;
            const endDate = attached.transfer.createdAtNanos / 1_000_000n + length;

            await send(CHANNEL, { ...attached, endDate });

            const event = callArgs[0].find(
                (arg) => (arg as EventWrapper<Message> | undefined)?.event?.content !== undefined,
            ) as EventWrapper<Message>;
            expect((event.event.content as PrizeContentInitial).endDate).toEqual(
                icNow / 1_000_000n + length,
            );
        });

        test.each([
            ["group", GROUP, "groupTipMessage"],
            ["channel", CHANNEL, "communityTipMessage"],
        ] as const)(
            "a tip in a %s, pulled from the wallet by it, is stamped with the time on the ledger's subnet",
            async (_, chatId, call) => {
                setup(MULTI_USER_CANISTER_USER);

                await agent.tipMessage(
                    { chatId },
                    1n,
                    transfer(),
                    8,
                    undefined,
                    "me",
                    undefined,
                    true,
                );

                expect(calls).toEqual([call]);
                expect((callArgs[0][3] as PendingCryptocurrencyTransfer).createdAtNanos).toEqual(
                    icNow,
                );
                expect(syncedWith).toEqual([ICP_LEDGER]);
            },
        );

        test("the fee for a proposal is stamped with the time on the ledger's subnet", async () => {
            setup(MULTI_USER_CANISTER_USER);

            await agent.submitProposal(
                MULTI_USER_CANISTER_USER,
                "",
                {},
                ICP_LEDGER,
                "ICP",
                100n,
                FEE,
            );

            expect(calls).toEqual(["submitProposal"]);
            expect(callArgs[0].at(-1)).toEqual(icNow);
            expect(syncedWith).toEqual([ICP_LEDGER]);
        });

        test("a swap offer has nothing to stamp, so the IC isn't asked the time", async () => {
            setup(MULTI_USER_CANISTER_USER);

            await send(GROUP, swapOffer());

            expect(calls).toEqual(["groupSendMessage"]);
            expect(syncedWith).toEqual([]);
        });
    });
});

// The wallet's "Send"
describe("OpenChatAgent withdrawing from the user's wallet", () => {
    const WITHDRAWAL: PendingCryptocurrencyWithdrawal = {
        kind: "pending",
        ledger: ICP_LEDGER,
        token: "ICP",
        to: EXTERNAL_ACCOUNT,
        amountE8s: 100n,
        feeE8s: FEE,
        createdAtNanos: NOW_NANOS,
    };
    const PIN = "1234";
    const LEDGER_RESPONSE = {
        kind: "error",
        code: ErrorCode.InsufficientFunds,
        message: undefined,
    };

    let pinChecks: string[];
    let pinCheckResponse: { kind: "success" } | typeof PIN_INCORRECT;
    let ledgerWithdrawals: unknown[][];
    // How far the IC's clock is ahead of the device's, and each ledger whose subnet it was read from
    let timeDiffMsecs: number;
    let syncedWith: string[];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let agent: any;

    function setup(userId: string) {
        pinChecks = [];
        pinCheckResponse = { kind: "success" };
        ledgerWithdrawals = [];
        timeDiffMsecs = 0;
        syncedWith = [];
        vi.spyOn(Date, "now").mockReturnValue(NOW_MS);
        agent = Object.create(OpenChatAgent.prototype);
        agent.identity = { getPrincipal: () => ME };
        agent._agent = {
            syncTime: (canisterId: Principal) => {
                syncedWith.push(canisterId.toText());
                return Promise.resolve();
            },
            getTimeDiffMsecs: () => timeDiffMsecs,
        };
        agent._ledgerClient = {
            withdraw: (...args: unknown[]) => {
                ledgerWithdrawals.push(args);
                return Promise.resolve(LEDGER_RESPONSE);
            },
        };
        agent._userClient = {
            userId,
            checkPinNumber: (pin: string) => {
                pinChecks.push(pin);
                return Promise.resolve(pinCheckResponse);
            },
        };
    }

    afterEach(() => vi.restoreAllMocks());

    test("sends from the user's wallet on the ledger, once their PIN is checked", async () => {
        setup(MULTI_USER_CANISTER_USER);

        expect(await agent.withdrawCryptocurrency(WITHDRAWAL, PIN)).toBe(LEDGER_RESPONSE);
        expect(pinChecks).toEqual([PIN]);
        expect(ledgerWithdrawals).toEqual([[WITHDRAWAL]]);
    });

    test("sends nothing with the wrong PIN", async () => {
        setup(MULTI_USER_CANISTER_USER);
        pinCheckResponse = PIN_INCORRECT;

        expect(await agent.withdrawCryptocurrency(WITHDRAWAL, PIN)).toEqual(PIN_INCORRECT);
        expect(pinChecks).toEqual([PIN]);
        expect(ledgerWithdrawals).toEqual([]);
        expect(syncedWith).toEqual([]);
    });

    test("a user without a PIN sends with nothing to check", async () => {
        setup(MULTI_USER_CANISTER_USER);

        expect(await agent.withdrawCryptocurrency(WITHDRAWAL, undefined)).toBe(LEDGER_RESPONSE);
        expect(pinChecks).toEqual([]);
        expect(ledgerWithdrawals).toEqual([[WITHDRAWAL]]);
    });

    // The ledger rejects a withdrawal created more than a minute in its future
    test("a withdrawal from a device whose clock is fast is stamped with the time on the ledger's subnet", async () => {
        setup(MULTI_USER_CANISTER_USER);
        timeDiffMsecs = -160_000;

        await agent.withdrawCryptocurrency(WITHDRAWAL, PIN);

        expect(ledgerWithdrawals[0][0]).toEqual({
            ...WITHDRAWAL,
            createdAtNanos: BigInt(NOW_MS - 160_000) * 1_000_000n,
        });
        expect(syncedWith).toEqual([ICP_LEDGER]);
    });
});

// BTC, SOL and OneSec withdrawals, which the user makes from their wallet by approving the minter to
// take the amount, then having it send that much on
describe("OpenChatAgent withdrawing BTC, SOL and via OneSec", () => {
    const CKBTC_MINTER = Principal.fromText("mqygn-kiaaa-aaaar-qaadq-cai");
    const CKSOL_MINTER = Principal.fromText("lh22c-kyaaa-aaaar-qb5nq-cai");
    const CKSOL_FEE = 500n;
    const ONE_SEC_MINTER = Principal.fromText("5okwm-giaaa-aaaar-qbn6a-cai");
    const USDC_LEDGER = "53nhb-haaaa-aaaar-qbn5q-cai";
    const USDC_FEE = 10_000n;
    const PIN = "1234";

    let pinChecks: string[];
    let pinCheckResponse: { kind: "success" } | typeof PIN_INCORRECT;
    let approvals: unknown[][];
    let approvalResponse: "success" | "insufficient_funds";
    let minterCalls: unknown[];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let agent: any;

    function minterClient<T>(client: T, method: string, response: unknown): Lazy<T> {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (client as any).service = {
            [method]: (args: unknown) => {
                minterCalls.push(args);
                return Promise.resolve(response);
            },
        };
        return new Lazy(() => client);
    }

    beforeEach(() => {
        pinChecks = [];
        pinCheckResponse = { kind: "success" };
        approvals = [];
        approvalResponse = "success";
        minterCalls = [];
        const httpAgent = HttpAgent.createSync({ host: "http://localhost" });
        agent = Object.create(OpenChatAgent.prototype);
        agent.identity = { getPrincipal: () => ME };
        agent._registryValue = {
            tokenDetails: [
                { ledger: LEDGER_CANISTER_CKBTC, transferFee: FEE },
                { ledger: LEDGER_CANISTER_CKSOL, transferFee: CKSOL_FEE },
                { ledger: USDC_LEDGER, transferFee: USDC_FEE },
            ],
        };
        agent._ledgerClient = {
            approveSpending: (...args: unknown[]) => {
                approvals.push(args);
                return Promise.resolve(approvalResponse);
            },
        };
        agent._userClient = {
            userId: MULTI_USER_CANISTER_USER,
            checkPinNumber: (pin: string) => {
                pinChecks.push(pin);
                return Promise.resolve(pinCheckResponse);
            },
        };
        agent._ckbtcWithdrawalMinterClient = minterClient(
            new CkbtcMinterClient(new AnonymousIdentity(), httpAgent, true),
            "retrieve_btc_with_approval",
            { Ok: { block_index: 1n } },
        );
        agent._cksolMinterClient = minterClient(
            new CksolMinterClient(new AnonymousIdentity(), httpAgent),
            "withdraw_sol",
            { Ok: { block_index: 1n } },
        );
        agent._oneSecMinterClient = minterClient(
            new OneSecMinterClient(new AnonymousIdentity(), httpAgent, ONE_SEC_MINTER.toText()),
            "transfer_icp_to_evm",
            { Accepted: { id: 1n } },
        );
    });

    const withdrawBtc = () => agent.withdrawBtc("bc1qaddress", 60_000n, PIN);
    const withdrawSol = () => agent.withdrawSol("solanaaddress", 20_000_000n, PIN);
    const withdrawUsdc = (symbol = "USDC") =>
        agent.withdrawViaOneSec(USDC_LEDGER, symbol, "Base", "0xabc", 5_000_000n, PIN);

    test("BTC is withdrawn by approving the ckBTC minter to burn the amount, once the PIN is checked", async () => {
        expect(await withdrawBtc()).toEqual({ kind: "success" });
        expect(pinChecks).toEqual([PIN]);
        expect(approvals).toEqual([
            [LEDGER_CANISTER_CKBTC, { owner: CKBTC_MINTER }, 60_000n, FEE, APPROVAL_VALIDITY_MS],
        ]);
        expect(minterCalls).toEqual([
            { address: "bc1qaddress", amount: 60_000n, from_subaccount: [] },
        ]);
    });

    test("SOL is withdrawn by approving the ckSOL minter to burn the amount, once the PIN is checked", async () => {
        expect(await withdrawSol()).toEqual({ kind: "success" });
        expect(pinChecks).toEqual([PIN]);
        expect(approvals).toEqual([
            [
                LEDGER_CANISTER_CKSOL,
                { owner: CKSOL_MINTER },
                20_000_000n,
                CKSOL_FEE,
                APPROVAL_VALIDITY_MS,
            ],
        ]);
        expect(minterCalls).toEqual([
            { address: "solanaaddress", amount: 20_000_000n, from_subaccount: [] },
        ]);
    });

    test("USDC is withdrawn by approving OneSec to take the amount from the wallet, once the PIN is checked", async () => {
        expect(await withdrawUsdc()).toEqual({ kind: "success" });
        expect(pinChecks).toEqual([PIN]);
        expect(approvals).toEqual([
            [USDC_LEDGER, { owner: ONE_SEC_MINTER }, 5_000_000n, USDC_FEE, APPROVAL_VALIDITY_MS],
        ]);
        expect(minterCalls).toEqual([
            {
                token: { USDC: null },
                evm_chain: { Base: null },
                evm_account: { address: "0xabc" },
                icp_account: { ICRC: { owner: ME, subaccount: [] } },
                icp_amount: 5_000_000n,
                evm_amount: [],
            },
        ]);
    });

    test.each([
        ["BTC", withdrawBtc],
        ["SOL", withdrawSol],
        ["USDC", () => withdrawUsdc()],
    ])("%s isn't withdrawn with the wrong PIN", async (_, withdraw) => {
        pinCheckResponse = PIN_INCORRECT;

        expect(await withdraw()).toEqual({ ...PIN_INCORRECT, notApproved: true });
        expect(approvals).toEqual([]);
        expect(minterCalls).toEqual([]);
    });

    test.each([
        ["BTC", withdrawBtc],
        ["SOL", withdrawSol],
        ["USDC", () => withdrawUsdc()],
    ])("%s isn't withdrawn if the wallet can't cover it", async (_, withdraw) => {
        approvalResponse = "insufficient_funds";

        expect(await withdraw()).toEqual({
            kind: "error",
            code: ErrorCode.InsufficientFunds,
            message: undefined,
            notApproved: true,
        });
        expect(minterCalls).toEqual([]);
    });

    test("a token OneSec isn't used for is refused before anything is approved", async () => {
        expect(await withdrawUsdc("ICP")).toEqual({
            kind: "error",
            code: ErrorCode.CurrencyNotSupported,
            message: undefined,
        });
        expect(pinChecks).toEqual([]);
        expect(approvals).toEqual([]);
        expect(minterCalls).toEqual([]);
    });
});

// A user migrated to a MultiUser canister may have left funds in the wallet of their previous
// canister, which only the LocalUserIndex controlling that canister can move to their wallet
describe("OpenChatAgent moving funds from the user's previous wallets", () => {
    const canisterId = (n: number) =>
        Principal.fromUint8Array(new Uint8Array([0, 0, 0, 0, 0, 0, 0x10, n, 1, 1])).toText();
    const PREVIOUS = canisterId(1);
    const OTHER_PREVIOUS = canisterId(2);
    const LOCAL_USER_INDEX = canisterId(3);
    const OTHER_LOCAL_USER_INDEX = canisterId(4);
    const DEAD_LEDGER = canisterId(5);
    const CANISTER_NOT_FOUND = {
        kind: "error",
        code: ErrorCode.CanisterNotFound,
        message: undefined,
    };

    let balances: Map<string, bigint>;
    let balanceOwners: Set<string>;
    let controllers: Map<string, string[] | Error>;
    let controllerLookups: string[];
    let moves: [string, string, string[]][];
    let moveResponse: (localUserIndex: string, ledgers: string[]) => unknown;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let agent: any;

    beforeEach(() => {
        balances = new Map();
        balanceOwners = new Set();
        controllers = new Map([
            [PREVIOUS, [OTHER_LOCAL_USER_INDEX, LOCAL_USER_INDEX]],
            [OTHER_PREVIOUS, [LOCAL_USER_INDEX]],
        ]);
        controllerLookups = [];
        moves = [];
        moveResponse = (localUserIndex, ledgers) =>
            localUserIndex === LOCAL_USER_INDEX
                ? { kind: "success", outcomes: ledgers.map((ledger) => moved(ledger)) }
                : CANISTER_NOT_FOUND;

        agent = Object.create(OpenChatAgent.prototype);
        agent.identity = { getPrincipal: () => ME };
        agent._userClient = { userId: MULTI_USER_CANISTER_USER };
        agent._registryValue = {
            tokenDetails: [
                { ledger: ICP_LEDGER, transferFee: FEE },
                { ledger: LEDGER_CANISTER_CHAT, transferFee: CHAT_FEE },
                { ledger: DEAD_LEDGER, transferFee: FEE },
            ],
        };
        agent._ledgerClient = {
            accountBalance: (ledger: string, account: { owner: Principal }) => {
                const owner = account.owner.toText();
                balanceOwners.add(owner);
                return ledger === DEAD_LEDGER
                    ? Promise.reject(new Error("The ledger has no wasm module"))
                    : Promise.resolve(balances.get(`${owner}:${ledger}`) ?? 0n);
            },
        };
        agent.canisterControllers = (canisterId: string) => {
            controllerLookups.push(canisterId);
            const result = controllers.get(canisterId) ?? [];
            return result instanceof Error ? Promise.reject(result) : Promise.resolve(result);
        };
        agent._localUserIndexClient = {
            moveFundsFromOldCanister: async (
                localUserIndex: string,
                oldUserId: string,
                ledgers: string[],
            ) => {
                moves.push([localUserIndex, oldUserId, ledgers]);
                return moveResponse(localUserIndex, ledgers);
            },
        };
    });

    function moved(ledger: string) {
        return { ledger, result: { kind: "moved", amount: 100n, fee: FEE, blockIndex: 1n } };
    }

    function funds(previousUserId: string, ledgers: string[]) {
        return ledgers.map((ledger) => ({ previousUserId, ledger, balance: 1_000_000n }));
    }

    // The LocalUserIndex only moves an amount which exceeds the fee, so a balance must exceed twice
    // the fee
    test("finds the balances above twice the fee on each token in the wallets of previous canisters", async () => {
        balances.set(`${PREVIOUS}:${ICP_LEDGER}`, 2n * FEE + 1n);
        balances.set(`${PREVIOUS}:${LEDGER_CANISTER_CHAT}`, 2n * CHAT_FEE);
        balances.set(`${OTHER_PREVIOUS}:${LEDGER_CANISTER_CHAT}`, 5_000n);

        // A previous id in a MultiUser canister had no wallet of its own, and the dead ledger's
        // balances can't be read
        const found = await agent.fundsInPreviousWallets([
            PREVIOUS,
            OTHER_MULTI_USER_CANISTER_USER,
            OTHER_PREVIOUS,
        ]);

        expect(found).toEqual([
            { previousUserId: PREVIOUS, ledger: ICP_LEDGER, balance: 2n * FEE + 1n },
            { previousUserId: OTHER_PREVIOUS, ledger: LEDGER_CANISTER_CHAT, balance: 5_000n },
        ]);
        expect(balanceOwners).toEqual(new Set([PREVIOUS, OTHER_PREVIOUS]));
    });

    // Rather than find nothing, which would look like a check which found the wallets empty
    test("rejects if the previous wallets can't be checked before the Registry has loaded", async () => {
        agent._registryValue = undefined;

        await expect(agent.fundsInPreviousWallets([PREVIOUS])).rejects.toThrow(
            "The Registry hasn't loaded",
        );
        expect(balanceOwners.size).toBe(0);
    });

    test("moves through the LocalUserIndex controlling each previous canister, one canister at a time", async () => {
        const events: string[] = [];
        moveResponse = async (localUserIndex, ledgers) => {
            events.push(`start ${ledgers.join(",")}`);
            await new Promise((resolve) => setTimeout(resolve, 0));
            events.push(`end ${ledgers.join(",")}`);
            return localUserIndex === LOCAL_USER_INDEX
                ? { kind: "success", outcomes: ledgers.map((ledger) => moved(ledger)) }
                : CANISTER_NOT_FOUND;
        };

        const outcomes = await agent.moveFundsFromPreviousWallets([
            ...funds(PREVIOUS, [ICP_LEDGER, LEDGER_CANISTER_CHAT]),
            ...funds(OTHER_PREVIOUS, [ICP_LEDGER]),
        ]);

        expect(moves).toEqual([
            [OTHER_LOCAL_USER_INDEX, PREVIOUS, [ICP_LEDGER, LEDGER_CANISTER_CHAT]],
            [LOCAL_USER_INDEX, PREVIOUS, [ICP_LEDGER, LEDGER_CANISTER_CHAT]],
            [LOCAL_USER_INDEX, OTHER_PREVIOUS, [ICP_LEDGER]],
        ]);
        expect(events.every((e, i) => e.startsWith(i % 2 === 0 ? "start" : "end"))).toBe(true);
        expect(outcomes).toEqual([
            { previousUserId: PREVIOUS, ...moved(ICP_LEDGER) },
            { previousUserId: PREVIOUS, ...moved(LEDGER_CANISTER_CHAT) },
            { previousUserId: OTHER_PREVIOUS, ...moved(ICP_LEDGER) },
        ]);
    });

    test("moves at most 20 ledgers a call, from the LocalUserIndex found for the first", async () => {
        const ledgers = Array.from({ length: 25 }, (_, i) => canisterId(100 + i));

        const outcomes = await agent.moveFundsFromPreviousWallets(funds(PREVIOUS, ledgers));

        expect(moves).toEqual([
            [OTHER_LOCAL_USER_INDEX, PREVIOUS, ledgers.slice(0, 20)],
            [LOCAL_USER_INDEX, PREVIOUS, ledgers.slice(0, 20)],
            [LOCAL_USER_INDEX, PREVIOUS, ledgers.slice(20)],
        ]);
        expect(controllerLookups).toEqual([PREVIOUS]);
        expect(outcomes.map((o: { ledger: string }) => o.ledger)).toEqual(ledgers);
    });

    test("each ledger in a call which fails fails with its error", async () => {
        const notAuthorized = {
            kind: "error",
            code: ErrorCode.InitiatorNotAuthorized,
            message: "Caller wasn't migrated from the old user id",
        };
        moveResponse = (localUserIndex) =>
            localUserIndex === LOCAL_USER_INDEX ? notAuthorized : CANISTER_NOT_FOUND;

        expect(await agent.moveFundsFromPreviousWallets(funds(PREVIOUS, [ICP_LEDGER]))).toEqual([
            {
                previousUserId: PREVIOUS,
                ledger: ICP_LEDGER,
                result: { kind: "failed", error: notAuthorized },
            },
        ]);
        expect(moves).toHaveLength(2);
    });

    // As it is while the LocalUserIndex refunds its cycles, which it does after each batch
    test("a move turned away while the canister is busy is retried, up to 3 times", async () => {
        const inProgress = {
            kind: "error",
            code: ErrorCode.AlreadyInProgress,
            message: "Old canister's cycles being refunded",
        };
        let busyFor = 0;
        moveResponse = (localUserIndex, ledgers) => {
            if (localUserIndex !== LOCAL_USER_INDEX) return CANISTER_NOT_FOUND;
            if (busyFor-- > 0) return inProgress;
            return { kind: "success", outcomes: ledgers.map((ledger) => moved(ledger)) };
        };
        const move = async () => {
            moves = [];
            const outcomes = agent.moveFundsFromPreviousWallets(
                funds(OTHER_PREVIOUS, [ICP_LEDGER]),
            );
            await vi.runAllTimersAsync();
            return outcomes;
        };

        vi.useFakeTimers();
        try {
            busyFor = 3;
            expect(await move()).toEqual([
                { previousUserId: OTHER_PREVIOUS, ...moved(ICP_LEDGER) },
            ]);
            expect(moves).toHaveLength(4);

            busyFor = 4;
            expect(await move()).toEqual([
                {
                    previousUserId: OTHER_PREVIOUS,
                    ledger: ICP_LEDGER,
                    result: { kind: "failed", error: inProgress },
                },
            ]);
            expect(moves).toHaveLength(4);
        } finally {
            vi.useRealTimers();
        }
    });

    test("each ledger fails if no LocalUserIndex controls the previous canister", async () => {
        controllers.set(PREVIOUS, [OTHER_LOCAL_USER_INDEX]);

        expect(await agent.moveFundsFromPreviousWallets(funds(PREVIOUS, [ICP_LEDGER]))).toEqual([
            {
                previousUserId: PREVIOUS,
                ledger: ICP_LEDGER,
                result: { kind: "failed", error: CANISTER_NOT_FOUND },
            },
        ]);
    });

    test("a controller which rejects the call is passed over", async () => {
        moveResponse = (localUserIndex, ledgers) => {
            if (localUserIndex !== LOCAL_USER_INDEX) {
                throw new Error("Canister has no update method 'move_funds_from_old_canister'");
            }
            return { kind: "success", outcomes: ledgers.map((ledger) => moved(ledger)) };
        };

        expect(await agent.moveFundsFromPreviousWallets(funds(PREVIOUS, [ICP_LEDGER]))).toEqual([
            { previousUserId: PREVIOUS, ...moved(ICP_LEDGER) },
        ]);
        expect(moves.map(([localUserIndex]) => localUserIndex)).toEqual([
            OTHER_LOCAL_USER_INDEX,
            LOCAL_USER_INDEX,
        ]);
    });

    // `CanisterStatus` gives null, rather than throwing, for controllers it couldn't read
    test("each ledger fails if the previous canister's controllers can't be read", async () => {
        delete agent.canisterControllers;
        const fetchRootKey = vi.fn(() => {
            agent._agent.rootKey = new Uint8Array();
            return Promise.resolve(agent._agent.rootKey);
        });
        agent._agent = {
            rootKey: null,
            fetchRootKey,
            readState: () => Promise.reject(new Error("Failed to fetch")),
        };

        expect(await agent.moveFundsFromPreviousWallets(funds(PREVIOUS, [ICP_LEDGER]))).toEqual([
            {
                previousUserId: PREVIOUS,
                ledger: ICP_LEDGER,
                result: {
                    kind: "failed",
                    error: {
                        kind: "error",
                        code: ErrorCode.Unknown,
                        message: `Error: Unable to read the controllers of ${PREVIOUS}`,
                    },
                },
            },
        ]);
        expect(fetchRootKey).toHaveBeenCalledOnce();
        expect(moves).toEqual([]);
    });

    test("one previous canister failing doesn't stop the others being moved from", async () => {
        controllers.set(PREVIOUS, new Error("read_state failed"));

        const outcomes = await agent.moveFundsFromPreviousWallets([
            ...funds(PREVIOUS, [ICP_LEDGER]),
            ...funds(OTHER_PREVIOUS, [ICP_LEDGER]),
        ]);

        expect(outcomes).toEqual([
            {
                previousUserId: PREVIOUS,
                ledger: ICP_LEDGER,
                result: {
                    kind: "failed",
                    error: {
                        kind: "error",
                        code: ErrorCode.Unknown,
                        message: "Error: read_state failed",
                    },
                },
            },
            { previousUserId: OTHER_PREVIOUS, ...moved(ICP_LEDGER) },
        ]);
        expect(moves).toEqual([[LOCAL_USER_INDEX, OTHER_PREVIOUS, [ICP_LEDGER]]]);
    });
});

// The ids the user had before being migrated to a MultiUser canister, whose wallets are in their
// history (see "OpenChatAgent listing the transactions of each of the user's wallets")
describe("OpenChatAgent taking the user's previous ids from the current user", () => {
    const PREVIOUS = OLD_USER_ID;
    const CURRENT = MULTI_USER_CANISTER_USER;

    // Runs `getCurrentUser` with the given results, the last being the live one, returning the
    // mapping after each
    async function mappingsAfter(results: { userId: string; previousUserIds?: string[] }[]) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const user = Object.create(OpenChatAgent.prototype) as any;
        user._ownLatestUserIds = new Map();
        user._userIndexClient = {
            getCurrentUser: () =>
                new Stream((resolve) =>
                    queueMicrotask(() =>
                        results.forEach((r, i) =>
                            resolve({ kind: "created_user", ...r }, i === results.length - 1),
                        ),
                    ),
                ),
        };
        const seen: Map<string, string>[] = [];
        await new Promise<void>((done) =>
            user.getCurrentUser().subscribe({
                onResult: (_: unknown, final: boolean) => {
                    seen.push(new Map(user._ownLatestUserIds));
                    if (final) done();
                },
            }),
        );
        return { user, seen };
    }

    test("the previous ids are taken from each current user result, the cached one then the live one", async () => {
        // A user cached before their previous ids were, then the live one
        const { seen } = await mappingsAfter([
            { userId: CURRENT },
            { userId: CURRENT, previousUserIds: [PREVIOUS] },
        ]);

        expect(seen).toEqual([new Map(), new Map([[PREVIOUS, CURRENT]])]);
    });

    test("a new account on the same principal as a deleted one doesn't take on its earlier ids", async () => {
        const { seen } = await mappingsAfter([
            { userId: THEM, previousUserIds: [PREVIOUS] },
            { userId: CURRENT },
        ]);

        expect(seen).toEqual([new Map([[PREVIOUS, THEM]]), new Map()]);
    });
});

// Approvals the website asks for directly, for a group or community to pull an access gate's
// payment when the user joins, and for the ProposalsBot, Registry or UserIndex to pull what a
// proposal costs
describe("OpenChatAgent approving a spender", () => {
    const PROPOSALS_BOT = "rno2w-sqaaa-aaaaa-aaacq-cai";
    const FIVE_MINUTES = 5n * 60n * 1000n;
    // What the website approves for a gate of 1,000: the gate's amount less the approval's fee, so
    // that the user pays exactly the gate's amount. The group pulls it less another fee, plus the
    // fee for pulling it.
    const GATE_APPROVAL = 1_000n - FEE;

    let approvals: unknown[][];
    let pinChecks: [string, number][];
    let pinCheckResponse: "success" | "incorrect";
    let submitted: unknown[][];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let agent: any;

    function setup(userId: string) {
        agent = Object.create(OpenChatAgent.prototype);
        agent.identity = { getPrincipal: () => ME };
        agent._registryValue = { tokenDetails: [{ ledger: ICP_LEDGER, transferFee: FEE }] };
        agent._agent = { syncTime: () => Promise.resolve(), getTimeDiffMsecs: () => 0 };
        agent._ledgerClient = {
            approveSpending: (...args: unknown[]) => {
                approvals.push(args);
                return Promise.resolve("success");
            },
        };
        agent._userClient = {
            userId,
            checkPinNumber: (pin: string) => {
                pinChecks.push([pin, approvals.length]);
                return Promise.resolve(
                    pinCheckResponse === "success" ? { kind: "success" } : PIN_INCORRECT,
                );
            },
        };
        agent._proposalsBotClient = {
            get: () => ({
                submitProposal: (...args: unknown[]) => {
                    submitted.push(args);
                    return Promise.resolve({ kind: "success" });
                },
            }),
        };
    }

    // A group or community pulls a gate's payment as the member's spender account, while the
    // ProposalsBot pulls a proposal's fee as its own default account
    const memberSpender = (canisterId: string) => ({
        owner: Principal.fromText(canisterId),
        subaccount: spenderSubaccount(ME),
    });
    const proposalsBotSpender = { owner: Principal.fromText(PROPOSALS_BOT) };

    const approveGatePayment = (canisterId: string = GROUP.groupId) =>
        agent.approveAccessGatePayment(canisterId, ICP_LEDGER, GATE_APPROVAL, FIVE_MINUTES, "1234");

    const approveProposalFee = () =>
        agent.approveTransfer(PROPOSALS_BOT, ICP_LEDGER, 100n, FIVE_MINUTES, "1234");

    const submitProposal = (userId: string) =>
        agent.submitProposal(
            userId,
            "rrkah-fqaaa-aaaaa-aaaaq-cai",
            { title: "title", url: undefined, summary: "summary", action: { kind: "motion" } },
            ICP_LEDGER,
            "ICP",
            1_000n,
            FEE,
        );

    beforeEach(() => {
        approvals = [];
        pinChecks = [];
        pinCheckResponse = "success";
        submitted = [];
    });

    describe("by a user", () => {
        beforeEach(() => setup(MULTI_USER_CANISTER_USER));

        test.each([
            ["group", GROUP.groupId],
            ["community", CHANNEL.communityId],
        ])(
            "a %s is approved on the ledger to pull a gate's payment from their wallet as their member spender, for as long as asked",
            async (_, canisterId) => {
                expect(await approveGatePayment(canisterId)).toEqual({ kind: "success" });

                // The wallet pays the approval's fee on top
                expect(approvals).toEqual([
                    [
                        ICP_LEDGER,
                        memberSpender(canisterId),
                        GATE_APPROVAL,
                        FEE,
                        Number(FIVE_MINUTES),
                    ],
                ]);
            },
        );

        test("the ProposalsBot is approved on the ledger to pull a proposal's fee as its own account", async () => {
            expect(await approveProposalFee()).toEqual({ kind: "success" });

            expect(approvals).toEqual([
                [ICP_LEDGER, proposalsBotSpender, 100n, FEE, Number(FIVE_MINUTES)],
            ]);
        });

        test.each([
            ["a gate's payment", approveGatePayment],
            ["a proposal's fee", approveProposalFee],
        ])("%s has its PIN checked by their canister first", async (_, approve) => {
            await approve();

            expect(pinChecks).toEqual([["1234", 0]]);
            expect(approvals.length).toEqual(1);
        });

        test("a gate's payment isn't approved with the wrong PIN", async () => {
            pinCheckResponse = "incorrect";

            expect(await approveGatePayment()).toEqual({ ...PIN_INCORRECT, notApproved: true });
            expect(approvals).toEqual([]);
        });

        test("with no expiry, the approval lasts only as long as a payment pulled at once needs", async () => {
            await agent.approveTransfer(PROPOSALS_BOT, ICP_LEDGER, 100n, undefined, undefined);

            expect(approvals).toEqual([
                [ICP_LEDGER, proposalsBotSpender, 100n, FEE, APPROVAL_VALIDITY_MS],
            ]);
        });

        test("nothing is approved while the ledger's fee isn't known", async () => {
            agent._registryValue = undefined;

            expect(await approveGatePayment()).toEqual({
                kind: "error",
                code: ErrorCode.ApprovalFailed,
                message: undefined,
                notApproved: true,
            });
            expect(approvals).toEqual([]);
        });

        test("a proposal's fee is pulled from their wallet", async () => {
            await submitProposal(MULTI_USER_CANISTER_USER);

            expect(submitted.length).toEqual(1);
            expect(submitted[0][0]).toEqual(ME.toText());
        });
    });
});

// A user migrated to a MultiUser canister held their funds in their User canister's account until
// then, and in their principal's account since, so their history is that of both
describe("OpenChatAgent listing the transactions of each of the user's wallets", () => {
    const PREVIOUS = OLD_USER_ID;
    const CURRENT = MULTI_USER_CANISTER_USER;
    const LEDGER_INDEX = "qhbym-qaaaa-aaaaa-aaafq-cai";

    // The wallets fetched, by their owner, and the user each was named as being
    let fetched: { owner: string; userId: string }[];

    // An agent whose session is under `sessionUserId`, with the user's earlier ids mapped as given,
    // and whose ledger index holds `history`, by wallet owner, of transaction ids
    function setup(
        sessionUserId: string,
        ownLatestUserIds: [string, string][],
        history: Record<string, bigint[]> = {},
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ): any {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const agent = Object.create(OpenChatAgent.prototype) as any;
        agent.identity = { getPrincipal: () => ME };
        agent._userClient = { userId: sessionUserId };
        agent._ownLatestUserIds = new Map(ownLatestUserIds);
        agent._ledgerIndexClient = {
            getAccountTransactions: (
                _ledgerIndex: string,
                account: { owner: Principal },
                wallets: { userId: string },
            ) => {
                const owner = account.owner.toText();
                fetched.push({ owner, userId: wallets.userId });
                const ids = history[owner] ?? [];
                return Promise.resolve({
                    kind: "success",
                    transactions: ids.map((id) => ({ id, kind: "mint", timestamp: new Date(0) })),
                    oldestTransactionId: ids.length > 0 ? ids[ids.length - 1] : undefined,
                });
            },
        };
        fetched = [];
        return agent;
    }

    test("a migrated user's history is that of their principal's wallet and their User canister's", async () => {
        const agent = setup(CURRENT, [[PREVIOUS, CURRENT]], {
            [ME.toText()]: [9n, 4n],
            [PREVIOUS]: [7n, 4n, 2n],
        });

        const result = await agent.getAccountTransactions(LEDGER_INDEX, CURRENT);

        expect(fetched).toEqual([
            { owner: ME.toText(), userId: CURRENT },
            { owner: PREVIOUS, userId: CURRENT },
        ]);
        expect(result.transactions.map((t: { id: bigint }) => t.id)).toEqual([9n, 7n, 4n, 2n]);
        expect(result.oldestTransactionId).toBe(2n);
    });

    test("an earlier id in a MultiUser canister shares the principal's wallet, fetched once", async () => {
        const agent = setup(CURRENT, [[OTHER_MULTI_USER_CANISTER_USER, CURRENT]]);

        await agent.getAccountTransactions(LEDGER_INDEX, CURRENT);

        expect(fetched).toEqual([{ owner: ME.toText(), userId: CURRENT }]);
    });

    test("a session under an id other than the user's latest adds no wallets", async () => {
        // eg. that of a deleted account, until the session restarts under the new one on the same
        // principal
        const agent = setup(THEM, [[PREVIOUS, CURRENT]]);

        await agent.getAccountTransactions(LEDGER_INDEX, THEM);

        expect(fetched).toEqual([{ owner: THEM, userId: THEM }]);
    });
});

// The user swaps straight from their wallet, which their canister only records as the swap starts
// and ends
describe("OpenChatAgent swapping tokens", () => {
    const POOL = "ne2vj-6yaaa-aaaag-qb3ia-cai";
    const TACO_EXCHANGE = "qioex-5iaaa-aaaan-q52ba-cai";
    const ICP_DETAILS = {
        ledger: ICP_LEDGER,
        symbol: "ICP",
        decimals: 8,
        transferFee: FEE,
    } as CryptocurrencyDetails;
    const CHAT_DETAILS = {
        ledger: LEDGER_CANISTER_CHAT,
        symbol: "CHAT",
        decimals: 8,
        transferFee: CHAT_FEE,
    } as CryptocurrencyDetails;

    let calls: unknown[][];
    let approveResponse: "success" | "insufficient_funds" | "failure";
    let swapResult: () => Promise<DexSwapResult>;
    let unusedBalances:
        | { ledger: string; balance: bigint }[]
        | (() => { ledger: string; balance: bigint }[]);
    let withdrawSucceeds: boolean;
    let unfinishedSwaps: RecordedTokenSwap[];
    let recordedSwaps: RecordedTokenSwap[];
    // When each pool was last found holding nothing worth withdrawing, keyed by its canister id
    let poolChecks: Map<string, number>;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let agent: any;

    function setup(userId: string) {
        const called =
            (name: string, response: unknown = { kind: "success" }) =>
            (...args: unknown[]) => {
                calls.push([name, ...args]);
                return Promise.resolve(response);
            };
        agent = Object.create(OpenChatAgent.prototype);
        agent.identity = { getPrincipal: () => ME };
        agent._registryValue = {
            tokenDetails: [
                { ledger: ICP_LEDGER, transferFee: FEE },
                { ledger: LEDGER_CANISTER_CHAT, transferFee: CHAT_FEE },
            ],
            swapProviders: ["icpswap", "taco"],
        };
        agent._dexesAgent = {
            get: () => ({
                getSwapPools: () =>
                    Promise.resolve([
                        {
                            dex: "icpswap",
                            canisterId: POOL,
                            token0: ICP_LEDGER,
                            token1: LEDGER_CANISTER_CHAT,
                        },
                        {
                            dex: "taco",
                            canisterId: TACO_EXCHANGE,
                            token0: LEDGER_CANISTER_CHAT,
                            token1: ICP_LEDGER,
                        },
                    ]),
            }),
        };
        agent._ledgerClient = {
            approveSpending: (...args: unknown[]) => {
                calls.push(["approve", ...args]);
                return Promise.resolve(approveResponse);
            },
        };
        agent._userClient = {
            userId,
            markTokenSwapStarted: called("started"),
            markTokenSwapCompleted: called("completed"),
            unfinishedTokenSwaps: () => Promise.resolve(unfinishedSwaps),
            tokenSwaps: (start: number, maxResults: number) => {
                calls.push(["tokenSwaps", start, maxResults]);
                return Promise.resolve({
                    total: recordedSwaps.length,
                    swaps: recordedSwaps.slice(start, start + maxResults),
                });
            },
        };
        agent._swapPoolChecks = {
            lastChecked: (principal: string) =>
                Promise.resolve(principal === ME.toText() ? new Map(poolChecks) : new Map()),
            recordChecked: (principal: string, canisterId: string, checkedAt: number) => {
                expect(principal).toBe(ME.toText());
                poolChecks.set(canisterId, checkedAt);
                return Promise.resolve();
            },
        };
        agent.icpSwapPoolClient = (canisterId: string, token0: string, token1: string) => ({
            canisterId,
            swapFromWallet: (...args: unknown[]) => {
                calls.push(["swap", canisterId, ...args]);
                return swapResult();
            },
            unusedBalances: (principal: Principal) => {
                calls.push(["unusedBalances", canisterId, token0, token1, principal]);
                return Promise.resolve(
                    typeof unusedBalances === "function" ? unusedBalances() : unusedBalances,
                );
            },
            withdraw: (...args: unknown[]) => {
                calls.push(["withdraw", canisterId, ...args]);
                return Promise.resolve(withdrawSucceeds);
            },
        });
        agent.tacoPoolClient = () => ({
            swapFromWallet: (...args: unknown[]) => {
                calls.push(["tacoSwap", ...args]);
                return swapResult();
            },
        });
    }

    beforeEach(() => {
        calls = [];
        approveResponse = "success";
        swapResult = () => Promise.resolve({ kind: "success", amountOut: 400n });
        unusedBalances = [];
        withdrawSucceeds = true;
        unfinishedSwaps = [];
        recordedSwaps = [];
        poolChecks = new Map();
        setup(MULTI_USER_CANISTER_USER);
    });

    // Swaps, giving how the swap ended along with the steps it reported along the way
    const swapWith = (amountIn: bigint, pin?: string, dex = "icpswap") =>
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        new Promise<{ response: any; steps: string[] }>((resolve, reject) => {
            const steps: string[] = [];
            agent.swapTokens(123n, ICP_DETAILS, CHAT_DETAILS, amountIn, 500n, dex, pin).subscribe({
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                onResult: (value: any, final: boolean) => {
                    if (final) {
                        resolve({ response: value, steps });
                    } else {
                        steps.push(value.step);
                        withdrawStep = value.step === "withdraw" ? value : withdrawStep;
                    }
                },
                onError: reject,
            });
        });
    const swap = (pin?: string) => swapWith(1_000n, pin);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let withdrawStep: any;

    const exchangeArgs = { dex: "icpswap", swapCanisterId: POOL, zeroForOne: true };

    test("records the swap, approves the pool, swaps, then records how it ended", async () => {
        const { response, steps } = await swap("1234");

        expect(response).toEqual({ kind: "success", amountOut: 400n });
        expect(steps).toEqual(["approve", "swap", "withdraw"]);
        expect(withdrawStep).toEqual({ kind: "swap_step", step: "withdraw", amountOut: 400n });
        // The PIN is checked as the swap is recorded, so not again for the approval. The
        // approval's fee and the pool's pull are taken out of the amount swapped, so the swap
        // takes 1_000 from the wallet in all. Once swapped, the pool is checked for having paid
        // out the output.
        expect(calls).toEqual([
            ["started", 123n, ICP_DETAILS, CHAT_DETAILS, 1_000n, 500n, exchangeArgs, "1234"],
            [
                "approve",
                ICP_LEDGER,
                { owner: Principal.fromText(POOL) },
                990n,
                FEE,
                APPROVAL_VALIDITY_MS,
            ],
            ["swap", POOL, ICP_LEDGER, LEDGER_CANISTER_CHAT, 980n, 500n, FEE, CHAT_FEE],
            ["completed", 123n, { kind: "swapped", amountOut: 400n }],
            ["unusedBalances", POOL, ICP_LEDGER, LEDGER_CANISTER_CHAT, ME],
        ]);
    });

    test("a swap the user's canister won't record, eg. for the wrong PIN, goes no further", async () => {
        agent._userClient.markTokenSwapStarted = (...args: unknown[]) => {
            calls.push(["started", ...args]);
            return Promise.resolve(PIN_INCORRECT);
        };

        expect(await swap("4321")).toEqual({ response: PIN_INCORRECT, steps: [] });
        expect(calls.map((c) => c[0])).toEqual(["started"]);
    });

    test("a swap the DEX refuses as the rate has moved is recorded as failed", async () => {
        const error =
            '{"InternalError":"Slippage check failed: minimum amount requirement not met"}';
        swapResult = () => Promise.resolve({ kind: "error", error, rateChanged: true });

        const { response } = await swap();
        expect(response).toEqual({ kind: "error", code: ErrorCode.SwapFailed, message: error });
        expect(calls.at(-1)).toEqual(["completed", 123n, { kind: "failed", reason: error }]);
    });

    test("a swap the DEX refuses for any other reason is recorded as failed", async () => {
        const error = '{"InternalError":"Wrong fee cache (expected: 20, received: 10)"}';
        swapResult = () => Promise.resolve({ kind: "error", error, rateChanged: false });

        expect((await swap()).response).toEqual({ kind: "internal_error", error });
        expect(calls.at(-1)).toEqual(["completed", 123n, { kind: "failed", reason: error }]);
    });

    test("recording how a swap ended is retried", async () => {
        let attempts = 0;
        agent._userClient.markTokenSwapCompleted = (...args: unknown[]) => {
            calls.push(["completed", ...args]);
            return ++attempts < 3
                ? Promise.reject(new Error("offline"))
                : Promise.resolve({ kind: "success" });
        };

        expect((await swap()).response).toEqual({ kind: "success", amountOut: 400n });
        expect(calls.filter((c) => c[0] === "completed")).toHaveLength(3);
    });

    test("a swap whose outcome is unknown is left unfinished", async () => {
        swapResult = () => Promise.reject(new Error("timed out"));

        const { response, steps } = await swap();
        expect(response.kind).toBe("error");
        expect(response.code).toBe(ErrorCode.Unknown);
        expect(steps).toEqual(["approve", "swap"]);
        expect(calls.map((c) => c[0])).toEqual(["started", "approve", "swap"]);
    });

    test("a swap whose pool can't be approved is recorded as failed", async () => {
        approveResponse = "insufficient_funds";

        const { response, steps } = await swap();
        expect(response.code).toBe(ErrorCode.InsufficientFunds);
        expect(steps).toEqual(["approve"]);
        expect(calls.map((c) => c[0])).toEqual(["started", "approve", "completed"]);
        expect(calls.at(-1)?.[2]).toMatchObject({ kind: "failed" });
    });

    test("too little to cover the fees is refused before anything is recorded", async () => {
        const { response } = await swapWith(3n * FEE);

        expect(response.code).toBe(ErrorCode.InsufficientFunds);
        expect(calls).toEqual([]);
    });

    test("waits for the pool to pay out the output, without withdrawing it", async () => {
        let checks = 0;
        unusedBalances = () =>
            ++checks === 1 ? [{ ledger: LEDGER_CANISTER_CHAT, balance: 5_000n }] : [];

        vi.useFakeTimers();
        try {
            const swapped = swap();
            await vi.runAllTimersAsync();
            const { response, steps } = await swapped;

            expect(response).toEqual({ kind: "success", amountOut: 400n });
            expect(steps).toEqual(["approve", "swap", "withdraw"]);
            expect(calls.filter((c) => c[0] === "unusedBalances")).toHaveLength(2);
            expect(calls.some((c) => c[0] === "withdraw")).toBe(false);
        } finally {
            vi.useRealTimers();
        }
    });

    // As ICPSwap did with a user's 15.77 ICP on 2 Dec 2026
    test("withdraws the output if the pool hasn't paid it out in time", async () => {
        unusedBalances = [{ ledger: LEDGER_CANISTER_CHAT, balance: 5_000n }];

        vi.useFakeTimers();
        try {
            const swapped = swap();
            await vi.runAllTimersAsync();
            const { response } = await swapped;

            expect(response).toEqual({ kind: "success", amountOut: 400n });
            // Checked 10 times while waiting, then once more as it is withdrawn
            expect(calls.filter((c) => c[0] === "unusedBalances")).toHaveLength(11);
            expect(calls.at(-1)).toEqual([
                "withdraw",
                POOL,
                LEDGER_CANISTER_CHAT,
                5_000n,
                CHAT_FEE,
            ]);
        } finally {
            vi.useRealTimers();
        }
    });

    test("a swap is still reported as done if its output can't be withdrawn", async () => {
        unusedBalances = [{ ledger: LEDGER_CANISTER_CHAT, balance: 5_000n }];
        withdrawSucceeds = false;

        vi.useFakeTimers();
        try {
            const swapped = swap();
            await vi.runAllTimersAsync();

            expect((await swapped).response).toEqual({ kind: "success", amountOut: 400n });
        } finally {
            vi.useRealTimers();
        }
    });

    test("a pool whose balances can't be read is left to pay out", async () => {
        agent.icpSwapPoolClient = () => ({
            canisterId: POOL,
            swapFromWallet: () => swapResult(),
            unusedBalances: () => {
                calls.push(["unusedBalances"]);
                return Promise.reject(new Error("unavailable"));
            },
        });

        expect((await swap()).response).toEqual({ kind: "success", amountOut: 400n });
        expect(calls.filter((c) => c[0] === "unusedBalances")).toHaveLength(1);
    });

    // A DEX which may have gone ahead with a swap it reports as failed, as TACO may with one whose
    // output fell short of the minimum, reports it as unconfirmed
    test("a swap the DEX can't confirm is recorded as failed, telling the user to check", async () => {
        const error = 'SlippageExceeded: {"expected":"500","got":"450"}';
        swapResult = () => Promise.resolve({ kind: "unconfirmed", error });

        const { response } = await swap();
        expect(response).toEqual({ kind: "error", code: ErrorCode.Unknown, message: error });
        expect(calls.at(-1)).toEqual(["completed", 123n, { kind: "failed", reason: error }]);
    });

    test("swaps via TACO, approving its exchange, which pays out the output itself", async () => {
        const { response, steps } = await swapWith(1_000n, "1234", "taco");

        expect(response).toEqual({ kind: "success", amountOut: 400n });
        expect(steps).toEqual(["approve", "swap", "withdraw"]);
        // TACO pulls 980 for the swap, out of which it takes its own fees, as quoted
        expect(calls).toEqual([
            [
                "started",
                123n,
                ICP_DETAILS,
                CHAT_DETAILS,
                1_000n,
                500n,
                {
                    dex: "taco",
                    swapCanisterId: TACO_EXCHANGE,
                    treasuryCanisterId: "qbnpl-laaaa-aaaan-q52aq-cai",
                },
                "1234",
            ],
            [
                "approve",
                ICP_LEDGER,
                { owner: Principal.fromText(TACO_EXCHANGE) },
                990n,
                FEE,
                APPROVAL_VALIDITY_MS,
            ],
            ["tacoSwap", ICP_LEDGER, LEDGER_CANISTER_CHAT, 980n, 500n],
            ["completed", 123n, { kind: "swapped", amountOut: 400n }],
        ]);
    });

    test("every DEX the Registry lists is offered", () => {
        expect(agent.swapProviders()).toEqual(["icpswap", "taco"]);
    });

    // Recovers swaps as on load, running down the wait before a balance a pool holds is withdrawn
    const recover = async () => {
        vi.useFakeTimers();
        try {
            const recovered = agent.recoverUnfinishedTokenSwaps();
            await vi.runAllTimersAsync();
            await recovered;
        } finally {
            vi.useRealTimers();
        }
    };

    describe("recovering unfinished swaps", () => {
        const unfinished = (swapId: bigint): RecordedTokenSwap => ({
            swapId,
            started: 0n,
            inputLedger: LEDGER_CANISTER_CHAT,
            outputLedger: ICP_LEDGER,
            exchangeArgs: { dex: "icpswap", swapCanisterId: POOL, zeroForOne: false },
            completed: false,
        });

        test("withdraws what the pool holds for the user, then marks the swap completed", async () => {
            unfinishedSwaps = [unfinished(1n)];
            unusedBalances = [
                { ledger: ICP_LEDGER, balance: 500n },
                { ledger: LEDGER_CANISTER_CHAT, balance: CHAT_FEE },
            ];

            await recover();

            // The pool's tokens are put back in its order, and a balance too small to cover the
            // fee is left where it is
            expect(calls).toEqual([
                ["unusedBalances", POOL, ICP_LEDGER, LEDGER_CANISTER_CHAT, ME],
                ["unusedBalances", POOL, ICP_LEDGER, LEDGER_CANISTER_CHAT, ME],
                ["withdraw", POOL, ICP_LEDGER, 500n, FEE],
                [
                    "completed",
                    1n,
                    {
                        kind: "failed",
                        reason: "Never marked as completed, so how it ended isn't known",
                    },
                ],
                ["tokenSwaps", 0, 1000],
            ]);
        });

        test("skips a zero balance, even of a token it doesn't know the fee of", async () => {
            unfinishedSwaps = [unfinished(1n)];
            unusedBalances = [{ ledger: THEM, balance: 0n }];

            await recover();

            expect(calls.map((c) => c[0])).toEqual(["unusedBalances", "completed", "tokenSwaps"]);
        });

        test("leaves a swap unfinished if its funds can't be withdrawn", async () => {
            unfinishedSwaps = [unfinished(1n)];
            unusedBalances = [{ ledger: ICP_LEDGER, balance: 500n }];
            withdrawSucceeds = false;

            await recover();

            expect(calls.map((c) => c[0])).toEqual([
                "unusedBalances",
                "unusedBalances",
                "withdraw",
                "tokenSwaps",
            ]);
        });

        // Its outcome isn't known, and it was the user's old canister which held its funds
        test("leaves a swap via an exchange no longer supported as it is", async () => {
            unfinishedSwaps = [{ ...unfinished(1n), exchangeArgs: undefined }, unfinished(2n)];
            unusedBalances = [];

            await recover();

            expect(calls.map((c) => [c[0], c[0] === "completed" ? c[1] : undefined])).toEqual([
                ["unusedBalances", undefined],
                ["completed", 2n],
                ["tokenSwaps", undefined],
            ]);
        });
    });

    describe("recovering what the pools of past swaps hold", () => {
        const OTHER_POOL = "mohjv-bqaaa-aaaag-qjyia-cai";
        const DAY_MS = 24 * 60 * 60 * 1000;
        const daysAgo = (days: number) => Date.now() - days * DAY_MS;
        const recorded = (
            swapId: bigint,
            pool: string,
            days: number,
            completed = true,
        ): RecordedTokenSwap => ({
            swapId,
            started: BigInt(daysAgo(days)),
            inputLedger: LEDGER_CANISTER_CHAT,
            outputLedger: ICP_LEDGER,
            exchangeArgs: { dex: "icpswap", swapCanisterId: pool, zeroForOne: false },
            completed,
        });
        const checked = (pool: string, days: number) => poolChecks.set(pool, daysAgo(days));

        // The pool reports a balance of each of its tokens, as ICPSwap's pools do
        beforeEach(() => {
            unusedBalances = [
                { ledger: ICP_LEDGER, balance: 1_577_279_701n },
                { ledger: LEDGER_CANISTER_CHAT, balance: 0n },
            ];
        });

        test("withdraws what each pool swapped in holds, however long ago, checking each once", async () => {
            recordedSwaps = [
                recorded(1n, POOL, 1),
                recorded(2n, OTHER_POOL, 400),
                recorded(3n, POOL, 3),
            ];

            await recover();

            expect(calls).toEqual([
                ["tokenSwaps", 0, 1000],
                ["unusedBalances", POOL, ICP_LEDGER, LEDGER_CANISTER_CHAT, ME],
                ["unusedBalances", POOL, ICP_LEDGER, LEDGER_CANISTER_CHAT, ME],
                ["withdraw", POOL, ICP_LEDGER, 1_577_279_701n, FEE],
                ["unusedBalances", OTHER_POOL, ICP_LEDGER, LEDGER_CANISTER_CHAT, ME],
                ["unusedBalances", OTHER_POOL, ICP_LEDGER, LEDGER_CANISTER_CHAT, ME],
                ["withdraw", OTHER_POOL, ICP_LEDGER, 1_577_279_701n, FEE],
            ]);
        });

        test("records each check, so a pool isn't checked again for the swaps before it", async () => {
            recordedSwaps = [recorded(1n, POOL, 1), recorded(2n, OTHER_POOL, 2)];

            await recover();
            expect([...poolChecks.keys()]).toEqual([POOL, OTHER_POOL]);

            calls = [];
            await recover();
            expect(calls).toEqual([["tokenSwaps", 0, 1000]]);
        });

        test("checks a pool again once it has been swapped in since its last check", async () => {
            checked(POOL, 2);
            checked(OTHER_POOL, 2);
            recordedSwaps = [
                recorded(1n, POOL, 3),
                recorded(2n, OTHER_POOL, 3),
                recorded(3n, OTHER_POOL, 1),
            ];

            await recover();

            expect(calls.map((c) => c.slice(0, 2))).toEqual([
                ["tokenSwaps", 0],
                ["unusedBalances", OTHER_POOL],
                ["unusedBalances", OTHER_POOL],
                ["withdraw", OTHER_POOL],
            ]);
        });

        test("a pool holding a token it doesn't know the fee of is checked again next time", async () => {
            recordedSwaps = [recorded(1n, POOL, 1)];
            unusedBalances = [
                { ledger: ICP_LEDGER, balance: 500n },
                { ledger: THEM, balance: 500n },
            ];

            await recover();
            expect(calls.at(-1)).toEqual(["withdraw", POOL, ICP_LEDGER, 500n, FEE]);
            expect(poolChecks.size).toBe(0);
        });

        test("a pool holding only a token it doesn't know the fee of isn't waited on", async () => {
            recordedSwaps = [recorded(1n, POOL, 1)];
            unusedBalances = [{ ledger: THEM, balance: 500n }];

            await recover();
            expect(calls.map((c) => c[0])).toEqual(["tokenSwaps", "unusedBalances"]);
            expect(poolChecks.size).toBe(0);
        });

        test("a pool whose balance can't be withdrawn is checked again next time", async () => {
            recordedSwaps = [recorded(1n, POOL, 1)];
            withdrawSucceeds = false;

            await recover();
            expect(poolChecks.size).toBe(0);

            calls = [];
            await recover();
            expect(calls.map((c) => c[0])).toEqual([
                "tokenSwaps",
                "unusedBalances",
                "unusedBalances",
                "withdraw",
            ]);
        });

        test("checks every pool if when they were last checked can't be read", async () => {
            checked(POOL, 0);
            recordedSwaps = [recorded(1n, POOL, 1)];
            agent._swapPoolChecks.lastChecked = () => Promise.reject(new Error("no IndexedDB"));

            await recover();

            expect(calls.map((c) => c[0])).toEqual([
                "tokenSwaps",
                "unusedBalances",
                "unusedBalances",
                "withdraw",
            ]);
        });

        test("leaves a balance gone a minute later, eg. the input of a swap just started", async () => {
            recordedSwaps = [recorded(1n, POOL, 1)];
            let checks = 0;
            unusedBalances = () => [
                { ledger: ICP_LEDGER, balance: ++checks === 1 ? 500n : 0n },
                { ledger: LEDGER_CANISTER_CHAT, balance: 0n },
            ];

            await recover();

            expect(calls.map((c) => c[0])).toEqual([
                "tokenSwaps",
                "unusedBalances",
                "unusedBalances",
            ]);
            expect([...poolChecks.keys()]).toEqual([POOL]);
        });

        test("leaves a balance which changed a minute later, withdrawing only those which didn't", async () => {
            recordedSwaps = [recorded(1n, POOL, 1)];
            let checks = 0;
            unusedBalances = () => [
                { ledger: ICP_LEDGER, balance: 1_577_279_701n },
                { ledger: LEDGER_CANISTER_CHAT, balance: ++checks === 1 ? 5_000n : 6_000n },
            ];

            await recover();

            expect(calls.slice(-1)).toEqual([["withdraw", POOL, ICP_LEDGER, 1_577_279_701n, FEE]]);
            expect(calls.filter((c) => c[0] === "withdraw")).toHaveLength(1);
            expect(poolChecks.size).toBe(0);
        });

        test("withdraws nothing until a minute after finding a balance", async () => {
            recordedSwaps = [recorded(1n, POOL, 1)];

            vi.useFakeTimers();
            try {
                const recovered = agent.recoverUnfinishedTokenSwaps();
                await vi.advanceTimersByTimeAsync(59_999);
                expect(calls.map((c) => c[0])).toEqual(["tokenSwaps", "unusedBalances"]);

                await vi.advanceTimersByTimeAsync(1);
                await recovered;
                expect(calls.map((c) => c[0])).toEqual([
                    "tokenSwaps",
                    "unusedBalances",
                    "unusedBalances",
                    "withdraw",
                ]);
            } finally {
                vi.useRealTimers();
            }
        });

        test("leaves the pools of swaps via TACO", async () => {
            recordedSwaps = [
                {
                    ...recorded(1n, TACO_EXCHANGE, 1),
                    exchangeArgs: {
                        dex: "taco",
                        swapCanisterId: TACO_EXCHANGE,
                        treasuryCanisterId: "qbnpl-laaaa-aaaan-q52aq-cai",
                    },
                },
            ];

            await recover();

            expect(calls.map((c) => c[0])).toEqual(["tokenSwaps"]);
        });

        // Which the user's old canister made itself, before those exchanges were dropped
        test("leaves swaps via an exchange no longer supported", async () => {
            recordedSwaps = [
                { ...recorded(1n, POOL, 1), exchangeArgs: undefined },
                { ...recorded(2n, POOL, 1, false), exchangeArgs: undefined },
            ];

            await recover();

            expect(calls.map((c) => c[0])).toEqual(["tokenSwaps"]);
        });

        test("leaves a pool with a swap which may still be in progress", async () => {
            recordedSwaps = [recorded(1n, POOL, 1), recorded(2n, POOL, 0, false)];

            await recover();

            expect(calls.map((c) => c[0])).toEqual(["tokenSwaps"]);
        });

        test("pages through every swap, since they are in no particular order", async () => {
            checked(POOL, 30);
            recordedSwaps = [
                ...Array.from({ length: 1500 }, (_, i) => recorded(BigInt(i), POOL, 40)),
                recorded(1500n, OTHER_POOL, 1),
            ];

            await recover();

            expect(calls).toEqual([
                ["tokenSwaps", 0, 1000],
                ["tokenSwaps", 1000, 1000],
                ["unusedBalances", OTHER_POOL, ICP_LEDGER, LEDGER_CANISTER_CHAT, ME],
                ["unusedBalances", OTHER_POOL, ICP_LEDGER, LEDGER_CANISTER_CHAT, ME],
                ["withdraw", OTHER_POOL, ICP_LEDGER, 1_577_279_701n, FEE],
            ]);
        });

        test("a swap whose output was paid out leaves its pool checked", async () => {
            unusedBalances = [
                { ledger: ICP_LEDGER, balance: 0n },
                { ledger: LEDGER_CANISTER_CHAT, balance: 0n },
            ];
            recordedSwaps = [
                {
                    ...recorded(123n, POOL, 0),
                    inputLedger: ICP_LEDGER,
                    outputLedger: LEDGER_CANISTER_CHAT,
                    started: BigInt(Date.now() - 1),
                },
            ];

            await swap();
            calls = [];
            await recover();

            expect(calls).toEqual([["tokenSwaps", 0, 1000]]);
        });
    });
});

describe("OpenChatAgent loading exchange rates", () => {
    const CKUSDC_LEDGER = "xevnm-gaaaa-aaaar-qafnq-cai";
    const CKUSDT_LEDGER = "cngnf-vqaaa-aaaar-qag4q-cai";
    const USDC_LEDGER = "53nhb-haaaa-aaaar-qbn5q-cai";
    const USDT_LEDGER = "ij33n-oiaaa-aaaar-qbooa-cai";
    // Two tokens in the registry with the symbol TENDY
    const TENDY_LEDGER = "kylwo-viaaa-aaaaq-aae7a-cai";
    const OTHER_TENDY_LEDGER = "iozql-7iaaa-aaaah-advvq-cai";

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let agent: any;

    beforeEach(() => {
        agent = Object.create(OpenChatAgent.prototype);
        agent._registryValue = { tokenDetails: [] };
        agent._exchangeRateClient = {
            // The prices on ICPSwap of stablecoins in pools with next to no liquidity
            exchangeRates: () =>
                Promise.resolve({
                    exchangeRates: {
                        [ICP_LEDGER]: { toUSD: 6 },
                        [CKUSDC_LEDGER]: { toUSD: 445 },
                        [USDC_LEDGER]: { toUSD: 0.55 },
                        [USDT_LEDGER]: { toUSD: 0.00018 },
                        [TENDY_LEDGER]: { toUSD: 0.08 },
                        [OTHER_TENDY_LEDGER]: { toUSD: 0.3 },
                    },
                    coins: {},
                    sources: {},
                }),
        };
    });

    test("pins stablecoins to $1", async () => {
        const rates = (await agent.exchangeRates()).exchangeRates;

        expect(rates[CKUSDC_LEDGER]).toEqual({ toUSD: 1 });
        expect(rates[CKUSDT_LEDGER]).toEqual({ toUSD: 1 });
        expect(rates[USDC_LEDGER]).toEqual({ toUSD: 1 });
        expect(rates[USDT_LEDGER]).toEqual({ toUSD: 1 });
    });

    test("uses ICPSwap's rate for every other ledger", async () => {
        const rates = (await agent.exchangeRates()).exchangeRates;

        expect(rates[ICP_LEDGER]).toEqual({ toUSD: 6 });
        expect(rates[TENDY_LEDGER]).toEqual({ toUSD: 0.08 });
        expect(rates[OTHER_TENDY_LEDGER]).toEqual({ toUSD: 0.3 });
    });

    test("gives no rates when ICPSwap fails, so the client keeps the ones it has", async () => {
        agent._exchangeRateClient.exchangeRates = () => Promise.resolve(undefined);

        expect(await agent.exchangeRates()).toBeUndefined();
    });
});

describe("OpenChatAgent choosing where token prices come from", () => {
    test("uses the price service when its URL is set", () => {
        expect(exchangeRateClient("https://prices.example.com")).toBeInstanceOf(PriceServiceClient);
    });

    test("uses ICPSwap when the URL is empty", () => {
        expect(exchangeRateClient("")).toBeInstanceOf(IcpSwapClient);
    });

    // An init config without the field must still build the agent (#10435)
    test("uses ICPSwap when the URL is missing", () => {
        expect(exchangeRateClient(undefined)).toBeInstanceOf(IcpSwapClient);
    });
});

// A stream built from an async setup (`Stream.fromAsync`) rejects when the setup throws, so the
// worker answers the request with an error instead of the caller waiting for ever (#10594)
describe("OpenChatAgent streams whose setup fails", () => {
    const failure = new Error("Failed to fetch");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let agent: any;

    beforeEach(() => {
        agent = Object.create(OpenChatAgent.prototype);
    });
    afterEach(() => vi.restoreAllMocks());

    // The error the stream rejects with, failing if it gives a final result first
    function errorFrom(stream: Stream<unknown>): Promise<unknown> {
        return new Promise((resolve, reject) =>
            stream.subscribe({
                onResult: (value, final) => {
                    if (final) reject(new Error(`resolved ${String(value)}`));
                },
                onError: resolve,
            }),
        );
    }

    test("loading the chats, before the user's canister is known", async () => {
        const error = await errorFrom(agent.getUpdates(true));

        expect((error as Error).message).toBe(
            "Attempted to use the user client before it has been initialised",
        );
    });

    test("loading another user's profile, when the cache can't be read", async () => {
        agent._userDb = { isUserIdDeleted: () => Promise.reject(failure) };

        expect(await errorFrom(agent.getPublicProfile(THEM))).toBe(failure);
    });

    test("loading the registry, when the cache can't be read", async () => {
        agent._registryDb = { get: () => Promise.reject(failure) };

        expect(await errorFrom(agent.getRegistry())).toBe(failure);
    });

    test("loading the bots, when the cache can't be read", async () => {
        agent._chatsDb = { getCachedBots: () => Promise.reject(failure) };

        expect(await errorFrom(agent.getBots(true))).toBe(failure);
    });

    test("loading the activity feed, when the user's canister can't be reached", async () => {
        agent._chatsDb = { getActivityFeedEvents: () => Promise.resolve([]) };
        agent._userClient = { messageActivityFeed: () => Promise.reject(failure) };

        expect(await errorFrom(agent.messageActivityFeed())).toBe(failure);
    });

    // A message that can't be loaded is left out (`asyncMap` logs it), not a failure of the feed
    test("the activity feed still ends when its messages can't be loaded", async () => {
        const event = {
            messageContext: { chatId: DIRECT },
            activity: "reaction",
            eventIndex: 4,
            messageIndex: 3,
            timestamp: 10n,
        };
        agent._chatsDb = {
            getActivityFeedEvents: () => Promise.resolve([]),
            setActivityFeedEvents: () => Promise.resolve(),
        };
        agent._userClient = {
            messageActivityFeed: () => Promise.resolve({ total: 1, events: [event] }),
        };
        agent.getMessagesByMessageIndex = () =>
            new Stream((_resolve, reject) => queueMicrotask(() => reject(failure)));
        vi.spyOn(console, "error").mockImplementation(() => undefined);

        const final = await new Promise((resolve, reject) =>
            agent.messageActivityFeed().subscribe({
                onResult: (value: unknown, isFinal: boolean) => isFinal && resolve(value),
                onError: reject,
            }),
        );

        expect(final).toEqual({ total: 1, events: [event] });
    });

    // Each result is the whole feed, cloned to the page, which redraws it. One per chat, as it
    // was, made a feed of 1,000 events in 200 chats 200 of them.
    test("the activity feed sends what's loaded at intervals, not once per chat", async () => {
        const events = [1, 2, 3].map((n) => ({
            messageContext: { chatId: { kind: "group_chat", groupId: `g${n}` } },
            activity: "reaction",
            eventIndex: n,
            messageIndex: n,
            timestamp: BigInt(n),
        }));
        agent._chatsDb = {
            getActivityFeedEvents: () => Promise.resolve([]),
            setActivityFeedEvents: () => Promise.resolve(),
        };
        agent._userClient = {
            messageActivityFeed: () => Promise.resolve({ total: 3, events }),
        };
        const loaded = { events: [], expiredEventRanges: [], latestEventIndex: undefined };
        agent.getMessagesByMessageIndex = () =>
            new Stream((resolve) => queueMicrotask(() => resolve(loaded, true)));

        const results = (): Promise<boolean[]> =>
            new Promise((resolve, reject) => {
                const finals: boolean[] = [];
                agent.messageActivityFeed().subscribe({
                    onResult: (_: unknown, final: boolean) => {
                        finals.push(final);
                        if (final) resolve(finals);
                    },
                    onError: reject,
                });
            });

        // every chat's messages in at once: the one result
        const now = vi.spyOn(Date, "now").mockReturnValue(0);
        expect(await results()).toEqual([true]);

        // chats that answer 150ms apart: what's in so far once an interval has passed since the
        // last result, so after the second chat and not again after the third
        let time = 0;
        now.mockImplementation(() => (time += 150));
        expect(await results()).toEqual([false, true]);
    });

    test("swapping tokens, when the pools can't be loaded", async () => {
        agent._registryValue = { tokenDetails: [], swapProviders: ["icpswap"] };
        agent._dexesAgent = { get: () => ({ getSwapPools: () => Promise.reject(failure) }) };

        const error = await errorFrom(
            agent.swapTokens(
                1n,
                { ledger: ICP_LEDGER },
                { ledger: LEDGER_CANISTER_CHAT },
                100n,
                90n,
                "icpswap",
                undefined,
            ),
        );

        expect(error).toBe(failure);
    });
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function testAgent(): any {
    const canister = ICP_LEDGER;
    return new OpenChatAgent(new AnonymousIdentity(), "", {
        icUrl: "http://localhost",
        logger: { error: vi.fn(), debug: vi.fn(), warn: vi.fn(), log: vi.fn() },
        onlineCanister: canister,
        userIndexCanister: canister,
        groupIndexCanister: canister,
        notificationsCanister: canister,
        registryCanister: canister,
        identityCanister: canister,
    } as never);
}

// #11068 invariant 1: the bots a user has are only known for sure once their canister has answered,
// so a pass that didn't reach it says so
describe("OpenChatAgent loading the chats when the user's canister may not answer", () => {
    async function finalResult(
        userClient: object,
        initialLoad = false,
        chatsDb: object = {},
    ): Promise<unknown> {
        const agent = testAgent();
        agent._chatsDb = {
            getSyncHead: () => Promise.resolve(1),
            getCachedChats: () =>
                Promise.resolve({
                    directChats: [],
                    groupChats: [],
                    communities: [],
                    achievements: new Set(),
                    chitState: {},
                    pinnedChannels: [],
                }),
            ...chatsDb,
        };
        agent._userClient = { userId: "me", ...userClient };
        return new Promise((resolve, reject) =>
            (agent.getUpdates(initialLoad) as Stream<unknown>).subscribe({
                onResult: (value, final) => final && resolve(value),
                onError: reject,
            }),
        );
    }

    afterEach(() => vi.restoreAllMocks());

    test("says so only when it didn't", async () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        expect(
            await finalResult({ getUpdates: () => Promise.reject(new Error("Failed to fetch")) }),
        ).toBe("user_not_reached");
        expect(
            await finalResult({
                getUpdates: () => Promise.resolve({ kind: "success_no_updates" }),
            }),
        ).toBeUndefined();
    });

    test("says so when the app starts offline, with only its cached chats", async () => {
        setConnectionUnusable(true);
        onTestFinished(() => setConnectionUnusable(false));
        expect(await finalResult({}, true)).toBe("user_not_reached");
    });

    // #11436 invariant 1: the UI only learns what the canister said by pulling it from the cache
    test("says so when what it answered couldn't be written to the cache", async () => {
        const none = { added: [], updated: [], removed: [] };
        const answers = {
            getUpdates: () =>
                Promise.resolve({
                    kind: "success",
                    timestamp: 10n,
                    directChats: none,
                    groupChats: none,
                    communities: none,
                    favouriteChats: {},
                    achievements: [],
                    referrals: [],
                    botsAddedOrUpdated: [],
                    botsRemoved: [],
                }),
        };
        const write = (setCachedChats: () => Promise<number>) =>
            finalResult(answers, false, { setCachedChats });
        expect(await write(() => Promise.resolve(2))).toBeUndefined();
        expect(await write(() => Promise.reject(new Error("QuotaExceededError")))).toBe(
            "user_not_reached",
        );
    });
});

// #11308 invariant 1: the cache holds no row for a chat joined since the last pass, but the UI may
// hold the chat, so a removal the user's canister reports is still passed on to it
describe("OpenChatAgent loading the chats after a removal from one the cache never held", () => {
    afterEach(() => vi.restoreAllMocks());

    test("the removal is written for the UI to pull", async () => {
        const groupId = GROUP.groupId;
        const communityId = OLD_USER_ID;
        const written: { kind: string; id: string }[] = [];
        const agent = testAgent();
        agent._chatsDb = {
            getSyncHead: () => Promise.resolve(1),
            getCachedChats: () =>
                Promise.resolve({
                    directChats: [],
                    groupChats: [],
                    communities: [],
                    achievements: new Set(),
                    chitState: {},
                    pinnedChannels: [],
                }),
            deleteEventsForChatOrCommunity: () => Promise.resolve(),
            setCachedChats: (state: ChatStateFull, touched: SyncTouched) => {
                written.push(...chatRowsToWrite(state, touched, new Set(), false).removed);
                return Promise.resolve(2);
            },
        };
        const none = { added: [], updated: [], removed: [] };
        agent._userClient = {
            userId: "me",
            getUpdates: () =>
                Promise.resolve({
                    kind: "success",
                    timestamp: 10n,
                    directChats: none,
                    groupChats: { ...none, removed: [groupId] },
                    communities: { ...none, removed: [communityId] },
                    favouriteChats: {},
                    achievements: [],
                    referrals: [],
                    botsAddedOrUpdated: [],
                    botsRemoved: [],
                }),
        };

        await new Promise((resolve, reject) =>
            (agent.getUpdates(false) as Stream<unknown>).subscribe({
                onResult: (_, final) => final && resolve(undefined),
                onError: reject,
            }),
        );

        expect(written.map(({ kind, id }) => [kind, id])).toEqual([
            ["group_chat", groupId],
            ["community", communityId],
        ]);
    });
});

// #11247 invariant 4: the page that loads just after a sign-up finds the new user, though the
// UserIndex may not know them yet
describe("registering a user", () => {
    async function register(answer: RegisterUserResponse, cached?: CreatedUser) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const agent: any = Object.create(OpenChatAgent.prototype);
        agent._userIndexClient = { userRegistrationCanister: () => Promise.resolve("index") };
        agent._localUserIndexClient = { registerUser: () => Promise.resolve(answer) };
        agent._chatsDb = {
            getCachedCurrentUser: () => Promise.resolve(cached),
            setCachedCurrentUser: async (user: CreatedUser) => {
                cached = user;
            },
        };
        expect(await agent.registerUser("newcomer", undefined, undefined)).toEqual(answer);
        return cached;
    }
    const success = { kind: "success", userId: THEM, icpAccount: EXTERNAL_ACCOUNT } as const;

    test("caches them before it answers", async () => {
        expect(await register(success)).toMatchObject({ userId: THEM, username: "newcomer" });
    });

    test("leaves a deleted account's user for getCurrentUser to replace", async () => {
        const deleted = { ...anonymousUser(), userId: OLD_USER_ID };
        expect(await register(success, deleted)).toBe(deleted);
    });

    test("caches nobody when it is refused", async () => {
        expect(await register({ kind: "username_taken" })).toBeUndefined();
    });
});
