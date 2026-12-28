import { Type, type Static } from "@sinclair/typebox";
import { ROLE_NONE } from "../../constants";
import { emptyChatMetrics } from "../../utils";
import type { ResourceKey } from "../../utils/i18n";
import type { AccessControlled, AccessGateConfig, UpdatedRules, VersionedRules } from "../access";
import type {
    CommandArg,
    GrantedBotPermissions,
    InstalledBotDetails,
    WebhookDetails,
} from "../bots";
import type { ChitEvent, PremiumItem } from "../chit";
import type {
    CommunityCanisterCommunitySummaryUpdates,
    CommunityIdentifier,
    CommunitySummary,
} from "../community";
import type { PriceSubject, TokenPricePoint, WalletConfig } from "../crypto";
import { type BlobReference, DataContentSchema, type DataContent } from "../data/data";
import type { OCError } from "../error";
import type { OptionUpdate } from "../optionUpdate";
import type {
    ChatPermissionRole,
    ChatPermissions,
    HasMembershipRole,
    MemberRole,
    MessagePermission,
    OptionalChatPermissions,
    Permissioned,
} from "../permission";
import type {
    ChatFrozen,
    Failure,
    InternalError,
    NotAuthorised,
    Offline,
    Success,
    SuccessNoUpdates,
    UserLapsed,
    UserSuspended,
} from "../response";
import type { ChatListScope, HasLevel } from "../structure";
import type { Referral, User, UserSummary } from "../user/user";

export type CallerNotInGroup = { kind: "caller_not_in_group" };
export type CanisterNotFound = { kind: "canister_not_found" };

const DirectChatIdentifierSchema = Type.Object({
    kind: Type.Literal("direct_chat"),
    userId: Type.String(),
});
export type DirectChatIdentifier = Static<typeof DirectChatIdentifierSchema>;

const GroupChatIdentifierSchema = Type.Object({
    kind: Type.Literal("group_chat"),
    groupId: Type.String(),
});
export type GroupChatIdentifier = Static<typeof GroupChatIdentifierSchema>;

const ChannelIdentifierSchema = Type.Object({
    kind: Type.Literal("channel"),
    communityId: Type.String(),
    channelId: Type.Number(),
});
export type ChannelIdentifier = Static<typeof ChannelIdentifierSchema>;

export type FavouriteChatsInitial = {
    chats: ChatIdentifier[];
    pinned: ChatIdentifier[];
};

export const MultipleUserChatIdentifierSchema = Type.Union([
    ChannelIdentifierSchema,
    GroupChatIdentifierSchema,
]);
export type MultiUserChatIdentifier = ChannelIdentifier | GroupChatIdentifier;

export const ChatIdentifierSchema = Type.Union([
    MultipleUserChatIdentifierSchema,
    DirectChatIdentifierSchema,
]);
export type ChatIdentifier = MultiUserChatIdentifier | DirectChatIdentifier;

const ThreadIdentifierSchema = Type.Object({
    chatId: ChatIdentifierSchema,
    threadRootMessageIndex: Type.Number(),
});
export type ThreadIdentifier = Static<typeof ThreadIdentifierSchema>;

export type MessageContent =
    | FileContent
    | TextContent
    | ImageContent
    | VideoContent
    | AudioContent
    | DeletedContent
    | BlockedContent
    | ModerationReportContent
    | RestrictedContent
    | PlaceholderContent
    | BotPlaceholderContent
    | PollContent
    | CryptocurrencyContent
    | GiphyContent
    | ProposalContent
    | PrizeContent
    | PrizeContentInitial
    | P2PSwapContent
    | P2PSwapContentInitial
    | PrizeWinnerContent
    | MessageReminderCreatedContent
    | MessageReminderContent
    | ReportedMessageContent
    | UserReferralCard
    | MemeFighterContent
    | DailyResultContent
    | VideoCallContent
    | EncryptedContent
    | PriceChartContent
    | MiniAppContent
    | UnsupportedContent;

// Content of a type this version of the app doesn't know, because the backend was released first
export type UnsupportedContent = {
    kind: "unsupported_content";
};

export type VideoCallParticipant = {
    userId: string;
    joined: bigint;
};

export type EncryptedContent = {
    kind: "encrypted_content";
};

/**
 * A chart of token prices, which a bot sends and OpenChat draws, so that readers can see the price
 * at any time. One token's prices are drawn in USD, several tokens' as their change since `start`.
 */
export type PriceChartContent = {
    kind: "price_chart_content";
    // eg. "CHAT · 30 days"
    title: string;
    // the time drawn: each line runs on flat from its last price to `end`
    start: number;
    end: number;
    series: PriceChartSeries[];
    // where the prices are from, credited with links under the chart
    sources: PriceChartSource[];
};

/**
 * A bot's card for a game, or another app, it hosts, whose buttons open the bot's app. Its text,
 * app, player limit and whether others can watch never change. Its status is written only by
 * OpenChat's MiniApp service, which also shows the card live while it runs the game (see
 * `MiniAppLiveCard`). Only bots post them, and they can't be forwarded.
 */
export type MiniAppContent = {
    kind: "mini_app_content";
    // markdown, eg. "**Uno** · 2 to 4 players"
    text: string;
    // which of the bot's apps, by its name in the bot's definition (`MiniAppDefinition`), eg. "chess"
    app: string;
    maxPlayers?: number;
    // whether people who aren't playing can watch: members, and anyone who can see a public chat
    spectators: boolean;
    // the size the app's designed for, in CSS pixels: the card shows the app at that aspect ratio,
    // sized before it loads
    appSize: MiniAppSize;
    status: MiniAppStatus;
};

export type MiniAppSize = {
    width: number;
    height: number;
};

// As the card in the chat records it: who started the game and how it ended. Who's joined a game
// that's taking players, and whose turn it is, are only shown live.
export type MiniAppStatus =
    | { kind: "open" }
    // who the game started with, and the game's settings, fixed when it started, as JSON the bot
    // chose: handed to its app, never read or shown by OpenChat
    | { kind: "active"; players: string[]; settings: string | undefined }
    // who the game started with, or no one if it never started, and eg. "Bob won", unless it was
    // abandoned. The end state is how the game ended, as JSON the bot chose, which its app shows in
    // the card; without one the card shows the app's image instead. The settings are as the card
    // recorded them when the game started.
    | {
          kind: "finished";
          players: string[];
          result: string | undefined;
          endState: string | undefined;
          settings: string | undefined;
      };

export type PriceChartSeries = {
    // a token OpenChat lists, by its ledger, or any other coin, by its CoinGecko id
    token: PriceSubject;
    symbol: string;
    name: string;
    points: TokenPricePoint[];
};

export type PriceChartSource = {
    name: string;
    url: string;
};

export type VideoCallContent = {
    kind: "video_call_content";
    participants: VideoCallParticipant[];
    ended?: bigint;
    callType: VideoCallType;
};

// A "default" call is a video call. An audio call stays an audio call: nobody in it can turn a
// camera on.
export const VideoCallTypeSchema = Type.Union([
    Type.Literal("broadcast"),
    Type.Literal("default"),
    Type.Literal("audio"),
]);
export type VideoCallType = Static<typeof VideoCallTypeSchema>;

// How a call's type travels to and from the canisters and the video bridge. Websites that
// predate audio calls validate canister responses against these two values, so an audio call
// travels as "default" with a separate audio only flag. That pair can say "audio only
// broadcast", which does not exist, so it is converted to a VideoCallType wherever it arrives
// and nothing else is passed around.
export type WireVideoCallType = Exclude<VideoCallType, "audio">;

export function videoCallTypeFromWire(
    callType: WireVideoCallType,
    audioOnly?: boolean,
): VideoCallType {
    return callType === "default" && audioOnly === true ? "audio" : callType;
}

export function videoCallTypeToWire(callType: VideoCallType): {
    callType: WireVideoCallType;
    audioOnly: boolean;
} {
    return callType === "audio"
        ? { callType: "default", audioOnly: true }
        : { callType, audioOnly: false };
}

// A call that is already running keeps the type it was started with, whatever the button that
// joins it asked for
export function joinedCallType(
    requested: VideoCallType,
    inProgress?: VideoCallType,
): VideoCallType {
    return inProgress ?? requested;
}

/**
 * What a chat's call button offers: leave the call this user is in there, join the one running
 * there as the type it was started as, a broadcast for a new call in a public chat, or a choice of
 * audio or video for a new call in a private one. None when the user can't start a call there
 * (`canStart`: the permission, not blocked) or, for a broadcast, on a platform that can't host one
 * yet (`canStartBroadcast`: iOS, #10445).
 */
export type CallOffer =
    | { kind: "none" }
    | { kind: "leave" }
    | { kind: "join"; callType: VideoCallType }
    | { kind: "broadcast" }
    | { kind: "choose" };

export function callOffer({
    canStart,
    isPublic,
    inProgress,
    inCall,
    canStartBroadcast,
}: {
    canStart: boolean;
    isPublic: boolean;
    inProgress?: VideoCallType;
    inCall: boolean;
    canStartBroadcast: boolean;
}): CallOffer {
    if (inProgress !== undefined) {
        return inCall ? { kind: "leave" } : { kind: "join", callType: inProgress };
    }
    if (!canStart) return { kind: "none" };
    if (isPublic) return canStartBroadcast ? { kind: "broadcast" } : { kind: "none" };
    return { kind: "choose" };
}

// An audio call is joined with the camera off whatever the user's camera setting says
export function startVideoOff(callType: VideoCallType, cameraOn: boolean): boolean {
    return callType === "audio" || !cameraOn;
}

export interface PrizeContentInitial {
    kind: "prize_content_initial";
    diamondOnly: boolean;
    lifetimeDiamondOnly: boolean;
    uniquePersonOnly: boolean;
    streakOnly: number;
    minChitEarned: number;
    /** How long a claimer must have been registered for, in ms; 0 for no minimum. */
    minAccountAgeMs: number;
    /** Users who can't claim it. Sent to the chat, which never returns it to anyone. */
    excludedUsers: string[];
    endDate: bigint;
    caption?: string;
    transfer: PendingCryptocurrencyTransfer;
    prizes: bigint[];
    fees: bigint;
    amount: bigint;
}

export interface P2PSwapContentInitial {
    kind: "p2p_swap_content_initial";
    token0: TokenInfo;
    token1: TokenInfo;
    token0Amount: bigint;
    token1Amount: bigint;
    caption?: string;
    expiresIn: bigint;
    // An ICRC-1 textual account to take the funds from, for spending from a wallet OpenChat does
    // not control. Left undefined to spend from the user's wallet.
    fromAccount?: string;
    // The external wallet a draft of this offer intends to fund it from, by its `SignerWallet`
    // id. Purely the UI's note to itself: a draft carries the intent until the moment the message
    // is sent, which is when the wallet is asked to approve the transfer and `fromAccount` takes
    // over. Never mapped into the content sent to the backend.
    fromWallet?: string;
}

export interface TokenInfo {
    fee: bigint;
    decimals: number;
    symbol: string;
    ledger: string;
}

export type CaptionedContent =
    | AttachmentContent
    | CryptocurrencyContent
    | GiphyContent
    | PrizeContent;

export type AttachmentContent =
    | ImageContent
    | VideoContent
    | AudioContent
    | FileContent
    | GiphyContent
    | CryptocurrencyContent
    | PrizeContentInitial
    | P2PSwapContentInitial
    | DailyResultContent;

export function isAttachmentContent(content: MessageContent): content is AttachmentContent {
    switch (content.kind) {
        case "image_content":
        case "video_content":
        case "audio_content":
        case "file_content":
        case "giphy_content":
        case "crypto_content":
        case "p2p_swap_content_initial":
        case "prize_content_initial":
        case "daily_result":
            return true;
        default:
            return false;
    }
}

export type EditableContent =
    | FileContent
    | TextContent
    | ImageContent
    | VideoContent
    | AudioContent
    | GiphyContent;

export function isEditableContent(kind: MessageContent["kind"]): kind is EditableContent["kind"] {
    switch (kind) {
        case "file_content":
        case "text_content":
        case "image_content":
        case "video_content":
        case "audio_content":
        case "giphy_content":
            return true;
        default:
            return false;
    }
}

export function isCaptionedContent(content: MessageContent): content is CaptionedContent {
    switch (content.kind) {
        case "image_content":
        case "video_content":
        case "audio_content":
        case "file_content":
        case "crypto_content":
        case "giphy_content":
        case "prize_content":
        case "p2p_swap_content":
            return true;
        default:
            return false;
    }
}

export function isTransfer(content: MessageContent): boolean {
    return (
        content.kind === "crypto_content" ||
        content.kind === "prize_content_initial" ||
        content.kind === "p2p_swap_content_initial"
    );
}

export function canRetryMessage(content: MessageContent): boolean {
    return (
        content.kind !== "poll_content" &&
        content.kind !== "crypto_content" &&
        content.kind !== "prize_content_initial" &&
        content.kind !== "p2p_swap_content_initial"
    );
}

// What a queued message goes with besides itself, which the message doesn't hold: whom it
// mentions, and the rules the user accepted as it was sent
export type QueuedSendExtras = { mentioned: User[]; acceptedRules: AcceptedRules | undefined };

// A failed message as it's kept on the device. `queued`: it was sent without a connection and is
// waiting to go once the app is back online, rather than failed (only the new UIs queue them, see
// `OpenChatConfig.queueOfflineSends`), with what it goes with; `true` if it was kept by a version
// that didn't keep those (#10811).
export type StoredFailedMessage = EventWrapper<Message> & { queued?: true | QueuedSendExtras };

export type IndexRange = [number, number];

export const PlaceholderContentSchema = Type.Object({
    kind: Type.Literal("placeholder_content"),
});
export type PlaceholderContent = Static<typeof PlaceholderContentSchema>;

export const BotPlaceholderContentSchema = Type.Object({
    kind: Type.Literal("bot_placeholder_content"),
});
export type BotPlaceholderContent = Static<typeof BotPlaceholderContentSchema>;

export type CryptocurrencyDeposit = {
    ledger: string;
    token: string;
    amountE8s: bigint;
    feeE8s: bigint;
    memo: bigint;
    blockIndex: bigint;
    fromAddress: string;
};

export type PendingCryptocurrencyWithdrawal = {
    kind: "pending";
    ledger: string;
    token: string;
    to: string;
    amountE8s: bigint;
    feeE8s?: bigint;
    memo?: bigint;
    createdAtNanos: bigint;
};

export type CompletedCryptocurrencyWithdrawal = {
    kind: "completed";
    ledger: string;
    to: string;
    amountE8s: bigint;
    feeE8s: bigint;
    memo: bigint;
    blockIndex: bigint;
};

export type FailedCryptocurrencyWithdrawal = {
    kind: "failed";
    ledger: string;
    to: string;
    amountE8s: bigint;
    feeE8s: bigint;
    memo: bigint;
    errorMessage: string;
};

export type WithdrawCryptocurrencyResponse =
    | FailedCryptocurrencyWithdrawal
    | CompletedCryptocurrencyWithdrawal
    | OCError
    | Offline;

export type CryptocurrencyWithdrawal =
    | PendingCryptocurrencyWithdrawal
    | CompletedCryptocurrencyWithdrawal
    | FailedCryptocurrencyWithdrawal;

export type CompletedCryptocurrencyTransfer = {
    kind: "completed";
    ledger: string;
    recipient: string;
    sender: string;
    amountE8s: bigint;
    feeE8s: bigint;
    memo: bigint;
    blockIndex: bigint;
};

export type PendingCryptocurrencyTransfer = {
    kind: "pending";
    ledger: string;
    token: string;
    recipient: string;
    amountE8s: bigint;
    feeE8s?: bigint;
    memo?: bigint;
    createdAtNanos: bigint;
    // An ICRC-1 textual account to take the funds from, for spending from a wallet OpenChat does
    // not control. Left undefined to spend from the user's wallet.
    fromAccount?: string;
    // The external wallet a draft of this transfer intends to spend from, by its `SignerWallet`
    // id. Purely the UI's note to itself: a draft carries the intent until the moment the message
    // is sent, which is when the wallet is asked to approve the transfer and `fromAccount` takes
    // over. Never mapped into the transaction sent to the backend.
    fromWallet?: string;
};

export type FailedCryptocurrencyTransfer = {
    kind: "failed";
    ledger: string;
    recipient: string;
    amountE8s: bigint;
    feeE8s: bigint;
    memo: bigint;
    errorMessage: string;
};

export type CryptocurrencyTransfer =
    | CompletedCryptocurrencyTransfer
    | PendingCryptocurrencyTransfer
    | FailedCryptocurrencyTransfer;

export interface CryptocurrencyContent {
    kind: "crypto_content";
    caption?: string;
    transfer: CryptocurrencyTransfer;
}

export const GiphyImageSchema = Type.Object({
    height: Type.Number(),
    width: Type.Number(),
    url: Type.String(),
    mimeType: Type.String(),
});
export type GiphyImage = Static<typeof GiphyImageSchema>;

export const GiphyContentSchema = Type.Object({
    kind: Type.Literal("giphy_content"),
    caption: Type.Optional(Type.String()),
    title: Type.String(),
    desktop: GiphyImageSchema, //will be "original" from the giphy api
    mobile: GiphyImageSchema, //will be "downsized_large" from the giphy api
});
export type GiphyContent = Static<typeof GiphyContentSchema>;

export type UserReferralCard = {
    kind: "user_referral_card";
};

export const MessageReportSchema = Type.Object({
    notes: Type.Optional(Type.String()),
    reasonCode: Type.Number(),
    timestamp: Type.Number(),
    reportedBy: Type.String(),
});
export type MessageReport = Static<typeof MessageReportSchema>;

export const ReportedMessageContentSchema = Type.Object({
    kind: Type.Literal("reported_message_content"),
    total: Type.Number(),
    reports: Type.Array(MessageReportSchema),
});
export type ReportedMessageContent = Static<typeof ReportedMessageContentSchema>;

export const MessageReminderCreatedContentSchema = Type.Object({
    kind: Type.Literal("message_reminder_created_content"),
    notes: Type.Optional(Type.String()),
    remindAt: Type.Number(),
    reminderId: Type.BigInt(),
    hidden: Type.Boolean(),
});
export type MessageReminderCreatedContent = Static<typeof MessageReminderCreatedContentSchema>;

export const MessageReminderContentSchema = Type.Object({
    kind: Type.Literal("message_reminder_content"),
    notes: Type.Optional(Type.String()),
    reminderId: Type.BigInt(),
});
export type MessageReminderContent = Static<typeof MessageReminderContentSchema>;

export interface PrizeWinnerContent {
    kind: "prize_winner_content";
    transaction: CompletedCryptocurrencyTransfer;
    prizeMessageIndex: number;
}

export const PrizeContentSchema = Type.Object({
    kind: Type.Literal("prize_content"),
    prizesRemaining: Type.Number(),
    prizesPending: Type.Number(),
    diamondOnly: Type.Boolean(),
    lifetimeDiamondOnly: Type.Boolean(),
    uniquePersonOnly: Type.Boolean(),
    streakOnly: Type.Number(),
    winnerCount: Type.Number(),
    userIsWinner: Type.Boolean(),
    // The token's symbol, for display. Several ledgers can share a symbol, so the token itself is
    // looked up by `ledger`.
    token: Type.String(),
    ledger: Type.String(),
    endDate: Type.BigInt(),
    caption: Type.Optional(Type.String()),
    minChitEarned: Type.Number(),
    // How long a claimer must have been registered for, in ms; none for no minimum
    minAccountAgeMs: Type.Optional(Type.Number()),
});
export type PrizeContent = Static<typeof PrizeContentSchema>;

export interface P2PSwapContent {
    kind: "p2p_swap_content";
    token0: TokenInfo;
    token1: TokenInfo;
    token0Amount: bigint;
    token1Amount: bigint;
    caption?: string;
    expiresAt: bigint;
    status: P2PSwapStatus;
    swapId: number;
    token0TxnIn: TransactionId;
}

export type TransactionId = bigint;

export type P2PSwapStatus =
    | P2PSwapOpen
    | P2PSwapReserved
    | P2PSwapAccepted
    | P2PSwapCancelled
    | P2PSwapExpired
    | P2PSwapCompleted;

export interface P2PSwapOpen {
    kind: "p2p_swap_open";
}

export interface P2PSwapReserved {
    kind: "p2p_swap_reserved";
    reservedBy: string;
}

export interface P2PSwapAccepted {
    kind: "p2p_swap_accepted";
    acceptedBy: string;
    token1TxnIn: TransactionId;
}

export interface P2PSwapCancelled {
    kind: "p2p_swap_cancelled";
    token0TxnOut?: TransactionId;
}

export interface P2PSwapExpired {
    kind: "p2p_swap_expired";
    token0TxnOut?: TransactionId;
}

export interface P2PSwapCompleted {
    kind: "p2p_swap_completed";
    acceptedBy: string;
    token1TxnIn: TransactionId;
    token0TxnOut: TransactionId;
    token1TxnOut: TransactionId;
}

export interface ProposalContent {
    kind: "proposal_content";
    governanceCanisterId: string;
    proposal: Proposal;
    myVote?: boolean;
}

export type Proposal = NnsProposal | SnsProposal;

export interface ProposalCommon {
    id: bigint;
    url: string;
    status: ProposalDecisionStatus;
    tally: Tally;
    title: string;
    created: number;
    deadline: number;
    lastUpdated: number;
    rewardStatus: ProposalRewardStatus;
    summary: string;
    proposer: string;
    payloadTextRendering?: string;
    minYesPercentageOfTotal: number;
    minYesPercentageOfExercised: number;
}

export type ManageNeuronResponse =
    | { kind: "success" }
    | { kind: "error"; type: number; message: string };

export interface Tally {
    yes: number;
    no: number;
    total: number;
    timestamp: bigint;
}

export interface Ballot {
    neuronId: string;
    vote: boolean | undefined;
    votingPower: bigint;
}

export interface ProposalVoteDetails {
    id: bigint;
    ballots: Ballot[];
    latestTally: Tally;
}

export interface NnsProposal extends ProposalCommon {
    kind: "nns";
    topic: NnsProposalTopic;
}

export enum ProposalDecisionStatus {
    Unspecified,
    Failed,
    Open,
    Rejected,
    Executed,
    Adopted,
}

export enum ProposalRewardStatus {
    Unspecified,
    AcceptVotes,
    ReadyToSettle,
    Settled,
}

export enum NnsProposalTopic {
    Unspecified,
    NeuronManagement,
    ExchangeRate,
    NetworkEconomics,
    Governance,
    NodeAdmin,
    ParticipantManagement,
    SubnetManagement,
    NetworkCanisterManagement,
    KYC,
    NodeProviderRewards,
    SnsDecentralizationSale,
    SubnetReplicaVersionManagement,
    ReplicaVersionManagement,
    SnsAndCommunityFund,
    ApiBoundaryNodeManagement,
    SubnetRental,
    ProtocolCanisterManagement,
    ServiceNervousSystemManagement,
}

export interface SnsProposal extends ProposalCommon {
    kind: "sns";
    action: number;
}

export const ImageContentSchema = Type.Intersect([
    DataContentSchema,
    Type.Object({
        kind: Type.Literal("image_content"),
        height: Type.Number(),
        width: Type.Number(),
        thumbnailData: Type.String(),
        caption: Type.Optional(Type.String()),
        mimeType: Type.String(),
    }),
]);
export type ImageContent = Static<typeof ImageContentSchema>;

export const MemeFighterContentSchema = Type.Object({
    kind: Type.Literal("meme_fighter_content"),
    height: Type.Number(),
    width: Type.Number(),
    url: Type.String(),
});
export type MemeFighterContent = Static<typeof MemeFighterContentSchema>;

// Result card for a solved daily puzzle. `layout` is the hex-encoded puzzle description bytes
// (version, width, height, cells) so the card can draw the grid without fetching the puzzle.
export const DailyResultContentSchema = Type.Object({
    kind: Type.Literal("daily_result"),
    gameId: Type.String(),
    number: Type.Number(),
    userId: Type.String(),
    solveTimeMs: Type.Number(),
    hintsUsed: Type.Number(),
    streak: Type.Number(),
    layout: Type.String(),
    tier: Type.Optional(Type.Number()),
    caption: Type.Optional(Type.String()),
});
export type DailyResultContent = Static<typeof DailyResultContentSchema>;

export const VideoContentSchema = Type.Object({
    kind: Type.Literal("video_content"),
    height: Type.Number(),
    width: Type.Number(),
    thumbnailData: Type.String(),
    caption: Type.Optional(Type.String()),
    mimeType: Type.String(),
    imageData: DataContentSchema,
    videoData: DataContentSchema,
    // Draft only: SHA3-256 of the file the user picked when videoData is a client-side
    // transcode of it, sent with the upload so CSAM checks also cover the original bytes
    sourceHash: Type.Optional(Type.Uint8Array()),
});
export type VideoContent = Static<typeof VideoContentSchema>;

export const AudioContentSchema = Type.Intersect([
    DataContentSchema,
    Type.Object({
        kind: Type.Literal("audio_content"),
        caption: Type.Optional(Type.String()),
        mimeType: Type.String(),
        samples: Type.Uint8Array(),
        durationMs: Type.BigInt(),
    }),
]);
export type AudioContent = Static<typeof AudioContentSchema>;

export const DeletedContentSchema = Type.Object({
    kind: Type.Literal("deleted_content"),
    deletedBy: Type.String(),
    timestamp: Type.BigInt(),
});
export type DeletedContent = Static<typeof DeletedContentSchema>;

export const BlockedContentSchema = Type.Object({
    kind: Type.Literal("blocked_content"),
});
export type BlockedContent = Static<typeof BlockedContentSchema>;

/** Why a message is reported. */
export type ReportReason =
    | "threat"
    | "child"
    | "nonConsensual"
    | "sexual"
    | "selfHarm"
    | "violence"
    | "scam";

/** The reasons the report dialogs offer, in the order they're listed. */
export const REPORT_REASONS: readonly ReportReason[] = [
    "threat",
    "child",
    "nonConsensual",
    "sexual",
    "selfHarm",
    "violence",
    "scam",
];

export type ModerationReportContent = {
    kind: "moderation_report_content";
    reportIndex: bigint | undefined;
    chatId: ChatIdentifier;
    threadRootMessageIndex: number | undefined;
    messageIndex: number;
    messageId: bigint;
    sender: string;
    reporters: string[];
    // The reasons the reporters gave, each once. Optional for cached content that pre-dates it
    reasons?: ReportReason[];
    flaggedCategories: number;
    classificationFailed: boolean;
    authorityReport: AuthorityReportState | undefined;
    autoSanctioned: boolean;
    contentExcerpt: string | undefined;
    blobReferences: BlobReference[];
    // Present when the detection was a media hash match rather than the text classifier.
    // Optional because report content restored from the IndexedDB cache can pre-date the field.
    mediaMatches?: MediaScanMatch[];
    // True for a blocked re-post attempt report: it resolves with its original report and
    // must not offer verdict actions. Optional for cached pre-upgrade content.
    isBlockedAttempt?: boolean;
    reportedAt: bigint;
    status: ModerationReportStatus;
};

export type MediaScanMatch = {
    provider: string;
    blobId: bigint;
    source: string;
    violations: string[];
    matchDistance: bigint;
    matchId: string | undefined;
    // The perceptual hash the scanner matched on; absent for matches recorded before the
    // field existed
    hash: string | undefined;
};

export type ModerationReportStatus =
    | { kind: "pending" }
    | { kind: "contested" }
    | { kind: "upheld"; moderator: string; timestamp: bigint }
    | { kind: "upheld_as_csam"; moderator: string; timestamp: bigint }
    | { kind: "dismissed"; moderator: string; timestamp: bigint };

export type ModerationVerdict = "upheld" | "upheld_as_csam" | "dismissed";

// The NCA (CSEA-IRP) filing state shown on the report card. "attempting" means an automated
// filing is in flight; one much older than a filing takes means the service crashed
// mid-flight and a human must check the portal before anything re-files.
export type AuthorityReportState =
    | { kind: "due"; urgent: boolean }
    | { kind: "filed"; portalReference: string }
    | { kind: "attempting"; startedAt: bigint }
    | { kind: "contingency_required"; error: string; urgent: boolean }
    | { kind: "validation_failed"; error: string; urgent: boolean };

// The moderator's priority assessment for an NCA filing; the NCA's own definitions
export type NcaPriority = "P1" | "P2" | "P3";

export type NcaReporterContact = {
    firstName: string;
    lastName: string;
    phone: string;
    countryCallingCode: string;
    email: string;
};

// Mirrors the category bits of `ModerationCategories` in the rust backend
export const MODERATION_CATEGORY_NAMES: [number, string][] = [
    [1, "sexual"],
    [2, "sexual/minors"],
    [4, "violence"],
    [8, "violence/graphic"],
    [16, "harassment"],
    [32, "harassment/threatening"],
    [64, "self-harm"],
    [128, "illicit"],
];

// Synthesised client-side in the app store build for messages with moderation flags
export const RestrictedContentSchema = Type.Object({
    kind: Type.Literal("restricted_content"),
});
export type RestrictedContent = Static<typeof RestrictedContentSchema>;

export const PollConfigSchema = Type.Object({
    allowMultipleVotesPerUser: Type.Boolean(),
    allowUserToChangeVote: Type.Boolean(),
    text: Type.Optional(Type.String()),
    showVotesBeforeEndDate: Type.Boolean(),
    endDate: Type.Optional(Type.BigInt()),
    anonymous: Type.Boolean(),
    options: Type.Array(Type.String()),
});
export type PollConfig = Static<typeof PollConfigSchema>;

const AnonymousPollVotesSchema = Type.Object({
    kind: Type.Literal("anonymous_poll_votes"),
    votes: Type.Record(Type.Number(), Type.Number()),
});
export type AnonymousPollVotes = Static<typeof AnonymousPollVotesSchema>;

const VisiblePollVotesSchema = Type.Object({
    kind: Type.Literal("visible_poll_votes"),
    votes: Type.Record(Type.Number(), Type.Array(Type.String())),
});
export type VisiblePollVotes = Static<typeof VisiblePollVotesSchema>;

const HiddenPollVotesSchema = Type.Object({
    kind: Type.Literal("hidden_poll_votes"),
    votes: Type.Number(),
});
export type HiddenPollVotes = Static<typeof HiddenPollVotesSchema>;

const TotalPollVotesSchema = Type.Union([
    AnonymousPollVotesSchema,
    VisiblePollVotesSchema,
    HiddenPollVotesSchema,
]);
export type TotalPollVotes = Static<typeof TotalPollVotesSchema>;

export const PollVotesSchema = Type.Object({
    total: TotalPollVotesSchema,
    user: Type.Array(Type.Number()),
});
export type PollVotes = Static<typeof PollVotesSchema>;

export const PollContentSchema = Type.Object({
    kind: Type.Literal("poll_content"),
    votes: PollVotesSchema,
    config: PollConfigSchema,
    ended: Type.Boolean(),
});
export type PollContent = Static<typeof PollContentSchema>;

export type OgPreviewImage = {
    url: string;
    width: number;
    height: number;
};

export type OgPreview = {
    kind: "opengraph";
    url: string;
    title: string;
    description: string;
    image?: OgPreviewImage;
};

export const TextContentSchema = Type.Object({
    kind: Type.Literal("text_content"),
    text: Type.String(),
});
export type TextContent = Static<typeof TextContentSchema>;

export type StoredMediaContent = FileContent | VideoContent | AudioContent | ImageContent;

export const FileContentSchema = Type.Intersect([
    DataContentSchema,
    Type.Object({
        kind: Type.Literal("file_content"),
        name: Type.String(),
        caption: Type.Optional(Type.String()),
        mimeType: Type.String(),
        fileSize: Type.Number(),
    }),
]);
export type FileContent = Static<typeof FileContentSchema>;

export type ReplyContext = RawReplyContext | RehydratedReplyContext;

const MessageContextSchema = Type.Object({
    chatId: ChatIdentifierSchema,
    threadRootMessageIndex: Type.Optional(Type.Number()),
});
export type MessageContext = Static<typeof MessageContextSchema>;

export function messageContextFromString(ctxStr: string): MessageContext {
    return JSON.parse(ctxStr);
}

export function messageContextToString(ctx: MessageContext): string {
    return JSON.stringify(ctx);
}

export function messageContextToChatListScope(ctx: MessageContext): ChatListScope {
    switch (ctx.chatId.kind) {
        case "channel":
            return {
                kind: "community",
                id: { kind: "community", communityId: ctx.chatId.communityId },
            };
        case "direct_chat":
        case "group_chat":
            return { kind: "chats" };
    }
}

const RawReplyContextSchema = Type.Object({
    kind: Type.Literal("raw_reply_context"),
    eventIndex: Type.Number(),
    sourceContext: Type.Optional(MessageContextSchema),
});
export type RawReplyContext = Static<typeof RawReplyContextSchema>;

export type RehydratedReplyContext = {
    kind: "rehydrated_reply_context";
    content: MessageContent;
    senderId: string;
    messageId: bigint;
    messageIndex: number;
    eventIndex: number;
    edited: boolean;
    isThreadRoot: boolean;
    sourceContext: MessageContext;
    moderationFlags?: number;
    // The quoted message's, eg. to show the account a bridge bot relayed it from as its author
    senderContext?: SenderContext;
};

export type EnhancedReplyContext = RehydratedReplyContext & {
    sender?: UserSummary;
    content: MessageContent;
};

type LedgerId = string;
type UserId = string;
export type TipsReceived = Record<LedgerId, Record<UserId, bigint>>;

export type Message<T extends MessageContent = MessageContent> = {
    kind: "message";
    messageId: bigint;
    messageIndex: number;
    sender: string;
    content: T;
    repliesTo?: ReplyContext;
    reactions: Reaction[];
    tips: TipsReceived;
    edited: boolean;
    forwarded: boolean;
    deleted: boolean;
    thread?: ThreadSummary;
    blockLevelMarkdown: boolean;
    senderContext?: SenderContext;
    ogPreviews: OgPreview[];
    messagePreviews: RehydratedMessagePreview[];
    moderationFlags?: number;
};

export type BotContextCommand = {
    name: string;
    args: CommandArg[];
    initiator: string;
};

export type BotMessageContext = {
    kind: "bot";
    command?: BotContextCommand;
    finalised: boolean;
    // Set on the messages a bridge bot relays from another platform, eg. Discord: the author's account
    // there, whose profile comes from the UserIndex's registry
    bridgedFrom?: BridgedUserId;
};

export type BridgePlatform = "discord" | "telegram" | "twitch";

// An account on another platform, eg. Discord, whose messages a bridge bot relays into OpenChat
export type BridgedUserId = {
    kind: BridgePlatform;
    id: string;
};

// The latest profile of a bridged account, from the UserIndex's registry
export type BridgedUser =
    | { kind: "discord"; profile: DiscordUser }
    | { kind: "telegram"; profile: TelegramUser }
    | { kind: "twitch"; profile: TwitchUser };

export type BridgedUserSummary = {
    user: BridgedUser;
    // The OpenChat user who has linked the account to themself, if any, so its messages show as theirs
    linkedUserId?: string;
    // When the profile or the link last changed
    updated: bigint;
};

// A one-time code for a user to pass to a platform's bridge bot, to link their account there to
// their OpenChat account
export type BridgedUserLinkCode = {
    kind: "success";
    code: string;
    expires: bigint;
};

export type DiscordUser = {
    // The user's Discord snowflake id
    id: string;
    username: string;
    // Their global display name
    displayName?: string;
    // The hash of the user's global avatar, which the CDN url is built from
    avatar?: string;
};

export type TelegramUser = {
    // The sender's Telegram id, negative if a chat sent the message
    id: string;
    username?: string;
    displayName: string;
    // Telegram's `file_unique_id` for the user's profile photo, which the bridge copies to its CDN,
    // as the urls of Telegram's own copies contain the bot's token. A new photo has a new id.
    photoId?: string;
};

export type TwitchUser = {
    // The user's Twitch id
    id: string;
    // Their login, which their channel's url is built from
    login: string;
    // The name shown in chat
    displayName: string;
    // The path of their profile image on Twitch's CDN, static-cdn.jtvnw.net
    profileImage?: string;
};

export type WebhookContext = {
    kind: "webhook";
};

export type SenderContext = BotMessageContext | WebhookContext;

export type ThreadSummary = {
    participantIds: Set<string>;
    followedByMe: boolean;
    numberOfReplies: number;
    latestEventIndex: number;
    latestEventTimestamp: bigint;
};

export type LocalReaction = {
    reaction: string;
    kind: "add" | "remove";
    userId: string; // this can actually be a remote user via rtc
};

export type Reaction = {
    reaction: string;
    userIds: Set<string>;
};

export type LocalPollVote = {
    answerIndex: number;
    type: "register" | "delete";
    userId: string;
};

export type LocalMessageUpdates = {
    deleted?: {
        deletedBy: string;
        timestamp: bigint;
    };
    editedContent?: MessageContent;
    cancelledReminder?: MessageContent;
    undeletedContent?: MessageContent;
    revealedContent?: MessageContent;
    prizeClaimed?: string;
    p2pSwapStatus?: P2PSwapStatus;
    reactions?: LocalReaction[];
    pollVotes?: LocalPollVote[];
    threadSummary?: Partial<ThreadSummary>;
    tips?: TipsReceived;
    hiddenMessageRevealed?: boolean;
    blockLevelMarkdown?: boolean;
    lastUpdated: number;
    ogPreviews?: OgPreview[];
};

export type EventsResponse<T extends ChatEvent> =
    | EventsSuccessResult<T>
    | ReplicaNotUpToDate
    | OCError
    | Failure;

export function isSuccessfulEventsResponse<T extends ChatEvent>(
    response: EventsResponse<T> | undefined,
): response is EventsSuccessResult<T> {
    return response !== undefined && typeof response === "object" && "events" in response;
}

export function assertSuccessfulEventsResponse<T extends ChatEvent>(
    response: EventsResponse<T> | undefined,
): asserts response is EventsSuccessResult<T> {
    if (!isSuccessfulEventsResponse(response)) {
        throw new Error("Events response error: " + JSON.stringify(response));
    }
}

export type ChatEvent =
    | Message
    | DirectChatCreated
    | GroupChatCreated
    | MembersAdded
    | MemberJoined
    | AggregateCommonEvents
    | MembersRemoved
    | MemberLeft
    | GroupNameChanged
    | AvatarChanged
    | GroupDescChanged
    | GroupRulesChanged
    | UsersBlocked
    | UsersUnblocked
    | RoleChanged
    | MessagePinned
    | MessageUnpinned
    | PermissionsChanged
    | GroupVisibilityChanged
    | GroupInviteCodeChanged
    | ChatFrozenEvent
    | GateUpdatedEvent
    | ChatUnfrozenEvent
    | EventsTimeToLiveUpdated
    | UsersInvitedEvent
    | MembersAddedToDefaultChannel
    | EmptyEvent
    | ExternalUrlUpdated
    | BotAdded
    | BotRemoved
    | BotUpdated
    | HistoryDeleted;

export type HistoryDeleted = {
    kind: "history_deleted";
    before: bigint;
    deletedBy: string;
};

export type BotAdded = {
    kind: "bot_added";
    userId: string;
    addedBy: string;
};

export type BotRemoved = {
    kind: "bot_removed";
    userId: string;
    removedBy: string;
};

export type BotUpdated = {
    kind: "bot_updated";
    userId: string;
    updatedBy: string;
};

export type MembersAdded = {
    kind: "members_added";
    userIds: string[];
    addedBy: string;
};

export type AggregateCommonEvents = {
    kind: "aggregate_common_events";
    usersJoined: Set<string>;
    usersLeft: Set<string>;
    rolesChanged: Map<string, Map<MemberRole, Set<string>>>;
    /** The messages deleted, and those hidden as their sender is blocked (`anyBlocked`). */
    messagesDeleted: number[];
    /** Some of `messagesDeleted` are hidden, not deleted. */
    anyBlocked?: boolean;
};

export type MemberJoined = {
    kind: "member_joined";
    userId: string;
};

export type MemberLeft = {
    kind: "member_left";
    userId: string;
};

export type GroupNameChanged = {
    kind: "name_changed";
    changedBy: string;
};

export type GroupDescChanged = {
    kind: "desc_changed";
    changedBy: string;
};

export type GroupRulesChanged = {
    kind: "rules_changed";
    enabled: boolean;
    enabledPrev: boolean;
    changedBy: string;
};

export type AvatarChanged = {
    kind: "avatar_changed";
    changedBy: string;
};

export type MessageDeleted = {
    kind: "message_deleted";
    message: StaleMessage;
};

export type MessageUndeleted = {
    kind: "message_undeleted";
    message: StaleMessage;
};

export type MessageEdited = {
    kind: "message_edited";
    message: StaleMessage;
};

export type ReactionAdded = {
    kind: "reaction_added";
    message: StaleMessage;
};

export type ReactionRemoved = {
    kind: "reaction_removed";
    message: StaleMessage;
};

export type StaleMessage = {
    updatedBy: string;
    eventIndex: number;
    messageId: bigint;
};

export type UsersBlocked = {
    kind: "users_blocked";
    userIds: string[];
    blockedBy: string;
};

export type UsersUnblocked = {
    kind: "users_unblocked";
    userIds: string[];
    unblockedBy: string;
};

export type MembersRemoved = {
    kind: "members_removed";
    userIds: string[];
    removedBy: string;
};

export type OwnershipTransferred = {
    kind: "ownership_transferred";
    oldOwner: string;
    newOwner: string;
};

export type MemberAssumesSuperAdmin = {
    kind: "member_assumes_super_admin";
    userId: string;
};

export type MemberRelinquishesSuperAdmin = {
    kind: "member_relinquishes_super_admin";
    userId: string;
};

export type MemberDismissedAsSuperAdmin = {
    kind: "member_dismissed_as_super_admin";
    userId: string;
};

export type PollVoteRegistered = {
    kind: "poll_vote_registered";
    message: StaleMessage;
};

export type PollVoteDeleted = {
    kind: "poll_vote_deleted";
    message: StaleMessage;
};

export type PollEnded = {
    kind: "poll_ended";
    messageIndex: number;
    eventIndex: number;
};

export type ProposalsUpdated = {
    kind: "proposals_updated";
    proposals: {
        messageIndex: number;
        eventIndex: number;
    }[];
};

export type PermissionsChanged = {
    kind: "permissions_changed";
    oldPermissions: ChatPermissions;
    newPermissions: ChatPermissions;
    changedBy: string;
};

export type GroupVisibilityChanged = {
    kind: "group_visibility_changed";
    public?: boolean;
    messagesVisibleToNonMembers?: boolean;
    changedBy: string;
};

export type GroupInviteCodeChanged = {
    kind: "group_invite_code_changed";
    change: GroupInviteCodeChange;
    changedBy: string;
};

export type GroupInviteCodeChange = "enabled" | "disabled" | "reset";

export type MessagePinned = {
    kind: "message_pinned";
    pinnedBy: string;
    messageIndex: number;
};

export type MessageUnpinned = {
    kind: "message_unpinned";
    unpinnedBy: string;
    messageIndex: number;
};

export type RoleChanged = {
    kind: "role_changed";
    userIds: string[];
    changedBy: string;
    oldRole: MemberRole;
    newRole: MemberRole;
};

export type PinnedMessageUpdated = {
    kind: "pinned_message_updated";
    newValue: number | undefined; // MessageIndex
    updatedBy: string;
};

export type GroupChatCreated = {
    kind: "group_chat_created";
    name: string;
    description: string;
    created_by: string;
};

/** When a group or channel was created, and by whom: its first event's (`GroupChatCreated`). */
export type GroupCreation = {
    timestamp: bigint;
    createdBy: string;
};

export type DirectChatCreated = {
    kind: "direct_chat_created";
};

export type TimelineItem<T extends ChatEvent> = TimelineDate | TimelineEventGroup<T>;

export type TimelineDate = {
    kind: "timeline_date";
    timestamp: bigint;
};

export type TimelineEventGroup<T extends ChatEvent> = {
    kind: "timeline_event_group";
    group: EventWrapper<T>[][];
};

export type EventWrapper<T extends ChatEvent> = {
    event: T;
    timestamp: bigint;
    index: number;
    expiresAt?: number;
};

export type EventsSuccessResult<T extends ChatEvent> = {
    events: EventWrapper<T>[];
    expiredEventRanges: ExpiredEventsRange[];
    latestEventIndex: number | undefined;
};

export type UpdatesResult = {
    directChatsAddedUpdated: DirectChatSummary[];
    directChatsRemoved: string[];
    groupsAddedUpdated: GroupChatSummary[];
    groupsRemoved: string[];
    communitiesAddedUpdated: CommunitySummary[];
    communitiesRemoved: string[];
    avatarId: OptionUpdate<bigint>;
    blockedUsers: string[] | undefined;
    pinnedChats: ChatIdentifier[] | undefined;
    pinnedChannels: ChannelIdentifier[] | undefined;
    pinnedFavouriteChats: ChatIdentifier[] | undefined;
    favouriteChats: ChatIdentifier[] | undefined;
    pinNumberSettings: OptionUpdate<PinNumberSettings>;
    achievements: Set<string> | undefined;
    chitState: ChitState | undefined;
    referrals: Referral[] | undefined;
    walletConfig: WalletConfig | undefined;
    messageActivitySummary: MessageActivitySummary | undefined;
    installedBots: Map<string, GrantedBotPermissions> | undefined;
    bitcoinAddress: string | undefined;
    oneSecAddress: string | undefined;
    solanaAddress: string | undefined;
    streakInsurance: OptionUpdate<StreakInsurance>;
    updatedEvents: Map<string, UpdatedEvent[]>;
    suspensionChanged: boolean | undefined;
    newAchievements: ChitEvent[];
    premiumItems: Set<PremiumItem> | undefined;
};

export type ChatStateFull = {
    latestUserCanisterUpdates: bigint;
    directChats: DirectChatSummary[];
    groupChats: GroupChatSummary[];
    communities: CommunitySummary[];
    avatarId: bigint | undefined;
    blockedUsers: string[];
    pinnedChats: ChatIdentifier[];
    pinnedFavouriteChats: ChatIdentifier[];
    pinnedChannels: ChannelIdentifier[];
    favouriteChats: ChatIdentifier[];
    pinNumberSettings: PinNumberSettings | undefined;
    userCanisterLocalUserIndex: string;
    achievements: Set<string>;
    achievementsLastSeen: bigint;
    chitState: ChitState;
    referrals: Referral[];
    walletConfig: WalletConfig;
    messageActivitySummary: MessageActivitySummary;
    installedBots: Map<string, GrantedBotPermissions>;
    bitcoinAddress: string | undefined;
    oneSecAddress: string | undefined;
    solanaAddress: string | undefined;
    streakInsurance: StreakInsurance | undefined;
    premiumItems: Set<PremiumItem>;
};

export type ChitState = {
    streak: number;
    streakEnds: bigint;
    maxStreak: number;
    nextDailyChitClaim: bigint;
    chitBalance: number;
    totalChitEarned: number;
};

export type CurrentChatState = {
    chatSummaries: ChatSummary[];
    blockedUsers: Set<string>;
    pinnedChats: ChatIdentifier[];
};

export type CachedGroupChatSummaries = {
    summaries: GroupChatSummary[];
    timestamp: bigint;
};

export type GroupChatsInitial = {
    summaries: UserCanisterGroupChatSummary[];
};

export type DirectChatsInitial = {
    summaries: DirectChatSummary[];
};

export type ExpiredEventsRange = { kind: "expired_events_range"; start: number; end: number };

export function messageContextsEqual(
    a: MessageContext | undefined,
    b: MessageContext | undefined,
): boolean {
    if (a === undefined && b === undefined) {
        return true;
    }

    if (a === undefined || b === undefined) {
        return false;
    }

    return (
        chatIdentifiersEqual(a.chatId, b.chatId) &&
        a.threadRootMessageIndex === b.threadRootMessageIndex
    );
}

export function chatIdentifierUnset(id: ChatIdentifier | undefined): boolean {
    if (id === undefined) return true;
    switch (id.kind) {
        case "channel":
            return id.channelId === 0;
        case "direct_chat":
            return id.userId === "";
        case "group_chat":
            return id.groupId === "";
    }
}

export function chatIdentifiersEqual(
    a: ChatIdentifier | undefined,
    b: ChatIdentifier | undefined,
): boolean {
    if (a === undefined && b === undefined) {
        return true;
    }

    if (a === undefined || b === undefined) {
        return false;
    }

    if (a.kind !== b.kind) {
        return false;
    }

    switch (a.kind) {
        case "channel":
            return (
                b.kind === "channel" &&
                a.communityId === b.communityId &&
                a.channelId === b.channelId
            );
        case "direct_chat":
            return b.kind === "direct_chat" && a.userId === b.userId;
        case "group_chat":
            return b.kind === "group_chat" && a.groupId === b.groupId;
    }
}

export type UserCanisterChannelSummary = {
    id: ChannelIdentifier;
    readByMeUpTo?: number;
    dateReadPinned?: bigint;
    threadsRead: Record<number, number>;
    archived: boolean;
};

export type UserCanisterCommunitySummary = {
    id: CommunityIdentifier;
    index: number;
    channels: UserCanisterChannelSummary[];
    pinned: ChannelIdentifier[];
    archived: boolean;
    localUserIndex: string;
};

export type CommunitiesInitial = {
    summaries: UserCanisterCommunitySummary[];
};

export type InitialStateResponse = {
    blockedUsers: string[];
    communities: CommunitiesInitial;
    groupChats: GroupChatsInitial;
    avatarId: bigint | undefined;
    directChats: DirectChatsInitial;
    favouriteChats: FavouriteChatsInitial;
    timestamp: bigint;
    suspended: boolean;
    pinNumberSettings: PinNumberSettings | undefined;
    localUserIndex: string;
    achievements: ChitEvent[];
    achievementsLastSeen: bigint;
    streakEnds: bigint;
    streak: number;
    maxStreak: number;
    nextDailyClaim: bigint;
    chitBalance: number;
    totalChitEarned: number;
    referrals: Referral[];
    walletConfig: WalletConfig;
    messageActivitySummary: MessageActivitySummary;
    bots: Map<string, GrantedBotPermissions>;
    bitcoinAddress: string | undefined;
    oneSecAddress: string | undefined;
    solanaAddress: string | undefined;
    streakInsurance?: StreakInsurance;
    premiumItems: Set<PremiumItem>;
    pinnedChats: ChatIdentifier[];
};

export type StreakInsurance = {
    daysInsured: number;
    daysMissed: number;
};

export type MessageActivitySummary = {
    readUpToTimestamp: bigint;
    latestTimestamp: bigint;
    unreadCount: number;
};

export type MessageActivityEvent = {
    messageContext: MessageContext;
    eventIndex: number;
    messageId: bigint;
    messageIndex: number;
    activity: MessageActivity;
    timestamp: bigint;
    userId: string | undefined;
    message: Message | undefined;
};

export type MessageActivity =
    | "mention"
    | "reaction"
    | "quote_reply"
    | "tip"
    | "crypto"
    | "poll_vote"
    | "p2p_swap_accepted";

export type MessageActivityFeedResponse = {
    total: number;
    events: MessageActivityEvent[];
};

export type PinNumberSettings = {
    length: number;
    attemptsBlockedUntil: bigint | undefined;
};

export type PinNumberResolver = {
    resolve: (pin: string) => void;
    reject: () => void;
    message: string | undefined;
};

export type RulesAcceptanceResolver = {
    resolve: (accepted: boolean) => void;
};

export type AcceptedRules = {
    chat: number | undefined;
    community: number | undefined;
};

export type UpdatesResponse = UpdatesSuccessResponse | SuccessNoUpdates;

export type UpdatesSuccessResponse = {
    kind: "success";
    timestamp: bigint;
    communities: CommunitiesUpdates;
    blockedUsers: string[] | undefined;
    favouriteChats: FavouriteChatsUpdates;
    groupChats: GroupChatsUpdates;
    avatarId: OptionUpdate<bigint>;
    directChats: DirectChatsUpdates;
    suspended: boolean | undefined;
    pinNumberSettings: OptionUpdate<PinNumberSettings>;
    achievements: ChitEvent[];
    achievementsLastSeen: bigint | undefined;
    chitBalance: number;
    streakEnds: bigint;
    streak: number;
    maxStreak: number;
    nextDailyClaim: bigint;
    totalChitEarned: number;
    referrals: Referral[];
    walletConfig: WalletConfig | undefined;
    messageActivitySummary: MessageActivitySummary | undefined;
    botsAddedOrUpdated: InstalledBotDetails[];
    botsRemoved: string[];
    bitcoinAddress: string | undefined;
    oneSecAddress: string | undefined;
    solanaAddress: string | undefined;
    streakInsurance: OptionUpdate<StreakInsurance>;
    premiumItems: Set<PremiumItem> | undefined;
    pinnedChats: ChatIdentifier[] | undefined;
};

export type DirectChatsUpdates = {
    added: DirectChatSummary[];
    updated: DirectChatSummaryUpdates[];
    removed: string[];
};

export type GroupChatsUpdates = {
    added: UserCanisterGroupChatSummary[];
    updated: UserCanisterGroupChatSummaryUpdates[];
    removed: string[];
};

export type FavouriteChatsUpdates = {
    chats?: ChatIdentifier[];
    pinned?: ChatIdentifier[];
};

export type CommunitiesUpdates = {
    added: UserCanisterCommunitySummary[];
    updated: UserCanisterCommunitySummaryUpdates[];
    removed: string[];
};

export type UserCanisterCommunitySummaryUpdates = {
    id: CommunityIdentifier;
    channels: UserCanisterChannelSummaryUpdates[];
    pinned?: ChannelIdentifier[];
    index?: number;
    archived?: boolean;
};

export type UserCanisterChannelSummaryUpdates = {
    id: ChannelIdentifier;
    readByMeUpTo?: number;
    dateReadPinned?: bigint;
    threadsRead: Record<number, number>;
    archived?: boolean;
};

export type UserCanisterGroupChatSummary = {
    id: GroupChatIdentifier;
    readByMeUpTo: number | undefined;
    threadsRead: Record<number, number>;
    archived: boolean;
    dateReadPinned: bigint | undefined;
    localUserIndex: string;
};

export type UserCanisterGroupChatSummaryUpdates = {
    id: GroupChatIdentifier;
    readByMeUpTo: number | undefined;
    threadsRead: Record<number, number>;
    archived: boolean | undefined;
    dateReadPinned: bigint | undefined;
};

export type DirectChatSummaryUpdates = {
    id: DirectChatIdentifier;
    kind: "direct_chat";
    readByThemUpTo?: number;
    readByMeUpTo?: number;
    lastUpdated: bigint;
    latestMessage?: EventWrapper<Message>;
    latestEventIndex?: number;
    latestMessageIndex?: number;
    notificationsMuted?: boolean;
    updatedEvents: UpdatedEvent[];
    eventsTTL: OptionUpdate<bigint>;
    eventsTtlLastUpdated?: bigint;
    metrics?: Metrics;
    myMetrics?: Metrics;
    archived?: boolean;
    videoCallInProgress: OptionUpdate<VideoCallInProgress>;
};

export type GroupSubtypeUpdate =
    | { kind: "no_change" }
    | { kind: "set_to_none" }
    | { kind: "set_to_some"; subtype: GroupSubtype };

export type ThreadSyncDetailsUpdates = {
    threadRootMessageIndex: number;
    lastUpdated: bigint;
    readUpTo?: number;
    latestEventIndex?: number;
    latestMessageIndex?: number;
};

export type ThreadSyncDetails = {
    threadRootMessageIndex: number;
    lastUpdated: bigint;
    readUpTo?: number;
    latestEventIndex: number;
    latestMessageIndex: number;
    // How many of the latest replies, counting back from the newest, are the user's own (absent
    // from older canisters and caches, meaning none are known to be)
    myLatestReplies?: number;
};

/**
 * The index of a thread's latest reply that can be unread: the user's own replies after everyone
 * else's can't be, while another person's reply always can.
 */
export function latestUnreadableReply(thread: ThreadSyncDetails): number {
    return thread.latestMessageIndex - (thread.myLatestReplies ?? 0);
}

export type Member = {
    role: MemberRole;
    userId: string;
    displayName: string | undefined;
    lapsed: boolean;
};

export type FullMember = Member & UserSummary;

export type GroupChatDetailsResponse =
    | GroupChatDetails
    | { kind: "success_no_updates"; timestamp: bigint }
    | OCError
    | Failure;

export type GroupChatDetailsUpdatesResponse =
    | ({ kind: "success" } & GroupChatDetailsUpdates)
    | { kind: "success_no_updates"; timestamp: bigint }
    // The details in full, because the canister no longer has all of the updates asked for, or
    // there are too many of them, as the canister found or as found when it couldn't return them
    | { kind: "snapshot"; details: GroupChatDetails }
    | Failure;

// Those of the users asked about who are members
export type LookupMembersResponse = { kind: "success"; members: Member[] } | OCError | Failure;

export type GroupChatDetails = {
    // All of the members, unless `moreMembersAfter` is set, in which case the first page of them
    // and any who have since been looked up
    members: Member[];
    // Set if not all of the members are held, to the user id after which those not in the first
    // page start
    moreMembersAfter?: string;
    blockedUsers: Set<string>;
    invitedUsers: Set<string>;
    // The pinned messages' indexes, each with when it was pinned and by whom
    pinnedMessages: Map<number, PinDetails>;
    rules: VersionedRules;
    timestamp: bigint;
    bots: InstalledBotDetails[];
    webhooks: WebhookDetails[];
};

// When a message was pinned and who pinned it. Who isn't known for messages pinned before the
// backend recorded it, and neither is known for a pin just made here.
export type PinDetails = {
    timestamp?: bigint;
    pinnedBy?: string;
};

export type GroupChatDetailsUpdates = {
    membersAddedOrUpdated: Member[];
    membersRemoved: Set<string>;
    blockedUsersAdded: Set<string>;
    blockedUsersRemoved: Set<string>;
    pinnedMessagesRemoved: Set<number>;
    pinnedMessagesAdded: Map<number, PinDetails>;
    rules?: VersionedRules;
    invitedUsers?: Set<string>;
    timestamp: bigint;
    botsAddedOrUpdated: InstalledBotDetails[];
    botsRemoved: Set<string>;
    webhooks?: WebhookDetails[];
};

export type ChatSummary = DirectChatSummary | MultiUserChat;

export type MultiUserChat = GroupChatSummary | ChannelSummary;

export type ChatType = ChatSummary["kind"];

type ChatSummaryCommon = HasMembershipRole & {
    lastUpdated: bigint;
    // When the details of a group or channel (its members, rules, pinned messages, etc) last
    // changed. Unlike `lastUpdated` this doesn't move on with each message, so it says whether the
    // details already held are still up to date. Undefined if the canister predates it.
    detailsLastUpdated?: bigint;
    latestMessage: EventWrapper<Message> | undefined;
    latestEventIndex: number;
    latestMessageIndex: number | undefined;
    metrics: Metrics;
    membership: ChatMembership;
    eventsTTL: bigint | undefined;
    eventsTtlLastUpdated: bigint;
    videoCallInProgress?: VideoCallInProgress;
};

export type ChannelSummary = DataContent &
    AccessControlled &
    ChatSummaryCommon &
    HasLevel &
    Permissioned<ChatPermissions> & {
        kind: "channel";
        id: ChannelIdentifier;
        subtype: GroupSubtype;
        name: string;
        description: string;
        minVisibleEventIndex: number;
        minVisibleMessageIndex: number;
        memberCount: number;
        dateLastPinned: bigint | undefined;
        dateReadPinned: bigint | undefined;
        isInvited: boolean;
        messagesVisibleToNonMembers: boolean;
        externalUrl?: string;
    };

export type DirectChatSummary = ChatSummaryCommon & {
    kind: "direct_chat";
    id: DirectChatIdentifier;
    them: DirectChatIdentifier;
    readByThemUpTo: number | undefined;
    dateCreated: bigint;
};

export type GroupChatSummary = DataContent &
    ChatSummaryCommon &
    AccessControlled &
    HasLevel &
    Permissioned<ChatPermissions> & {
        kind: "group_chat";
        id: GroupChatIdentifier;
        name: string;
        description: string;
        minVisibleEventIndex: number;
        minVisibleMessageIndex: number;
        memberCount: number;
        subtype: GroupSubtype;
        previewed: boolean;
        dateLastPinned: bigint | undefined;
        dateReadPinned: bigint | undefined;
        localUserIndex: string;
        isInvited: boolean;
        messagesVisibleToNonMembers: boolean;
        verified: boolean;
        moderationFlags?: number;
    };

export function nullMembership(): ChatMembership {
    return {
        joined: BigInt(0),
        role: ROLE_NONE,
        mentions: [],
        latestThreads: [],
        myMetrics: emptyChatMetrics(),
        notificationsMuted: false,
        atEveryoneMuted: false,
        readByMeUpTo: undefined,
        archived: false,
        rulesAccepted: false,
        lapsed: false,
    };
}

export type ChatMembership = {
    joined: bigint;
    role: ChatPermissionRole;
    mentions: Mention[];
    latestThreads: ThreadSyncDetails[];
    // How far the user has read threads `latestThreads` doesn't list (yet), by root message index
    unlistedThreadsRead?: Record<number, number>;
    myMetrics: Metrics;
    notificationsMuted: boolean;
    atEveryoneMuted: boolean;
    readByMeUpTo: number | undefined;
    archived: boolean;
    rulesAccepted: boolean;
    lapsed: boolean;
};

export type GroupCanisterSummaryResponse =
    | GroupCanisterGroupChatSummary
    | CallerNotInGroup
    | CanisterNotFound
    | OCError;

export type GroupCanisterSummaryUpdatesResponse =
    | GroupCanisterGroupChatSummaryUpdates
    | { kind: "success_no_updates" }
    | CallerNotInGroup
    | OCError;

export type GroupCanisterGroupChatSummary = AccessControlled &
    Permissioned<ChatPermissions> & {
        id: GroupChatIdentifier;
        lastUpdated: bigint;
        detailsLastUpdated?: bigint;
        name: string;
        description: string;
        subtype: GroupSubtype;
        avatarId: bigint | undefined;
        minVisibleEventIndex: number;
        minVisibleMessageIndex: number;
        latestMessage: EventWrapper<Message> | undefined;
        latestEventIndex: number;
        latestMessageIndex: number | undefined;
        memberCount: number;
        metrics: Metrics;
        dateLastPinned: bigint | undefined;
        eventsTTL?: bigint;
        eventsTtlLastUpdated: bigint;
        localUserIndex: string;
        videoCallInProgress?: VideoCallInProgress;
        messagesVisibleToNonMembers: boolean;
        membership: GroupCanisterGroupMembership;
        verified: boolean;
        moderationFlags: number;
    };

export type GroupCanisterGroupMembership = {
    role: ChatPermissionRole;
    notificationsMuted: boolean;
    atEveryoneMuted: boolean;
    lapsed: boolean;
    joined: bigint;
    rulesAccepted: boolean;
    latestThreads: ThreadSyncDetails[];
    mentions: Mention[];
    myMetrics: Metrics;
};

export type UpdatedEvent = {
    eventIndex: number;
    threadRootMessageIndex?: number;
    timestamp: bigint;
};

export type GroupCanisterGroupChatSummaryUpdates = {
    id: GroupChatIdentifier;
    lastUpdated: bigint;
    detailsLastUpdated?: bigint;
    name: string | undefined;
    description: string | undefined;
    subtype: OptionUpdate<GroupSubtype>;
    avatarId: OptionUpdate<bigint>;
    public: boolean | undefined;
    latestMessage: EventWrapper<Message> | undefined;
    latestEventIndex: number | undefined;
    latestMessageIndex: number | undefined;
    memberCount: number | undefined;
    permissions: ChatPermissions | undefined;
    metrics: Metrics | undefined;
    frozen: OptionUpdate<boolean>;
    updatedEvents: UpdatedEvent[];
    dateLastPinned: bigint | undefined;
    gateConfig: OptionUpdate<AccessGateConfig>;
    eventsTTL: OptionUpdate<bigint>;
    eventsTtlLastUpdated?: bigint;
    videoCallInProgress: OptionUpdate<VideoCallInProgress>;
    messagesVisibleToNonMembers?: boolean;
    membership: GroupMembershipUpdates | undefined;
    verified?: boolean;
    moderationFlags?: number;
};

export type GroupMembershipUpdates = {
    myRole: MemberRole | undefined;
    notificationsMuted: boolean | undefined;
    atEveryoneMuted: boolean | undefined;
    lapsed: boolean | undefined;
    unfollowedThreads: number[];
    rulesAccepted: boolean | undefined;
    latestThreads: GroupCanisterThreadDetails[];
    mentions: Mention[];
    myMetrics: Metrics | undefined;
};

export type GroupCanisterThreadDetails = {
    threadRootMessageIndex: number;
    lastUpdated: bigint;
    latestEventIndex: number;
    latestMessageIndex: number;
    myLatestReplies?: number;
};

export type GroupSubtype = GovernanceProposalsSubtype | undefined;

export type GovernanceProposalsSubtype = {
    kind: "governance_proposals";
    isNns: boolean;
    governanceCanisterId: string;
};

export type Mention = {
    messageId: bigint;
    eventIndex: number;
    messageIndex: number;
};

export type CandidateMember = {
    role: MemberRole;
    user: UserSummary;
};

export type CandidateGroupChat = AccessControlled &
    HasLevel &
    HasMembershipRole &
    Permissioned<ChatPermissions> & {
        id: MultiUserChatIdentifier;
        kind: "candidate_group_chat";
        name: string;
        description: string;
        rules: UpdatedRules;
        members: CandidateMember[];
        avatar?: DataContent;
        eventsTTL?: bigint;
        messagesVisibleToNonMembers?: boolean;
        externalUrl?: string;
        verified: boolean;
    };

export type CandidateChannel = CandidateGroupChat;

export type CreateGroupResponse = CreateGroupSuccess | OCError | Offline;

// A new group or channel. The client shows it before its first sync, so a group comes with its
// LocalUserIndex, which access tokens are requested from. A channel uses its community's.
export type CreateGroupSuccess = CreatedGroup | CreatedChannel;

export type CreatedGroup = {
    kind: "success";
    canisterId: GroupChatIdentifier;
    localUserIndex: string;
};

export type CreatedChannel = { kind: "success"; canisterId: ChannelIdentifier };

// By the new chat's id, which a worker of any version returns
export function isCreatedGroup(created: CreateGroupSuccess): created is CreatedGroup {
    return created.canisterId.kind === "group_chat";
}

export type CreateGroupInternalError = InternalError;

export type CreateGroupInvalidName = {
    kind: "invalid_name";
};

export type CreateGroupNameTooLong = {
    kind: "name_too_long";
};

export type CreateGroupNameTooShort = {
    kind: "name_too_short";
};

export type CreateGroupNameReserved = {
    kind: "name_reserved";
};

export type CreateGroupDescriptionTooLong = {
    kind: "description_too_long";
};

export type GroupNameTaken = {
    kind: "group_name_taken";
};

export type AvatarTooBig = {
    kind: "avatar_too_big";
};

export type GroupRulesTooLong = {
    kind: "rules_too_long";
};

export type GroupRulesTooShort = {
    kind: "rules_too_short";
};

export type MaxGroupsCreated = {
    kind: "max_groups_created";
};

export type CreateGroupThrottled = {
    kind: "throttled";
};

export type UnauthorizedToCreatePublicGroup = {
    kind: "unauthorized_to_create_public_group";
};

export type MemberLimitReached = {
    kind: "member_limit_reached";
};

export type EditMessageResponse = Success | OCError | Offline;

export type SendMessageResponse =
    | SendMessageSuccess
    | SendMessageRecipientBlocked
    | SendMessageInvalidRequest
    | SendMessageTooLong
    | SendMessageEmpty
    | TransferCannotBeZero
    | TransferCannotBeToSelf
    | SendMessageRecipientNotFound
    | TransferLimitExceeded
    | TransferSuccess
    | InvalidPoll
    | SendMessageNotInGroup
    | CallerNotInGroup
    | InternalError
    | CryptoCurrencyNotSupported
    | NotAuthorised
    | ThreadMessageNotFound
    | UserSuspended
    | UserLapsed
    | Failure
    | ChatFrozen
    | RulesNotAccepted
    | Offline
    | CommunityRulesNotAccepted
    | P2PSwapSetUpFailed
    | DuplicateMessageId
    | PinNumberFailures
    | MessageThrottled
    | MessageAlreadyExists
    | OCError;

export type MessageAlreadyExists = {
    kind: "message_already_exists";
};

export type SendMessageSuccess = {
    kind: "success";
    timestamp: bigint;
    messageIndex: number;
    eventIndex: number;
    expiresAt?: number; // Timestamp in seconds
};

export type TransferSuccess = {
    kind: "transfer_success";
    timestamp: bigint;
    messageIndex: number;
    eventIndex: number;
    transfer: CompletedCryptocurrencyTransfer;
    expiresAt?: number; // Timestamp in seconds
};

export type InvalidPoll = {
    kind: "invalid_poll";
};

export type ThreadMessageNotFound = {
    kind: "thread_message_not_found";
};

export type CryptoCurrencyNotSupported = {
    kind: "cryptocurrency_not_supported";
};

export type TransferLimitExceeded = {
    kind: "transfer_limit_exceeded";
};

export type TransferCannotBeZero = {
    kind: "transfer_cannot_be_zero";
};

export type TransferCannotBeToSelf = {
    kind: "transfer_cannot_be_to_self";
};

export type SendMessageRecipientBlocked = {
    kind: "recipient_blocked";
};

export type SendMessageInvalidRequest = {
    kind: "invalid_request";
    reason: string;
};

export type SendMessageTooLong = {
    kind: "text_too_long";
};

export type SendMessageEmpty = {
    kind: "message_empty";
};

export type SendMessageRecipientNotFound = {
    kind: "recipient_not_found";
};

export type SendMessageNotInGroup = {
    kind: "not_in_group";
};

export type GateCheckFailed = {
    kind: "gate_check_failed";
    reason: GateCheckFailedReason;
};

export type GateCheckFailedReason =
    | "not_diamond"
    | "no_sns_neuron_found"
    | "dissolve_delay_not_met"
    | "min_stake_not_met"
    | "payment_failed"
    | "insufficient_balance"
    | "failed_verified_credential_check"
    | "no_unique_person_proof"
    | "not_lifetime_diamond"
    | "locked"
    | "not_referred_by_member"
    | "chit_earned_too_low";

export type ChatFrozenEvent = {
    kind: "chat_frozen";
    frozenBy: string;
    reason: string | undefined;
};

export type RulesNotAccepted = {
    kind: "rules_not_accepted";
};

export type CommunityRulesNotAccepted = {
    kind: "community_rules_not_accepted";
};

export type P2PSwapSetUpFailed = {
    kind: "p2p_swap_setup_failed";
    text: string;
};

export type DuplicateMessageId = {
    kind: "duplicate_message_id";
};

export type MessageThrottled = {
    kind: "message_throttled";
};

export type PinRequired = {
    kind: "pin_required";
};

export type PinIncorrect = {
    kind: "pin_incorrect";
    nextRetryAt: bigint;
};

export type TooManyFailedPinAttempts = {
    kind: "too_main_failed_pin_attempts";
    nextRetryAt: bigint;
};

export type GateUpdatedEvent = {
    kind: "gate_updated";
    updatedBy: string;
};

export type UsersInvitedEvent = {
    kind: "users_invited";
    userIds: string[];
    invitedBy: string;
};

export type ChatUnfrozenEvent = {
    kind: "chat_unfrozen";
    unfrozenBy: string;
};

export type EventsTimeToLiveUpdated = {
    kind: "events_ttl_updated";
    updatedBy: string;
    newTimeToLive: bigint | undefined;
};

export type MembersAddedToDefaultChannel = {
    kind: "members_added_to_default_channel";
    count: number;
};

export type EmptyEvent = {
    kind: "empty";
};

export type ExternalUrlUpdated = {
    kind: "external_url_updated";
    newUrl?: string;
    updatedBy: string;
};

export type SetAvatarResponse = Success | OCError | Offline;
export type ChangeRoleResponse = Success | OCError | Offline;
export type DeleteGroupResponse = Success | OCError | Offline;
export type RemoveMemberResponse = Success | OCError | Offline | Failure;
export type BlockUserResponse = Success | OCError | Offline;
export type UnblockUserResponse = Success | OCError | Offline;
export type LeaveGroupResponse = Success | OCError | Offline;

export type JoinGroupResponse =
    | (Success & { group: MultiUserChat })
    | SuccessJoinedCommunity
    | JoinedCommunityNotChannel
    | GateCheckFailed
    | Failure
    | Offline
    | OCError;

export type SuccessJoinedCommunity = {
    kind: "success_joined_community";
    community: CommunitySummary;
};

// joining a channel joined its community, but the channel refused the user
export type JoinedCommunityNotChannel = {
    kind: "joined_community_not_channel";
    community: CommunitySummary;
    channelFailure: GateCheckFailed | OCError;
};

export type MarkReadRequest = {
    readUpTo: number | undefined;
    chatId: ChatIdentifier;
    threads: ThreadRead[];
    dateReadPinned: bigint | undefined;
}[];

export type ThreadRead = {
    threadRootMessageIndex: number;
    readUpTo: number;
};

export type MarkReadResponse = "success";

export type UpdateGroupResponse =
    | {
          kind: "success";
          rulesVersion: number | undefined;
      }
    | { kind: "not_authorized" }
    | { kind: "name_too_short" }
    | { kind: "name_too_long" }
    | { kind: "name_reserved" }
    | { kind: "desc_too_long" }
    | { kind: "unchanged" }
    | { kind: "name_taken" }
    | { kind: "not_in_group" }
    | { kind: "avatar_too_big" }
    | { kind: "rules_too_short" }
    | { kind: "rules_too_long" }
    | { kind: "user_suspended" }
    | { kind: "user_lapsed" }
    | { kind: "chat_frozen" }
    | { kind: "internal_error" }
    | { kind: "failure" }
    | { kind: "access_gate_invalid" }
    | Offline
    | OCError;

/** What an edit changes about a group. A field left out stays as it is. */
export type GroupChanges = {
    name?: string;
    description?: string;
    rules?: UpdatedRules;
    permissions?: OptionalChatPermissions;
    /** A new avatar's bytes, or "set_to_none" to remove it. */
    avatar?: OptionUpdate<Uint8Array>;
    eventsTimeToLive?: OptionUpdate<bigint>;
    gateConfig?: AccessGateConfig;
    isPublic?: boolean;
    messagesVisibleToNonMembers?: boolean;
    externalUrl?: string;
};

/**
 * A change the user has to confirm before it is saved: renaming a verified group, which loses its
 * verification, or making a group public or private
 */
export type GroupChangeConfirmation = "verified_name" | "visibility";

export type UpdateGroupOutcome =
    | { kind: "success" }
    | { kind: "unchanged" }
    | { kind: "needs_confirmation"; confirmation: GroupChangeConfirmation }
    | { kind: "failed"; message: ResourceKey };

/** `created_without_invites` means the group was created but inviting the chosen users failed */
/** Converting a group to a community, or importing it into one: the channel it became. */
export type GroupMoveOutcome =
    | { kind: "success"; channelId: ChannelIdentifier }
    | { kind: "failed"; message: ResourceKey };

export type CreateGroupOutcome =
    | { kind: "created"; chatId: MultiUserChatIdentifier }
    | { kind: "created_without_invites"; chatId: MultiUserChatIdentifier; message: ResourceKey }
    | { kind: "failed"; message: ResourceKey };

export type UpdatePermissionsResponse =
    | "success"
    | "not_authorized"
    | "not_in_group"
    | "user_suspended"
    | "user_lapsed"
    | "chat_frozen"
    | "offline";

export type AddRemoveReactionResponse = Success | OCError | Offline;
export type DeleteMessageResponse = Success | OCError | Offline;

export type UndeleteMessageResponse =
    | {
          kind: "success";
          message: Message;
      }
    | Failure
    | OCError
    | Offline;

export type PushEventSuccess = {
    kind: "success";
    eventIndex: number;
    timestamp: bigint;
};

export type UnpinMessageResponse = PushEventSuccess | OCError | Offline;
export type PinMessageResponse = PushEventSuccess | OCError | Offline;

export type DeletedGroupMessageResponse =
    | {
          kind: "success";
          content: MessageContent;
      }
    | OCError
    | Offline;

export type DeletedDirectMessageResponse =
    | {
          kind: "success";
          content: MessageContent;
      }
    | OCError
    | Offline;

export type RegisterPollVoteResponse = Success | OCError | Offline;
export type InviteCodeResponse = InviteCodeSuccess | OCError | Offline | Failure;

export type InviteCodeSuccess = {
    kind: "success";
    code?: string;
};

export type EnableInviteCodeResponse = EnableInviteCodeSuccess | OCError | Offline | Failure;

export type EnableInviteCodeSuccess = {
    kind: "success";
    code: string;
};

export type DisableInviteCodeResponse = Success | OCError | Offline | Failure;
export type ResetInviteCodeResponse = ResetInviteCodeSuccess | OCError | Offline | Failure;

export type ResetInviteCodeSuccess = {
    kind: "success";
    code: string;
};

/** A group's or community's invite link, as the backend last reported it */
export type InviteLink =
    | { kind: "public" } // anyone can join, so the link carries no code
    | { kind: "none" } // a private channel: it has no invite link of its own
    | { kind: "disabled" }
    | { kind: "enabled"; code: string };

/** The link after an invite link operation, or why it failed, in which case the link is unchanged */
export type InviteLinkOutcome = InviteLink | { kind: "failed"; message: ResourceKey };

export type ThreadPreviewsResponse = ThreadPreviewsSuccess | OCError | Offline;

export type ThreadPreviewsSuccess = {
    kind: "thread_previews_success";
    threads: ThreadPreview[];
};

export type ThreadPreview = {
    chatId: ChatIdentifier;
    latestReplies: EventWrapper<Message>[];
    totalReplies: number;
    rootMessage: EventWrapper<Message>;
};

export type MessageAction = "emoji" | "file" | undefined;

export type Metrics = {
    audioMessages: number;
    edits: number;
    cryptoMessages: number;
    giphyMessages: number;
    deletedMessages: number;
    reportedMessages: number;
    fileMessages: number;
    pollVotes: number;
    textMessages: number;
    imageMessages: number;
    replies: number;
    videoMessages: number;
    polls: number;
    reactions: number;
};

export type RegisterProposalVoteResponse =
    | Success
    | OCError
    | Offline
    | Failure
    | NeuronVotesFailed;

/** None of the user's neurons could vote on the proposal */
export type NeuronVotesFailed = {
    kind: "neuron_votes_failed";
    failures: NeuronVoteFailure[];
};

export type NeuronVoteFailure = {
    neuronId: string;
    reason: NeuronVoteFailureReason;
};

/**
 * Governance only says a neuron isn't eligible, since its ballot is fixed when the proposal is
 * submitted, so `dissolve_delay_too_short` is worked out from the neuron's current dissolve delay
 */
export type NeuronVoteFailureReason =
    | { kind: "dissolve_delay_too_short"; dissolveDelaySeconds: bigint; minimumSeconds: bigint }
    | { kind: "not_eligible" }
    | { kind: "rejected"; message: string }
    | { kind: "call_failed" };

/** How a vote on a proposal went. `skipped` means nothing was sent because the user has already voted or a vote is in flight */
export type ProposalVoteOutcome =
    | { kind: "voted" }
    | { kind: "skipped" }
    | { kind: "no_eligible_neurons" }
    | { kind: "neuron_votes_failed"; failures: NeuronVoteFailureMessage[] }
    | { kind: "failed"; message: ResourceKey };

export type NeuronVoteFailureMessage = {
    neuronId: string;
    reason: ResourceKey;
};

export type ListNervousSystemFunctionsResponse = {
    reservedIds: bigint[];
    functions: NervousSystemFunction[];
};

export type NervousSystemFunction = {
    id: number;
    name: string;
    description: string;
    functionType?: SnsFunctionType;
};

export type SnsFunctionType =
    | { kind: "native_nervous_system_function" }
    | { kind: "generic_nervous_system_function" };

export type ActiveGroupsResponse = {
    timestamp: bigint;
    activeGroups: string[];
    deletedGroups: DeletedInfo[];
    deletedCommunities: DeletedInfo[];
    activeCommunities: string[];
};

export type DeletedInfo = {
    id: string;
    timestamp: bigint;
    name: string;
    public: boolean;
    deletedBy: string;
};

export type FreezeGroupResponse =
    | EventWrapper<ChatFrozenEvent>
    | "chat_already_frozen"
    | "chat_not_found"
    | "not_authorized"
    | "internal_error"
    | "offline";

export type UnfreezeGroupResponse =
    | EventWrapper<ChatUnfrozenEvent>
    | "chat_not_frozen"
    | "chat_not_found"
    | "not_authorized"
    | "internal_error"
    | "offline";

export type DeleteFrozenGroupResponse =
    | "success"
    | "chat_not_frozen"
    | "chat_not_frozen_long_enough"
    | "chat_not_found"
    | "not_authorized"
    | "internal_error"
    | "offline";

export type AddHotGroupExclusionResponse =
    | "success"
    | "chat_already_excluded"
    | "chat_not_found"
    | "not_authorized"
    | "internal_error"
    | "offline";

export type RemoveHotGroupExclusionResponse =
    | "success"
    | "chat_not_excluded"
    | "chat_not_found"
    | "not_authorized"
    | "internal_error"
    | "offline";

export type SetGroupUpgradeConcurrencyResponse =
    | "success"
    | "not_authorized"
    | "internal_error"
    | "offline";
export type SetCommunityModerationFlagsResponse =
    | "success"
    | "community_not_found"
    | "not_authorized"
    | "invalid_flags"
    | "internal_error"
    | "offline";
export type SetGroupModerationFlagsResponse =
    | "success"
    | "chat_not_found"
    | "not_authorized"
    | "invalid_flags"
    | "internal_error"
    | "offline";

export type MarkPinnedMessagesReadResponse = Success | OCError | Offline;
export type ClaimPrizeResponse = Success | OCError | Failure | Offline;
/** What claiming a prize came to, with what to tell the user if it failed. */
export type ClaimPrizeOutcome = Success | { kind: "failed"; message: ResourceKey };
export type DeclineInvitationResponse = Success | OCError | Offline;

export type PublicGroupSummaryResponse =
    | (Success & { group: GroupChatSummary })
    | OCError
    | Failure
    | Offline
    | GroupMoved;

export type GroupMoved = { kind: "group_moved"; location: ChannelIdentifier };

export type TipMessageResponse = Success | OCError | Failure;

/**
 * How tipping a message went. `pin_failed` means the PIN the user entered was refused; the message
 * to show for that is in the PIN failure store, since it counts down to the next attempt.
 */
export type TipOutcome =
    | { kind: "tipped" }
    | { kind: "cancelled" }
    | { kind: "pin_failed" }
    | { kind: "failed"; message: ResourceKey };

/**
 * How sending tokens to a user in a message went. `pin_failed` means the PIN the user entered was
 * refused; the message to show for that is in the PIN failure store, since it counts down to the
 * next attempt. `sent` carries the ledger block the transfer went in, when the backend says.
 */
export type CryptoTransferOutcome =
    | { kind: "sent"; blockIndex?: bigint }
    | { kind: "cancelled" }
    | { kind: "pin_failed" }
    | { kind: "failed"; message: ResourceKey };

/**
 * How a message sent from the composer went, up to the moment it shows in the chat. `posted`: it
 * shows (a failure after that shows on the message, which can be retried). Anything else: nothing
 * was sent, and the draft is the user's to keep. `busy`: a send from the same chat or thread is
 * still on its way to the chat, so this one wasn't started.
 *
 * A payment the new UIs send waits for the backend's answer instead (#11026). `pin_failed`: refused
 * for its PIN (`pinNumberFailureStore` has why), and it's back in the draft. `payment_unconfirmed`:
 * it failed some other way, so it may have been made: it's gone from the draft, not to be sent twice.
 */
export type SendMessageOutcome =
    | { kind: "posted" }
    | { kind: "rules_declined" }
    | { kind: "pin_cancelled" }
    | { kind: "pin_failed" }
    | { kind: "payment_unconfirmed" }
    | { kind: "throttled" }
    | { kind: "busy" }
    | { kind: "failed" };

/**
 * What a send does when the chat refuses it because the user hasn't accepted its rules, or its
 * community's, which the client took to be accepted (they were changed to need accepting again
 * since it last synced). `fail`: the message shows as failed, with Retry, as the old UIs have it.
 * `prompt`: the latest rules are loaded and the user is asked to accept them, as before any send
 * that needs them; accepted, the message is sent again with the acceptance; declined, it stays
 * failed. `asked`: the new UIs' send that has just asked (or needs no asking): refused, it stays
 * failed without asking again. With `prompt` and `asked` a message refused for the rules is sent
 * again by itself once the user accepts them on another send in the chat; with `fail` it isn't.
 */
export type RulesRefusedSend = "fail" | "prompt" | "asked";

/**
 * How forwarding a message to several chats at once went. `forwarded`: every chat has it (and the
 * note). `throttled`: it would take more sends than the send throttle allows in the next minute, so
 * nothing was sent. `failed`: some chat didn't get it.
 */
export type ForwardMessageOutcome =
    | { kind: "forwarded" }
    | { kind: "throttled" }
    | { kind: "failed" };

/**
 * How sending what the user typed in a direct chat with a bot went. `sent`: it shows in the chat
 * and went to the bot as its direct-message command. `no_direct_command`: the bot takes no direct
 * messages (or isn't known yet), so nothing was sent and the draft is the user's to keep.
 */
export type DirectBotMessageOutcome = { kind: "sent" } | { kind: "no_direct_command" };

/**
 * How attaching a file the user picked, dropped or pasted went. `attached`: it's the draft's
 * attachment. `not_permitted`: the user may not send that kind of content there (`permission`
 * names it). `failed`: it couldn't be prepared (too big, unreadable), `message` says why.
 */
export type AttachFileOutcome =
    | { kind: "attached" }
    | { kind: "not_permitted"; permission: MessagePermission }
    | { kind: "failed"; message: ResourceKey };

/**
 * How preparing a file the user picked to send went: `prepared`, as `content`, which is the
 * caller's to send; or refused as `AttachFileOutcome` says.
 */
export type PrepareAttachmentOutcome =
    | { kind: "prepared"; content: AttachmentContent }
    | Exclude<AttachFileOutcome, { kind: "attached" }>;

/**
 * What toggling a reaction on a message did: added it, took the user's own off again, or neither
 * (it was undone).
 */
export type ReactionToggled = "added" | "removed" | "failed";

// What the app needs to enter a call's room
export type VideoCallRoom = {
    token: string;
    roomName: string;
    messageId: bigint;
    callType: VideoCallType;
    // the call was already running, so this user is joining it rather than starting it
    joining: boolean;
};

export type VideoCallOutcome =
    | { kind: "joined" }
    | { kind: "no_meeting" }
    | { kind: "failed"; message: ResourceKey };

export type GroupAndCommunitySummaryUpdatesArgs = {
    canisterId: string;
    isCommunity: boolean;
    inviteCode: bigint | undefined;
    updatesSince: bigint | undefined;
};

export type GroupAndCommunitySummaryUpdatesResponseBatch = {
    timestamp: bigint;
    updates: GroupAndCommunitySummaryUpdatesResponse[];
    excessUpdates: string[];
    errors: [string, OCError][];
    notFound: string[];
};

export type GroupAndCommunitySummaryUpdatesResponse =
    | {
          kind: "group";
          value: GroupCanisterGroupChatSummary;
      }
    | {
          kind: "group_updates";
          value: GroupCanisterGroupChatSummaryUpdates;
      }
    | {
          kind: "community";
          value: CommunitySummary;
      }
    | {
          kind: "community_updates";
          value: CommunityCanisterCommunitySummaryUpdates;
      }
    | {
          kind: "not_found";
          canisterId: string;
      }
    | { kind: "error"; error: string; canisterId: string };

export type ChatEventsArgs = {
    context: MessageContext;
    args: ChatEventsArgsInner;
    latestKnownUpdate: bigint | undefined;
};

export type ChatEventsArgsInner =
    | {
          kind: "page";
          ascending: boolean;
          startIndex: number;
          eventIndexRange: [number, number];
      }
    | {
          kind: "by_index";
          events: number[];
      }
    | {
          kind: "window";
          midPoint: number;
          eventIndexRange: [number, number];
      };

export type ReplicaNotUpToDate = {
    kind: "replica_not_up_to_date";
    replicaTimestamp: bigint;
    clientTimestamp: bigint;
};

export type ChatEventsBatchResponse = {
    responses: ChatEventsResponse[];
    timestamp: bigint;
};

export type ChatEventsResponse =
    | {
          kind: "success";
          result: EventsSuccessResult<ChatEvent>;
      }
    | ReplicaNotUpToDate
    | { kind: "not_found" }
    | { kind: "internal_error"; error: string }
    | Failure
    | OCError;

export type AcceptP2PSwapResponse =
    | { kind: "success"; token1TxnIn: TransactionId }
    | OCError
    | { kind: "internal_error"; text: string };

export type CancelP2PSwapResponse = Success | OCError | { kind: "internal_error"; text: string };
export type JoinVideoCallResponse = Success | OCError | Offline;

export type VideoCallPresence = "default" | "owner" | "hidden";

export type SetVideoCallPresenceResponse = Success | OCError | Offline;

export type VideoCallParticipants = {
    participants: VideoCallParticipant[];
    hidden: VideoCallParticipant[];
    lastUpdated: bigint;
};

export type VideoCallParticipantsResponse = (Success & VideoCallParticipants) | OCError | Offline;

export type SetPinNumberResponse =
    | Success
    | PinNumberFailures
    | { kind: "too_short"; minLength: number }
    | { kind: "too_long"; maxLength: number }
    | { kind: "delegation_too_old" }
    | { kind: "malformed_signature" }
    | OCError;

export type PinNumberFailures = PinRequired | PinIncorrect | TooManyFailedPinAttempts;

export type CheckPinNumberResponse = Success | OCError;

export type MessageFilter = {
    id: bigint;
    regex: RegExp;
};

export type UnconfirmedMessageEvent = EventWrapper<Message> & { accepted: boolean };

export type UnconfirmedState = Map<bigint, UnconfirmedMessageEvent>;

export type NewUnconfirmedMessage = {
    timestamp: bigint;
    expiresAt?: number;
    messageId: bigint;
    sender: string;
    content: MessageContent;
    repliesTo?: ReplyContext;
    forwarded: boolean;
    blockLevelMarkdown: boolean;
    senderContext?: SenderContext;
    ogPreviews: OgPreview[];
};

export type VideoCallInProgress = {
    started: bigint;
    startedBy: string;
    messageIndex: number;
    messageId: bigint;
    callType: VideoCallType;
    joinedByCurrentUser: boolean;
};

export type PinnedByScope = Map<ChatListScope["kind"], ChatIdentifier[]>;

export type ChatEventType =
    | "Message"
    | "MessageEdited"
    | "MessageReaction"
    | "MessageTipped"
    | "MessageDeleted"
    | "MessageUndeleted"
    | "MessagePollVote"
    | "MessagePollEnded"
    | "MessagePrizeClaim"
    | "MessageP2pSwapCompleted"
    | "MessageP2pSwapCancelled"
    | "MessageVideoCall"
    | "MessageOther"
    | "Created"
    | "NameChanged"
    | "DescriptionChanged"
    | "RulesChanged"
    | "AvatarChanged"
    | "ExternalUrlUpdated"
    | "PermissionsChanged"
    | "GateUpdated"
    | "VisibilityChanged"
    | "InviteCodeChanged"
    | "Frozen"
    | "Unfrozen"
    | "DisappearingMessagesUpdated"
    | "MessagePinned"
    | "MessageUnpinned"
    | "MembersJoined"
    | "MembersLeft"
    | "RoleChanged"
    | "UsersInvited"
    | "UsersBlocked"
    | "UsersUnblocked"
    | "BotAdded"
    | "BotRemoved"
    | "BotUpdated"
    | "HistoryDeleted";

export function emptyEventsResponse<T extends ChatEvent>(): EventsSuccessResult<T> {
    return {
        events: [],
        expiredEventRanges: [],
        latestEventIndex: undefined,
    };
}

export type LinkPreview = MessagePreview | GenericPreview | OgPreview;

export type LinkPreviewBase = {
    url: string;
};

export type MessagePreview = LinkPreviewBase & {
    kind: "message";
    chatId: MultiUserChatIdentifier;
    threadRootMessageIndex: number | undefined;
    messageIndex: number;
};

export type RehydratedMessagePreview = {
    url: string;
    chatId: MultiUserChatIdentifier;
    threadRootMessageIndex: number | undefined;
    message: Omit<Message, "messagePreviews">;
};

export type GenericPreview = LinkPreviewBase & {
    kind: "generic";
};

// A link to a Twitch channel, video or clip, which plays in the message. It comes from the
// message's text (utils/twitch.ts), not from the sender, so it works for bridged messages too.
// `url` is the link as written in the text, which an OgPreview of it shares.
export type TwitchEmbed = LinkPreviewBase &
    (
        | { kind: "twitch_channel"; login: string }
        // `time` is where the video starts, as Twitch writes it, eg. 1h2m3s
        | { kind: "twitch_video"; videoId: string; time: string | undefined }
        | { kind: "twitch_clip"; slug: string }
    );
