import { Principal } from "@icp-sdk/core/principal";
import type {
    DailyResultContent,
    MessageContent,
    PendingCryptocurrencyTransfer,
    PriceChartContent,
} from "@shared";
import { encodeIcrcAccount, REPORT_REASONS } from "@shared";
import { describe, expect, test } from "vitest";
import type {
    MessageContent as TMessageContent,
    MiniAppStatus as TMiniAppStatus,
} from "../../typebox";
import { MessageContent as MessageContentSchema } from "../../typebox";
import { mergeThreads } from "../../utils/chat";
import { typeboxValidate } from "../../utils/typebox";
import {
    addressToIcrcAccount,
    apiExternalBotPermissions,
    apiMaybeAccessGate,
    apiMessageContent,
    apiReportReason,
    createGroupSuccess,
    groupDetailsUpdatesResponse,
    apiPendingCryptoTransaction,
    externalBotPermissions,
    formatIcrcAccount,
    messageContent,
    pendingCryptoTransfer,
    reportReason,
    sendMessageSuccess,
    threadSyncDetails,
    transferFrom,
} from "./chatMappersV2";

const ledger = "ryjl3-tyaaa-aaaaa-aaaba-cai";
const recipient = "dfdal-2uaaa-aaaaa-qaama-cai";
const walletOwner = Principal.selfAuthenticating(new Uint8Array(32).fill(7)).toText();
const subaccount = new Uint8Array(32);
subaccount[31] = 5;
const walletWithSubaccount = encodeIcrcAccount({
    owner: Principal.fromText(walletOwner),
    subaccount,
});

const transfer: PendingCryptocurrencyTransfer = {
    kind: "pending",
    ledger,
    token: "ICP",
    recipient,
    amountE8s: 100_000_000n,
    feeE8s: 10_000n,
    memo: 123n,
    createdAtNanos: 1_700_000_000_000_000_000n,
};

describe("icrc account address mapping", () => {
    test("round trips an account with no subaccount", () => {
        expect(formatIcrcAccount(addressToIcrcAccount(walletOwner))).toEqual(walletOwner);
    });

    test("round trips an account with a subaccount", () => {
        expect(formatIcrcAccount(addressToIcrcAccount(walletWithSubaccount))).toEqual(
            walletWithSubaccount,
        );
    });
});

describe("pending crypto transaction mapping", () => {
    test("emits ICRC1 when there is no fromAccount", () => {
        const api = apiPendingCryptoTransaction(transfer);
        expect(api).toHaveProperty("Pending.ICRC1");
        expect(api).not.toHaveProperty("Pending.ICRC2");
    });

    test("emits ICRC2 when a fromAccount is set", () => {
        const api = apiPendingCryptoTransaction({ ...transfer, fromAccount: walletWithSubaccount });
        expect(api).not.toHaveProperty("Pending.ICRC1");
        expect(api).toHaveProperty(
            "Pending.ICRC2.from",
            addressToIcrcAccount(walletWithSubaccount),
        );
    });

    test("an ICRC2 transfer round trips unchanged", () => {
        const domain = { ...transfer, fromAccount: walletWithSubaccount };
        const api = apiPendingCryptoTransaction(domain);
        if (!("Pending" in api)) throw new Error("Expected a pending transaction");
        expect(pendingCryptoTransfer(api.Pending, recipient)).toEqual(domain);
    });

    test("an ICRC1 transfer round trips unchanged", () => {
        const api = apiPendingCryptoTransaction(transfer);
        if (!("Pending" in api)) throw new Error("Expected a pending transaction");
        expect(pendingCryptoTransfer(api.Pending, recipient)).toEqual(transfer);
    });
});

describe("daily result custom content mapping", () => {
    const card: DailyResultContent = {
        kind: "daily_result",
        gameId: "crossword",
        number: 42,
        userId: "user-1",
        solveTimeMs: 123_456,
        hintsUsed: 2,
        streak: 7,
        layout: "0105050a0b",
        tier: 1,
    };

    function roundTrip(content: DailyResultContent) {
        return messageContent(apiMessageContent(content) as TMessageContent, "user-1");
    }

    test("round trips with and without a caption", () => {
        const captioned = { ...card, caption: "got there in the end" };
        expect(roundTrip(card)).toEqual(card);
        expect(roundTrip(captioned)).toEqual(captioned);
    });
});

describe("price chart content mapping", () => {
    const chart: PriceChartContent = {
        kind: "price_chart_content",
        title: "CHAT and ADA · 30 days",
        start: 1_790_000_000_000,
        end: 1_792_592_000_000,
        series: [
            {
                token: { kind: "token", ledger },
                symbol: "CHAT",
                name: "OpenChat",
                points: [
                    { timestamp: 1_790_000_000_000, usd: 0.0312 },
                    { timestamp: 1_791_000_000_000, usd: 0.0287 },
                ],
            },
            {
                token: { kind: "coin", id: "cardano" },
                symbol: "ADA",
                name: "Cardano",
                points: [{ timestamp: 1_790_500_000_000, usd: 0.21 }],
            },
        ],
        sources: [
            { name: "ICPSwap", url: "https://www.icpswap.com" },
            { name: "CoinGecko", url: "https://www.coingecko.com" },
        ],
    };

    test("reads a chart a bot sent", () => {
        const api = apiMessageContent(chart);
        expect(api).toMatchObject({
            PriceChart: {
                start: 1_790_000_000_000n,
                series: [{ token: { Ledger: expect.anything() } }, {}],
            },
        });
        expect(messageContent(api as TMessageContent, "bot-1")).toEqual(chart);
    });
});

describe("prize content mapping", () => {
    // One of the two ledgers whose symbol is TENDY
    const tendy = "kylwo-viaaa-aaaaq-aae7a-cai";
    const prize = {
        prizes_remaining: 2,
        prizes_pending: 1,
        winner_count: 3,
        user_is_winner: false,
        token_symbol: "TENDY",
        ledger: Principal.fromText(tendy).toUint8Array(),
        end_date: 1_000n,
        caption: "a prize",
        diamond_only: false,
        lifetime_diamond_only: false,
        unique_person_only: false,
        streak_only: 0,
        min_chit_earned: 0,
    };

    test("keeps the prize's ledger as well as its symbol", () => {
        const content = messageContent({ Prize: prize }, "user-1");

        expect(content).toMatchObject({ kind: "prize_content", token: "TENDY", ledger: tendy });
    });

    test("parses a prize with the requires_captcha field the backend still sends to older clients", () => {
        const api = typeboxValidate(
            { Prize: { ...prize, requires_captcha: false } },
            MessageContentSchema,
        );

        expect(messageContent(api, "user-1")).toMatchObject({
            kind: "prize_content",
            token: "TENDY",
        });
    });
});

describe("a transfer pulled by the canister its message is sent to", () => {
    const crypto: MessageContent = { kind: "crypto_content", caption: undefined, transfer };

    test("is pulled from the account given, as an ICRC2 transfer", () => {
        const content = transferFrom(crypto, walletOwner);

        expect(content).toEqual({ ...crypto, transfer: { ...transfer, fromAccount: walletOwner } });
        expect(
            apiPendingCryptoTransaction({ ...transfer, fromAccount: walletOwner }),
        ).toHaveProperty("Pending.ICRC2");
    });

    test("keeps the account it already names", () => {
        const fromWallet: MessageContent = {
            ...crypto,
            transfer: { ...transfer, fromAccount: walletWithSubaccount },
        };

        expect(transferFrom(fromWallet, walletOwner)).toBe(fromWallet);
    });

    test("a message holding no such transfer is left as it is", () => {
        const text: MessageContent = { kind: "text_content", text: "hello" };

        expect(transferFrom(text, walletOwner)).toBe(text);
    });

    test("comes back from a group or community as the transfer it made", () => {
        const sent = {
            event_index: 3,
            message_index: 2,
            timestamp: 10n,
            expires_at: undefined,
        };
        const completed = {
            ICRC2: {
                ledger: Principal.fromText(ledger).toUint8Array(),
                token_symbol: "ICP",
                amount: 100_000_000n,
                spender: Principal.fromText(recipient).toUint8Array(),
                from: { Account: addressToIcrcAccount(walletOwner) },
                to: { Account: addressToIcrcAccount(recipient) },
                fee: 10_000n,
                memo: undefined,
                created: 1n,
                block_index: 7n,
            },
        };

        expect(sendMessageSuccess({ ...sent, transfer: undefined })).toMatchObject({
            kind: "success",
            eventIndex: 3,
        });
        expect(
            sendMessageSuccess({ ...sent, transfer: completed }, "sender", recipient),
        ).toMatchObject({
            kind: "transfer_success",
            eventIndex: 3,
            transfer: { kind: "completed", sender: "sender", recipient, blockIndex: 7n },
        });
    });
});

describe("the details of a group or channel returned in full instead of updates", () => {
    test("are mapped as the details of a group are", () => {
        const member = Principal.fromText(walletOwner).toUint8Array();
        const other = Principal.fromText(recipient).toUint8Array();
        const resp = groupDetailsUpdatesResponse(
            {
                SuccessSnapshot: {
                    timestamp: 30n,
                    last_updated: 30n,
                    latest_event_index: 5,
                    participants: [{ user_id: member, date_added: 1n, role: "Owner" }],
                    basic_members: [other],
                    more_members_after: other,
                    bots: [],
                    webhooks: [],
                    chat_rules: { text: "", enabled: false, version: 0 },
                },
            } as never,
            "",
            "aaaaa-aa",
        );

        expect(resp.kind).toBe("snapshot");
        if (resp.kind !== "snapshot") return;
        expect(resp.details.timestamp).toBe(30n);
        expect(resp.details.members.map((m) => m.userId)).toEqual([walletOwner, recipient]);
        expect(resp.details.moreMembersAfter).toBe(recipient);
    });
});

describe("the gate a new chat is created with", () => {
    test("no gate is sent as none", () => {
        expect(apiMaybeAccessGate({ kind: "no_gate" })).toBeUndefined();
    });

    test("every gate the UI offers is sent", () => {
        expect(apiMaybeAccessGate({ kind: "diamond_gate" })).toEqual("DiamondMember");
        expect(apiMaybeAccessGate({ kind: "lifetime_diamond_gate" })).toEqual(
            "LifetimeDiamondMember",
        );
        expect(
            apiMaybeAccessGate({
                kind: "composite_gate",
                operator: "or",
                gates: [{ kind: "lifetime_diamond_gate" }, { kind: "unique_person_gate" }],
            }),
        ).toEqual({
            Composite: { and: false, inner: ["LifetimeDiamondMember", "UniquePerson"] },
        });
    });
});

describe("mini app content mapping", () => {
    const alice = Principal.selfAuthenticating(new Uint8Array(32).fill(1));
    const bob = Principal.selfAuthenticating(new Uint8Array(32).fill(2));

    test("maps the card, as the service wrote it", () => {
        const api: TMessageContent = {
            MiniApp: {
                text: "**Uno** · 2 to 4 players",
                app: "uno",
                max_players: 4,
                spectators: true,
                app_size: { width: 440, height: 740 },
                status: {
                    Active: {
                        players: [alice.toUint8Array(), bob.toUint8Array()],
                        settings: '{"target":2048}',
                    },
                },
            },
        };

        expect(messageContent(api, "sender")).toEqual({
            kind: "mini_app_content",
            text: "**Uno** · 2 to 4 players",
            app: "uno",
            maxPlayers: 4,
            spectators: true,
            appSize: { width: 440, height: 740 },
            status: {
                kind: "active",
                players: [alice.toText(), bob.toText()],
                settings: '{"target":2048}',
            },
        });
    });

    test("maps a game taking players, and a finished one, with or without a result", () => {
        const status = (status: TMiniAppStatus) => {
            const content = messageContent(
                {
                    MiniApp: {
                        text: "Uno",
                        app: "uno",
                        spectators: false,
                        app_size: { width: 440, height: 740 },
                        status,
                    },
                },
                "sender",
            );
            return content.kind === "mini_app_content" ? content.status : undefined;
        };

        expect(status("Open")).toEqual({ kind: "open" });
        expect(
            status({
                Finished: {
                    players: [alice.toUint8Array()],
                    result: "Alice won",
                    end_state: '{"winner":"alice"}',
                    settings: '{"target":2048}',
                },
            }),
        ).toEqual({
            kind: "finished",
            players: [alice.toText()],
            result: "Alice won",
            endState: '{"winner":"alice"}',
            settings: '{"target":2048}',
        });
        expect(status({ Finished: { players: [] } })).toEqual({
            kind: "finished",
            players: [],
            result: undefined,
            endState: undefined,
            settings: undefined,
        });
    });

    test("isn't sent: only bots post them", () => {
        expect(() =>
            apiMessageContent({
                kind: "mini_app_content",
                text: "Uno",
                app: "uno",
                spectators: false,
                appSize: { width: 440, height: 740 },
                status: { kind: "open" },
            }),
        ).toThrow();
    });
});

describe("bot permission bits", () => {
    test("message permissions follow the backend's MessagePermission bits, both ways", () => {
        // P2pSwap = 9, VideoCall = 10, MiniApp = 11
        const message = (1 << 9) | (1 << 10) | (1 << 11);
        const permissions = externalBotPermissions({ community: 0, chat: 0, message });

        expect(permissions.messagePermissions).toEqual(["p2pSwap", "videoCall", "miniApp"]);
        expect(apiExternalBotPermissions(permissions).message).toBe(message);
    });
});

describe("a new group", () => {
    // Invariant: a new group comes with its LocalUserIndex, so it can be used before its first sync
    test("comes with the LocalUserIndex it's on", () => {
        expect(
            createGroupSuccess({
                chat_id: Principal.fromText(recipient).toUint8Array(),
                local_user_index_canister_id: Principal.fromText(ledger).toUint8Array(),
            }),
        ).toEqual({
            kind: "success",
            canisterId: { kind: "group_chat", groupId: recipient },
            localUserIndex: ledger,
        });
    });
});

describe("report reasons", () => {
    // #10717 invariant 1: the reason the reporter picks is sent, and reads back as the same reason
    // on the moderators' card
    test("every reason offered is sent as its own canister reason and reads back the same", () => {
        const sent = REPORT_REASONS.map(apiReportReason);
        expect(new Set(sent).size).toBe(REPORT_REASONS.length);
        expect(sent.map(reportReason)).toEqual([...REPORT_REASONS]);
    });

    test("the moderators' card carries the reporters' reasons", () => {
        const sender = Principal.fromText(recipient).toUint8Array();
        const content = messageContent(
            {
                ModerationReport: {
                    report_index: 1n,
                    chat_id: { Group: sender },
                    thread_root_message_index: undefined,
                    message_index: 2,
                    message_id: 3n,
                    sender,
                    reporters: [sender],
                    reasons: ["Scam", "Threat"],
                    flagged_categories: 0,
                    auto_sanctioned: false,
                    content_excerpt: undefined,
                    blob_references: [],
                    media_matches: [],
                    is_blocked_attempt: false,
                    reported_at: 4n,
                    status: "Pending",
                },
            } as TMessageContent,
            "user-1",
        );
        expect(content.kind === "moderation_report_content" && content.reasons).toEqual([
            "scam",
            "threat",
        ]);
    });
});

describe("a thread's update", () => {
    // #11127: another person's reply is never left out of the unread count because of an old count
    // of the user's own latest replies. The canister leaves the count out when it's 0.
    test("without a count of my latest replies resets the one the thread had", () => {
        const current = {
            threadRootMessageIndex: 1,
            lastUpdated: 1n,
            latestEventIndex: 3,
            latestMessageIndex: 3,
            myLatestReplies: 2,
        };
        const update = threadSyncDetails({
            root_message_index: 1,
            latest_event: 4,
            latest_message: 4,
            last_updated: 2n,
        });
        const { latestThreads } = mergeThreads(
            { latestThreads: [current], unlistedThreadsRead: {} },
            [update],
            [],
            {},
        );
        expect(latestThreads[0].myLatestReplies).toEqual(0);
    });
});
