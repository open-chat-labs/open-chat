import {
    OPENCHAT_BOT_AVATAR_URL,
    PremiumItem,
    ProposalDecisionStatus,
    type ProposalContent,
    OPENCHAT_BOT_USER_ID,
    swapTokens,
    type ResourceKey,
    type BridgedUserSummary,
    type ChatSummary,
    type DeletedContent,
    type EventWrapper,
    type Message,
    type MessageFormatter,
    type UserGroupDetails,
    type UserSummary,
    type WebhookDetails,
} from "@client";
import {
    conversationContext,
    deletedInfo,
    deletedText,
    revealedFields,
    screenDrawn,
    hasProposals,
    nextClockTick,
    mediaHeld,
    mediaTile,
    messageRow,
    messageStatus,
    platformRemovalText,
    proposalVoting,
    queuedMessage,
    reactionChips,
    reactorsLabel,
    REACTORS_NAMED,
    senderColor,
    senderMark,
    showsSenderName,
    untilNextDay,
    withFields,
    type ConversationContext,
    type DailyResultView,
    type MediaContent,
    type PlayerProps,
} from "./messageRow";
import { RowCache } from "./rowCache";

const ctx: ConversationContext = {
    me: "me",
    you: "You",
    userName: (id) => ({ alice: "Alice", bob: "Bob" })[id] ?? id,
    reactors: (ids) => [...ids].join(", "),
    contentText: (content) => `[${content.kind}]`,
    mentionsAsTyped: (text) => text.replace(/@UserId\((\w+)\)/g, "@$1"),
    time: (timestamp) => `t${timestamp}`,
    date: (timestamp) => `d${timestamp}`,
    longDate: (timestamp) => `L${timestamp}`,
    dayAndTime: (timestamp) => `D${timestamp}`,
    deletion: () => undefined,
    media: { lowBandwidth: false, revealed: () => false, url: (u) => u },
    direct: false,
    readonly: false,
    now: 0,
    claimant: {
        previewingOrLapsed: false,
        diamond: false,
        lifetimeDiamond: false,
        streak: 0,
        chitEarned: 0,
        accountCreated: 0,
    },
    text: (key) => key.key,
    openThread: undefined,
    face: (userId) => `face:${userId}`,
    avatar: () => undefined,
    unreadInThread: () => 0,
    threads: true,
    proposalTopics: new Map(),
    proposalVote: () => undefined,
    proposalCollapsed: () => false,
    dailyResult: () => ({ verification: { kind: "pending" }, drawable: true, offersPlay: false }),
    undeleting: () => false,
    referralLink: "https://oc.app/?ref=me",
    relayed: () => undefined,
    linkedUserName: (id) => id,
    twitchParent: "oc.app",
    token: (ledger) =>
        ledger === "icp"
            ? {
                  symbol: "ICP",
                  logo: "icp.svg",
                  amount: (e8s) => String(Number(e8s) / 1e8),
                  usd: () => "$1",
              }
            : undefined,
    swapTokens: (content) =>
        swapTokens(
            content,
            new Map([["icp", { symbol: "ICP", decimals: 8, transferFee: 10_000n, enabled: true }]]),
        ),
};

function message(fields: Partial<Message> = {}): EventWrapper<Message> {
    return {
        index: 3,
        timestamp: 7n,
        event: {
            kind: "message",
            messageId: 42n,
            messageIndex: 2,
            sender: "alice",
            content: { kind: "text_content", text: "hi" },
            reactions: [],
            tips: {},
            edited: false,
            forwarded: false,
            deleted: false,
            blockLevelMarkdown: false,
            ogPreviews: [],
            messagePreviews: [],
            ...fields,
        },
    } as unknown as EventWrapper<Message>;
}

describe("a message's status", () => {
    const state = { failed: false, accepted: true, readByThem: false };

    test("is failed before anything else", () => {
        expect(messageStatus({ ...state, failed: true, accepted: false })).toBe("failed");
    });

    test("is sending until it's accepted, as the old ticks", () => {
        expect(messageStatus({ ...state, accepted: false })).toBe("sending");
    });

    test("is delivered (the double tick) once read by them, else sent", () => {
        expect(messageStatus(state)).toBe("sent");
        expect(messageStatus({ ...state, readByThem: true })).toBe("delivered");
    });

    test("queued for the connection, it shows as sending, not failed (#10591)", () => {
        expect(messageStatus({ ...state, failed: true, queued: true })).toBe("sending");
    });
});

describe("a queued message", () => {
    const queued = new Map([
        ["chat", new Set([1n, 2n])],
        ["thread", new Set([3n])],
    ]);

    test("is one queued in any chat or thread", () => {
        expect(queuedMessage(queued, 2n)).toBe(true);
        expect(queuedMessage(queued, 3n)).toBe(true);
        expect(queuedMessage(queued, 4n)).toBe(false);
        expect(queuedMessage(new Map(), 1n)).toBe(false);
    });
});

describe("a run's sender name", () => {
    test("shows once, at the run's start, for own runs and others' alike, outside a DM", () => {
        expect(showsSenderName(true, false)).toBe(true);
        expect(showsSenderName(false, false)).toBe(false);
    });

    test("never shows in a DM", () => {
        expect(showsSenderName(true, true)).toBe(false);
        expect(showsSenderName(false, true)).toBe(false);
    });
});

describe("a message row", () => {
    test("is someone else's text, with its sender, id and time", () => {
        expect(messageRow(message(), "sent", ctx)).toMatchObject({
            side: "received",
            senderName: "Alice",
            color: senderColor("alice"),
            message: { id: "42", kind: "text", text: "hi", time: "t7", status: "sent" },
        });
    });

    /**
     * Invariant: a received message's avatar in a group or channel is its sender's photo when they
     * have one; a relayed message's is its author's, with their platform's logo.
     */
    test("has its sender's own picture, none without one", () => {
        const pictured = { ...ctx, avatar: (id: string) => `https://blobs/${id}` };
        expect(messageRow(message(), "sent", pictured).avatarUrl).toBe("https://blobs/alice");
        expect(messageRow(message(), "sent", ctx).avatarUrl).toBeUndefined();
        const relayed = {
            ...pictured,
            relayed: () => ({
                userId: undefined,
                name: "Tom",
                avatarUrl: "https://bridge/tom",
                colorId: "tg:1",
                platform: "telegram" as const,
            }),
        };
        expect(messageRow(message(), "sent", relayed)).toMatchObject({
            avatarUrl: "https://bridge/tom",
            avatarBadge: { label: "Telegram" },
        });
    });

    test("is the reader's own as sent, under their own name", () => {
        const named = { ...ctx, userName: (id: string) => (id === "me" ? "Ivan" : id) };
        expect(messageRow(message({ sender: "me" }), "sending", named)).toMatchObject({
            side: "sent",
            senderName: "Ivan",
            message: { status: "sending" },
        });
    });

    test("shows other kinds as their text, and a deleted message as deleted", () => {
        // a kind with no bubble of its own
        const encrypted = message({ content: { kind: "encrypted_content" } as Message["content"] });
        expect(messageRow(encrypted, "sent", ctx).message).toMatchObject({
            text: "[encrypted_content]",
        });
        const deleted = message({ content: { kind: "deleted_content" } as Message["content"] });
        expect(messageRow(deleted, "sent", ctx).message.deleted).toBe(true);
    });

    test("counts reactions, marking the reader's own", () => {
        const reacted = message({
            reactions: [
                { reaction: "👍", userIds: new Set(["me", "bob"]) },
                { reaction: "🎉", userIds: new Set(["bob"]) },
            ],
        });
        expect(messageRow(reacted, "sent", ctx).message.reactions).toEqual([
            { emoji: "👍", count: 2, mine: true, label: "me, bob" },
            { emoji: "🎉", count: 1, mine: false, label: "bob" },
        ]);
    });

    test("quotes the message it replies to, the reader's own as You", () => {
        const reply = (senderId: string) =>
            message({
                repliesTo: {
                    kind: "rehydrated_reply_context",
                    senderId,
                    content: { kind: "text_content", text: "earlier" },
                } as Message["repliesTo"],
            });
        expect(messageRow(reply("bob"), "sent", ctx).message).toMatchObject({
            quoteName: "Bob",
            quoteText: "earlier",
        });
        expect(messageRow(reply("me"), "sent", ctx).message).toMatchObject({ quoteName: "You" });
    });

    test("a quote shows its mentions as the @names typed, not as @UserId(…)", () => {
        const reply = message({
            repliesTo: {
                kind: "rehydrated_reply_context",
                senderId: "bob",
                content: { kind: "text_content", text: "ask @UserId(alice)" },
            } as Message["repliesTo"],
        });
        expect(messageRow(reply, "sent", ctx).message).toMatchObject({ quoteText: "ask @alice" });
    });

    test("quotes the message it replies to whatever its kind (a GIF, a voice message, a file …)", () => {
        const repliesTo = {
            kind: "rehydrated_reply_context",
            senderId: "bob",
            content: { kind: "text_content", text: "ask @UserId(alice)" },
        } as Message["repliesTo"];
        const kinds = {
            gif: {
                kind: "giphy_content",
                title: "cat",
                desktop: { url: "d", width: 480, height: 270, mimeType: "video/mp4" },
                mobile: { url: "m", width: 240, height: 135, mimeType: "image/gif" },
            },
            image: { kind: "image_content", width: 4, height: 3, blobUrl: "u", mimeType: "x" },
            voice: {
                kind: "audio_content",
                mimeType: "audio/webm",
                durationMs: 2000n,
                samples: new Uint8Array([128]),
            },
            file: {
                kind: "file_content",
                name: "a.pdf",
                mimeType: "application/pdf",
                fileSize: 10,
                blobUrl: "u",
            },
        };
        for (const [kind, content] of Object.entries(kinds)) {
            const row = messageRow(
                message({ content: content as Message["content"], repliesTo }),
                "sent",
                ctx,
            );
            expect(row.message).toMatchObject({ kind, quoteName: "Bob", quoteText: "ask @alice" });
        }
        // not a reply: no quote
        const gif = messageRow(message({ content: kinds.gif as Message["content"] }), "sent", ctx);
        expect(gif.message).toMatchObject({ kind: "gif", quoteName: undefined });
    });

    test("has its thread's reply count, last reply and the faces of those in it", () => {
        const threaded = message({
            thread: {
                numberOfReplies: 4,
                latestEventTimestamp: 9n,
                participantIds: new Set(["alice", "bob"]),
            } as Message["thread"],
        });
        expect(messageRow(threaded, "sent", ctx).message).toMatchObject({
            threadCount: 4,
            threadLastAt: "d9",
            threadFaces: ["face:alice", "face:bob"],
            threadNew: 0,
            threadActive: false,
        });
    });

    test("shows the picture of those in its thread who have one, else their colour", () => {
        const threaded = message({
            thread: {
                numberOfReplies: 2,
                latestEventTimestamp: 9n,
                participantIds: new Set(["alice", "bob"]),
            } as Message["thread"],
        });
        const avatar = (userId: string) =>
            userId === "alice" ? "https://oc.app/avatar/alice" : undefined;
        expect(messageRow(threaded, "sent", { ...ctx, avatar }).message).toMatchObject({
            threadFaces: ["https://oc.app/avatar/alice", "face:bob"],
        });
    });

    test("has no thread without one", () => {
        expect(messageRow(message(), "sent", ctx).message).toMatchObject({
            threadCount: 0,
            threadLastAt: undefined,
            threadFaces: [],
            threadActive: false,
        });
    });

    test("has up to three faces, and its unread replies as the thread's root (pass 8)", () => {
        const threaded = message({
            messageIndex: 7,
            thread: {
                numberOfReplies: 9,
                latestEventTimestamp: 9n,
                participantIds: new Set(["a", "b", "c", "d"]),
            } as Message["thread"],
        });
        const unreadInThread = (root: number) => (root === 7 ? 2 : 0);
        expect(messageRow(threaded, "sent", { ...ctx, unreadInThread }).message).toMatchObject({
            threadFaces: ["face:a", "face:b", "face:c"],
            threadNew: 2,
        });
        // a message without a thread has nothing new, whatever its index
        expect(
            messageRow(message({ messageIndex: 7 }), "sent", { ...ctx, unreadInThread }).message,
        ).toMatchObject({ threadNew: 0 });
    });

    test("has no thread link in a view without threads (the native tree, for now)", () => {
        const threaded = message({
            messageIndex: 2,
            thread: {
                numberOfReplies: 3,
                latestEventTimestamp: 9n,
                participantIds: new Set(["bob"]),
            } as Message["thread"],
        });
        const off = { ...ctx, threads: false, openThread: 2, unreadInThread: () => 1 };
        expect(messageRow(threaded, "sent", off).message).toMatchObject({
            threadCount: 0,
            threadLastAt: undefined,
            threadFaces: [],
            threadNew: 0,
            threadActive: false,
        });
    });

    test("marks its thread active while it's the one open beside the conversation", () => {
        const threaded = message({
            messageIndex: 2,
            thread: {
                numberOfReplies: 1,
                latestEventTimestamp: 9n,
                participantIds: new Set(["bob"]),
            } as Message["thread"],
        });
        const active = (openThread: number | undefined) =>
            messageRow(threaded, "sent", { ...ctx, openThread }).message.threadActive;
        expect(active(2)).toBe(true);
        expect(active(3)).toBe(false);
        expect(active(undefined)).toBe(false);
        // a message with no thread isn't, even at the open thread's index (a thread just started)
        expect(messageRow(message(), "sent", { ...ctx, openThread: 2 }).message.threadActive).toBe(
            false,
        );
    });

    test('has its thread whatever its kind (4c: "N replies" under every kind)', () => {
        const file = message({
            content: {
                kind: "file_content",
                name: "a.pdf",
                mimeType: "application/pdf",
                fileSize: 10,
                blobUrl: "u",
            } as Message["content"],
            thread: {
                numberOfReplies: 2,
                latestEventTimestamp: 5n,
                participantIds: new Set(["bob"]),
            } as Message["thread"],
        });
        expect(messageRow(file, "sent", { ...ctx, openThread: 2 }).message).toMatchObject({
            kind: "file",
            threadCount: 2,
            threadLastAt: "d5",
            threadFaces: ["face:bob"],
            threadActive: true,
        });
    });

    test("isn't edited when a bot finalises its message", () => {
        const edited = (senderContext?: Message["senderContext"]) =>
            (
                messageRow(message({ edited: true, senderContext }), "sent", ctx).message as {
                    edited?: boolean;
                }
            ).edited;
        expect(edited()).toBe(true);
        expect(edited({ kind: "bot", finalised: true } as Message["senderContext"])).toBe(false);
    });
});

describe("link previews", () => {
    const preview = (url: string) => ({
        kind: "opengraph" as const,
        url,
        title: "T",
        description: "",
    });
    const cards = (...urls: string[]) => {
        const row = messageRow(message({ ogPreviews: urls.map(preview) }), "sent", ctx).message;
        return (row as { previews: { url: string }[] }).previews.map((c) => c.url);
    };

    const players = (text: string, ogPreviews: Message["ogPreviews"] = []) =>
        (
            messageRow(
                message({ content: { kind: "text_content", text }, ogPreviews }),
                "sent",
                ctx,
            ).message as { players: PlayerProps[] }
        ).players;

    test("a Twitch link plays in the bubble: its preview titles the poster, the others stay cards", () => {
        const row = messageRow(
            message({
                content: { kind: "text_content", text: "live now https://twitch.tv/ann" },
                ogPreviews: [preview("https://www.twitch.tv/ann"), preview("https://a.com/x")],
            }),
            "sent",
            ctx,
        ).message as { previews: { url: string }[]; players: PlayerProps[] };
        expect(row.previews.map((c) => c.url)).toEqual(["https://a.com/x"]);
        expect(row.players).toEqual([
            {
                title: "T",
                image: "https://static-cdn.jtvnw.net/previews-ttv/live_user_ann-640x360.jpg",
                src: "https://player.twitch.tv/?channel=ann&parent=oc.app&autoplay=true",
                href: "https://www.twitch.tv/ann",
                logo: "/assets/twitch.svg",
                playLabel: "twitch.play",
                watchLabel: "twitch.watchOnTwitch",
            },
        ]);
    });

    test("a channel's poster is what it's streaming now, with or without a preview", () => {
        // no preview: the sender's preview fetch failed (or was never made)
        expect(players("https://www.twitch.tv/Aztecross")).toMatchObject([
            {
                title: "twitch.tv/aztecross",
                image: "https://static-cdn.jtvnw.net/previews-ttv/live_user_aztecross-640x360.jpg",
                src: "https://player.twitch.tv/?channel=aztecross&parent=oc.app&autoplay=true",
            },
        ]);
        // its preview's image is the channel's avatar, not the stream
        expect(
            players("https://twitch.tv/ann", [
                {
                    ...preview("https://twitch.tv/ann"),
                    image: { url: "https://cdn/avatar.png", width: 300, height: 300 },
                },
            ]),
        ).toMatchObject([
            { image: "https://static-cdn.jtvnw.net/previews-ttv/live_user_ann-640x360.jpg" },
        ]);
    });

    test("a video or clip shows a poster with where it's to, and plays on its own player", () => {
        expect(players("https://www.twitch.tv/videos/2500000000?t=1h2m3s")).toEqual([
            expect.objectContaining({
                title: "twitch.tv/videos/2500000000?t=1h2m3s",
                image: undefined,
                src: "https://player.twitch.tv/?video=v2500000000&time=1h2m3s&parent=oc.app&autoplay=true",
                href: "https://www.twitch.tv/videos/2500000000?t=1h2m3s",
            }),
        ]);
        // Twitch's generic preview (its logo) says nothing about the clip
        expect(
            players("https://clips.twitch.tv/AwkwardHelplessSalamander", [
                {
                    ...preview("https://clips.twitch.tv/AwkwardHelplessSalamander"),
                    title: "Twitch",
                    image: { url: "https://cdn/twitch_logo3.jpg", width: 262, height: 200 },
                },
            ]),
        ).toEqual([
            expect.objectContaining({
                title: "clips.twitch.tv/AwkwardHelplessSalamander",
                image: undefined,
                src: "https://clips.twitch.tv/embed?clip=AwkwardHelplessSalamander&parent=oc.app&autoplay=true",
            }),
        ]);
    });

    test("where Twitch won't play (the native apps, a framed page), a Twitch link links to Twitch", () => {
        const row = messageRow(
            message({ content: { kind: "text_content", text: "https://twitch.tv/ann" } }),
            "sent",
            { ...ctx, twitchParent: undefined },
        ).message as { players: PlayerProps[] };
        expect(row.players).toMatchObject([{ src: "", href: "https://www.twitch.tv/ann" }]);
    });

    // invariant 6
    test("a link preview whose URL isn't http(s) is never rendered as a link", () => {
        expect(cards("javascript:alert(1)", "data:text/html,x", "https://a.com/x")).toEqual([
            "",
            "",
            "https://a.com/x",
        ]);
    });
});

describe("transfers", () => {
    const transfer = (sender: string, recipient: string, ledger = "icp") =>
        message({
            sender,
            content: {
                kind: "crypto_content",
                transfer: {
                    kind: "completed",
                    ledger,
                    recipient,
                    sender,
                    amountE8s: 500_000_000n,
                    feeE8s: 10_000n,
                    memo: 0n,
                    blockIndex: 1n,
                },
            },
        } as Partial<Message>);

    test("go the reader's way: in for theirs, out for their own, other between two others, naming who got it", () => {
        expect(messageRow(transfer("bob", "me"), "sent", ctx).message).toMatchObject({
            kind: "transfer",
            amount: "5",
            symbol: "ICP",
            direction: "in",
            recipient: undefined,
        });
        expect(messageRow(transfer("me", "bob"), "sent", ctx).message).toMatchObject({
            direction: "out",
            recipient: "Bob",
        });
        expect(messageRow(transfer("alice", "bob"), "sent", ctx).message).toMatchObject({
            direction: "other",
            recipient: "Bob",
        });
        expect(
            messageRow(transfer("me", "bob"), "sent", { ...ctx, direct: true }).message,
        ).toMatchObject({ direction: "out", recipient: undefined });
    });

    test("in a ledger the registry doesn't carry, show as text", () => {
        expect(messageRow(transfer("bob", "me", "unknown"), "sent", ctx).message).toMatchObject({
            kind: "text",
            text: "[crypto_content]",
        });
    });
});

describe("prizes", () => {
    const prize = (ledger: string) =>
        message({
            content: {
                kind: "prize_content",
                prizesRemaining: 1,
                prizesPending: 0,
                diamondOnly: false,
                lifetimeDiamondOnly: false,
                uniquePersonOnly: false,
                streakOnly: 0,
                winnerCount: 0,
                userIsWinner: false,
                token: "ICP",
                ledger,
                endDate: 1n,
                minChitEarned: 0,
            },
        } as Partial<Message>);

    // several ledgers can share a symbol
    test("look their token up by ledger, not symbol", () => {
        expect(messageRow(prize("icp"), "sent", ctx).message).toMatchObject({
            kind: "prize",
            token: { symbol: "ICP", gradient: 'url("icp.svg") center / cover' },
        });
    });

    test("in a ledger the registry doesn't carry, show as text", () => {
        expect(messageRow(prize("unknown"), "sent", ctx).message).toMatchObject({
            kind: "text",
            text: "[prize_content]",
        });
    });

    // #10715 invariant 1: both trees build their prize cards here
    test("in an app store build, never offer Claim", async () => {
        expect(messageRow(prize("icp"), "sent", ctx).message).toMatchObject({ canClaim: true });
        vi.stubEnv("OC_APP_STORE", "true");
        vi.resetModules();
        try {
            const store = await import("./messageRow");
            expect(store.messageRow(prize("icp"), "sent", ctx).message).toMatchObject({
                canClaim: false,
            });
        } finally {
            vi.unstubAllEnvs();
            vi.resetModules();
        }
    });

    const sending = () =>
        message({
            content: {
                kind: "prize_content_initial",
                diamondOnly: true,
                lifetimeDiamondOnly: false,
                uniquePersonOnly: false,
                streakOnly: 0,
                minChitEarned: 0,
                endDate: BigInt(Date.now() + 86_400_000),
                caption: "Good luck",
                transfer: {
                    kind: "pending",
                    ledger: "icp",
                    token: "ICP",
                    recipient: "escrow",
                    amountE8s: 30_000n,
                    createdAtNanos: 0n,
                },
                prizes: [10_000n, 10_000n, 10_000n],
                fees: 0n,
                amount: 30_000n,
            },
        } as Partial<Message>);

    // until it lands, the card as it will be, with nothing to claim yet
    test("still being sent, show as the card it will be", () => {
        expect(messageRow(sending(), "sending", ctx).message).toMatchObject({
            kind: "prize",
            sending: true,
            canClaim: false,
            winners: 3,
            claimed: 0,
            state: "open",
            note: "Good luck",
            token: { symbol: "ICP" },
            gates: [{ label: expect.any(String) }],
        });
    });

    test("that failed to send, show as text, which says so", () => {
        expect(messageRow(sending(), "failed", ctx).message).toMatchObject({ kind: "text" });
    });
});

describe("swap offers", () => {
    const swap = (sender: string, ledger1 = "icp", symbol1 = "ICP", decimals1 = 8) =>
        message({
            sender,
            content: {
                kind: "p2p_swap_content",
                token0: { symbol: "ICP", ledger: "icp", decimals: 8, fee: 10_000n },
                token1: { symbol: symbol1, ledger: ledger1, decimals: decimals1, fee: 10_000n },
                token0Amount: 100_000_000n,
                token1Amount: 300_000_000n,
                expiresAt: 1000n,
                status: { kind: "p2p_swap_open" },
                swapId: 1,
                token0TxnIn: 1n,
            },
        } as Partial<Message>);

    // the sender pays token0 and gets token1; anyone accepting pays token1 and gets token0
    test("read from the reader's side", () => {
        expect(messageRow(swap("me"), "sent", ctx).message).toMatchObject({
            kind: "swap",
            give: { amount: "1" },
            get: { amount: "3" },
            state: "open",
        });
        expect(messageRow(swap("bob"), "sent", ctx).message).toMatchObject({
            give: { amount: "3" },
            get: { amount: "1" },
            canAct: true,
        });
    });

    // invariant: a swap's amounts and symbols are the registry's for its ledgers, never the
    // message's own, and an offer whose symbol or decimals differ from the registry's has no Accept
    test("show the registry's amount and symbol whatever the message's own say, with no Accept", () => {
        expect(messageRow(swap("bob", "icp", "ckBTC", 12), "sent", ctx).message).toMatchObject({
            kind: "swap",
            give: { amount: "3", symbol: "ICP" },
            get: { amount: "1", symbol: "ICP" },
            state: "open",
            canAct: false,
        });
    });

    test("stay open to a reader previewing the chat, with nothing to do", () => {
        expect(messageRow(swap("bob"), "sent", { ...ctx, readonly: true }).message).toMatchObject({
            state: "open",
            canAct: false,
        });
    });

    test("with a token the registry doesn't carry, show as text", () => {
        expect(messageRow(swap("bob", "unknown"), "sent", ctx).message).toMatchObject({
            kind: "text",
            text: "[p2p_swap_content]",
        });
    });

    const sending = () =>
        message({
            sender: "me",
            content: {
                kind: "p2p_swap_content_initial",
                token0: { symbol: "ICP", ledger: "icp", decimals: 8, fee: 10_000n },
                token1: { symbol: "ICP", ledger: "icp", decimals: 8, fee: 10_000n },
                token0Amount: 100_000_000n,
                token1Amount: 300_000_000n,
                caption: "Anyone?",
                expiresIn: 86_400_000n,
            },
        } as Partial<Message>);

    // until it lands, the card as it will be, with nothing to do yet
    test("still being sent, show as the card it will be", () => {
        expect(messageRow(sending(), "sending", ctx).message).toMatchObject({
            kind: "swap",
            sending: true,
            canAct: false,
            state: "open",
            give: { amount: "1" },
            get: { amount: "3" },
            caption: "Anyone?",
        });
    });

    test("that failed to send, show as text, which says so", () => {
        expect(messageRow(sending(), "failed", ctx).message).toMatchObject({ kind: "text" });
    });
});

describe("polls", () => {
    // the votes as a public poll's are sent, naming their voters; given to an anonymous poll too,
    // so it's the poll's own setting that hides them
    const poll = (anonymous: boolean) =>
        message({
            content: {
                kind: "poll_content",
                votes: {
                    total: { kind: "visible_poll_votes", votes: { 0: ["alice", "bob"] } },
                    user: [0],
                },
                config: {
                    allowMultipleVotesPerUser: false,
                    allowUserToChangeVote: true,
                    showVotesBeforeEndDate: true,
                    anonymous,
                    options: ["yes", "no"],
                },
                ended: false,
            },
        } as Partial<Message>);
    const voters = (anonymous: boolean) => {
        const row = messageRow(poll(anonymous), "sent", ctx).message;
        return row.kind === "poll" ? row.options.map((o) => o.voters) : undefined;
    };

    test("a public poll shows who voted for each answer", () => {
        expect(voters(false)).toEqual([["face:alice", "face:bob"], []]);
    });

    // #10807 invariant 1
    test("an anonymous poll never shows who voted for what", () => {
        expect(voters(true)).toEqual([[], []]);
    });

    // #11249 invariant 3: the backend sends only a total while a poll hides its results
    test("a poll that hides its results until it ends says so, with how many have voted", () => {
        const hidden = (user: number[], ended: boolean) =>
            messageRow(
                message({
                    content: {
                        kind: "poll_content",
                        votes: { total: { kind: "hidden_poll_votes", votes: 3 }, user },
                        config: {
                            allowMultipleVotesPerUser: false,
                            allowUserToChangeVote: false,
                            showVotesBeforeEndDate: false,
                            endDate: 1_000n,
                            anonymous: true,
                            options: ["yes", "no"],
                        },
                        ended,
                    },
                } as Partial<Message>),
                "sent",
                ctx,
            ).message;
        const shown = { showResults: false, resultsAtEnd: true, totalVotes: 3 };
        expect(hidden([], false)).toMatchObject(shown);
        expect(hidden([0], false)).toMatchObject(shown);
        expect(hidden([0], true)).toMatchObject({ showResults: true, resultsAtEnd: false });
    });
});

describe("deleted messages", () => {
    const words = {
        ...ctx,
        text: (key: ResourceKey) =>
            key.params === undefined ? key.key : `${key.key} ${JSON.stringify(key.params)}`,
    };
    const deleted = (deletedBy: string, sender = "alice", timestamp = 9n) =>
        message({
            sender,
            content: { kind: "deleted_content", deletedBy, timestamp },
        } as Partial<Message>);

    test('say "You deleted this message" in your own bubble you deleted', () => {
        expect(messageRow(deleted("me", "me"), "sent", words).message).toMatchObject({
            deleted: true,
            deletedText: "deletedMessage.mine",
        });
    });

    test('say "This message was deleted" in someone else\'s bubble, whoever deleted it', () => {
        for (const by of ["alice", "me", "bob", OPENCHAT_BOT_USER_ID]) {
            expect(messageRow(deleted(by), "sent", words).message).toMatchObject({
                deletedText: "deletedMessage.theirs",
            });
        }
    });

    test("say so plainly in your own bubble someone else deleted", () => {
        expect(messageRow(deleted("bob", "me"), "sent", words).message).toMatchObject({
            deletedText: "deletedMessage.theirs",
        });
    });

    test("say while they're being undeleted, as the old trees do", () => {
        const undeleting = { ...words, undeleting: (id: bigint) => id === 42n };
        expect(messageRow(deleted("bob"), "sent", undeleting).message).toMatchObject({
            deletedText: 'undeletingMessage {"username":"Bob","timestamp":"L9"}',
        });
    });

    test("carry who deleted them and when, for the popover", () => {
        expect(messageRow(deleted("bob"), "sent", words).message).toMatchObject({
            deletedBy: 'deletedMessage.by {"name":"Bob"}',
            deletedAt: "D9",
        });
    });

    test("aren't deleted messages' fields on any other message", () => {
        const row = messageRow(message(), "sent", words).message;
        expect(row).not.toHaveProperty("deletedBy");
        expect(row).not.toHaveProperty("deletedAt");
        expect(row).not.toHaveProperty("deletedText");
    });
});

describe("who deleted a message, and when", () => {
    const words = {
        ...ctx,
        text: (key: ResourceKey) =>
            key.params === undefined ? key.key : `${key.key} ${JSON.stringify(key.params)}`,
    };
    const content = (deletedBy: string, timestamp = 9n): DeletedContent => ({
        kind: "deleted_content",
        deletedBy,
        timestamp,
    });

    test("is a whole sentence: by you, by a moderator for the OpenChat bot's removal, or by name", () => {
        expect(deletedInfo(content("me"), words).deletedBy).toBe("deletedMessage.byYou");
        expect(deletedInfo(content(OPENCHAT_BOT_USER_ID), words).deletedBy).toBe(
            "deletedMessage.byModerator",
        );
        expect(deletedInfo(content("alice"), words).deletedBy).toBe(
            'deletedMessage.by {"name":"Alice"}',
        );
    });

    test("says the day and time", () => {
        expect(deletedInfo(content("alice", 1700n), words).deletedAt).toBe("D1700");
    });

    test("leaves out what the message doesn't carry, and is empty with neither", () => {
        expect(deletedInfo(content(""), words)).toEqual({ deletedAt: "D9" });
        expect(deletedInfo(content("alice", 0n), words)).toEqual({
            deletedBy: 'deletedMessage.by {"name":"Alice"}',
        });
        expect(deletedInfo(content("", 0n), words)).toEqual({});
    });
});

describe("a revealed deleted message", () => {
    const words = {
        ...ctx,
        text: (key: ResourceKey) =>
            key.params === undefined ? key.key : `${key.key} ${JSON.stringify(key.params)}`,
        deletion: (id: bigint) =>
            id === 42n
                ? ({ kind: "deleted_content", deletedBy: "bob", timestamp: 9n } as const)
                : undefined,
    };
    const revealed = message({ deleted: true, content: { kind: "text_content", text: "hi" } });

    test("shows its content, marked revealed, with who deleted it and when from the server's copy", () => {
        expect(messageRow(revealed, "sent", words).message).toMatchObject({
            kind: "text",
            text: "hi",
            deleted: false,
            revealed: true,
            barNote: "deletedMessage.label",
            deletedBy: 'deletedMessage.by {"name":"Bob"}',
            deletedAt: "D9",
        });
    });

    test("is marked without who or when where the server's copy isn't deleted (yet)", () => {
        expect(revealedFields({ ...revealed.event, messageId: 1n }, words)).toEqual({
            revealed: true,
            barNote: "deletedMessage.label",
        });
    });

    test("a media message is marked as a text one is", () => {
        const image = message({
            deleted: true,
            content: {
                kind: "image_content",
                width: 10,
                height: 10,
                mimeType: "image/png",
                blobReference: undefined,
                blobUrl: "u",
                thumbnailData: "",
            },
        } as Partial<Message>);
        expect(messageRow(image, "sent", words).message).toMatchObject({
            kind: "image",
            revealed: true,
            deletedAt: "D9",
        });
    });

    test("no other message is", () => {
        expect(revealedFields(message().event, words)).toEqual({});
        expect(messageRow(message(), "sent", words).message).not.toHaveProperty("revealed");
    });
});

describe("the placeholder's words", () => {
    const words = { ...ctx, text: (key: ResourceKey) => key.key };
    const content: DeletedContent = { kind: "deleted_content", deletedBy: "me", timestamp: 9n };

    test("are yours only in your own message you deleted", () => {
        expect(deletedText(content, true, false, words)).toBe("deletedMessage.mine");
        expect(deletedText(content, false, false, words)).toBe("deletedMessage.theirs");
        expect(deletedText({ ...content, deletedBy: "bob" }, true, false, words)).toBe(
            "deletedMessage.theirs",
        );
    });

    test("say it's being undeleted while it is", () => {
        expect(deletedText(content, true, true, words)).toBe("undeletingMessage");
    });
});

describe("kinds without a bubble of their own", () => {
    const words = { ...ctx, text: (key: ResourceKey) => key.key };
    const row = (content: object) =>
        messageRow(message({ content } as Partial<Message>), "sent", words).message;

    test("say what they are in the app's words, not the content's English", () => {
        expect(row({ kind: "blocked_content" })).toMatchObject({
            kind: "text",
            text: "messageBlocked",
        });
        expect(row({ kind: "restricted_content" })).toMatchObject({
            text: "appStore.messageNotAvailable",
        });
        expect(row({ kind: "unsupported_content" })).toMatchObject({ text: "messageUnsupported" });
        expect(row({ kind: "placeholder_content" })).toMatchObject({ text: "placeholderContent" });
    });

    test("a reminder says when, or that it's due, with its notes", () => {
        expect(
            row({
                kind: "message_reminder_created_content",
                remindAt: 5,
                reminderId: 1n,
                hidden: false,
                notes: "call mum",
            }),
        ).toMatchObject({ text: "⏰ reminders.remindAt\n\ncall mum" });
        expect(row({ kind: "message_reminder_content", reminderId: 1n })).toMatchObject({
            text: "⏰ reminders.youAsked",
        });
    });

    test("a cancelled reminder promises nothing: its notes alone", () => {
        const cancelled = {
            kind: "message_reminder_created_content",
            remindAt: 5,
            reminderId: 1n,
            hidden: true,
        };
        expect(row({ ...cancelled, notes: "call mum" })).toMatchObject({ text: "call mum" });
        expect(row(cancelled)).toMatchObject({ text: "" });
    });

    test("the referral card gives the reader their own link", () => {
        expect(row({ kind: "user_referral_card" })).toMatchObject({
            text: "referralHeader\n\nuserReferralMessage\n\nhttps://oc.app/?ref=me",
        });
    });

    test("other kinds still show their content's text", () => {
        expect(row({ kind: "encrypted_content" })).toMatchObject({ text: "[encrypted_content]" });
    });
});

describe("tips", () => {
    test("show a chip per token with its total, the reader's own marked, who tipped and how much (#11230 invariant 4)", () => {
        const tipped = message({
            tips: { icp: { alice: 100_000_000n, me: 50_000_000n }, unknown: { bob: 1n } },
        });
        expect(messageRow(tipped, "sent", ctx).message.tips).toEqual([
            {
                amount: "1.5",
                symbol: "ICP",
                logo: 'url("icp.svg") center / cover',
                id: "icp",
                mine: true,
                label: "Alice 1, You 0.5",
            },
        ]);
    });

    test("carry their token's ledger, which a chip hands back to tip again in it", () => {
        const tipped = message({ tips: { icp: { alice: 1n } } });
        expect(messageRow(tipped, "sent", ctx).message.tips?.map((t) => t.id)).toEqual(["icp"]);
    });

    test("show on every kind", () => {
        const file = message({
            content: { kind: "file_content", name: "a.txt", mimeType: "text/plain", fileSize: 1 },
            tips: { icp: { bob: 100_000_000n } },
        } as Partial<Message>);
        expect(messageRow(file, "sent", ctx).message).toMatchObject({
            kind: "file",
            tips: [{ amount: "1", mine: false, label: "Bob 1" }],
        });
    });
});

describe("reaction chips", () => {
    const wave = {
        kind: "custom" as const,
        code: "wave",
        url: "/emoji/wave.gif",
        filename: "wave.gif",
        premiumItem: PremiumItem.PopularEmojis,
    };
    const custom = new Map([[wave.code, wave]]);

    test("a custom emoji reaction shows its image and keeps its @CE key to toggle with; each names who reacted", () => {
        const chips = reactionChips(
            [
                { reaction: "@CE(wave)", userIds: new Set(["me", "bob"]) },
                { reaction: "@CustomEmoji(wave)", userIds: new Set(["bob"]) },
                { reaction: "👍", userIds: new Set(["bob"]) },
                { reaction: "@CE(gone)", userIds: new Set(["bob"]) },
            ],
            { me: "me", reactors: (ids) => [...ids].join(" & ") },
            custom,
        );
        expect(chips).toEqual([
            {
                emoji: "@CE(wave)",
                count: 2,
                mine: true,
                label: "me & bob",
                url: "/emoji/wave.gif",
                name: ":wave:",
            },
            {
                emoji: "@CustomEmoji(wave)",
                count: 1,
                mine: false,
                label: "bob",
                url: "/emoji/wave.gif",
                name: ":wave:",
            },
            { emoji: "👍", count: 1, mine: false, label: "bob" },
            { emoji: "@CE(gone)", count: 1, mine: false, label: "bob" },
        ]);
    });
});

describe("who reacted", () => {
    const formatter: MessageFormatter = (key, opts) =>
        opts?.values?.n === undefined ? String(key) : `${String(key)}:${String(opts.values.n)}`;
    const users = (ids: string[]) =>
        new Map(ids.map((id) => [id, { userId: id, username: id } as UserSummary]));

    test("hundreds of reactors name the first few, then how many more", () => {
        const ids = Array.from({ length: 300 }, (_, i) => `u${i}`);
        const label = reactorsLabel(formatter, new Set(ids), "me", users(ids));
        expect(label.split(", ")).toHaveLength(REACTORS_NAMED);
        expect(label).toContain(`andNMore:${300 - REACTORS_NAMED}`);
    });

    test("only the reader can click to remove it", () => {
        expect(reactorsLabel(formatter, new Set(["me"]), "me", users([]))).toBe(
            "reactions.youClickToRemove",
        );
    });
});

describe("prize wins", () => {
    const win = (recipient: string, ledger = "icp") =>
        message({
            content: {
                kind: "prize_winner_content",
                prizeMessageIndex: 1,
                transaction: {
                    kind: "completed",
                    ledger,
                    recipient,
                    sender: "alice",
                    amountE8s: 200_000_000n,
                    feeE8s: 10_000n,
                    memo: 0n,
                    blockIndex: 1n,
                },
            },
        } as Partial<Message>);
    const words = {
        ...ctx,
        text: (key: ResourceKey) => `**${String(key.params?.recipient)}** won`,
    };

    test("show as a transfer to the winner: in for the reader's own, saying who won", () => {
        expect(messageRow(win("me"), "sent", words).message).toMatchObject({
            kind: "transfer",
            amount: "2",
            symbol: "ICP",
            direction: "in",
            caption: "You won",
        });
        expect(messageRow(win("bob"), "sent", words).message).toMatchObject({
            direction: "other",
            caption: "Bob won",
        });
    });

    test("in a ledger the registry doesn't carry, show as text", () => {
        expect(messageRow(win("me", "unknown"), "sent", ctx).message).toMatchObject({
            kind: "text",
        });
    });
});

describe("proposals", () => {
    const HOUR = 3_600_000;
    const proposal = (fields: Partial<ProposalContent["proposal"]> = {}, myVote?: boolean) =>
        message({
            content: {
                kind: "proposal_content",
                governanceCanisterId: "gov",
                myVote,
                proposal: {
                    kind: "sns",
                    id: 7n,
                    action: 9,
                    title: "Fund the design work",
                    proposer: "0123456789abcdef",
                    status: ProposalDecisionStatus.Open,
                    tally: { yes: 40, no: 10, total: 100, timestamp: 0n },
                    deadline: 50 * HOUR,
                    minYesPercentageOfTotal: 20,
                    minYesPercentageOfExercised: 67,
                    ...fields,
                } as ProposalContent["proposal"],
            },
        } as Partial<Message>);
    const words = {
        ...ctx,
        now: 2 * HOUR,
        text: (key: ResourceKey) => key.key,
        proposalTopics: new Map([[9, "Transfer treasury funds"]]),
    };

    test("show their type, proposer, tally and thresholds, and how long voting has left", () => {
        expect(messageRow(proposal(), "sent", words).message).toMatchObject({
            kind: "proposal",
            title: "Fund the design work",
            topic: "Transfer treasury funds",
            proposer: "0123..cdef",
            critical: true,
            state: "open",
            adopt: 40,
            reject: 10,
            softThreshold: 20,
            hardThreshold: 67,
            when: "proposal.votingPeriodRemaining: 2d",
            myVote: null,
            canVote: true,
        });
    });

    // Invariant (#10837): Adopt and Reject are offered only where the reader may vote: an open
    // proposal they haven't voted on, in a chat that isn't read-only (previewed, or suspended).
    // #11204 invariant 3: none from the deadline on, though the proposal is still marked open
    test("can't be voted on once voted, once voting has ended, or read-only", () => {
        const row = (p: EventWrapper<Message>, c = words) =>
            messageRow(p, "sent", c).message as { canVote: boolean; myVote: string | null };
        expect(row(proposal({}, true))).toMatchObject({ canVote: false, myVote: "adopt" });
        expect(row(proposal(), { ...words, proposalVote: () => "rejecting" })).toMatchObject({
            canVote: false,
            myVote: "reject",
        });
        expect(row(proposal({ deadline: HOUR }))).toMatchObject({ canVote: false });
        expect(row(proposal({ deadline: 2 * HOUR }))).toMatchObject({ canVote: false });
        expect(row(proposal(), { ...words, readonly: true })).toMatchObject({ canVote: false });
    });

    // #11204 invariant 1
    test("decided early, can still be voted on until the deadline, as the NNS allows", () => {
        for (const status of [ProposalDecisionStatus.Adopted, ProposalDecisionStatus.Executed]) {
            expect(messageRow(proposal({ status }), "sent", words).message).toMatchObject({
                state: status === ProposalDecisionStatus.Adopted ? "adopted" : "executed",
                canVote: true,
                when: "proposal.votingPeriodRemaining: 2d",
            });
        }
    });

    test("once the deadline passes, say how it was decided and that voting has ended", () => {
        expect(
            messageRow(
                proposal({ status: ProposalDecisionStatus.Failed, deadline: HOUR }),
                "sent",
                words,
            ).message,
        ).toMatchObject({ state: "failed", when: "proposal.votingPeriodEnded", canVote: false });
    });

    // #11204 invariant 2
    test("carry the reader's vote once decided and past the deadline", () => {
        const decided = proposal(
            { status: ProposalDecisionStatus.Executed, deadline: HOUR },
            false,
        );
        expect(messageRow(decided, "sent", words).message).toMatchObject({
            state: "executed",
            myVote: "reject",
            canVote: false,
        });
    });

    test("count down by the context's time, made again as the screen's clock moves on", () => {
        const later = { ...words, now: 50 * HOUR - 5 * 60_000 };
        expect(messageRow(proposal(), "sent", later).message).toMatchObject({
            when: "proposal.votingPeriodRemaining: 5m",
            canVote: true,
        });
        const after = { ...words, now: 50 * HOUR };
        expect(messageRow(proposal(), "sent", after).message).toMatchObject({
            when: "proposal.votingPeriodEnded",
            canVote: false,
        });
    });
});

describe("a proposal's voting", () => {
    test("is open until the deadline, with the time left in its largest unit", () => {
        expect(proposalVoting(100 * 60_000, 0)).toEqual({ open: true, left: "1h" });
        expect(proposalVoting(60_001, 60_000)).toEqual({ open: true, left: "1m" });
        expect(proposalVoting(60_000, 60_000)).toEqual({ open: false, left: "" });
        expect(proposalVoting(0, 60_000)).toEqual({ open: false, left: "" });
    });

    // #11204 invariant 3: the rows are made again as it ends, so the vote goes at the deadline
    test("ends on a tick of the conversation's clock", () => {
        const evt = message({
            content: {
                kind: "proposal_content",
                governanceCanisterId: "gov",
                proposal: { deadline: 10_000 } as ProposalContent["proposal"],
            },
        });
        expect(nextClockTick(undefined, [evt], 4_000)).toBe(6_000);
    });
});

describe("a proposals chat", () => {
    test("is a group or channel of the governance proposals subtype", () => {
        const subtype = { kind: "governance_proposals" } as const;
        expect(hasProposals({ kind: "group_chat", subtype } as ChatSummary)).toBe(true);
        expect(hasProposals({ kind: "channel", subtype } as ChatSummary)).toBe(true);
        expect(hasProposals({ kind: "group_chat", subtype: undefined } as ChatSummary)).toBe(false);
        expect(hasProposals({ kind: "direct_chat" } as ChatSummary)).toBe(false);
        expect(hasProposals(undefined)).toBe(false);
    });
});

/** #10809 invariant 1: a prize whose end time has passed never offers Claim. */
describe("the conversation's clock", () => {
    const MINUTE = 60_000;
    const prizeEnding = (endDate: number) =>
        message({
            content: {
                kind: "prize_content",
                prizesRemaining: 1,
                prizesPending: 0,
                diamondOnly: false,
                lifetimeDiamondOnly: false,
                uniquePersonOnly: false,
                streakOnly: 0,
                winnerCount: 0,
                userIsWinner: false,
                token: "ICP",
                ledger: "icp",
                endDate: BigInt(endDate),
                minChitEarned: 0,
            },
        } as Partial<Message>);
    const group = { kind: "group_chat", subtype: undefined } as ChatSummary;

    test("ticks as a running prize ends, so its Claim goes then", () => {
        expect(nextClockTick(group, [prizeEnding(10 * MINUTE)], 9 * MINUTE + 1000)).toBe(
            MINUTE - 1000,
        );
        expect(
            nextClockTick(group, [prizeEnding(20 * MINUTE), prizeEnding(5 * MINUTE)], 4 * MINUTE),
        ).toBe(MINUTE);
        expect(nextClockTick(group, [prizeEnding(10 * MINUTE)], 0)).toBe(MINUTE);
    });

    const offer = (expiresAt: number, status = "p2p_swap_open") =>
        message({
            sender: "bob",
            content: {
                kind: "p2p_swap_content",
                token0: { symbol: "ICP", ledger: "icp", decimals: 8, fee: 10_000n },
                token1: { symbol: "ICP", ledger: "icp", decimals: 8, fee: 10_000n },
                token0Amount: 1n,
                token1Amount: 1n,
                expiresAt: BigInt(expiresAt),
                status: { kind: status },
                swapId: 1,
                token0TxnIn: 1n,
            },
        } as unknown as Partial<Message>);

    /** #11046: an offer that's run out offers no Accept. */
    test("ticks as an open swap offer runs out, so its Accept goes then", () => {
        expect(nextClockTick(group, [offer(10 * MINUTE)], 0)).toBe(MINUTE);
        expect(nextClockTick(group, [offer(10 * MINUTE)], 10 * MINUTE - 5)).toBe(5);
        expect(nextClockTick(group, [offer(10 * MINUTE)], 10 * MINUTE)).toBeUndefined();
        expect(nextClockTick(group, [offer(10 * MINUTE, "p2p_swap_cancelled")], 0)).toBe(undefined);

        // the row is made again for it
        const rows = new RowCache();
        const evt = offer(10 * MINUTE);
        const live = rows.row("k", evt, "sent", { ...ctx, now: 0 });
        expect(live.message).toMatchObject({ state: "open", canAct: true, expiresIn: "10m" });
        expect(rows.row("k", evt, "sent", { ...ctx, now: 1000 })).toBe(live);
        expect(rows.row("k", evt, "sent", { ...ctx, now: 10 * MINUTE }).message).toMatchObject({
            state: "expired",
            canAct: false,
            expiresIn: "",
        });
    });

    // #11249 invariant 4
    test("ticks while a poll runs, so its card's time left keeps up", () => {
        const poll = (ended: boolean) =>
            message({
                content: {
                    kind: "poll_content",
                    votes: { total: { kind: "hidden_poll_votes", votes: 0 }, user: [] },
                    config: {
                        allowMultipleVotesPerUser: false,
                        allowUserToChangeVote: true,
                        showVotesBeforeEndDate: false,
                        endDate: BigInt(10 * MINUTE),
                        anonymous: true,
                        options: ["yes", "no"],
                    },
                    ended,
                },
            } as Partial<Message>);
        expect(nextClockTick(group, [poll(false)], 0)).toBe(MINUTE);
        expect(nextClockTick(group, [poll(true)], 0)).toBeUndefined();
        const rows = new RowCache();
        const evt = poll(false);
        const at = (now: number) => rows.row("k", evt, "sent", { ...ctx, now }).message;
        expect(at(0)).toMatchObject({ endsIn: "10m" });
        expect(at(5 * MINUTE)).toMatchObject({ endsIn: "5m" });
    });

    test("stops once nothing counts down", () => {
        expect(nextClockTick(group, [prizeEnding(10 * MINUTE)], 10 * MINUTE)).toBeUndefined();
        expect(nextClockTick(group, [message()], 0)).toBeUndefined();
    });

    test("an ended prize's card offers no Claim, and says no time left", () => {
        const live = messageRow(prizeEnding(10 * MINUTE), "sent", { ...ctx, now: 0 });
        expect(live.message).toMatchObject({ canClaim: true, endsIn: "10m" });
        const ended = messageRow(prizeEnding(10 * MINUTE), "sent", {
            ...ctx,
            now: 10 * MINUTE,
        });
        expect(ended.message).toMatchObject({ canClaim: false, endsIn: "", state: "ended" });
    });
});

describe("daily puzzle results (#10236)", () => {
    const result = {
        kind: "daily_result" as const,
        gameId: "bridges",
        number: 12,
        userId: "alice",
        // a claim, never shown (#9332 invariant 44)
        solveTimeMs: 1,
        hintsUsed: 9,
        streak: 99,
        layout: "",
        tier: 1,
    };
    const indexed = {
        gameId: "bridges",
        number: 12,
        userId: "alice",
        solveTimeMs: 83_000n,
        hintsUsed: 2,
        streak: 7,
        solvedAt: 1n,
    };
    const card = (view: Partial<DailyResultView>, content: object = result) =>
        messageRow(message({ content: content as Message["content"] }), "sent", {
            ...ctx,
            dailyResult: () => ({
                verification: { kind: "pending" },
                drawable: true,
                offersPlay: false,
                ...view,
            }),
        }).message;

    test("is its own card: the puzzle, its game and tier, and the index's numbers", () => {
        expect(card({ verification: { kind: "verified", row: indexed } })).toMatchObject({
            kind: "daily_result",
            title: "dailyPuzzle.number",
            subtitle: "dailyPuzzle.games.bridges.name · dailyPuzzle.tier.1",
            stats: [
                { value: "1:23", label: "dailyPuzzle.card.time", mono: true },
                { value: "2", label: "dailyPuzzle.card.hints" },
                { value: "7", label: "dailyPuzzle.card.dayStreak" },
            ],
            verification: "verified",
            note: "",
            playLabel: "",
        });
    });

    test("shows none of the message's own numbers while it's checked, or once the index has none", () => {
        for (const kind of ["pending", "unverified"] as const) {
            const shown = card({ verification: { kind } });
            expect(shown).toMatchObject({ verification: kind });
            expect("stats" in shown && shown.stats.map((s) => s.value)).toEqual(["–", "–", "–"]);
        }
    });

    test("offers Play on today's puzzle the reader hasn't solved", () => {
        expect(card({ offersPlay: true })).toMatchObject({ playLabel: "dailyPuzzle.play" });
    });

    test("says a game this build can't draw needs a newer app, with no Play", () => {
        expect(card({ drawable: false, offersPlay: true })).toMatchObject({
            note: "dailyPuzzle.needsNewerApp",
            playLabel: "",
        });
    });

    test("names the game alone without a tier, and carries its caption", () => {
        const { tier: _, ...untiered } = result;
        expect(card({}, { ...untiered, caption: "beat that" })).toMatchObject({
            subtitle: "dailyPuzzle.games.bridges.name",
            caption: "beat that",
        });
    });
});

describe("the time until the next day", () => {
    test("runs to the coming local midnight", () => {
        expect(untilNextDay(new Date(2026, 9, 20, 23, 59, 30))).toBe(30_000);
        expect(untilNextDay(new Date(2026, 9, 20, 0, 0, 0))).toBe(24 * 60 * 60 * 1000);
    });
});

describe("media", () => {
    const image = {
        kind: "image_content",
        width: 400,
        height: 300,
        thumbnailData: "data:image/jpeg;base64,THUMB",
        blobUrl: "https://blob/full.jpg",
        mimeType: "image/jpeg",
    } as const;
    const gif = {
        kind: "giphy_content",
        title: "cat",
        desktop: { url: "https://g/full.mp4", width: 480, height: 270, mimeType: "video/mp4" },
        mobile: { url: "https://g/full.gif", width: 240, height: 135, mimeType: "image/gif" },
    } as const;
    const urls = (lowBandwidth: boolean, revealed: boolean, content: unknown) => {
        const row = messageRow(message({ content: content as Message["content"] }), "sent", {
            ...ctx,
            media: { lowBandwidth, revealed: () => revealed, url: (u) => u },
        });
        return JSON.stringify(row.message);
    };

    // #11211 invariant 1: a GIF message says it's Klipy's, before its picture is loaded too
    test("a Klipy GIF carries its credit, held back or not", () => {
        const klipy = { ...gif, mobile: { ...gif.mobile, url: "https://static.klipy.com/x.gif" } };
        expect(urls(false, false, klipy)).toContain("Powered by KLIPY");
        expect(urls(true, false, klipy)).toContain("Powered by KLIPY");
    });

    // 5a invariant 1: in low bandwidth a full-size image or GIF isn't handed to the view until the
    // reader asks for it
    test("in low bandwidth the full-size image or GIF is held back until revealed", () => {
        expect(urls(true, false, image)).not.toContain("https://blob/full.jpg");
        expect(urls(true, false, image)).toContain("THUMB");
        expect(urls(true, false, gif)).not.toContain("https://g/full");
        expect(urls(true, true, image)).toContain("https://blob/full.jpg");
        expect(urls(false, false, gif)).toContain("https://g/full.gif");
    });

    test("a meme's image is held back until revealed too (#11230 invariant 7)", () => {
        const meme = {
            kind: "meme_fighter_content",
            url: "https://meme/full.png",
            width: 10,
            height: 10,
        } as Message["content"];
        expect(urls(true, false, meme)).not.toContain("https://meme/full.png");
        expect(urls(true, true, meme)).toContain("https://meme/full.png");
    });

    // 5a invariant 1: a click on a held tile reveals it rather than opening the full-size viewer
    test("an image or GIF is held in low bandwidth until revealed", () => {
        const media = (lowBandwidth: boolean, revealed: boolean) => ({
            lowBandwidth,
            revealed: () => revealed,
            url: (u: string | undefined) => u,
        });
        expect(mediaHeld(image, 42n, media(true, false))).toBe(true);
        expect(mediaHeld(gif, 42n, media(true, false))).toBe(true);
        expect(mediaHeld(gif, 42n, media(true, true))).toBe(false);
        expect(mediaHeld(image, 42n, media(false, false))).toBe(false);
    });
});

describe("composing a message with more fields", () => {
    test("keeps its getters live, and adds the fields", () => {
        let seconds = 0;
        const voice = {
            id: "m1",
            get progress() {
                return seconds / 10;
            },
        };

        const composed = withFields(voice, { id: "m2" });
        expect(composed.id).toBe("m2");
        expect(composed.progress).toBe(0);
        seconds = 5;
        expect(composed.progress).toBe(0.5);
    });

    test("doesn't change the message it's given", () => {
        const message = { id: "m1", menu: false };
        const composed = withFields(message, { menu: true });

        expect(composed.menu).toBe(true);
        expect(message.menu).toBe(false);
    });
});

describe("a conversation's context", () => {
    test("counts a thread's unread replies as the list of threads does, none unfollowed (pass 8)", () => {
        const chat = {
            kind: "channel",
            id: { kind: "channel", communityId: "c", channelId: 1 },
            membership: { latestThreads: [{ threadRootMessageIndex: 4, latestMessageIndex: 6 }] },
        } as ChatSummary;
        const asked: [number, number][] = [];
        const ctx = conversationContext({
            now: 1234,
            client: {
                displayName: () => "",
                getContentAsText: () => "",
                toShortTimeString: () => "",
                formatMessageDate: () => "",
                isChatReadOnly: () => false,
                unreadThreadMessageCount: (_, root, latest) => {
                    asked.push([root, latest]);
                    return latest - 4;
                },
                canonicalOrigin: () => "https://oc.app",
            },
            chat,
            me: "me",
            formatter: (key) => String(key),
            users: new Map(),
            userGroups: new Map(),
            communityMembers: new Map(),
            webhooks: new Map(),
            webhookIds: new Set<string>(),
            detailsLoaded: true,
            lowBandwidth: false,
            revealed: () => false,
            claimant: {
                previewingOrLapsed: false,
                diamond: false,
                lifetimeDiamond: false,
                streak: 0,
                chitEarned: 0,
                accountCreated: 0,
            },
            tokens: new Map(),
            rates: () => new Map(),
            face: (userId) => userId,
            threads: true,
            locale: "en",
            undeleting: () => false,
            deletion: () => undefined,
            twitchParent: undefined,
            proposalTopics: new Map(),
            proposalVotes: new Map(),
            bridgedUsers: new Map(),
            bridgeAvatarsUrl: "",
            dailyResult: () => ({
                verification: { kind: "pending" },
                drawable: true,
                offersPlay: false,
            }),
        });
        expect(ctx.unreadInThread(4)).toBe(2);
        expect(asked).toEqual([[4, 6]]);
        // a thread the chat doesn't list as followed
        expect(ctx.unreadInThread(5)).toBe(0);
        // #11517 invariant 1: the time the clock's next tick is worked out from, not one read here
        expect(ctx.now).toBe(1234);
    });

    test("shows a quote's mentions as the users' and user groups' @names", () => {
        const ctx = conversationContext({
            now: 0,
            client: {
                displayName: () => "",
                getContentAsText: () => "",
                toShortTimeString: () => "",
                formatMessageDate: () => "",
                isChatReadOnly: () => false,
                unreadThreadMessageCount: () => 0,
                canonicalOrigin: () => "https://oc.app",
            },
            chat: undefined,
            me: "me",
            formatter: (key) => String(key),
            users: new Map([["a1", { userId: "a1", username: "alice" } as UserSummary]]),
            userGroups: new Map([[7, { id: 7, name: "mods" } as UserGroupDetails]]),
            communityMembers: new Map(),
            webhooks: new Map(),
            webhookIds: new Set<string>(),
            detailsLoaded: true,
            lowBandwidth: false,
            revealed: () => false,
            claimant: {
                previewingOrLapsed: false,
                diamond: false,
                lifetimeDiamond: false,
                streak: 0,
                chitEarned: 0,
                accountCreated: 0,
            },
            tokens: new Map(),
            rates: () => new Map(),
            face: (userId) => userId,
            threads: true,
            locale: "en",
            undeleting: () => false,
            deletion: () => undefined,
            twitchParent: undefined,
            proposalTopics: new Map(),
            proposalVotes: new Map(),
            bridgedUsers: new Map(),
            bridgeAvatarsUrl: "",
            dailyResult: () => ({
                verification: { kind: "pending" },
                drawable: true,
                offersPlay: false,
            }),
        });
        expect(ctx.mentionsAsTyped("hi @UserId(a1), @UserGroup(7) and @UserId(zz)")).toBe(
            "hi @alice, @mods and @UserId(zz)",
        );
    });

    /**
     * Invariants: a message's avatar is its sender's photo; bots' and webhooks' as on desktop. No
     * one without a picture gets an identicon anywhere in v3, a relayed author included.
     */
    test("gives a sender's own picture: an avatar, a bot's, a webhook's, a relayed author's; none for a generated one", () => {
        const user = (userId: string, blobUrl?: string) =>
            ({ kind: "user", userId, username: userId, blobUrl }) as UserSummary;
        const users = new Map([
            ["alice", user("alice", "https://blobs/alice")],
            ["bob", user("bob", "data:image/svg+xml;base64,PHN2Zz4=")],
            ["bot", { ...user("bot", OPENCHAT_BOT_AVATAR_URL), kind: "bot" } as UserSummary],
        ]);
        const telegram = (id: string, photoId?: string): BridgedUserSummary => ({
            user: { kind: "telegram", profile: { id, displayName: `T${id}`, photoId } },
            updated: 0n,
        });
        const webhooks = new Map([
            [
                "hook",
                { id: "hook", name: "Hook", avatarUrl: "https://blobs/hook" } as WebhookDetails,
            ],
        ]);
        const ctx = conversationContext({
            now: 0,
            client: {
                displayName: () => "",
                getContentAsText: () => "",
                toShortTimeString: () => "",
                formatMessageDate: () => "",
                isChatReadOnly: () => false,
                unreadThreadMessageCount: () => 0,
                canonicalOrigin: () => "https://oc.app",
            },
            chat: undefined,
            me: "me",
            formatter: (key) => String(key),
            users,
            userGroups: new Map(),
            communityMembers: new Map(),
            webhooks,
            webhookIds: new Set<string>(["hook"]),
            detailsLoaded: true,
            lowBandwidth: false,
            revealed: () => false,
            claimant: {
                previewingOrLapsed: false,
                diamond: false,
                lifetimeDiamond: false,
                streak: 0,
                chitEarned: 0,
                accountCreated: 0,
            },
            tokens: new Map(),
            rates: () => new Map(),
            face: (userId) => userId,
            threads: true,
            locale: "en",
            undeleting: () => false,
            deletion: () => undefined,
            twitchParent: undefined,
            proposalTopics: new Map(),
            proposalVotes: new Map(),
            // a Telegram account with a photo, and one without
            bridgedUsers: new Map([
                ["telegram:1", telegram("1", "p1")],
                ["telegram:2", telegram("2")],
            ]),
            bridgeAvatarsUrl: "https://avatars",
            dailyResult: () => ({
                verification: { kind: "pending" },
                drawable: true,
                offersPlay: false,
            }),
        });
        const relayedFrom = (id: string) =>
            ctx.relayed({ kind: "bot", finalised: true, bridgedFrom: { kind: "telegram", id } });
        expect(relayedFrom("1")?.avatarUrl).toBe("https://avatars/telegram/1/p1.jpg");
        // without a photo, and while the profile loads: their swatch, not an identicon or the
        // unknown user's picture
        expect(relayedFrom("2")?.avatarUrl).toBeUndefined();
        expect(relayedFrom("3")?.avatarUrl).toBeUndefined();
        expect(ctx.avatar("alice")).toBe("https://blobs/alice");
        expect(ctx.avatar("bob")).toBeUndefined();
        expect(ctx.avatar("bot")).toBe(OPENCHAT_BOT_AVATAR_URL);
        expect(ctx.avatar("hook")).toBe("https://blobs/hook");
        expect(ctx.avatar("nobody")).toBeUndefined();
    });
});

describe("the cards the screen draws itself: report cards (L6c), price charts and games (#10806)", () => {
    const report = {
        kind: "moderation_report_content",
        reportIndex: 3n,
        chatId: { kind: "group_chat", groupId: "g" },
        threadRootMessageIndex: undefined,
        messageIndex: 1,
        messageId: 9n,
        sender: "bob",
        reporters: [],
        flaggedCategories: 0,
        classificationFailed: false,
        authorityReport: undefined,
        autoSanctioned: false,
        contentExcerpt: undefined,
        blobReferences: [],
        reportedAt: 0n,
        status: { kind: "pending" },
    };
    const reported = { kind: "reported_message_content", total: 1, reports: [] };
    const chart = { kind: "price_chart_content", title: "CHAT", series: [], sources: [] };
    const game = { kind: "mini_app_content", text: "Play chess" };

    test("are the screen's own kind, which the screen draws (#11201 invariants 1 and 2), with their words to fall back on (invariant 3)", () => {
        const drawn = screenDrawn("card");
        for (const content of [report, reported, chart, game]) {
            const shown = messageRow(
                message({ content: content as Message["content"] }),
                "sent",
                ctx,
            ).message;
            expect(shown).toMatchObject({ kind: "custom", customKind: content.kind, id: "42" });
            expect(drawn).toHaveProperty(content.kind, "card");
            expect("fallback" in shown && shown.fallback).toBeTruthy();
        }
    });
});

describe("what a message shows of others' messages and names (#11230)", () => {
    const photo = {
        kind: "image_content",
        width: 10,
        height: 10,
        mimeType: "image/jpeg",
        thumbnailData: "THUMB",
        blobUrl: "https://blob/full.jpg",
    } as Message["content"];

    test("invariant 2: a channel's members show by the name they go by in its community, a group's by their own", () => {
        const users = new Map([
            ["alice", { userId: "alice", username: "alice" } as UserSummary],
            ["bob", { userId: "bob", username: "bob" } as UserSummary],
        ]);
        const named = (chat: ChatSummary) =>
            conversationContext({
                now: 0,
                client: {
                    displayName: (user: UserSummary | undefined) => user?.username ?? "?",
                    isChatReadOnly: () => false,
                    canonicalOrigin: () => "",
                },
                chat,
                formatter: (key: string) => key,
                users,
                communityMembers: new Map([
                    ["alice", { displayName: "Captain" }],
                    ["bob", { displayName: undefined }],
                ]),
                webhooks: new Map(),
                webhookIds: new Set<string>(),
                detailsLoaded: true,
                userGroups: new Map(),
            } as unknown as Parameters<typeof conversationContext>[0]);
        const channelId = (communityId: string, id: number) =>
            ({ kind: "channel", communityId, channelId: id }) as const;
        const channel = named({ kind: "channel", id: channelId("c", 1) } as ChatSummary);
        expect(channel.userName("alice")).toBe("Captain");
        expect(channel.userName("bob")).toBe("bob");
        // a linked message's sender: in the same community, but not in another
        expect(channel.linkedUserName("alice", channelId("c", 2))).toBe("Captain");
        expect(channel.linkedUserName("alice", channelId("other", 1))).toBe("alice");
        const group = named({
            kind: "group_chat",
            id: { kind: "group_chat", groupId: "g" },
        } as ChatSummary);
        expect(group.userName("alice")).toBe("alice");
    });

    test("invariant 3: a reply whose original can't be loaded still shows as a reply", () => {
        const repliesTo = { kind: "raw_reply_context", eventIndex: 1 } as Message["repliesTo"];
        expect(messageRow(message({ repliesTo }), "sent", ctx).message).toMatchObject({
            quoteName: "unresolvedReply",
        });
    });

    test("invariant 5: a photo's tile falls back to its thumbnail", () => {
        const tile = mediaTile(photo as MediaContent, false, (u) => u);
        expect(tile.items[0]).toMatchObject({ src: "https://blob/full.jpg", fallback: "THUMB" });
    });

    test("invariant 6: a message the platform's moderators removed links to the rules, and no other", () => {
        const deleted = (deletedBy: string) =>
            message({ content: { kind: "deleted_content", deletedBy, timestamp: 1n } }).event;
        const said = {
            ...ctx,
            text: (key: ResourceKey) => `${key.key} ${JSON.stringify(key.params)}`,
        };
        const url = "/guidelines?section=3";
        expect(platformRemovalText(deleted(OPENCHAT_BOT_USER_ID), url, said)).toContain(url);
        expect(platformRemovalText(deleted("bob"), url, said)).toBeUndefined();
        const undeleting = { ...said, undeleting: () => true };
        expect(platformRemovalText(deleted(OPENCHAT_BOT_USER_ID), url, undeleting)).toBeUndefined();
    });
});

describe("the mark by a sender's name", () => {
    const mark = (senderContext: Message["senderContext"]) =>
        senderMark(message({ senderContext }).event, (key) => key);

    // #11213, #11233: a webhook can't pass for a person, nor for a bot
    test("a webhook's message is marked as a webhook's, a bot's as a bot's, a person's not at all", () => {
        expect(mark({ kind: "webhook" })).toEqual({
            botBadge: "ui.memberRow.webhook",
            botBadgeIcon: "webhook",
        });
        expect(mark({ kind: "bot", finalised: true })).toEqual({ botBadge: "bots.badge" });
        expect(mark(undefined)).toEqual({});
    });
});
