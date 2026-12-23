import type {
    ChatIdentifier,
    CryptocurrencyDetails,
    Message,
    MessageContent,
    ProposalContent,
    ProposalVoteOutcome,
    ReplyContext,
} from "@client";
import type { GroupMessage } from "@openchat/ui/src/lib/types";
import { describe, expect, test, vi } from "vitest";
import {
    bodyMarkdown,
    captionMarkdown,
    linkedFor,
    quoteFor,
    quoteTarget,
    retryFor,
    withHandlers,
    withResultPreview,
    type MessageHandlers,
} from "./messageHandlers";
import { createRawSnippet } from "svelte";
import type { MessageRow } from "./messageRow";
import { voteOnProposal } from "./proposalVote";
import type { VoicePlayer } from "./voicePlayer.svelte";

function msg(content: MessageContent): Message {
    return { messageId: 1n, messageIndex: 0, sender: "alice", content } as Message;
}

function row(message: GroupMessage): MessageRow {
    return { side: "received", senderName: "Alice", color: "violet", message };
}

function handlers(fields: Partial<MessageHandlers> = {}): MessageHandlers {
    return {
        openMedia: vi.fn(),
        openUrl: vi.fn(),
        claim: vi.fn(),
        claiming: () => false,
        vote: vi.fn(),
        download: vi.fn(),
        voice: {} as VoicePlayer,
        ...fields,
    };
}

describe("a message's controls", () => {
    test("a photo opens in the viewer", () => {
        const h = handlers();
        const m = msg({
            kind: "image_content",
            width: 1,
            height: 1,
            thumbnailData: "",
        } as MessageContent);
        const shown = withHandlers(row({ kind: "image", time: "", items: [] }), m, h, new Map());
        (shown as { onOpen: () => void }).onOpen();
        expect(h.openMedia).toHaveBeenCalledWith(m);
    });

    test("a video opens in the viewer, and its length shows once it's read (#11208 invariant 1)", () => {
        const h = handlers();
        const m = msg({
            kind: "video_content",
            videoData: { blobUrl: "https://bucket.raw.icp0.io/files/1" },
        } as MessageContent);
        const shown = withHandlers(row({ kind: "video", time: "", items: [] }), m, h, new Map());
        (shown as { onOpen: () => void }).onOpen();
        expect(h.openMedia).toHaveBeenCalledWith(m);
        // a getter, so the row needn't be made again when the length comes in
        expect(Object.getOwnPropertyDescriptor(shown, "duration")?.get).toBeDefined();
    });

    test("a poll's vote and a file's download go to the conversation", () => {
        const h = handlers();
        const content = { kind: "poll_content" } as MessageContent;
        const voted = withHandlers(
            row({ kind: "poll", time: "" } as GroupMessage),
            msg(content),
            h,
            new Map(),
        );
        (voted as { onVote: (next: number[]) => void }).onVote([1]);
        expect(h.vote).toHaveBeenCalledWith(expect.anything(), content, [1]);

        const file = { kind: "file_content", name: "a.txt" } as MessageContent;
        const shown = withHandlers(
            row({ kind: "file", time: "" } as GroupMessage),
            msg(file),
            h,
            new Map(),
        );
        (shown as { onDownload: () => void }).onDownload();
        expect(h.download).toHaveBeenCalledWith(file);
    });

    test("a prize win opens its transaction, as a transfer's card does", () => {
        const h = handlers();
        const content = {
            kind: "prize_winner_content",
            prizeMessageIndex: 1,
            transaction: { kind: "completed", ledger: "icp", blockIndex: 7n },
        } as MessageContent;
        const tokens = new Map([
            [
                "icp",
                {
                    transactionUrlFormat: "https://ledger/{transaction_index}",
                } as CryptocurrencyDetails,
            ],
        ]);
        const shown = withHandlers(
            row({ kind: "transfer", time: "" } as GroupMessage),
            msg(content),
            h,
            tokens,
        );
        (shown as { onOpen: () => void }).onOpen();
        expect(h.openUrl).toHaveBeenCalledWith("https://ledger/7");
    });

    // Invariant (#10837): Adopt sends an adopt vote and Reject a reject vote, once per press, for
    // the card's own proposal (wired as both trees' conversations wire it)
    test("Adopt sends an adopt vote and Reject a reject vote, once per press", () => {
        const send = vi.fn(async (): Promise<ProposalVoteOutcome> => ({ kind: "voted" }));
        const client = {
            voteOnProposal: send,
            tryGetNervousSystem: () => undefined,
            OcIdentityPrincipal: "me",
        };
        const chatId: ChatIdentifier = { kind: "group_chat", groupId: "g" };
        const content = {
            kind: "proposal_content",
            governanceCanisterId: "gov",
            proposal: { kind: "nns", id: 5n },
        } as ProposalContent;
        const card = withHandlers(
            row({ kind: "proposal", time: "", canVote: true } as GroupMessage),
            { ...msg(content), messageId: 9n, messageIndex: 3 },
            handlers({
                voteOnProposal: (m, c, adopt) => void voteOnProposal(client, chatId, m, c, adopt),
            }),
            new Map(),
        ) as { onVote: (side: "adopt" | "reject") => void };

        card.onVote("adopt");
        expect(send.mock.calls).toEqual([[chatId, 3, 9n, content, true]]);
        card.onVote("reject");
        expect(send.mock.calls).toEqual([
            [chatId, 3, 9n, content, true],
            [chatId, 3, 9n, content, false],
        ]);
    });

    test("a proposal's details go to the conversation; without a vote handler, no buttons", () => {
        const openProposal = vi.fn();
        const content = { kind: "proposal_content" } as MessageContent;
        const base = { kind: "proposal", time: "", canVote: true } as GroupMessage;
        const shown = withHandlers(
            row(base),
            msg(content),
            handlers({ voteOnProposal: vi.fn(), openProposal }),
            new Map(),
        ) as { onDetails: () => void };
        shown.onDetails();
        expect(openProposal).toHaveBeenCalledWith(content);
        expect(withHandlers(row(base), msg(content), handlers(), new Map())).toMatchObject({
            canVote: false,
        });
    });

    test("a swap offer has no button where the conversation takes no swaps", () => {
        const content = { kind: "p2p_swap_content" } as MessageContent;
        const base = { kind: "swap", time: "", canAct: true } as GroupMessage;
        const without = withHandlers(row(base), msg(content), handlers(), new Map());
        expect((without as { canAct: boolean }).canAct).toBe(false);
        const swap = vi.fn();
        const shown = withHandlers(row(base), msg(content), handlers({ swap }), new Map());
        expect((shown as { canAct: boolean }).canAct).toBe(true);
        (shown as { onAccept: () => void }).onAccept();
        expect(swap).toHaveBeenCalledWith(expect.anything(), content, "accept");
    });

    test("a prize claims through the conversation, and shows its claim on the way as it is now", () => {
        const inFlight = new Set<bigint>();
        const h = handlers({ claiming: (id) => inFlight.has(id) });
        const shown = withHandlers(
            row({ kind: "prize", time: "" } as GroupMessage),
            msg({ kind: "prize_content" } as MessageContent),
            h,
            new Map(),
        ) as { claiming: boolean; onClaim: (e: MouseEvent) => void };
        const click = {} as MouseEvent;
        shown.onClaim(click);
        expect(h.claim).toHaveBeenCalledWith(expect.anything(), click);
        // read each time, so the same row follows the claim
        expect(shown.claiming).toBe(false);
        inFlight.add(1n);
        expect(shown.claiming).toBe(true);
        inFlight.delete(1n);
        expect(shown.claiming).toBe(false);
    });

    test("a text message is shown as it is", () => {
        const message = { kind: "text", text: "hi", time: "" } as GroupMessage;
        const shown = withHandlers(
            row(message),
            msg({ kind: "text_content", text: "hi" }),
            handlers(),
            new Map(),
        );
        expect(shown).toBe(message);
    });
});

describe("a daily puzzle result's card (#10236)", () => {
    const content = { kind: "daily_result", gameId: "bridges" } as MessageContent;
    const card = (fields: object = {}) =>
        ({
            kind: "daily_result",
            time: "",
            title: "",
            stats: [],
            note: "",
            ...fields,
        }) as GroupMessage;

    test("its Play opens today's puzzle of its game; without the handler, no Play", () => {
        const playPuzzle = vi.fn();
        const shown = withHandlers(row(card()), msg(content), handlers({ playPuzzle }), new Map());
        (shown as { onPlay: () => void }).onPlay();
        expect(playPuzzle).toHaveBeenCalledWith("bridges");
        const without = withHandlers(row(card()), msg(content), handlers(), new Map());
        expect("onPlay" in without).toBe(false);
    });

    test("shows its grid where the board is drawn, and none in place of the newer app note", () => {
        const preview = createRawSnippet(() => ({ render: () => "<span></span>" }));
        expect(withResultPreview(card(), preview, true)).toMatchObject({ preview });
        expect("preview" in withResultPreview(card({ note: "newer" }), preview, false)).toBe(false);
        const text = { time: "", text: "hi" } as GroupMessage;
        expect(withResultPreview(text, preview, false)).toBe(text);
    });

    test("leaves out the grid's square where the layout can't be read (#10605 review)", () => {
        const preview = createRawSnippet(() => ({ render: () => "<span></span>" }));
        expect("preview" in withResultPreview(card(), preview, false)).toBe(false);
    });
});

describe("a failed message's Retry", () => {
    test("is a text bubble's line, a file, voice or media tile's button, and nothing else's", () => {
        const retry = () => undefined;
        expect(retryFor({ kind: "text", text: "", time: "" } as GroupMessage, retry)).toEqual({
            retryAction: retry,
        });
        expect(retryFor({ kind: "file", time: "" } as GroupMessage, retry)).toEqual({
            onRetry: retry,
        });
        expect(retryFor({ kind: "voice", time: "" } as GroupMessage, retry)).toEqual({
            onRetry: retry,
        });
        expect(retryFor({ kind: "poll", time: "" } as GroupMessage, retry)).toEqual({});
        expect(retryFor({ kind: "text", text: "", time: "" } as GroupMessage, undefined)).toEqual(
            {},
        );
    });
});

describe("a reply's quote, tapped", () => {
    const channel: ChatIdentifier = { kind: "channel", communityId: "c1", channelId: 9 };
    const dm: ChatIdentifier = { kind: "direct_chat", userId: "u1" };

    function reply(repliesTo: Partial<ReplyContext> & { kind: ReplyContext["kind"] }): Message {
        return {
            ...msg({ kind: "text_content", text: "yes" } as MessageContent),
            repliesTo,
        } as Message;
    }

    function quoting(chatId: ChatIdentifier, threadRootMessageIndex?: number, messageIndex = 41) {
        return reply({
            kind: "rehydrated_reply_context",
            messageIndex,
            sourceContext: { chatId, threadRootMessageIndex },
        } as Partial<ReplyContext> & { kind: "rehydrated_reply_context" });
    }

    test("goes to the quoted message in the chat, a channel's as a DM's", () => {
        expect(quoteTarget(quoting(channel), channel, "community")).toEqual({
            kind: "here",
            messageIndex: 41,
        });
        expect(quoteTarget(quoting(dm, undefined, 3), dm, "chats")).toEqual({
            kind: "here",
            messageIndex: 3,
        });
    });

    test("opens the chat or thread it's quoted from when that's elsewhere", () => {
        expect(quoteTarget(quoting(channel), dm, "chats")).toEqual({
            kind: "elsewhere",
            url: "/community/c1/channel/9/41",
        });
        expect(quoteTarget(quoting(channel, 7), channel, "community")).toEqual({
            kind: "elsewhere",
            url: "/community/c1/channel/9/7/41?open=true",
        });
    });

    test("in a thread, goes to a quoted reply in it, and opens the chat for a chat's message (4c)", () => {
        expect(quoteTarget(quoting(channel, 7), channel, "community", 7)).toEqual({
            kind: "here",
            messageIndex: 41,
        });
        expect(quoteTarget(quoting(channel), channel, "community", 7)).toEqual({
            kind: "elsewhere",
            url: "/community/c1/channel/9/41",
        });
        expect(quoteTarget(quoting(channel, 8), channel, "community", 7)).toEqual({
            kind: "elsewhere",
            url: "/community/c1/channel/9/8/41?open=true",
        });
    });

    test("has nowhere to go for a message that isn't a reply, or whose quote isn't loaded", () => {
        expect(
            quoteTarget(msg({ kind: "text_content", text: "hi" } as MessageContent), dm, "chats"),
        ).toBeUndefined();
        expect(quoteTarget(reply({ kind: "raw_reply_context" }), dm, "chats")).toBeUndefined();
    });

    // #11208: a linked message, tapped, goes to it, as a quote does
    test("a linked message opens the chat it's in, or is gone to when it's in this one", () => {
        const go = vi.fn();
        const linking: Pick<Message, "messagePreviews"> = {
            messagePreviews: [
                {
                    url: "https://oc.app/x",
                    chatId: channel,
                    threadRootMessageIndex: undefined,
                    message: msg({ kind: "text_content", text: "hi" } as MessageContent),
                },
            ],
        };
        linkedFor(linking, dm, "chats", undefined, go).onOpenLinked?.(0);
        expect(go).toHaveBeenLastCalledWith({
            kind: "elsewhere",
            url: "/community/c1/channel/9/0",
        });
        linkedFor(linking, channel, "community", undefined, go).onOpenLinked?.(0);
        expect(go).toHaveBeenLastCalledWith({ kind: "here", messageIndex: 0 });
    });

    test("is the reply's onQuote, whatever its kind; none without a target", () => {
        const go = vi.fn();
        const target = { kind: "here", messageIndex: 41 } as const;
        quoteFor(target, go).onQuote?.();
        expect(go).toHaveBeenCalledWith(target);
        expect(quoteFor(undefined, go)).toEqual({});
    });
});

describe("a text bubble's markdown", () => {
    const text = (t: string): GroupMessage => ({ kind: "text", text: t, time: "" });

    test("is a text message's own text, but for a lone native emoji, which the bubble shows large", () => {
        const content = { kind: "text_content", text: "**hi**" } as MessageContent;
        expect(bodyMarkdown(content, text("**hi**"))).toBe("**hi**");
        expect(bodyMarkdown({ kind: "text_content", text: "👍" }, text("👍"))).toBeUndefined();
    });

    test("is a worded kind's words (a reminder's notes, the referral card's link)", () => {
        const reminder = { kind: "message_reminder_content", reminderId: 1n } as MessageContent;
        expect(bodyMarkdown(reminder, text("⏰ due"))).toBe("⏰ due");
    });

    test("is none for any other kind", () => {
        expect(
            bodyMarkdown({ kind: "encrypted_content" } as MessageContent, text("x")),
        ).toBeUndefined();
    });
});

describe("a caption's markdown", () => {
    test("is the caption of a photo, video, GIF, file, voice message, transfer, prize or swap offer; none without one (#11230 invariant 1)", () => {
        const kinds = [
            "image_content",
            "video_content",
            "giphy_content",
            "file_content",
            "audio_content",
            "crypto_content",
            "prize_content",
            "p2p_swap_content",
        ];
        for (const kind of kinds) {
            const caption = "**hi** @UserId(a)";
            expect(captionMarkdown({ kind, caption } as MessageContent), kind).toBe(caption);
        }
        expect(captionMarkdown({ kind: "image_content" } as MessageContent)).toBeUndefined();
    });
});
