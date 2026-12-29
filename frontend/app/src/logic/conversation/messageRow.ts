import {
    BRIDGE_PLATFORM_NAMES,
    OPENCHAT_BOT_USER_ID,
    allowsVoteChange,
    bridgedAuthorAvatarUrl,
    bridgedAuthorName,
    bridgedFrom,
    bridgedUserKey,
    chatIdentifiersEqual,
    buildUsernameList,
    customEmojis,
    formatClock,
    formatFileSize,
    formatTokens,
    getConvertedBalances,
    i18nKey,
    isCriticalProposal,
    isCollapsedProposal,
    isDeletedWebhook,
    linkedAuthor,
    neuronLabel,
    ogPreviewCard,
    ownUserAvatarUrl,
    pollView,
    prizeView,
    referralLink,
    proposalOutcome,
    shouldShowAsMe,
    proposalTopicLabel,
    proposalVotePercent,
    proposalVoteStatus,
    reactionCustomEmoji,
    swapActions,
    swapLabels,
    swapTokens,
    toLongDatetimeString,
    twitchLiveThumbnailUrl,
    twitchPlayerUrl,
    twitchPoster,
    twitchWatchUrl,
    totalVotes,
    votesForAnswer,
    waveformLevels,
    type ChatEvent,
    type BridgePlatform,
    type BridgedUserSummary,
    type ChatIdentifier,
    type ChatSummary,
    type CustomEmoji,
    type CryptocurrencyContent,
    type CryptocurrencyDetails,
    type DailyResultContent,
    type DeletedContent,
    type EventWrapper,
    type FilteredProposals,
    type GiphyContent,
    type ImageContent,
    type Member,
    type MemeFighterContent,
    type Message,
    type MessageContent,
    type MessageFormatter,
    type OgPreview,
    type OpenChat,
    type P2PSwapContent,
    type P2PSwapContentInitial,
    type PollContent,
    type PrizeContent,
    type PrizeContentInitial,
    type PrizeReader,
    type PrizeWinnerContent,
    type ProposalContent,
    type ProposalVoteStatus,
    type ReadonlyMap,
    type ResourceKey,
    type SenderContext,
    type SwapTokens,
    type TokenExchangeRates,
    type ThreadSummary,
    type TipsReceived,
    type TwitchPlayerPreview,
    type UserLookup,
    type VideoContent,
    type WebhookDetails,
} from "@client";
import { interpolateNewUi } from "@i18n/i18n";
import type { GroupMessage, MediaCredit } from "@openchat/ui/src/lib/types";
import { gifCredit } from "@src/logic/composer/gifs";
import { formatConvertedValue } from "@src/logic/wallet/walletState.svelte";
import { getProxyAdjustedBlobUrl } from "@src/utils/media";
import { disableClaimPrizeFeature } from "@src/utils/features";
import { swatchFor, type Swatch } from "@src/logic/swatch";
import { findUser } from "@src/utils/user";
import { NamedNeurons } from "@src/stores/namedNeurons";
import { BRIDGE_PLATFORM_ICONS } from "@src/utils/bridgedAccounts";
import { threadUnreadCount } from "@src/logic/threads/threadRead";
import { typedMentions, type MentionLookups } from "./typedMentions";
import { linkPreviews } from "./linkPreview";
import { isRevealedDeleted } from "./messageOffer";
import { voterFaces } from "./pollVote";
import { expiryCountdown } from "./disappearing";
import { timeLeft } from "./timeLeft";
import { formatSolveTime, gameNameKey, tierKey } from "@src/logic/dailyPuzzle/dailyPuzzle.svelte";
import { cardNumbers, type CardVerification } from "@src/logic/dailyPuzzle/dailyResultCard";

// A conversation's messages to MessageGroup's messages, for every tree that shows them with the
// library (src/web's conversation, src/native's; src/web/DATA.md, Conversation). The timeline's
// other events are worded by logic/conversation/timelineEventText, as in the old trees. The
// client's lookups (names, text, dates) come in through ConversationContext (`conversationContext`
// makes it from the client and the stores' values), so the mapping stays pure.

export type SenderColor = Swatch;

/** A sender's swatch: the one their id has everywhere (`swatchFor`), their DM's row's too. */
export function senderColor(id: string): SenderColor {
    return swatchFor(id);
}

export type ConversationContext = {
    /** The signed-in user's id. */
    me: string;
    /** "You", in the app's language. */
    you: string;
    /** A user's name here: in a channel, the one they go by in its community (`communityMemberName`). */
    userName: (userId: string) => string;
    /** Who reacted, for a reaction chip's tooltip, as the old trees say it ("Alice, Bob and you";
     *  "You (click to remove)" when it's only the reader). */
    reactors: (userIds: Set<string>) => string;
    /** A message's content as text, in the app's language (for kinds not shown yet, and quotes). */
    contentText: (content: MessageContent) => string;
    /** A text shown as it is (a quote) with its mentions as the @names typed (`mentionsAsTyped`). */
    mentionsAsTyped: (text: string) => string;
    /** A message's time, as its bubble shows it. */
    time: (timestamp: bigint) => string;
    /** A date as the list shows it (a time today, else a short date). */
    date: (timestamp: bigint) => string;
    /** A date and time in full, as the old trees' deleted messages and event lines say it. */
    longDate: (timestamp: bigint | number) => string;
    /**
     * A day and time as the list's date pills name the day ("Today", "Yesterday", "Monday", else the
     * date) with the time: "Today at 14:32" (when a message was deleted).
     */
    dayAndTime: (timestamp: bigint) => string;
    /**
     * A revealed deleted message's deletion as the server has it (`deletionOf`, its content
     * having been revealed over it); none where the server's copy isn't deleted or loaded.
     */
    deletion: (messageId: bigint) => DeletedContent | undefined;
    /** How media shows: low bandwidth, and the media URL as this device fetches it. */
    media: MediaView;
    /** Whether the conversation is a DM. */
    direct: boolean;
    /** Whether the reader can only read it (suspended, previewing). */
    readonly: boolean;
    /** When the rows are made (ms), for how long a poll or prize has left. */
    now: number;
    /** What the reader holds that a prize's requirements ask about, and whether they're only previewing. */
    claimant: Omit<PrizeReader, "mine" | "direct" | "now">;
    /** A resource key in the app's language. */
    text: (key: ResourceKey) => string;
    /** A ledger's token as transfers show it; undefined for one the registry doesn't carry. */
    token: (ledger: string) => TransferToken | undefined;
    /** A swap offer's tokens as the registry has them, and whether it can be accepted (`swapTokens`). */
    swapTokens: (content: P2PSwapContent) => SwapTokens;
    /** The root (message index) of the thread open beside the conversation (the route's); none in a thread. */
    openThread: number | undefined;
    /** A user's face as the conversation shows it (their avatar's colour, a CSS background). */
    face: (userId: string) => string;
    /**
     * A sender's own picture, over their colour: a user's avatar, a bot's or a system user's fixed
     * picture, a webhook's own (ownUserAvatarUrl). None without one: their colour alone, as a
     * person without a picture shows their swatch everywhere in the new web UI (2026-11-10).
     */
    avatar: (userId: string) => string | undefined;
    /**
     * A thread's unread replies, by its root's index: as the list of threads counts them
     * (`threadUnreadCount`), none for a thread the reader doesn't follow.
     */
    unreadInThread: (threadRootMessageIndex: number) => number;
    /** Whether the view shows threads: without, a message has no thread link (no thread fields). */
    threads: boolean;
    /** Whether a deleted message is being undeleted (`undeletingMessagesStore`). */
    undeleting: (messageId: bigint) => boolean;
    /** The reader's own referral link, which the OpenChat bot's referral card gives them. */
    referralLink: string;
    /**
     * Where a Twitch link's player can play (`twitchPlayerParent`: this site, not framed by
     * another, not the native apps); none, and the link shows as a row linking to Twitch.
     */
    twitchParent: string | undefined;
    /** A proposals chat's names for its proposals' types (NNS topics, SNS actions). */
    proposalTopics: ReadonlyMap<number, string>;
    /** The reader's vote on a proposal this session (`proposalVotesStore`), on its way or counted. */
    proposalVote: (messageId: bigint) => ProposalVoteStatus | undefined;
    /** Whether a proposal shows collapsed (`isCollapsedProposal`): its type filtered out, or collapsed by the reader. */
    proposalCollapsed: (message: Message) => boolean;
    /** What a daily puzzle's result card shows that isn't in the message (`DailyResultView`). */
    dailyResult: (content: DailyResultContent) => DailyResultView;
    /**
     * Who a message a bridge bot relayed from another platform is shown as from (`RelayedAuthor`);
     * none for any other message.
     */
    relayed: (senderContext: SenderContext | undefined) => RelayedAuthor | undefined;
    /**
     * The name of a linked message's sender (`linkedQuotes`): as `userName` for one in this chat, and
     * without this chat's webhooks for one in another, whose webhooks aren't held.
     */
    linkedUserName: (userId: string, chatId: ChatIdentifier) => string;
};

/**
 * Who a message a bridge bot relayed is shown as from, as the old trees show it: the OpenChat user
 * who linked the account it came from (their name and picture), else the account's own profile,
 * with its platform's logo over the picture either way. Only its look follows the link: what the
 * reader can do with it (edit, delete) still goes by who sent it, the bridge bot (`messageOffer`).
 */
export type RelayedAuthor = {
    /** The OpenChat user who linked the account (`linkedAuthor`); none where no one has. */
    userId: string | undefined;
    /** The linked user's name, else the account's (`bridgedAuthorName`), else "A Telegram user". */
    name: string;
    avatarUrl: string | undefined;
    /** Whose colour it has: the linked user's, else the account's (by its `bridgedUserKey`). */
    colorId: string;
    platform: BridgePlatform;
};

/**
 * A daily puzzle result card's state beyond the message: its numbers as the results index has
 * them (`DailyResultVerifier`; the message's own are a claim, never shown), whether this build
 * draws its game, and whether it offers today's puzzle to play (`cardOffersPlay`).
 */
export type DailyResultView = {
    verification: CardVerification;
    drawable: boolean;
    offersPlay: boolean;
};

export type TransferToken = {
    symbol: string;
    logo: string;
    /** An amount (e8s) in whole tokens. */
    amount: (e8s: bigint) => string;
    /** An amount (e8s) in dollars, or empty without a rate. */
    usd: (e8s: bigint) => string;
};

export type MediaView = {
    lowBandwidth: boolean;
    /** Whether the reader asked to see this message's full-size media (low bandwidth). */
    revealed: (messageId: bigint) => boolean;
    url: (blobUrl: string | undefined) => string | undefined;
};

export type MessageStatus = "sending" | "sent" | "delivered" | "failed";

/** The ids of the messages queued for the connection, in each chat or thread (`queuedMessagesStore`). */
export type QueuedMessageIds = { values(): Iterable<ReadonlySet<bigint>> };

/**
 * Whether a message is queued: sent without a connection, it shows as sending, with no Retry,
 * until it goes once the app is back online (#10591). Message ids are unique, so any chat's will do.
 */
export function queuedMessage(queued: QueuedMessageIds, messageId: bigint): boolean {
    for (const ids of queued.values()) {
        if (ids.has(messageId)) return true;
    }
    return false;
}

/**
 * The old bubbles' ticks as the design's status: failed, still on its way (not yet accepted;
 * the old trees show a sent tick once it is, confirmed or not), read by the other person in a DM
 * ("delivered", the design's double tick), or sent.
 */
export function messageStatus(state: {
    failed: boolean;
    /** Failed only for want of a connection, and to be sent once it's back (`queuedMessage`). */
    queued?: boolean;
    accepted: boolean;
    readByThem: boolean;
}): MessageStatus {
    if (state.queued) return "sending";
    if (state.failed) return "failed";
    if (!state.accepted) return "sending";
    return state.readByThem ? "delivered" : "sent";
}

export type MessageRow = {
    side: "sent" | "received";
    senderName: string;
    color: SenderColor;
    /** The sender's own picture (ConversationContext's `avatar`), over `color`. */
    avatarUrl?: string;
    /** A relayed message's platform's logo, over the picture (`RelayedAuthor`). */
    avatarBadge?: { url: string; label: string };
    message: GroupMessage;
};

/**
 * Who a row shows a message as from: its sender, or for one a bridge bot relayed, whoever it's
 * relayed for (`RelayedAuthor`), on the reader's side when that's their own linked account
 * (`shouldShowAsMe`).
 */
export function rowSender(
    msg: Pick<Message, "sender" | "senderContext">,
    ctx: Pick<ConversationContext, "me" | "userName" | "avatar" | "relayed">,
): Omit<MessageRow, "message"> {
    const relayed = ctx.relayed(msg.senderContext);
    if (relayed === undefined) {
        return {
            side: msg.sender === ctx.me ? "sent" : "received",
            senderName: ctx.userName(msg.sender),
            color: senderColor(msg.sender),
            avatarUrl: ctx.avatar(msg.sender),
        };
    }
    return {
        side: shouldShowAsMe(msg.sender === ctx.me, relayed.userId, ctx.me) ? "sent" : "received",
        senderName: relayed.name,
        color: senderColor(relayed.colorId),
        avatarUrl: relayed.avatarUrl,
        avatarBadge: {
            url: BRIDGE_PLATFORM_ICONS[relayed.platform],
            label: BRIDGE_PLATFORM_NAMES[relayed.platform],
        },
    };
}

/**
 * Who a quote names as a quoted message's author: "You" for the reader's own (theirs, or relayed
 * from their linked account), whoever a relayed message is relayed for (`RelayedAuthor`), else its
 * sender (`name`, `userName` by default).
 */
export function quoteAuthor(
    senderId: string,
    senderContext: SenderContext | undefined,
    ctx: Pick<ConversationContext, "me" | "you" | "userName" | "relayed">,
    name: (userId: string) => string = ctx.userName,
): string {
    const relayed = ctx.relayed(senderContext);
    if (shouldShowAsMe(senderId === ctx.me, relayed?.userId, ctx.me)) return ctx.you;
    return relayed?.name ?? name(senderId);
}

type MediaKind = "image" | "video" | "gif";
type MediaTileItem = { src?: string; fallback?: string; w?: number; h?: number };
export type MediaContent = ImageContent | VideoContent | GiphyContent | MemeFighterContent;

export function isMedia(content: MessageContent): content is MediaContent {
    return (
        content.kind === "image_content" ||
        content.kind === "video_content" ||
        content.kind === "giphy_content" ||
        content.kind === "meme_fighter_content"
    );
}

/**
 * Whether an image's, GIF's or meme's full size is held back (low bandwidth, not yet revealed): its
 * tile doesn't get the full-size URL, and a click reveals it rather than opening the viewer (5a
 * invariant 1). Videos aren't held, as in the old trees.
 */
export function mediaHeld(content: MediaContent, messageId: bigint, media: MediaView): boolean {
    return content.kind !== "video_content" && media.lowBandwidth && !media.revealed(messageId);
}

const MEME_FALLBACK = "/assets/memefighter.svg";

/**
 * An image, video, GIF or meme as MediaMessage's tile. In low bandwidth an image's, GIF's or meme's
 * full-size URL isn't handed over until the reader asks for it (5a invariant 1): an image shows
 * its thumbnail, a meme its stand-in, a GIF nothing, until it's revealed. An image that fails to
 * load falls back to those too (`fallback`).
 */
export function mediaTile(
    content: MediaContent,
    hidden: boolean,
    url: MediaView["url"],
): {
    kind: MediaKind;
    items: MediaTileItem[];
    caption: string;
    credit?: MediaCredit;
} {
    switch (content.kind) {
        case "image_content":
            return {
                kind: "image",
                items: [
                    {
                        src: hidden ? content.thumbnailData : url(content.blobUrl),
                        fallback: content.thumbnailData,
                        w: content.width,
                        h: content.height,
                    },
                ],
                caption: content.caption ?? "",
            };
        case "meme_fighter_content":
            return {
                kind: "image",
                items: [
                    {
                        src: (!hidden && content.url) || MEME_FALLBACK,
                        fallback: MEME_FALLBACK,
                        w: content.width,
                        h: content.height,
                    },
                ],
                caption: "",
            };
        case "giphy_content":
            // the desktop rendition is a video; the tile is the GIF image
            return {
                kind: "gif",
                items: [
                    {
                        src: hidden ? undefined : content.mobile.url,
                        w: content.mobile.width,
                        h: content.mobile.height,
                    },
                ],
                caption: content.caption ?? "",
                credit: gifCredit(content),
            };
        case "video_content":
            return {
                kind: "video",
                items: [
                    {
                        src: url(content.imageData.blobUrl) ?? content.thumbnailData,
                        w: content.width,
                        h: content.height,
                    },
                ],
                caption: content.caption ?? "",
            };
    }
}

export type PreviewCard = NonNullable<Extract<GroupMessage, { kind?: "text" }>["previews"]>[number];

/**
 * A text message's link previews as cards: a landscape image on top, a square or tall one as a
 * thumbnail, as the old desktop lays them out. A card links only to an http(s) URL.
 */
export function previewCards(previews: OgPreview[]): PreviewCard[] {
    return previews.map((p) => {
        const card = ogPreviewCard(p);
        const image = card.image;
        return {
            url: card.href ?? "",
            domain: card.hostname,
            title: p.title,
            description: p.description,
            image: image?.url,
            imageBg: image === undefined ? null : undefined,
            size: card.sideBySide ? "compact" : "large",
        };
    });
}

export type PlayerProps = NonNullable<Extract<GroupMessage, { kind?: "text" }>["players"]>[number];

const TWITCH_LOGO = "/assets/twitch.svg";

/**
 * A Twitch link's player (PlayerCard), as the old trees' TwitchPlayer shows it: its poster's title
 * is the link's preview's, if the sender fetched one that says what it is, else where it's to
 * (`twitchPoster`); it plays here only where Twitch lets it (`twitchParent`), else it links to
 * Twitch. Unlike the old trees, a channel's poster is what it's streaming now
 * (`twitchLiveThumbnailUrl`), not its preview's image (the channel's avatar, and none at all when
 * the sender's preview fetch failed); a video or clip has no picture to show (Twitch gives a
 * preview fetch only its logo), so its poster is the black frame and its title.
 */
export function twitchPlayer(
    player: TwitchPlayerPreview,
    ctx: Pick<ConversationContext, "twitchParent" | "text">,
): PlayerProps {
    const poster = twitchPoster(player.embed, player.ogPreview);
    return {
        title: poster.title,
        image:
            player.embed.kind === "twitch_channel"
                ? twitchLiveThumbnailUrl(player.embed.login)
                : poster.image,
        src: ctx.twitchParent === undefined ? "" : twitchPlayerUrl(player.embed, ctx.twitchParent),
        href: twitchWatchUrl(player.embed),
        logo: TWITCH_LOGO,
        playLabel: ctx.text(i18nKey("twitch.play", { title: poster.title })),
        watchLabel: ctx.text(i18nKey("twitch.watchOnTwitch")),
    };
}

/** A message's text: a text message's own, and for other kinds (until they're built) their text. */
export function messageText(
    content: MessageContent,
    ctx: Pick<ConversationContext, "contentText">,
) {
    return content.kind === "text_content" ? content.text : ctx.contentText(content);
}

/**
 * A quoted message's text, as a reply's quote and the composer's reply or edit strip show it: as
 * it is, not as markdown, so its mentions show as the @names typed rather than `@UserId(…)`, as
 * the old trees' quotes (Markdown) show them. A copied message's text is this too
 * (`copyableMessageText`, which needs no ConversationContext).
 */
export function quoteText(
    content: MessageContent,
    ctx: Pick<ConversationContext, "contentText" | "mentionsAsTyped">,
): string {
    return ctx.mentionsAsTyped(messageText(content, ctx));
}

/**
 * Whether a run of messages shows its sender's name over it: once, at the run's start, in a group
 * or channel, the reader's own runs as well as others'; never in a DM.
 */
export function showsSenderName(runStart: boolean, direct: boolean): boolean {
    return runStart && !direct;
}

/**
 * Whether a message's sender shows the bot mark by their name: a bot's, not a message a bridge bot
 * relayed from another platform, whose author isn't a bot (the old trees' BotBadge).
 */
function sentByBot(msg: Pick<Message, "senderContext">): boolean {
    return msg.senderContext?.kind === "bot" && msg.senderContext.bridgedFrom === undefined;
}

/**
 * The mark by a message's sender's name, as MessageGroup takes it: a bot's (`sentByBot`) or a
 * webhook's, so neither passes for a person (the old trees' BotBadge). None for anyone else.
 */
export function senderMark(
    msg: Pick<Message, "senderContext">,
    text: (key: string) => string,
): { botBadge?: string; botBadgeIcon?: "bot" | "webhook" } {
    if (sentByBot(msg)) return { botBadge: text("bots.badge") };
    if (msg.senderContext?.kind === "webhook") {
        return { botBadge: text("ui.memberRow.webhook"), botBadgeIcon: "webhook" };
    }
    return {};
}

/**
 * The line over a bot's reply to a command, as the old trees' BotMessageContext says it: "@alice
 * used /poll". None for any other message.
 */
export function botByline(
    msg: Pick<Message, "senderContext">,
    ctx: Pick<ConversationContext, "text" | "mentionsAsTyped">,
): string | undefined {
    const command = msg.senderContext?.kind === "bot" ? msg.senderContext.command : undefined;
    if (command === undefined) return undefined;
    return ctx.text(
        i18nKey("bots.usedCommand", {
            user: ctx.mentionsAsTyped(`@UserId(${command.initiator})`),
            command: command.name,
        }),
    );
}

/**
 * A message's time as its bubble shows it, a disappearing one's after how long it has left ("5m
 * left · 14:32"), as "Edited" goes before it. A deleted message shows its time alone, as in the old
 * trees, and so does one not sent yet, whose time to go isn't known.
 */
function stampTime(
    evt: EventWrapper<Message>,
    status: MessageStatus,
    ctx: ConversationContext,
): string {
    const time = ctx.time(evt.timestamp);
    const counts =
        evt.event.content.kind !== "deleted_content" && status !== "failed" && status !== "sending";
    const left = counts ? expiryCountdown(evt, ctx.now) : "";
    return left === ""
        ? time
        : `${ctx.text(i18nKey("ui.swapOffer.timeLeft", { time: left }))} · ${time}`;
}

/**
 * A message as MessageGroup shows it, with its sender: a kind with a bubble of its own in it
 * (`kindMessage`), any other as a text bubble, with its text (`kindText` in the app's words, else
 * `contentText`).
 * A reply carries its quote whatever its kind.
 */
export function messageRow(
    evt: EventWrapper<Message>,
    status: MessageStatus,
    ctx: ConversationContext,
): MessageRow {
    const msg = evt.event;
    const mine = msg.sender === ctx.me;
    const links = linkPreviews(msg);
    // every kind shows the quote at its top, as the text bubble does
    const quote = replyQuote(msg.repliesTo, ctx);
    const sender = rowSender(msg, ctx);
    const revealed = revealedFields(msg, ctx);
    const kind = kindMessage(msg, status, ctx, {
        id: String(msg.messageId),
        time: stampTime(evt, status, ctx),
        deleted: false,
        ...revealed,
        reactions: reactionChips(msg.reactions, ctx),
        tips: tipChips(msg.tips, ctx),
        byline: botByline(msg, ctx),
        ...threadFields(msg, ctx),
        ...quote,
    });
    if (kind !== undefined) {
        return { ...sender, message: kind };
    }
    return {
        ...sender,
        message: {
            id: String(msg.messageId),
            kind: "text",
            // a bot still working on its reply: the typing dots
            typing: msg.content.kind === "bot_placeholder_content",
            byline: botByline(msg, ctx),
            text: kindText(msg.content, ctx) ?? messageText(msg.content, ctx),
            time: stampTime(evt, status, ctx),
            status,
            edited: showsEdited(msg),
            forwarded: msg.forwarded,
            deleted: msg.content.kind === "deleted_content",
            ...(msg.content.kind === "deleted_content"
                ? {
                      deletedText: deletedText(
                          msg.content,
                          mine,
                          ctx.undeleting(msg.messageId),
                          ctx,
                      ),
                      ...deletedInfo(msg.content, ctx),
                  }
                : revealed),
            reactions: reactionChips(msg.reactions, ctx),
            tips: tipChips(msg.tips, ctx),
            ...quote,
            ...threadFields(msg, ctx),
            previews: previewCards(links.cards),
            players: links.players.map((player) => twitchPlayer(player, ctx)),
            linked: linkedQuotes(msg, ctx),
        },
    };
}

/**
 * The OpenChat messages a message links to (`messagePreviews`, which the client fills in), each as
 * a quote in its card area, as the old trees' MessagePreview shows them: who wrote it (as a reply's
 * quote names them, `quoteAuthor`) and its text.
 */
export function linkedQuotes(
    msg: Pick<Message, "messagePreviews">,
    ctx: Pick<
        ConversationContext,
        "me" | "you" | "userName" | "relayed" | "linkedUserName" | "contentText" | "mentionsAsTyped"
    >,
): { name: string; text: string }[] {
    return msg.messagePreviews.map((p) => ({
        name: quoteAuthor(p.message.sender, p.message.senderContext, ctx, (userId) =>
            ctx.linkedUserName(userId, p.chatId),
        ),
        text: quoteText(p.message.content, ctx),
    }));
}

/**
 * Whether a message shows "Edited": a bot's message is edited as it's finalised, which isn't an edit
 * to show; a bridge bot sends its messages finalised, and edits one only to relay an edit.
 */
export function showsEdited(msg: Pick<Message, "edited" | "senderContext">): boolean {
    return (
        msg.edited &&
        (msg.senderContext?.kind !== "bot" ||
            !msg.senderContext.finalised ||
            bridgedFrom(msg.senderContext) !== undefined)
    );
}

/** A reply's quote: who wrote the quoted message ("You" for the reader's own) and its text. */
type QuoteFields = {
    quoteName: string | undefined;
    quoteText: string | undefined;
};

/**
 * What a reply's quote shows. A reply whose original can't be loaded still shows that it's one, with
 * the old trees' words for it (UnresolvedReply) in the author's place. No fields for a message that
 * isn't a reply.
 */
export function replyQuote(
    reply: Message["repliesTo"],
    ctx: Pick<
        ConversationContext,
        "me" | "you" | "userName" | "relayed" | "contentText" | "mentionsAsTyped" | "text"
    >,
): QuoteFields {
    switch (reply?.kind) {
        case undefined:
            return { quoteName: undefined, quoteText: undefined };
        case "raw_reply_context":
            return {
                quoteName: ctx.text(i18nKey("unresolvedReply")),
                quoteText: undefined,
            };
        case "rehydrated_reply_context":
            return {
                quoteName: quoteAuthor(reply.senderId, reply.senderContext, ctx),
                quoteText: quoteText(reply.content, ctx),
            };
    }
}

type KindBase = {
    id: string;
    time: string;
    deleted: false;
    revealed?: true;
    barNote?: string;
    byline?: string;
    deletedBy?: string;
    deletedAt?: string;
    /** Its tick (MessageStamp), on the kinds the reader can send. */
    status?: MessageStatus;
    reactions: GroupMessage["reactions"];
    tips: GroupMessage["tips"];
} & ThreadFields &
    QuoteFields;

/**
 * A message's reaction chips, the reader's own marked, with who reacted as each one's tooltip; a
 * custom emoji's (`@CE(code)`) shows its image, as the old trees' reactions do.
 */
export function reactionChips(
    reactions: Message["reactions"],
    ctx: Pick<ConversationContext, "me" | "reactors">,
    custom: globalThis.ReadonlyMap<string, CustomEmoji> = customEmojis,
): NonNullable<GroupMessage["reactions"]> {
    return reactions.map((r) => {
        const emoji = reactionCustomEmoji(r.reaction, custom);
        return {
            emoji: r.reaction,
            count: r.userIds.size,
            mine: r.userIds.has(ctx.me),
            label: ctx.reactors(r.userIds),
            ...(emoji === undefined ? {} : { url: emoji.url, name: `:${emoji.code}:` }),
        };
    });
}

/** What `tipChips` needs: who's reading, how people are named, and the tokens. */
export type TipChipContext = Pick<ConversationContext, "me" | "you" | "userName"> & {
    token: (ledger: string) => Pick<TransferToken, "symbol" | "logo" | "amount"> | undefined;
};

/**
 * Who tipped a message in one token, and how much each gave in whole tokens, as the old trees' tip
 * popover lists them ("You" for the reader).
 */
export function tippers(
    byUser: TipsReceived[string],
    amount: TransferToken["amount"],
    ctx: Pick<ConversationContext, "me" | "you" | "userName">,
): { userId: string; name: string; amount: string }[] {
    return Object.entries(byUser).map(([userId, e8s]) => ({
        userId,
        name: userId === ctx.me ? ctx.you : ctx.userName(userId),
        amount: amount(e8s),
    }));
}

/**
 * The tips a message got, a chip per token (its logo and the total), the reader's own marked, with
 * who tipped and how much as its tooltip (`tippers`), as the old trees' tip thumbnails sum them. A
 * token the registry doesn't carry has no chip. TODO(design): the design has no tips; they go before
 * the reactions.
 * The conversation's messages and the activity feed's tip rows both show these.
 */
export function tipChips(
    tips: TipsReceived,
    ctx: TipChipContext,
): NonNullable<GroupMessage["tips"]> {
    const chips: NonNullable<GroupMessage["tips"]> = [];
    for (const [ledger, byUser] of Object.entries(tips)) {
        const token = ctx.token(ledger);
        if (token === undefined || Object.keys(byUser).length === 0) continue;
        const total = Object.values(byUser).reduce((sum, amount) => sum + amount, 0n);
        chips.push({
            amount: token.amount(total),
            symbol: token.symbol,
            logo: `url("${token.logo}") center / cover`,
            // the chip tips again in its token (onTip hands it back)
            id: ledger,
            mine: ctx.me in byUser,
            label: tippers(byUser, token.amount, ctx)
                .map((t) => `${t.name} ${t.amount}`)
                .join(", "),
        });
    }
    return chips;
}

/**
 * A deleted message's placeholder: "You deleted this message" in your own bubble deleted by you,
 * else "This message was deleted" (who and when are in its popover, `deletedInfo`). While it's
 * being undeleted it says so, as the old trees do ("Undeleting message by …").
 */
export function deletedText(
    content: DeletedContent,
    mine: boolean,
    undeleting: boolean,
    ctx: Pick<ConversationContext, "me" | "userName" | "longDate" | "text">,
): string {
    if (undeleting) {
        return ctx.text(
            i18nKey("undeletingMessage", {
                username: ctx.userName(content.deletedBy),
                timestamp: ctx.longDate(content.timestamp),
            }),
        );
    }
    return ctx.text(
        i18nKey(
            mine && content.deletedBy === ctx.me ? "deletedMessage.mine" : "deletedMessage.theirs",
        ),
    );
}

/**
 * A revealed deleted message's mark (`isRevealedDeleted`): `revealed`, a bin in its ticks' place
 * (the old desktop's), whose popover says who deleted it and when, as the placeholder's did
 * (`deletedInfo`, as kept when revealed or the server's copy's: `ctx.deletion`), and "Deleted" in
 * its hover bar (`barNote`). None for any other message.
 */
export function revealedFields(
    msg: Pick<Message, "messageId" | "deleted" | "content">,
    ctx: Pick<ConversationContext, "me" | "userName" | "dayAndTime" | "text" | "deletion">,
): { revealed?: true; barNote?: string } & DeletedInfo {
    if (!isRevealedDeleted(msg)) return {};
    const deletion = ctx.deletion(msg.messageId);
    return {
        revealed: true,
        // its hover bar says so before its ⋯ (the user's decision of 2026-11-20)
        barNote: ctx.text(i18nKey("deletedMessage.label")),
        ...(deletion === undefined ? {} : deletedInfo(deletion, ctx)),
    };
}

/** Who deleted a message, as its placeholder's popover names them, and when. */
export type DeletedInfo = {
    /**
     * The popover's first line, whole, in the app's language: "Deleted by you", "Deleted by a
     * moderator" (the OpenChat bot's removal for breaking a platform rule), or "Deleted by Alice".
     */
    deletedBy?: string;
    /** "Today at 14:32". */
    deletedAt?: string;
};

/**
 * Who deleted a message and when, for its placeholder's popover: the reader, the OpenChat bot,
 * which removes messages for the platform's moderators ("a moderator"), or anyone else by their
 * name, each a whole sentence of its own, so every language words it in full; and the day and
 * time. Only what the message carries: none of either, no popover.
 */
export function deletedInfo(
    content: DeletedContent,
    ctx: Pick<ConversationContext, "me" | "userName" | "dayAndTime" | "text">,
): DeletedInfo {
    const info: DeletedInfo = {};
    const by = content.deletedBy;
    if (by === ctx.me) info.deletedBy = ctx.text(i18nKey("deletedMessage.byYou"));
    else if (by === OPENCHAT_BOT_USER_ID)
        info.deletedBy = ctx.text(i18nKey("deletedMessage.byModerator"));
    else if (by !== "")
        info.deletedBy = ctx.text(i18nKey("deletedMessage.by", { name: ctx.userName(by) }));
    if (content.timestamp > 0n) info.deletedAt = ctx.dayAndTime(content.timestamp);
    return info;
}

/**
 * The words (markdown) for a message the platform's moderators removed (the OpenChat bot's removal
 * for breaking a platform rule), with a link to the rules (`rulesUrl`, as the tree reaches them), as
 * the old trees' DeletedContent has them. None for a message anyone else deleted, or while it's
 * being undeleted, which its placeholder says (`deletedText`).
 */
export function platformRemovalText(
    msg: Pick<Message, "messageId" | "content">,
    rulesUrl: string,
    ctx: Pick<ConversationContext, "userName" | "longDate" | "text" | "undeleting">,
): string | undefined {
    const content = msg.content;
    if (content.kind !== "deleted_content" || content.deletedBy !== OPENCHAT_BOT_USER_ID) {
        return undefined;
    }
    if (ctx.undeleting(msg.messageId)) return undefined;
    return ctx.text(
        i18nKey("messageDeletedByOpenChatBot", {
            username: ctx.userName(content.deletedBy),
            timestamp: ctx.longDate(content.timestamp),
            rules: rulesUrl,
        }),
    );
}

/** The kinds `kindText` words, shown as a text bubble with their text as markdown. */
const WORDED_KINDS: ReadonlySet<MessageContent["kind"]> = new Set<MessageContent["kind"]>([
    "blocked_content",
    "restricted_content",
    "unsupported_content",
    "placeholder_content",
    "message_reminder_created_content",
    "message_reminder_content",
    "user_referral_card",
]);

/** Whether a message's kind shows as a text bubble with the words `kindText` gives it. */
export function isWordedKind(content: MessageContent): boolean {
    return WORDED_KINDS.has(content.kind);
}

/**
 * A kind that has no bubble of its own, in the old trees' words (they show it as a line of text):
 * a hidden message, one this version can't show, a placeholder, a reminder (with its notes), the
 * referral card (with the reader's link). Undefined for every other kind.
 * TODO(design): none of these is in the design.
 */
export function kindText(
    content: MessageContent,
    ctx: Pick<ConversationContext, "text" | "longDate" | "referralLink">,
): string | undefined {
    const withNotes = (line: string, notes: string | undefined) =>
        notes === undefined || notes.trim() === "" ? line : `${line}\n\n${notes}`;
    switch (content.kind) {
        case "blocked_content":
            return ctx.text(i18nKey("messageBlocked"));
        case "restricted_content":
            return ctx.text(i18nKey("appStore.messageNotAvailable"));
        case "unsupported_content":
            return ctx.text(i18nKey("messageUnsupported"));
        case "placeholder_content":
            return ctx.text(i18nKey("placeholderContent"));
        case "message_reminder_created_content":
            // a cancelled reminder promises nothing: the timeline folds it away with the
            // deleted messages (groupEvents' messageIsHidden), as the old trees; anywhere else
            // it shows its notes alone, as before 5a
            if (content.hidden) return content.notes ?? "";
            return withNotes(
                `⏰ ${ctx.text(i18nKey("reminders.remindAt", { datetime: ctx.longDate(content.remindAt) }))}`,
                content.notes,
            );
        case "message_reminder_content":
            return withNotes(`⏰ ${ctx.text(i18nKey("reminders.youAsked"))}`, content.notes);
        case "user_referral_card":
            return [
                ctx.text(i18nKey("referralHeader")),
                ctx.text(i18nKey("userReferralMessage")),
                ctx.referralLink,
            ].join("\n\n");
        default:
            return undefined;
    }
}

/**
 * A message's thread as its link under it (design pass 8), whatever its kind: on the thread's root
 * message, the one that started it.
 */
export type ThreadFields = {
    threadCount: number;
    threadLastAt: string | undefined;
    /** Up to three of those in the thread, as their avatars are in the conversation (`threadFaces`). */
    threadFaces: string[];
    /** Its unread replies (`unreadInThread`): "· N new". */
    threadNew: number;
    /** It's the thread open beside the conversation. */
    threadActive: boolean;
};

/** The most faces a thread link shows (pass 8). */
const THREAD_FACES = 3;

/** Whether the message's thread is the one open beside the conversation (`openThread`). */
export function isOpenThread(msg: Message, openThread: number | undefined): boolean {
    return msg.thread !== undefined && msg.messageIndex === openThread;
}

/**
 * The faces a thread's link shows (up to three of those in it), each as their avatar is in the
 * conversation: their own picture (`avatar`, an image URL) where they have one, as the old trees'
 * thread summary shows it, else their colour (`face`).
 */
export function threadFaces(
    thread: ThreadSummary,
    ctx: Pick<ConversationContext, "face" | "avatar">,
): string[] {
    return [...thread.participantIds]
        .slice(0, THREAD_FACES)
        .map((userId) => ctx.avatar(userId) ?? ctx.face(userId));
}

/**
 * A message's thread: how many replies, when the last came, who's in it (`threadFaces`), how many
 * replies are unread and whether it's the one open. None without a thread, or in a view that
 * shows no threads (`threads`).
 */
export function threadFields(
    msg: Message,
    ctx: Pick<
        ConversationContext,
        "date" | "openThread" | "face" | "avatar" | "unreadInThread" | "threads"
    >,
): ThreadFields {
    const thread = ctx.threads ? msg.thread : undefined;
    return {
        threadCount: thread?.numberOfReplies ?? 0,
        threadLastAt: thread === undefined ? undefined : ctx.date(thread.latestEventTimestamp),
        threadFaces: thread === undefined ? [] : threadFaces(thread, ctx),
        threadNew: thread === undefined ? 0 : ctx.unreadInThread(msg.messageIndex),
        threadActive: thread !== undefined && isOpenThread(msg, ctx.openThread),
    };
}

/**
 * The kinds the library leaves to the screen: the moderation channel's report cards, a bot's price
 * chart and its game (L6c, #10806, #11014, #11201).
 */
type ScreenDrawnKind = Extract<
    MessageContent["kind"],
    | "moderation_report_content"
    | "reported_message_content"
    | "price_chart_content"
    | "mini_app_content"
>;

/** MessageGroup's `customContent`, with what draws every one of those kinds. */
export function screenDrawn<T>(draw: T): Record<ScreenDrawnKind, T> {
    return {
        moderation_report_content: draw,
        reported_message_content: draw,
        price_chart_content: draw,
        mini_app_content: draw,
    };
}

/**
 * A message of a kind with its own bubble (media, voice, file); undefined for one shown as text.
 * Every kind the reader can send shows its status's tick (a failed upload, media, voice or file,
 * shows its failure instead, with Retry: `retryFor`), and an uploaded kind whether its caption was
 * edited. A voice message's playing state is the screen's, so it starts here at rest.
 */
function kindMessage(
    msg: Message,
    status: MessageStatus,
    ctx: ConversationContext,
    kindBase: KindBase,
): GroupMessage | undefined {
    const content = msg.content;
    const base = { ...kindBase, status };
    // an uploaded kind's bubble shows a failed send itself, in place of its tick
    const upload = status === "failed" ? { state: "failed" as const } : null;
    const uploaded = {
        ...kindBase,
        status: status === "failed" ? null : status,
        upload,
        edited: showsEdited(msg),
    };
    if (isMedia(content)) {
        const hidden = mediaHeld(content, msg.messageId, ctx.media);
        return {
            ...uploaded,
            ...mediaTile(content, hidden, ctx.media.url),
            held: hidden,
        };
    }
    switch (content.kind) {
        case "audio_content":
            return {
                ...uploaded,
                kind: "voice",
                levels: waveformLevels(content.samples),
                progress: 0,
                elapsed: formatClock(0),
                total: formatClock(Number(content.durationMs) / 1000),
                caption: content.caption ?? "",
            };
        case "crypto_content":
            return transferMessage(msg.sender, content, ctx, base);
        case "poll_content":
            return pollMessage(msg.sender, content, ctx, base);
        case "prize_content":
            return prizeMessage(msg.sender, content, ctx, base);
        case "prize_winner_content":
            return prizeWinnerMessage(content, ctx, base);
        case "prize_content_initial":
            // still on its way: the card as it will land; a failed one stays text, which says so
            return status === "failed"
                ? undefined
                : prizeMessage(msg.sender, sendingPrize(content), ctx, base, true);
        case "p2p_swap_content":
            return swapMessage(msg.sender, content, ctx, base);
        case "proposal_content":
            // never the reader's own, so no tick
            return proposalMessage(msg, content, ctx, kindBase);
        case "p2p_swap_content_initial":
            // still on its way: the card as it will land; a failed one stays text, which says so
            return status === "failed"
                ? undefined
                : swapMessage(msg.sender, sendingSwap(content, ctx.now), ctx, base, true);
        case "daily_result":
            return dailyResultMessage(content, ctx, base);
        case "moderation_report_content":
        case "reported_message_content":
        case "price_chart_content":
        case "mini_app_content":
            // drawn by the screen itself (`screenDrawn`), or where it doesn't, its words in a text
            // bubble
            return {
                ...kindBase,
                kind: "custom",
                customKind: content.kind,
                fallback: messageText(content, ctx),
            };
        case "file_content":
            return {
                ...uploaded,
                kind: "file",
                fileName: content.name,
                size: formatFileSize(content.fileSize),
                caption: content.caption ?? "",
            };
    }
    return undefined;
}

/**
 * A daily puzzle's result card (the old trees' DailyResultContent): the puzzle's number, its game
 * and tier, and the time, hints and streak the results index holds for it ("–" until it's
 * answered, and for a result it doesn't hold: #9332 invariant 44); Play while it's today's
 * puzzle and the reader hasn't solved it, or a note in its place for a game this build can't draw.
 */
export function dailyResultMessage(
    content: DailyResultContent,
    ctx: Pick<ConversationContext, "dailyResult" | "text">,
    base: KindBase,
): GroupMessage {
    const view = ctx.dailyResult(content);
    const numbers = cardNumbers(view.verification);
    const label = (key: string) => ctx.text(i18nKey(key));
    const unknown = "–";
    const game = label(gameNameKey(content.gameId));
    return {
        ...base,
        kind: "daily_result",
        title: ctx.text(i18nKey("dailyPuzzle.number", { number: content.number })),
        subtitle: content.tier === undefined ? game : `${game} · ${label(tierKey(content.tier))}`,
        stats: [
            {
                value: numbers === undefined ? unknown : formatSolveTime(numbers.solveTimeMs),
                label: label("dailyPuzzle.card.time"),
                mono: true,
            },
            {
                value: numbers === undefined ? unknown : String(numbers.hintsUsed),
                label: label("dailyPuzzle.card.hints"),
            },
            {
                value: numbers === undefined ? unknown : String(numbers.streak),
                label: label("dailyPuzzle.card.dayStreak"),
            },
        ],
        verification: view.verification.kind,
        verifiedLabel: label("dailyPuzzle.verified"),
        unverifiedLabel: label("dailyPuzzle.unverified"),
        note: view.drawable ? "" : label("dailyPuzzle.needsNewerApp"),
        playLabel: view.drawable && view.offersPlay ? label("dailyPuzzle.play") : "",
        caption: content.caption ?? "",
    };
}

/**
 * A transfer's card: + for the reader's own receipt, − for their own send, no sign between two
 * others; outside a DM it says who got it unless that's the reader. A failed transfer, or one in a
 * ledger the registry doesn't carry, shows as text (nothing about its amount can be trusted).
 */
function transferMessage(
    sender: string,
    content: CryptocurrencyContent,
    ctx: ConversationContext,
    base: KindBase,
): GroupMessage | undefined {
    const transfer = content.transfer;
    if (transfer.kind === "failed") return undefined;
    const token = ctx.token(transfer.ledger);
    if (token === undefined) return undefined;
    const direction = transfer.recipient === ctx.me ? "in" : sender === ctx.me ? "out" : "other";
    return {
        ...base,
        kind: "transfer",
        amount: token.amount(transfer.amountE8s),
        symbol: token.symbol,
        mark: "",
        gradient: `url("${token.logo}") center / cover`,
        usd: token.usd(transfer.amountE8s),
        direction,
        recipient: ctx.direct || direction === "in" ? undefined : ctx.userName(transfer.recipient),
        caption: content.caption ?? "",
    };
}

/**
 * A prize's win (the thread under a prize gets one per winner) as a transfer's card: + for the
 * reader's own, no sign for someone else's, saying who won what as the old trees do (without their
 * bold). One in a ledger the registry doesn't carry shows as text.
 * TODO(design): the design has no prize win; the old trees' was a spinning coin over its line.
 */
function prizeWinnerMessage(
    content: PrizeWinnerContent,
    ctx: ConversationContext,
    base: KindBase,
): GroupMessage | undefined {
    const transfer = content.transaction;
    const token = ctx.token(transfer.ledger);
    if (token === undefined) return undefined;
    const mine = transfer.recipient === ctx.me;
    const amount = token.amount(transfer.amountE8s);
    return {
        ...base,
        kind: "transfer",
        amount,
        symbol: token.symbol,
        mark: "",
        gradient: `url("${token.logo}") center / cover`,
        usd: token.usd(transfer.amountE8s),
        direction: mine ? "in" : "other",
        caption: ctx
            .text(
                i18nKey("prizes.winner", {
                    recipient: mine ? ctx.you : ctx.userName(transfer.recipient),
                    amount,
                    token: token.symbol,
                }),
            )
            .replaceAll("**", ""),
    };
}

/** How long a poll has left ("45m"), "" for one with no end. Rows key on it (`RowCache`). */
export function pollTimeLeft(content: PollContent, now: number): string {
    const end = content.config.endDate;
    return end === undefined ? "" : timeLeft(Number(end) - now);
}

/**
 * A poll's card. It's locked when it can't be voted on (5a invariant 4, `pollView`), and its counts
 * show only when the poll lets the reader see them.
 */
function pollMessage(
    sender: string,
    content: PollContent,
    ctx: ConversationContext,
    base: KindBase,
): GroupMessage {
    const config = content.config;
    const view = pollView(content, {
        me: ctx.me,
        sender,
        direct: ctx.direct,
        readonly: ctx.readonly,
    });
    return {
        ...base,
        kind: "poll",
        question: config.text ?? "",
        options: config.options.map((label, i) => ({
            label,
            votes: votesForAnswer(content, i),
            voters: voterFaces(content, i, view.showVotes, ctx),
        })),
        multiple: config.allowMultipleVotesPerUser,
        publicVotes: !config.anonymous,
        canChange: allowsVoteChange(config),
        closed: content.ended,
        endsIn: pollTimeLeft(content, ctx.now),
        myVotes: content.votes.user,
        readonly: view.cannotVote,
        showResults: view.showVotes,
        resultsAtEnd: view.resultsAtEnd,
        totalVotes: totalVotes(content),
    };
}

/**
 * A governance proposal's card, as the old trees show it: its type and proposer (a known team's
 * neuron by name), whether it's critical, its tally against the share it needs to pass when voting
 * ends (`minYesPercentageOfTotal`) and to pass at once (`minYesPercentageOfExercised`), how long
 * voting has left, and the reader's vote (cast this session, else the proposal's own). Adopt and
 * Reject until its deadline, whatever its outcome (`proposalVoting`), while the reader hasn't voted
 * and the chat isn't read-only, as the old cards. Its summary and payload open from the card (Read
 * summary, the screen's dialog or sheet), and in full on its page (Proposal details).
 */
function proposalMessage(
    msg: Message,
    content: ProposalContent,
    ctx: ConversationContext,
    base: KindBase,
): GroupMessage {
    const proposal = content.proposal;
    const vote = proposalVoteStatus(ctx.proposalVote(msg.messageId), content.myVote);
    const outcome = proposalOutcome(proposal.status);
    const { open, left } = proposalVoting(proposal.deadline, ctx.now);
    return {
        ...base,
        kind: "proposal",
        title: proposal.title,
        topic: proposalTopicLabel(content, ctx.proposalTopics),
        proposer: neuronLabel(proposal.proposer, NamedNeurons),
        critical: isCriticalProposal(proposal),
        state: outcome,
        adopt: proposalVotePercent(proposal.tally.yes, proposal.tally),
        reject: proposalVotePercent(proposal.tally.no, proposal.tally),
        softThreshold: proposal.minYesPercentageOfTotal,
        hardThreshold: proposal.minYesPercentageOfExercised,
        when: open
            ? `${ctx.text(i18nKey("proposal.votingPeriodRemaining"))}: ${left}`
            : ctx.text(i18nKey("proposal.votingPeriodEnded")),
        myVote:
            vote === undefined
                ? null
                : vote === "adopted" || vote === "adopting"
                  ? "adopt"
                  : "reject",
        canVote: open && vote === undefined && !ctx.readonly,
        collapsed: ctx.proposalCollapsed(msg),
        expandLabel: ctx.text(i18nKey("expand")),
    };
}

/**
 * A prize's card: Claim only where `prizeView` offers it (not the sender's, not in a DM, not once
 * claimed, ended or all taken, not to a reader who misses a requirement, not in an app store
 * build). One in a ledger the registry doesn't carry shows as text.
 */
function prizeMessage(
    sender: string,
    content: PrizeContent,
    ctx: ConversationContext,
    base: KindBase,
    sending = false,
): GroupMessage | undefined {
    const token = ctx.token(content.ledger);
    if (token === undefined) return undefined;
    const view = prizeView(content, {
        ...ctx.claimant,
        mine: sender === ctx.me,
        direct: ctx.direct,
        now: ctx.now,
    });
    const countdown = prizeCountdown(content.endDate, ctx.now);
    return {
        ...base,
        kind: "prize",
        token: { symbol: token.symbol, mark: "", gradient: `url("${token.logo}") center / cover` },
        winners: content.prizesRemaining + content.prizesPending + content.winnerCount,
        claimed: content.winnerCount,
        endsIn: countdown.endsIn,
        endingSoon: countdown.endingSoon,
        gates: view.gates.map((g) => ({ label: ctx.text(g.label), met: g.met })),
        state: view.claimedByYou ? "claimed" : view.finished ? "ended" : "open",
        canClaim: view.canClaim && !sending && !disableClaimPrizeFeature,
        sending,
        note: content.caption ?? "",
    };
}

/**
 * How long a prize has left ("3d", "5h", "12m"; "" once it's over, when it no longer offers Claim)
 * and whether that's under an hour. Rows key on it (`RowCache`), and the screen makes its rows'
 * context again while a prize runs (`nextClockTick`), so a card's countdown keeps up and Claim goes
 * at its end.
 */
export function prizeCountdown(
    endDate: bigint,
    now: number,
): { endsIn: string; endingSoon: boolean } {
    const left = Number(endDate) - now;
    return left > 0
        ? { endsIn: timeLeft(left), endingSoon: left < 3_600_000 }
        : { endsIn: "", endingSoon: true };
}

/** A prize still being sent, as it will land: every prize left, none claimed yet. */
export function sendingPrize(content: PrizeContentInitial): PrizeContent {
    return {
        kind: "prize_content",
        prizesRemaining: content.prizes.length,
        prizesPending: 0,
        winnerCount: 0,
        userIsWinner: false,
        diamondOnly: content.diamondOnly,
        lifetimeDiamondOnly: content.lifetimeDiamondOnly,
        uniquePersonOnly: content.uniquePersonOnly,
        streakOnly: content.streakOnly,
        minChitEarned: content.minChitEarned,
        minAccountAgeMs: content.minAccountAgeMs || undefined,
        token: content.transfer.token,
        ledger: content.transfer.ledger,
        endDate: content.endDate,
        caption: content.caption,
    };
}

/**
 * A swap offer's card, read from the reader's side: what they'd pay on top (the sender pays token0,
 * anyone else token1), what they'd get below. Cancel for its sender and Accept for anyone else only
 * while it's open and the chat isn't read-only (`swapActions`); once taken it says how far it got
 * (`swapLabels`). One with a token the registry doesn't carry shows as text. Its amounts and
 * symbols are the registry's for the offer's ledgers, never the message's own, and one whose tokens
 * aren't the registry's (`swapTokens`) has no Accept.
 */
function swapMessage(
    sender: string,
    content: P2PSwapContent,
    ctx: ConversationContext,
    base: KindBase,
    sending = false,
): GroupMessage | undefined {
    const token0 = ctx.token(content.token0.ledger);
    const token1 = ctx.token(content.token1.ledger);
    if (token0 === undefined || token1 === undefined) return undefined;
    const mine = sender === ctx.me;
    const labels = swapLabels(content, { me: ctx.me, mine });
    const { canAccept, canCancel } = swapActions(
        content,
        { mine, now: ctx.now, readonly: ctx.readonly },
        ctx.swapTokens(content),
    );
    const leg = (token: TransferToken, amount: bigint) => ({
        amount: token.amount(amount),
        symbol: token.symbol,
        mark: "",
        gradient: `url("${token.logo}") center / cover`,
        usd: token.usd(amount),
    });
    const zero = leg(token0, content.token0Amount);
    const one = leg(token1, content.token1Amount);
    const status = content.status.kind;
    const expiresIn = swapTimeLeft(content, ctx.now);
    const state =
        status === "p2p_swap_open"
            ? expiresIn !== ""
                ? "open"
                : "expired"
            : status === "p2p_swap_cancelled"
              ? "cancelled"
              : status === "p2p_swap_expired"
                ? "expired"
                : status === "p2p_swap_completed"
                  ? "done"
                  : "pending";
    const doneKey =
        state === "done" && !labels.takenByYou && !mine
            ? "p2pSwap.accepted"
            : labels.buttonLabelKey;
    return {
        ...base,
        kind: "swap",
        give: mine ? zero : one,
        get: mine ? one : zero,
        state,
        expiresIn,
        doneText: ctx.text(i18nKey(doneKey)),
        caption: content.caption ?? "",
        canAct: (canAccept || canCancel) && !sending,
        sending,
    };
}

/**
 * How long an open swap offer has left ("3d", "5h", "12m"; "" once it's run out or is no longer
 * open). Rows key on it (`RowCache`) and the conversation's clock ticks while it runs
 * (`nextClockTick`), so its countdown keeps up and Accept and Cancel go as it runs out.
 */
export function swapTimeLeft(
    content: Pick<P2PSwapContent, "status" | "expiresAt">,
    now: number,
): string {
    const left = Number(content.expiresAt) - now;
    return content.status.kind === "p2p_swap_open" && left > 0 ? timeLeft(left) : "";
}

/** A swap offer still being sent, as it will land: open, for as long as it was given from now. */
export function sendingSwap(content: P2PSwapContentInitial, now: number): P2PSwapContent {
    return {
        kind: "p2p_swap_content",
        token0: content.token0,
        token1: content.token1,
        token0Amount: content.token0Amount,
        token1Amount: content.token1Amount,
        caption: content.caption,
        expiresAt: BigInt(now) + content.expiresIn,
        status: { kind: "p2p_swap_open" },
        swapId: 0,
        token0TxnIn: 0n,
    };
}

/**
 * Whether a proposal can still be voted on, and how long it has left ("3d", "5h", "12m"): until its
 * deadline, whatever its outcome, as the old cards (the NNS keeps voting open after a proposal is
 * decided early, for the voting rewards). Rows key on it (`RowCache`), and a proposals chat's
 * screen makes its rows' context again every minute (`PROPOSAL_CLOCK_MS`), so a card stops
 * offering a vote at its deadline and its countdown keeps up.
 */
export function proposalVoting(deadline: number, now: number): { open: boolean; left: string } {
    const ms = deadline - now;
    return ms > 0 ? { open: true, left: timeLeft(ms) } : { open: false, left: "" };
}

/** How often a proposals chat's rows' context is made again, for its cards' deadlines. */
export const PROPOSAL_CLOCK_MS = 60_000;

/**
 * How long until a conversation's rows' context is next made again (ms), for its cards' clocks:
 * every minute (`PROPOSAL_CLOCK_MS`) in a proposals chat or while one of its polls, prizes, open
 * swap offers or disappearing messages runs, and sooner when one ends sooner or a proposal's voting
 * does, so Claim, Accept, Adopt and Reject, or the message, go as it ends; none while nothing counts
 * down.
 */
export function nextClockTick(
    chat: ChatSummary | undefined,
    events: readonly EventWrapper<ChatEvent>[],
    now: number,
): number | undefined {
    let next = hasProposals(chat) ? PROPOSAL_CLOCK_MS : undefined;
    for (const evt of events) {
        const end = evt.event.kind === "message" ? countsDownTo(evt.event.content) : undefined;
        for (const at of [end, evt.expiresAt]) {
            if (at === undefined) continue;
            const left = Number(at) - now;
            if (left > 0) next = Math.min(next ?? PROPOSAL_CLOCK_MS, left);
        }
    }
    return next;
}

/** When a poll, a prize or a proposal's voting ends, or an open swap offer runs out. */
function countsDownTo(content: MessageContent): bigint | number | undefined {
    switch (content.kind) {
        case "proposal_content":
            return content.proposal.deadline;
        case "prize_content":
        case "prize_content_initial":
            return content.endDate;
        case "poll_content":
            return content.ended ? undefined : content.config.endDate;
        case "p2p_swap_content":
            return content.status.kind === "p2p_swap_open" ? content.expiresAt : undefined;
    }
}

/** Whether a chat is a proposals chat, whose cards count down to their deadlines (`proposalVoting`). */
export function hasProposals(chat: ChatSummary | undefined): boolean {
    return (
        chat !== undefined &&
        chat.kind !== "direct_chat" &&
        chat.subtype?.kind === "governance_proposals"
    );
}

/** How long until the next local day starts, so labels like "Today" can be redone then. */
export function untilNextDay(now: Date): number {
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return next.getTime() - now.getTime();
}

/**
 * A message with more fields set, keeping its live fields live: a voice message's playback
 * (`playing`, `progress`, `elapsed`, `speed`) are getters onto the screen's player, which a spread
 * would read once and freeze, as the row's messages are kept between renders.
 */
export function withFields<T extends object>(message: T, fields: Partial<T>): T {
    const composed = {} as T;
    Object.defineProperties(composed, {
        ...Object.getOwnPropertyDescriptors(message),
        ...Object.getOwnPropertyDescriptors(fields),
    });
    return composed;
}

/** What a conversation's ConversationContext is made from: the client, and the stores' values. */
export type ConversationContextInput = {
    /**
     * The time the cards' time left is worked out from: the conversation's clock's (`clock.now`),
     * which its next tick is worked out from too. With a reading of its own, a card whose time
     * comes between the two would be drawn as still running and get no tick (#11517).
     */
    now: number;
    client: Pick<
        OpenChat,
        | "displayName"
        | "getContentAsText"
        | "toShortTimeString"
        | "formatMessageDate"
        | "isChatReadOnly"
        | "unreadThreadMessageCount"
        | "canonicalOrigin"
    >;
    chat: ChatSummary | undefined;
    me: string;
    formatter: MessageFormatter;
    users: UserLookup;
    /**
     * The user groups a quote's mentions can name: every community's (userGroupSummariesStore), as
     * the bubble's Markdown looks them up (a forwarded message can name another community's).
     */
    userGroups: MentionLookups["userGroups"];
    /** The selected community's members, for the names they go by in it (`communityMemberName`). */
    communityMembers: ReadonlyMap<string, Pick<Member, "displayName">>;
    /** The chat's webhooks, and the ids of those that have sent messages in it. */
    webhooks: ReadonlyMap<string, WebhookDetails>;
    webhookIds: ReadonlySet<string>;
    /** Whether the chat's details (which hold its webhooks) have loaded. */
    detailsLoaded: boolean;
    lowBandwidth: boolean;
    /** Whether the reader asked to see this message's full-size media (low bandwidth). */
    revealed: (messageId: bigint) => boolean;
    claimant: ConversationContext["claimant"];
    tokens: ReadonlyMap<string, CryptocurrencyDetails>;
    /** The exchange rates, read when a dollar value is worked out (they refresh every few minutes). */
    rates: () => ReadonlyMap<string, TokenExchangeRates>;
    /** The thread open beside the conversation (its root's index), if any. */
    openThread?: number;
    /** A user's face as the view shows it (their avatar's colour). */
    face: (userId: string) => string;
    /** Whether the view shows threads (a message's thread link); the native tree has no thread screen yet. */
    threads: boolean;
    /** The app's language, for dates said in full. */
    locale: string;
    /** Whether a deleted message is being undeleted (`undeletingMessagesStore`). */
    /** A revealed deleted message's deletion as the server has it (`deletionOf` over the server events). */
    deletion: (messageId: bigint) => DeletedContent | undefined;
    undeleting: (messageId: bigint) => boolean;
    /** Where a Twitch link's player can play (`twitchPlayerParent`); none, a link to Twitch. */
    twitchParent: string | undefined;
    /** The proposals chat's names for its proposals' types (`proposalTopicsStore`). */
    proposalTopics: ReadonlyMap<number, string>;
    /** This session's votes on proposals (`proposalVotesStore`). */
    proposalVotes: ReadonlyMap<bigint, ProposalVoteStatus>;
    /** A proposals chat's filters (`filteredProposalsStore`); none, every proposal shows open. */
    proposalFilters?: FilteredProposals;
    /** A daily puzzle result card's state beyond the message (`DailyResultView`). */
    dailyResult: ConversationContext["dailyResult"];
    /** The profiles of the accounts bridge bots relay messages from (`bridgedUsersStore`), by key. */
    bridgedUsers: ReadonlyMap<string, BridgedUserSummary>;
    /** Where the bridges serve Telegram users' photos (the build's `bridgeAvatarsUrl`). */
    bridgeAvatarsUrl: string;
};

/** How many reactors a reaction chip's popover names before "and N more" (the old trees named 99,
 *  too many for a popover to show). */
export const REACTORS_NAMED = 20;

/** Who reacted, as a reaction chip's popover says it: "Alice, Bob and you", "and N more" past
 *  REACTORS_NAMED, and "You (click to remove)" when it's only the reader (as the old trees). */
export function reactorsLabel(
    formatter: MessageFormatter,
    userIds: Set<string>,
    me: string,
    users: UserLookup,
): string {
    return userIds.size === 1 && userIds.has(me)
        ? formatter("reactions.youClickToRemove")
        : buildUsernameList(formatter, userIds, me, users, REACTORS_NAMED);
}

/**
 * The name a member goes by in the chat's community, which shows in its channels in place of their
 * own, as in the old trees (`getDisplayName`). None for one who hasn't set one, or in any other chat.
 */
export function communityMemberName(
    userId: string,
    chat: ChatSummary | undefined,
    communityMembers: ReadonlyMap<string, Pick<Member, "displayName">> | undefined,
): string | undefined {
    if (chat?.kind !== "channel") return undefined;
    return communityMembers?.get(userId)?.displayName || undefined;
}

/** The ConversationContext a conversation's rows are made with. */
export function conversationContext(input: ConversationContextInput): ConversationContext {
    const { client, chat, formatter, users, webhooks, webhookIds, detailsLoaded } = input;
    const memberName = (userId: string) =>
        communityMemberName(userId, chat, input.communityMembers);
    const sameCommunity = (id: ChatIdentifier) =>
        chat?.kind === "channel" && id.kind === "channel" && id.communityId === chat.id.communityId;
    // a webhook's messages are sent as it, named as the old timeline names them (findUser)
    const userName = (userId: string) =>
        isDeletedWebhook(userId, webhooks, webhookIds, detailsLoaded)
            ? formatter("webhook.deleted")
            : (memberName(userId) ?? client.displayName(findUser(userId, users, webhooks)));
    return {
        me: input.me,
        you: formatter("you"),
        userName,
        linkedUserName: (userId, chatId) =>
            chat !== undefined && chatIdentifiersEqual(chatId, chat.id)
                ? userName(userId)
                : ((sameCommunity(chatId) ? memberName(userId) : undefined) ??
                  client.displayName(users.get(userId))),
        relayed: (senderContext) => {
            const from = bridgedFrom(senderContext);
            if (from === undefined) return undefined;
            const key = bridgedUserKey(from)!;
            const summary = input.bridgedUsers.get(key);
            const linked = linkedAuthor(summary, users);
            if (linked !== undefined) {
                return {
                    userId: linked.userId,
                    name: userName(linked.userId),
                    avatarUrl: ownUserAvatarUrl(linked),
                    colorId: linked.userId,
                    platform: from.kind,
                };
            }
            return {
                userId: undefined,
                name:
                    bridgedAuthorName(summary) ??
                    formatter("bridgedUserUnknown", {
                        values: { platform: BRIDGE_PLATFORM_NAMES[from.kind] },
                    }),
                // their own picture, else their swatch: no generated identicon, and none while
                // their profile loads (the old trees' client.bridgedAvatarUrl shows both)
                avatarUrl: bridgedAuthorAvatarUrl(from, summary, input.bridgeAvatarsUrl),
                colorId: key,
                platform: from.kind,
            };
        },
        reactors: (userIds) => reactorsLabel(formatter, userIds, input.me, users),
        contentText: (content) => client.getContentAsText(formatter, content),
        mentionsAsTyped: typedMentions({ users, userGroups: input.userGroups }),
        time: (timestamp) => client.toShortTimeString(new Date(Number(timestamp))),
        date: (timestamp) =>
            client.formatMessageDate(
                timestamp,
                formatter("today"),
                formatter("yesterday"),
                true,
                true,
            ),
        longDate: (timestamp) => toLongDatetimeString(new Date(Number(timestamp)), input.locale),
        dayAndTime: (timestamp) =>
            interpolateNewUi(
                formatter,
                i18nKey("deletedMessage.when", {
                    day: client.formatMessageDate(
                        timestamp,
                        formatter("today"),
                        formatter("yesterday"),
                    ),
                    time: client.toShortTimeString(new Date(Number(timestamp))),
                }),
            ),
        media: {
            lowBandwidth: input.lowBandwidth,
            revealed: input.revealed,
            url: getProxyAdjustedBlobUrl,
        },
        direct: chat?.kind === "direct_chat",
        readonly: chat !== undefined && client.isChatReadOnly(chat.id),
        now: input.now,
        claimant: input.claimant,
        text: (key) => interpolateNewUi(formatter, key),
        openThread: input.openThread,
        face: input.face,
        avatar: (userId) => ownUserAvatarUrl(findUser(userId, users, webhooks)),
        threads: input.threads,
        undeleting: input.undeleting,
        deletion: input.deletion,
        referralLink: referralLink(client.canonicalOrigin(), input.me),
        twitchParent: input.twitchParent,
        proposalTopics: input.proposalTopics,
        proposalVote: (messageId) => input.proposalVotes.get(messageId),
        proposalCollapsed: (message) => isCollapsedProposal(message, input.proposalFilters),
        dailyResult: input.dailyResult,
        unreadInThread: (root) =>
            threadUnreadCount(chat, root, (latest) =>
                chat === undefined ? 0 : client.unreadThreadMessageCount(chat.id, root, latest),
            ),
        swapTokens: (content) => swapTokens(content, input.tokens),
        token: (ledger) => {
            const token = input.tokens.get(ledger);
            if (token === undefined) return undefined;
            return {
                symbol: token.symbol,
                logo: token.logo,
                amount: (e8s) => formatTokens(e8s, token.decimals),
                usd: (e8s) => {
                    const { dollarBalance } = getConvertedBalances(
                        input.rates(),
                        e8s,
                        token.decimals,
                        ledger,
                    );
                    return dollarBalance === undefined
                        ? ""
                        : formatConvertedValue("usd", dollarBalance);
                },
            };
        },
    };
}
