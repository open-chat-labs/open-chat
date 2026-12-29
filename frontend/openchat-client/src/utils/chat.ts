import DRange from "drange";
import Identicon from "identicon.js";
import md5 from "md5";
import type {
    AccessControlled,
    AggregateCommonEvents,
    BridgedUserId,
    BridgedUserSummary,
    CandidateGroupChat,
    ChannelIdentifier,
    ChannelSummary,
    ChatEvent,
    ChatIdentifier,
    ChatListScope,
    ChatMembership,
    ChatPermissions,
    ChatSummary,
    CommunityMap,
    CommunitySummary,
    CreateGroupSuccess,
    Dimensions,
    CreatedUser,
    CryptocurrencyContent,
    CryptocurrencyDetails,
    CryptocurrencyTransfer,
    DirectChatIdentifier,
    DirectChatSummary,
    EventWrapper,
    ExpiredEventsRange,
    GroupChatSummary,
    GroupSubtype,
    HasMembershipRole,
    Immutable,
    LocalPollVote,
    LocalReaction,
    MemberRole,
    Mention,
    Message,
    MessageContent,
    MessageContext,
    MessageContextMap,
    MessageFilter,
    MessageFormatter,
    MessagePermission,
    MessagePermissions,
    Metrics,
    MultiUserChat,
    MultiUserChatIdentifier,
    NewUnconfirmedMessage,
    OptionalChatPermissions,
    OptionalMessagePermissions,
    OptionUpdate,
    PollContent,
    PollVotes,
    Reaction,
    ReadonlyMap,
    SendMessageSuccess,
    Tally,
    ThreadIdentifier,
    ThreadSummary,
    TotalPollVotes,
    TimelineItem,
    TipsReceived,
    TransferSuccess,
    UnconfirmedState,
    UserLookup,
    UserSummary,
} from "@shared";
import {
    applyOptionUpdate,
    bigIntMax,
    buildBlobUrl,
    chatIdentifiersEqual,
    defaultChatPermissions,
    defaultOptionalChatPermissions,
    defaultOptionalMessagePermissions,
    bridgedAuthorAvatarUrl,
    bridgedFrom,
    bridgedUserKey,
    emptyChatMetrics,
    getContentAsFormattedText,
    getContentAsText,
    isAttachmentContent,
    isCreatedGroup,
    messageContextsEqual,
    MessageMap,
    messagePermissionsList,
    nullMembership,
    OPENCHAT_BOT_AVATAR_URL,
    OPENCHAT_BOT_USER_ID,
    OPENCHAT_VIDEO_CALL_AVATAR_URL,
    OPENCHAT_VIDEO_CALL_USER_ID,
    ROLE_MEMBER,
    ROLE_NONE,
    ROLE_OWNER,
    routeForChatIdentifier,
    updateFromOptions,
    type ReadonlySet,
} from "@shared";
import {
    allServerChatsStore,
    confirmedEventIndexesLoadedStore,
    cryptoLookup,
    currentUserIdStore,
    eventIndexesLoadedStore,
    eventsStore,
    localUpdates,
    selectedChatIdStore,
    selectedChatUserIdsStore,
    selectedThreadIdStore,
    threadEventIndexesLoadedStore,
    threadEventsStore,
} from "../state";
import type { FilteredProposals } from "../state/filteredProposals.svelte";
import type { LocalTipsReceived, MessageLocalUpdates } from "../state/message/localUpdates";
import type { TypersByKey } from "../stores/typing";
import { areOnSameDay } from "../utils/date";
import { distinctBy, groupWhile, toRecordFiltered } from "../utils/list";
import { rtcConnectionsManager } from "../utils/rtcConnectionsManager";
import { formatTokens } from "./cryptoFormatter";
import { hasOwnerRights, isPermitted, isSameOrSenior } from "./permissions";
import { messageFlagsRestricted, messageRestricted } from "./restrictedContent";
import { routeForScope } from "./routes";
import { prizeWithYourClaim } from "./prizes";
import { swapStatusWithLocal } from "./swaps";
import { compareUsername, nullUser, userAvatarUrl } from "./user";

const MAX_RTC_CONNECTIONS_PER_CHAT = 10;
const MERGE_MESSAGES_SENT_BY_SAME_USER_WITHIN_MILLIS = 60 * 1000; // 1 minute

// The timestamp which the details held for a chat or community (its members, rules, etc) must have
// reached for them to be up to date. A canister which doesn't yet say when its details last changed
// leaves only when it was last updated at all, which moves on with each message.
export function detailsLastUpdated(summary: {
    lastUpdated: bigint;
    detailsLastUpdated?: bigint;
}): bigint {
    return summary.detailsLastUpdated ?? summary.lastUpdated;
}

/**
 * Whether a chat is the local placeholder for a DM with someone never messaged
 * (`localUpdates.addUninitialisedDirectChat`): it says its latest event is 0, but there's no
 * event 0, or any other, to load, as the DM isn't on the server yet.
 */
export function isUninitialisedDirectChat(chat: ChatSummary): boolean {
    return (
        chat.kind === "direct_chat" &&
        chat.latestEventIndex === 0 &&
        chat.latestMessage === undefined
    );
}

export function isPreviewing(chat: ChatSummary): boolean {
    return chat.membership.role === ROLE_NONE;
}

export function isLapsed(chat: ChatSummary): boolean {
    return chat.membership.lapsed;
}

/**
 * Whether the user is previewing the chat, or their membership of it or of its community (for a
 * channel) has lapsed. Either way they can't act as a member, e.g. to claim a prize.
 */
export function isPreviewingOrLapsed(
    chat: ChatSummary,
    communities: CommunityMap<CommunitySummary>,
): boolean {
    if (isPreviewing(chat) || isLapsed(chat)) return true;
    if (chat.kind !== "channel") return false;
    const community = communities.get({ kind: "community", communityId: chat.id.communityId });
    return community?.membership.lapsed ?? false;
}

export function isFrozen(thing: AccessControlled): boolean {
    return thing.frozen;
}

// The events can be in either order: a page read backwards from the cache comes newest first
export function isUpToDate(chat: ChatSummary, events: EventWrapper<ChatEvent>[]): boolean {
    return chat.latestMessage === undefined || events.some((e) => e.index >= chat.latestEventIndex);
}

export function getRecentlyActiveUsers(
    chat: ChatSummary,
    events: EventWrapper<ChatEvent>[],
    maxUsers: number,
): Set<string> {
    const users = new Set<string>();
    if (isUpToDate(chat, events)) {
        const tenMinsAgo = Date.now() - 10 * 60 * 1000;

        for (const event of [...events].sort((a, b) => b.index - a.index)) {
            if (event.timestamp < tenMinsAgo) break;

            const activeUser = activeUserIdFromEvent(event.event);
            if (activeUser !== undefined) {
                users.add(activeUser);
                if (users.size >= maxUsers) {
                    break;
                }
            }
        }
    }
    return users;
}

export function getUsersToMakeRtcConnectionsWith(
    myUserId: string,
    chat: ChatSummary,
    events: EventWrapper<ChatEvent>[],
    blocked: ReadonlySet<string>,
): string[] {
    if (chat.kind === "direct_chat") {
        return blocked.has(chat.id.userId) ? [] : [chat.id.userId];
    }

    const activeUsers = getRecentlyActiveUsers(chat, events, MAX_RTC_CONNECTIONS_PER_CHAT);
    return activeUsers.has(myUserId)
        ? Array.from(activeUsers).filter((u) => u !== myUserId && !blocked.has(u))
        : [];
}

export function makeRtcConnections(
    myUserId: string,
    chat: ChatSummary,
    events: EventWrapper<ChatEvent>[],
    lookup: UserLookup,
    blocked: ReadonlySet<string>,
    meteredApiKey: string,
): void {
    const userIds = getUsersToMakeRtcConnectionsWith(myUserId, chat, events, blocked);
    if (userIds.length === 0) return;

    userIds
        .reduce((ids, id) => {
            if (lookup.get(id)?.kind === "user") {
                ids.push(id);
            }
            return ids;
        }, [] as string[])
        .forEach((userId) => {
            rtcConnectionsManager.create(myUserId, userId, meteredApiKey);
        });
}

// Returns the userId of the user who triggered the event
export function activeUserIdFromEvent(event: ChatEvent): string | undefined {
    switch (event.kind) {
        case "message":
            return event.sender;
        case "member_joined":
            return event.userId;
        case "name_changed":
        case "desc_changed":
        case "rules_changed":
        case "avatar_changed":
        case "role_changed":
        case "permissions_changed":
        case "group_visibility_changed":
        case "group_invite_code_changed":
            return event.changedBy;
        case "group_chat_created":
            return event.created_by;
        case "members_added":
        case "bot_added":
            return event.addedBy;
        case "members_removed":
        case "bot_removed":
            return event.removedBy;
        case "users_blocked":
            return event.blockedBy;
        case "users_unblocked":
            return event.unblockedBy;
        case "message_pinned":
            return event.pinnedBy;
        case "message_unpinned":
            return event.unpinnedBy;
        case "events_ttl_updated":
        case "external_url_updated":
        case "gate_updated":
        case "bot_updated":
            return event.updatedBy;
        case "users_invited":
            return event.invitedBy;
        case "aggregate_common_events":
        case "chat_frozen":
        case "chat_unfrozen":
        case "direct_chat_created":
        case "empty":
        case "member_left": // We exclude participant_left events since the user is no longer in the group
        case "members_added_to_default_channel":
            return undefined;
        default:
            console.warn("Unexpected ChatEvent type received", event);
            return undefined;
    }
}

export function getMinVisibleMessageIndex(chat: ChatSummary): number {
    if (chat.kind === "direct_chat") return 0;
    return chat.minVisibleMessageIndex;
}

/** What a message's read-by-them check reads from its chat: a DM's `readByThemUpTo`. */
export type ReadByThemChat = { kind: ChatSummary["kind"]; readByThemUpTo?: number };

function confirmedReadByThem(chat: ReadByThemChat, messageIndex: number): boolean {
    return (
        chat.kind === "direct_chat" &&
        chat.readByThemUpTo !== undefined &&
        chat.readByThemUpTo >= messageIndex
    );
}

/**
 * A read receipt from the other person in a DM over WebRTC that the DM's `readByThemUpTo` doesn't
 * confirm yet: the DM and the index its message had when the receipt came in.
 */
export type UnconfirmedReadReceipt = { chatId: DirectChatIdentifier; messageIndex: number };

/**
 * Whether the other person in a DM has read one of its messages, for its ticks in every tree: as
 * the chat says (`readByThemUpTo` covers it), or as a read receipt from them over WebRTC says, not
 * yet confirmed (`unconfirmedReadByThem`). Never in a group or channel.
 */
export function messageReadByThem(
    chat: ReadByThemChat,
    msg: Pick<Message, "messageIndex" | "messageId">,
    unconfirmedReadByThem: ReadonlyMap<bigint, UnconfirmedReadReceipt>,
): boolean {
    return (
        chat.kind === "direct_chat" &&
        (confirmedReadByThem(chat, msg.messageIndex) || unconfirmedReadByThem.has(msg.messageId))
    );
}

/**
 * What to keep of a read receipt that came in over WebRTC for the selected DM, whose loaded
 * messages are `events`: its message's DM and index, or nothing when there's nothing to wait for.
 * That's when the message isn't loaded (it has no ticks to show, and the DM's `readByThemUpTo`
 * covers it by the time it is) or the DM already confirms it (a receipt that arrives late).
 */
export function unconfirmedReadReceipt(
    chat: Pick<DirectChatSummary, "id" | "readByThemUpTo">,
    events: readonly EventWrapper<ChatEvent>[],
    messageId: bigint,
): UnconfirmedReadReceipt | undefined {
    for (const { event } of events) {
        if (event.kind !== "message" || event.messageId !== messageId) continue;
        return chat.readByThemUpTo !== undefined && chat.readByThemUpTo >= event.messageIndex
            ? undefined
            : { chatId: chat.id, messageIndex: event.messageIndex };
    }
    return undefined;
}

/**
 * The read receipts not yet confirmed that an update to the DMs makes redundant, which the client
 * drops as it applies the update: those whose DM's `readByThemUpTo` now covers their message, for
 * every updated DM (selected or not), and those whose DM is gone. A message still loaded in `events`
 * (the selected chat's) is checked at its index there, which replaces the provisional index a
 * message not yet confirmed by the server had when its receipt came in.
 */
export function readByThemNowConfirmed(
    updated: readonly Pick<DirectChatSummary, "id" | "readByThemUpTo">[],
    removedUserIds: readonly string[],
    events: readonly EventWrapper<ChatEvent>[],
    unconfirmedReadByThem: ReadonlyMap<bigint, UnconfirmedReadReceipt>,
): bigint[] {
    if (unconfirmedReadByThem.size === 0) return [];
    const upTo = new Map<string, number>();
    for (const chat of updated) {
        if (chat.readByThemUpTo !== undefined) upTo.set(chat.id.userId, chat.readByThemUpTo);
    }
    const removed = new Set(removedUserIds);
    if (upTo.size === 0 && removed.size === 0) return [];
    const loadedIndex = new Map<bigint, number>();
    for (const { event } of events) {
        if (event.kind === "message" && unconfirmedReadByThem.has(event.messageId)) {
            loadedIndex.set(event.messageId, event.messageIndex);
        }
    }
    const confirmed: bigint[] = [];
    for (const [messageId, receipt] of unconfirmedReadByThem) {
        const userId = receipt.chatId.userId;
        const readUpTo = upTo.get(userId);
        const messageIndex = loadedIndex.get(messageId) ?? receipt.messageIndex;
        if (removed.has(userId) || (readUpTo !== undefined && readUpTo >= messageIndex)) {
            confirmed.push(messageId);
        }
    }
    return confirmed;
}

export function getMembersString(
    myUserId: string,
    userLookup: UserLookup,
    memberIds: string[],
    unknownUser: string,
    you: string,
    compareUsersFn?: (u1: UserSummary, u2: UserSummary) => number,
    truncate = true,
): string {
    if (truncate && memberIds.length > 5) {
        return `${memberIds.length} members`;
    }
    const sorted = memberIds
        .map((id) => userLookup.get(id) ?? nullUser(unknownUser))
        .sort(compareUsersFn ?? compareUsername)
        .map((p) => `**${p.userId === myUserId ? you : (p.displayName ?? p.username)}**`);

    // TODO Improve i18n, don't hardcode 'and'
    return sorted.length > 1
        ? `${sorted.slice(0, -1).join(", ")} and ${sorted[sorted.length - 1]}`
        : sorted.join();
}

export function createMessage(
    context: MessageContext,
    message: NewUnconfirmedMessage,
): EventWrapper<Message> {
    const [eventIndex, messageIndex] = nextEventAndMessageIndex(context);
    return {
        event: {
            kind: "message",
            messageId: message.messageId,
            messageIndex,
            sender: message.sender,
            content: message.content,
            repliesTo: message.repliesTo,
            reactions: [],
            tips: {},
            edited: false,
            forwarded: message.forwarded,
            deleted: false,
            blockLevelMarkdown: message.blockLevelMarkdown,
            senderContext: message.senderContext,
            ogPreviews: message.ogPreviews,
            messagePreviews: [],
        },
        timestamp: message.timestamp,
        index: eventIndex,
        expiresAt: message.expiresAt,
    };
}

function messageMentionsUser(
    formatter: MessageFormatter,
    userId: string,
    msg: EventWrapper<Message>,
): boolean {
    if (msg.event.sender === userId) return false;
    const txt = getContentAsFormattedText(formatter, msg.event.content, cryptoLookup.value);
    return txt.indexOf(`@UserId(${userId})`) >= 0;
}

function mentionsFromMessages(
    formatter: MessageFormatter,
    userId: string,
    messages: EventWrapper<Message>[],
): Mention[] {
    return messages.reduce((mentions, msg) => {
        if (messageMentionsUser(formatter, userId, msg)) {
            mentions.push({
                messageId: msg.event.messageId,
                messageIndex: msg.event.messageIndex,
                eventIndex: msg.index,
            });
        }
        return mentions;
    }, [] as Mention[]);
}

export function mergeUnconfirmedThreadsIntoSummary<T extends GroupChatSummary | ChannelSummary>(
    chat: T,
    currentUserId: string,
) {
    if (chat.membership === undefined) return chat;
    chat.membership = {
        ...chat.membership,
        latestThreads: chat.membership.latestThreads.map((t) => {
            const context = {
                chatId: chat.id,
                threadRootMessageIndex: t.threadRootMessageIndex,
            };
            const unconfirmedMsgs = localUpdates.unconfirmedMessages(context);
            if (unconfirmedMsgs.length > 0) {
                let msgIdx = t.latestMessageIndex;
                let evtIdx = t.latestEventIndex;
                const latestUnconfirmedMessage = unconfirmedMsgs[unconfirmedMsgs.length - 1];
                if (latestUnconfirmedMessage.event.messageIndex > msgIdx) {
                    msgIdx = latestUnconfirmedMessage.event.messageIndex;
                }
                if (latestUnconfirmedMessage.index > evtIdx) {
                    evtIdx = latestUnconfirmedMessage.index;
                }
                // Someone else's reply arriving ahead of the server's copy ends the run of the
                // user's own latest replies
                const othersReplyAfter = unconfirmedMsgs.some(
                    (m) =>
                        m.event.messageIndex > t.latestMessageIndex &&
                        m.event.sender !== currentUserId,
                );
                return {
                    ...t,
                    latestEventIndex: evtIdx,
                    latestMessageIndex: msgIdx,
                    myLatestReplies: othersReplyAfter ? 0 : t.myLatestReplies,
                };
            }
            return t;
        }),
    };
}

export function mergeUnconfirmedIntoSummary(
    chatSummary: Immutable<ChatSummary>,
    formatter: MessageFormatter,
    currentUserId: string,
    localMessageUpdates: MessageMap<MessageLocalUpdates>,
    blockedUsers: Set<string>,
    messageFilters: MessageFilter[],
    unconfirmed: MessageContextMap<UnconfirmedState>,
) {
    const chatSummaryReadonly = chatSummary.value();
    if (chatSummaryReadonly.membership === undefined) return;

    // const unconfirmedMessages = localUpdates.unconfirmedMessages({ chatId: chatSummary.id });
    const unconfirmedState = unconfirmed.get({ chatId: chatSummaryReadonly.id });
    const unconfirmedMessages = unconfirmedState ? [...unconfirmedState.values()] : [];

    let latestMessage = chatSummaryReadonly.latestMessage;
    let latestEventIndex = chatSummaryReadonly.latestEventIndex;
    let mentions = chatSummaryReadonly.membership.mentions ?? [];
    let anyUpdates = false;

    if (unconfirmedMessages != undefined && unconfirmedMessages.length > 0) {
        const incomingMentions = mentionsFromMessages(
            formatter,
            currentUserId,
            unconfirmedMessages,
        );
        if (incomingMentions.length > 0) {
            anyUpdates = true;
        }
        mentions = mergeMentions(mentions, incomingMentions);
        const latestUnconfirmedMessage = unconfirmedMessages[unconfirmedMessages.length - 1];
        if (
            latestMessage === undefined ||
            latestUnconfirmedMessage.timestamp > latestMessage.timestamp
        ) {
            latestMessage = latestUnconfirmedMessage;
            anyUpdates = true;
        }
        if (latestUnconfirmedMessage.index > latestEventIndex) {
            latestEventIndex = latestUnconfirmedMessage.index;
            anyUpdates = true;
        }
    }
    if (latestMessage !== undefined) {
        const updates = localMessageUpdates.get(latestMessage.event.messageId);
        const senderBlocked = blockedUsers.has(latestMessage.event.sender);

        // Don't hide the sender's own messages
        const failedMessageFilter =
            latestMessage.event.sender !== currentUserId
                ? doesMessageFailFilter(latestMessage.event.content, messageFilters) !== undefined
                : false;

        if (updates !== undefined || senderBlocked || failedMessageFilter) {
            latestMessage = {
                ...latestMessage,
                event: mergeLocalUpdates(
                    { ...latestMessage.event },
                    updates,
                    undefined,
                    undefined,
                    undefined,
                    undefined,
                    senderBlocked,
                    false,
                    failedMessageFilter,
                ),
            };
            anyUpdates = true;
        }
    }

    if (anyUpdates) {
        chatSummary.update((c) => {
            if (c.kind !== "direct_chat") {
                if (unconfirmedMessages !== undefined) {
                    mergeUnconfirmedThreadsIntoSummary(c, currentUserId);
                }
                c.membership.mentions = mentions;
            }
            c.latestMessage = latestMessage;
            c.latestEventIndex = latestEventIndex;
        });
    }
}

export function mergePermissions(
    current: ChatPermissions,
    updated?: OptionalChatPermissions,
): ChatPermissions {
    if (updated === undefined) {
        return current;
    }

    return {
        changeRoles: updated.changeRoles ?? current.changeRoles,
        updateGroup: updated.updateGroup ?? current.updateGroup,
        inviteUsers: updated.inviteUsers ?? current.inviteUsers,
        addMembers: updated.addMembers ?? current.addMembers,
        removeMembers: updated.removeMembers ?? current.removeMembers,
        deleteMessages: updated.deleteMessages ?? current.deleteMessages,
        pinMessages: updated.pinMessages ?? current.pinMessages,
        reactToMessages: updated.reactToMessages ?? current.reactToMessages,
        tipMessages: updated.tipMessages ?? current.tipMessages,
        mentionAllMembers: updated.mentionAllMembers ?? current.mentionAllMembers,
        startVideoCall: updated.startVideoCall ?? current.startVideoCall,
        messagePermissions: mergeMessagePermissions(
            current.messagePermissions,
            updated.messagePermissions,
        ),
        threadPermissions: mergeThreadPermissions(
            current.threadPermissions ?? { default: ROLE_MEMBER },
            updated.threadPermissions,
        ),
    };
}

function mergeMessagePermissions(
    current: MessagePermissions,
    updated?: OptionalMessagePermissions,
): MessagePermissions {
    if (updated === undefined) {
        return current;
    }

    return {
        default: updated.default ?? current.default,
        text: applyOptionUpdate(current.text, updated.text),
        image: applyOptionUpdate(current.image, updated.image),
        video: applyOptionUpdate(current.video, updated.video),
        audio: applyOptionUpdate(current.audio, updated.audio),
        file: applyOptionUpdate(current.file, updated.file),
        poll: applyOptionUpdate(current.poll, updated.poll),
        crypto: applyOptionUpdate(current.crypto, updated.crypto),
        giphy: applyOptionUpdate(current.giphy, updated.giphy),
        prize: applyOptionUpdate(current.prize, updated.prize),
        memeFighter: applyOptionUpdate(current.memeFighter, updated.memeFighter),
        p2pSwap: applyOptionUpdate(current.p2pSwap, updated.p2pSwap),
    };
}

function mergeThreadPermissions(
    current: MessagePermissions,
    updated: OptionUpdate<OptionalMessagePermissions>,
): MessagePermissions | undefined {
    if (updated === undefined) {
        return current;
    }

    if (updated === "set_to_none") {
        return undefined;
    }

    return mergeMessagePermissions(current, updated.value);
}

function mergeMentions(existing: Mention[], incoming: Mention[]): Mention[] {
    return [
        ...existing,
        ...incoming.filter(
            (m1) => existing.find((m2) => m1.messageId === m2.messageId) === undefined,
        ),
    ];
}

export function sameUser(a: EventWrapper<ChatEvent>, b: EventWrapper<ChatEvent>): boolean {
    if (a.event.kind === "message" && b.event.kind === "message") {
        return (
            a.event.sender === b.event.sender &&
            // A bridge bot sends every message it relays, so they're grouped by their authors
            bridgedUserKey(bridgedFrom(a.event.senderContext)) ===
                bridgedUserKey(bridgedFrom(b.event.senderContext)) &&
            Math.abs(Number(b.timestamp - a.timestamp)) <
                MERGE_MESSAGES_SENT_BY_SAME_USER_WITHIN_MILLIS
        );
    }
    return false;
}

export function groupBySender<T extends ChatEvent>(events: EventWrapper<T>[]): EventWrapper<T>[][] {
    return groupWhile(sameUser, events);
}

/**
 * Whether a message is a proposal shown collapsed: one whose type the reader's proposal filters
 * hide, unless they expanded it, or one they collapsed themselves.
 */
export function isCollapsedProposal(
    message: Message,
    filters: FilteredProposals | undefined,
): boolean {
    if (message.content.kind !== "proposal_content") return false;
    return filters?.isCollapsed(message.messageId, message.content.proposal) ?? false;
}

/**
 * A proposals chat's grouping of a day's events (`groupEvents`' `groupInner`): each expanded
 * proposal on its own, collapsed proposals in a run together, everything else by sender.
 */
export function groupProposals(
    filters: FilteredProposals | undefined,
): (events: EventWrapper<ChatEvent>[]) => EventWrapper<ChatEvent>[][] {
    return (events) =>
        groupWhile((a, b) => {
            if (a.event.kind !== "message" || b.event.kind !== "message") return false;
            if (
                a.event.content.kind === "proposal_content" ||
                b.event.content.kind === "proposal_content"
            ) {
                return (
                    isCollapsedProposal(a.event, filters) && isCollapsedProposal(b.event, filters)
                );
            }
            return sameUser(a, b);
        }, events);
}

export function groupEvents(
    events: EventWrapper<ChatEvent>[],
    myUserId: string,
    isPublicChannel: boolean,
    expandedDeletedMessages: ReadonlySet<number>,
    groupInner?: (events: EventWrapper<ChatEvent>[]) => EventWrapper<ChatEvent>[][],
    // When true, `events` is processed from last to first, equivalent to
    // passing `[...events].reverse()` without the extra copy.
    iterateBackwards = false,
): TimelineItem<ChatEvent>[] {
    const visible: EventWrapper<ChatEvent>[] = [];
    if (iterateBackwards) {
        for (let i = events.length - 1; i >= 0; i--) {
            const e = events[i];
            if (!isEventKindHidden(e.event.kind, isPublicChannel)) visible.push(e);
        }
    } else {
        for (const e of events) {
            if (!isEventKindHidden(e.event.kind, isPublicChannel)) visible.push(e);
        }
    }
    return flattenTimeline(
        groupWhile(sameDate, visible)
            .map((e) => reduceJoinedOrLeft(e, myUserId, isPublicChannel, expandedDeletedMessages))
            .map(groupInner ?? groupBySender),
    );
}

type GroupEventsInner = (events: EventWrapper<ChatEvent>[]) => EventWrapper<ChatEvent>[][];

// Memoising wrapper around `groupEvents`. One instance per timeline consumer.
//
// Most publishes of the events store are cosmetic: a reaction, read receipt,
// edit or translation replaces ONE message's wrapper and leaves every other
// wrapper identical (see the fast path in mergeEventsAndLocalUpdates). None
// of that affects grouping, so instead of re-running filter → sameDate →
// reduceJoinedOrLeft → groupBySender over the whole list, the previous
// timeline is patched: replaced wrappers are swapped in, and every untouched
// group / timeline item keeps its identity (which lets the flattened rows
// keep theirs too, so unchanged rows are not re-rendered).
//
// A full regroup happens whenever anything structural changes: a different
// number of events, any non-message event replaced, or a message whose
// grouping inputs (index, timestamp, sender, hidden-ness, proposal content)
// differ. All other arguments are compared by identity, so callers must pass
// a NEW `expandedDeletedMessages` set / `groupInner` function when their
// contents change.
export class TimelineGrouper {
    #prev:
        | {
              events: EventWrapper<ChatEvent>[];
              myUserId: string;
              isPublicChannel: boolean;
              expandedDeletedMessages: ReadonlySet<number>;
              groupInner: GroupEventsInner | undefined;
              iterateBackwards: boolean;
              timeline: TimelineItem<ChatEvent>[];
          }
        | undefined;

    group(
        events: EventWrapper<ChatEvent>[],
        myUserId: string,
        isPublicChannel: boolean,
        expandedDeletedMessages: ReadonlySet<number>,
        groupInner?: GroupEventsInner,
        iterateBackwards = false,
    ): TimelineItem<ChatEvent>[] {
        const prev = this.#prev;
        let timeline: TimelineItem<ChatEvent>[] | undefined;
        if (
            prev !== undefined &&
            prev.myUserId === myUserId &&
            prev.isPublicChannel === isPublicChannel &&
            prev.expandedDeletedMessages === expandedDeletedMessages &&
            prev.groupInner === groupInner &&
            prev.iterateBackwards === iterateBackwards
        ) {
            timeline =
                prev.events === events
                    ? prev.timeline
                    : patchTimeline(
                          prev.events,
                          events,
                          prev.timeline,
                          myUserId,
                          expandedDeletedMessages,
                      );
        }
        timeline ??= groupEvents(
            events,
            myUserId,
            isPublicChannel,
            expandedDeletedMessages,
            groupInner,
            iterateBackwards,
        );
        this.#prev = {
            events,
            myUserId,
            isPublicChannel,
            expandedDeletedMessages,
            groupInner,
            iterateBackwards,
            timeline,
        };
        return timeline;
    }
}

// Returns `prevTimeline` with replaced wrappers swapped in, or undefined if
// the new events cannot share the previous grouping structure.
function patchTimeline(
    prevEvents: EventWrapper<ChatEvent>[],
    events: EventWrapper<ChatEvent>[],
    prevTimeline: TimelineItem<ChatEvent>[],
    myUserId: string,
    expandedDeletedMessages: ReadonlySet<number>,
): TimelineItem<ChatEvent>[] | undefined {
    if (prevEvents.length !== events.length) return undefined;
    let replaced: Map<EventWrapper<ChatEvent>, EventWrapper<ChatEvent>> | undefined;
    for (let i = 0; i < events.length; i++) {
        const a = prevEvents[i];
        const b = events[i];
        if (a === b) continue;
        if (!groupingEquivalent(a, b, myUserId, expandedDeletedMessages)) return undefined;
        (replaced ??= new Map()).set(a, b);
    }
    if (replaced === undefined) return prevTimeline;

    // Hidden (aggregated) messages never appear in the timeline as themselves,
    // so their replacements simply never match and the aggregate is kept.
    let timeline: TimelineItem<ChatEvent>[] | undefined;
    for (let t = 0; t < prevTimeline.length; t++) {
        const item = prevTimeline[t];
        if (item.kind !== "timeline_event_group") continue;
        let groups: EventWrapper<ChatEvent>[][] | undefined;
        for (let g = 0; g < item.group.length; g++) {
            const group = item.group[g];
            let copy: EventWrapper<ChatEvent>[] | undefined;
            for (let i = 0; i < group.length; i++) {
                const r = replaced.get(group[i]);
                if (r !== undefined) {
                    copy ??= [...group];
                    copy[i] = r;
                }
            }
            if (copy !== undefined) {
                groups ??= [...item.group];
                groups[g] = copy;
            }
        }
        if (groups !== undefined) {
            timeline ??= [...prevTimeline];
            timeline[t] = { kind: "timeline_event_group", group: groups };
        }
    }
    return timeline ?? prevTimeline;
}

// Two different wrappers at the same position may share grouping structure
// only if every input to isEventKindHidden / sameDate / reduceJoinedOrLeft /
// groupBySender is unchanged. Only messages are ever replaced in place by
// local updates; any other kind of change forces a full regroup. Proposal
// messages are grouped by their collapse state (CurrentChatMessages'
// groupInner), which depends on the proposal itself, so those require
// identical content.
function groupingEquivalent(
    a: EventWrapper<ChatEvent>,
    b: EventWrapper<ChatEvent>,
    myUserId: string,
    expandedDeletedMessages: ReadonlySet<number>,
): boolean {
    if (a.index !== b.index || a.timestamp !== b.timestamp) return false;
    if (a.event.kind !== "message" || b.event.kind !== "message") return false;
    const am = a.event;
    const bm = b.event;
    if (
        am.messageId !== bm.messageId ||
        am.messageIndex !== bm.messageIndex ||
        am.sender !== bm.sender ||
        bridgedUserKey(bridgedFrom(am.senderContext)) !==
            bridgedUserKey(bridgedFrom(bm.senderContext))
    ) {
        return false;
    }
    if (
        (am.content.kind === "proposal_content" || bm.content.kind === "proposal_content") &&
        am.content !== bm.content
    ) {
        return false;
    }
    return (
        messageIsHidden(am, myUserId, expandedDeletedMessages) ===
        messageIsHidden(bm, myUserId, expandedDeletedMessages)
    );
}

export function flattenTimeline(grouped: EventWrapper<ChatEvent>[][][]): TimelineItem<ChatEvent>[] {
    const timeline: TimelineItem<ChatEvent>[] = [];
    grouped.forEach((dayGroup) => {
        const date: TimelineItem<ChatEvent> = {
            kind: "timeline_date",
            timestamp: dayGroup[0][0]?.timestamp ?? 0,
        };
        const group: TimelineItem<ChatEvent> = {
            kind: "timeline_event_group",
            group: dayGroup,
        };
        timeline.push(group, date);
    });
    return timeline;
}

export function isEventKindHidden(kind: ChatEvent["kind"], isPublicChannel: boolean): boolean {
    switch (kind) {
        case "empty":
        case "message_pinned":
        case "message_unpinned":
        case "member_left":
        case "members_added_to_default_channel":
            return true;

        case "member_joined":
            return isPublicChannel;

        default:
            return false;
    }
}

function reduceJoinedOrLeft(
    events: EventWrapper<ChatEvent>[],
    myUserId: string,
    isPublicChannel: boolean,
    expandedDeletedMessages: ReadonlySet<number>,
): EventWrapper<ChatEvent>[] {
    function getLatestAggregateEventIfExists(
        events: EventWrapper<ChatEvent>[],
    ): AggregateCommonEvents | undefined {
        if (events.length === 0) return undefined;
        const latest = events[events.length - 1];
        return latest.event.kind === "aggregate_common_events" ? latest.event : undefined;
    }

    return events.reduce((previous: EventWrapper<ChatEvent>[], e: EventWrapper<ChatEvent>) => {
        let newEvent = e;

        if (
            isEventKindHidden(e.event.kind, isPublicChannel) ||
            e.event.kind === "member_joined" ||
            e.event.kind === "role_changed" ||
            (e.event.kind === "message" &&
                messageIsHidden(e.event, myUserId, expandedDeletedMessages))
        ) {
            let agg = getLatestAggregateEventIfExists(previous);
            if (agg === undefined) {
                agg = {
                    kind: "aggregate_common_events",
                    usersJoined: new Set(),
                    usersLeft: new Set(),
                    rolesChanged: new Map(),
                    messagesDeleted: [],
                };
            } else {
                previous.pop();
            }

            if (e.event.kind === "member_joined") {
                if (agg.usersLeft.has(e.event.userId)) {
                    agg.usersLeft.delete(e.event.userId);
                } else {
                    agg.usersJoined.add(e.event.userId);
                }
            } else if (e.event.kind === "member_left") {
                if (agg.usersJoined.has(e.event.userId)) {
                    agg.usersJoined.delete(e.event.userId);
                } else {
                    agg.usersLeft.add(e.event.userId);
                }
            } else if (e.event.kind === "message") {
                agg.messagesDeleted.push(e.event.messageIndex);
                if (e.event.content.kind === "blocked_content") agg.anyBlocked = true;
            } else if (e.event.kind === "role_changed") {
                let changedByMap = agg.rolesChanged.get(e.event.changedBy);

                if (changedByMap === undefined) {
                    changedByMap = new Map();
                    agg.rolesChanged.set(e.event.changedBy, changedByMap);
                }

                // Build the set of users that have already had their role changed
                const alreadyChanged = new Set(
                    [...changedByMap.values()].flatMap((users) => Array.from(users)),
                );

                // Only add users who have not already had their role changed
                const usersToAdd = e.event.userIds.filter((userId) => !alreadyChanged.has(userId));

                if (usersToAdd.length > 0) {
                    let newRoleSet = changedByMap.get(e.event.newRole);

                    if (newRoleSet === undefined) {
                        newRoleSet = new Set();
                        changedByMap.set(e.event.newRole, newRoleSet);
                    }

                    for (const userId of usersToAdd) {
                        newRoleSet.add(userId);
                    }
                }
            }

            newEvent = {
                event: agg,
                timestamp: e.timestamp,
                index: e.index,
            };
        }

        previous.push(newEvent);

        return previous;
    }, []);
}

function messageIsHidden(
    message: Message,
    myUserId: string,
    expandedDeletedMessages: ReadonlySet<number>,
) {
    if (message.content.kind === "message_reminder_created_content" && message.content.hidden) {
        return true;
    }

    return (
        (message.content.kind === "deleted_content" ||
            message.content.kind === "blocked_content") &&
        message.sender !== myUserId &&
        !expandedDeletedMessages.has(message.messageIndex) &&
        message.thread === undefined
    );
}

export function groupMessagesByDate(events: EventWrapper<Message>[]): EventWrapper<Message>[][] {
    return groupWhile(sameDate, events);
}

export function getNextEventAndMessageIndexes(
    chat: ChatSummary,
    localMessages: EventWrapper<Message>[],
): [number, number] {
    let eventIndex = chat.latestEventIndex;
    let messageIndex = chat.latestMessage?.event.messageIndex ?? -1;
    if (localMessages.length > 0) {
        const lastUnconfirmed = localMessages[localMessages.length - 1];
        if (lastUnconfirmed.index > eventIndex) {
            eventIndex = lastUnconfirmed.index;
        }
        if (lastUnconfirmed.event.messageIndex > messageIndex) {
            messageIndex = lastUnconfirmed.event.messageIndex;
        }
    }
    return [eventIndex + 1, messageIndex + 1];
}

export function latestLoadedMessageIndex(events: EventWrapper<ChatEvent>[]): number | undefined {
    let idx = undefined;
    for (let i = events.length - 1; i >= 0; i--) {
        const e = events[i].event;
        if (e.kind === "message") {
            idx = e.messageIndex;
            break;
        }
    }
    return idx;
}

export function latestAvailableEventIndex(chatSummary: ChatSummary): number | undefined {
    return chatSummary.latestEventIndex;
}

function sameDate(a: { timestamp: bigint }, b: { timestamp: bigint }): boolean {
    return areOnSameDay(new Date(Number(a.timestamp)), new Date(Number(b.timestamp)));
}

export function containsReaction(userId: string, reaction: string, reactions: Reaction[]): boolean {
    const r = reactions.find((r) => r.reaction === reaction);
    return r ? r.userIds.has(userId) : false;
}

// The current events list must already be sorted by ascending event index
export function mergeServerEvents(
    events: EventWrapper<ChatEvent>[],
    newEvents: EventWrapper<ChatEvent>[],
    messageContext: MessageContext,
): EventWrapper<ChatEvent>[] {
    updateReplyContexts(events, newEvents, messageContext);

    const merged = distinctBy([...newEvents, ...events], (e) => e.index);
    merged.sort(sortByTimestampThenEventIndex);
    return merged;
}

export function updateExistingMessages(
    events: EventWrapper<ChatEvent>[],
    updatedMessages: EventWrapper<Message>[],
) {
    const updatedMessagesMap = new Map(updatedMessages.map((m) => [m.event.messageIndex, m.event]));
    for (const event of events) {
        if (event.event.kind === "message") {
            const updatedMessage = updatedMessagesMap.get(event.event.messageIndex);
            if (updatedMessage) {
                event.event = updatedMessage;
            }
        }
    }
    return events;
}

function updateReplyContexts(
    events: EventWrapper<ChatEvent>[],
    newEvents: EventWrapper<ChatEvent>[],
    messageContext: MessageContext,
) {
    if (events.length == 0) return;

    const lookup = toRecordFiltered(
        newEvents,
        (e) => e.index,
        (e) => e,
        (e) => e.event.kind === "message",
    );

    for (let i = 0; i < events.length; i++) {
        const event = events[i];
        if (
            event.event.kind === "message" &&
            event.event.repliesTo?.kind === "rehydrated_reply_context" &&
            (event.event.repliesTo.sourceContext === undefined ||
                messageContextsEqual(event.event.repliesTo.sourceContext, messageContext))
        ) {
            const updated = lookup[event.event.repliesTo.eventIndex];
            if (updated?.event.kind === "message") {
                events[i] = {
                    ...event,
                    event: {
                        ...event.event,
                        repliesTo: {
                            ...event.event.repliesTo,
                            content: updated.event.content,
                            edited: updated.event.edited,
                            moderationFlags: updated.event.moderationFlags,
                        },
                    },
                };
            }
        }
    }
}

function createMessageSortFunction(
    unconfirmed: Set<bigint>,
    recentlySent: MessageMap<bigint>,
): (a: EventWrapper<ChatEvent>, b: EventWrapper<ChatEvent>) => number {
    return (a: EventWrapper<ChatEvent>, b: EventWrapper<ChatEvent>): number => {
        // If either message is still unconfirmed, and both were sent recently, use both of their local timestamps,
        // otherwise we will be comparing the local timestamp of one with the server timestamp of the other
        if (a.event.kind === "message" && b.event.kind === "message") {
            if (unconfirmed.has(a.event.messageId) || unconfirmed.has(b.event.messageId)) {
                const aTimestampOverride = recentlySent.get(a.event.messageId);
                const bTimestampOverride = recentlySent.get(b.event.messageId);

                if (aTimestampOverride && bTimestampOverride) {
                    return aTimestampOverride > bTimestampOverride ? 1 : -1;
                }
            }
        }

        return sortByTimestampThenEventIndex(a, b);
    };
}

export function sortByTimestampThenEventIndex(
    a: EventWrapper<ChatEvent>,
    b: EventWrapper<ChatEvent>,
): number {
    // Relational operators compare a bigint with a number; `-` throws on the mix, and one
    // event with a number timestamp took the whole sort down (Rollbar #31919)
    if (a.timestamp < b.timestamp) return -1;
    if (a.timestamp > b.timestamp) return 1;
    return a.index - b.index;
}

export function serialiseMessageForRtc(message: NewUnconfirmedMessage): NewUnconfirmedMessage {
    if (isAttachmentContent(message.content)) {
        return {
            ...message,
            content: {
                kind: "placeholder_content",
            },
        };
    }
    return message;
}

// The chat as it is once created. The community joins all its members to a public channel with no
// gate as it's created, so that starts with the community's member count. Any other chat starts with
// just its creator.
export function groupChatFromCandidate(
    created: CreateGroupSuccess,
    candidate: CandidateGroupChat,
    communityMemberCount: number | undefined,
): MultiUserChat {
    const joinedByCommunity =
        created.canisterId.kind === "channel" &&
        candidate.public &&
        candidate.gateConfig.gate.kind === "no_gate";
    const membership: ChatMembership = {
        ...nullMembership(),
        joined: BigInt(Date.now()),
        role: ROLE_OWNER,
    };
    const common = {
        latestEventIndex: 0,
        latestMessage: undefined,
        latestMessageIndex: undefined,
        name: candidate.name,
        description: candidate.description,
        public: candidate.public,
        historyVisible: candidate.historyVisible,
        minVisibleEventIndex: 0,
        minVisibleMessageIndex: 0,
        lastUpdated: BigInt(0),
        memberCount: joinedByCommunity ? (communityMemberCount ?? 1) : 1,
        ...candidate.avatar,
        permissions: candidate.permissions,
        metrics: emptyChatMetrics(),
        subtype: undefined,
        frozen: false,
        dateLastPinned: undefined,
        dateReadPinned: undefined,
        gateConfig: candidate.gateConfig,
        level: candidate.level,
        membership,
        eventsTTL: candidate.eventsTTL,
        eventsTtlLastUpdated: BigInt(0),
        isInvited: false,
        messagesVisibleToNonMembers: candidate.messagesVisibleToNonMembers ?? false,
    };

    if (isCreatedGroup(created)) {
        const group: GroupChatSummary = {
            ...common,
            kind: "group_chat",
            id: created.canisterId,
            previewed: false,
            localUserIndex: created.localUserIndex,
            verified: false,
        };
        return group;
    }
    const channel: ChannelSummary = {
        ...common,
        kind: "channel",
        id: created.canisterId,
        externalUrl: candidate.externalUrl,
    };
    return channel;
}

function updatePollContent(content: PollContent, votes: LocalPollVote[]): PollContent {
    for (const vote of votes) {
        content = {
            ...content,
            votes: updatePollVotes(vote.userId, content, vote.answerIndex, vote.type),
        };
    }
    return content;
}

export function updatePollVotes(
    userId: string,
    poll: PollContent,
    answerIdx: number,
    type: "register" | "delete",
): PollVotes {
    return type === "delete"
        ? removeVoteFromPoll(userId, answerIdx, poll.votes)
        : addVoteToPoll(userId, answerIdx, poll);
}

export function addVoteToPoll(
    userId: string,
    answerIdx: number,
    { votes, config }: PollContent,
): PollVotes {
    if (votes.user.includes(answerIdx)) {
        // can't vote for the same thing twice
        return votes;
    }

    let updatedVotes = JSON.parse(JSON.stringify(votes));

    // update the total votes
    if (updatedVotes.total.kind === "anonymous_poll_votes") {
        if (updatedVotes.total.votes[answerIdx] === undefined) {
            updatedVotes.total.votes[answerIdx] = 0;
        }
        updatedVotes.total.votes[answerIdx] = updatedVotes.total.votes[answerIdx] + 1;
    }

    if (updatedVotes.total.kind === "hidden_poll_votes") {
        updatedVotes.total.votes = updatedVotes.total.votes + 1;
    }

    if (updatedVotes.total.kind === "visible_poll_votes") {
        if (updatedVotes.total.votes[answerIdx] === undefined) {
            updatedVotes.total.votes[answerIdx] = [];
        }
        updatedVotes.total.votes[answerIdx].push(userId);
    }

    if (!config.allowMultipleVotesPerUser) {
        // if we are only allowed a single vote then we also need
        // to remove anything we may previously have voted for
        const previousVote = updatedVotes.user[0];
        if (previousVote !== undefined) {
            updatedVotes = removeVoteFromPoll(userId, previousVote, updatedVotes);
        }
    }

    updatedVotes.user.push(answerIdx);

    return updatedVotes;
}

// Gives back votes of its own. The votes given may be the server's (mergeLocalUpdates), and a vote
// taken off those in place stayed off, and for an anonymous or hidden poll came off the total
// again each time the events were merged. A vote the user hasn't cast is nothing to remove, as a
// vote they have cast is nothing to add: the vote may be on the server before it's forgotten here.
export function removeVoteFromPoll(userId: string, answerIdx: number, votes: PollVotes): PollVotes {
    if (!votes.user.includes(answerIdx)) return votes;
    return {
        total: totalWithoutVote(userId, answerIdx, votes.total),
        user: votes.user.filter((i) => i !== answerIdx),
    };
}

function totalWithoutVote(
    userId: string,
    answerIdx: number,
    total: TotalPollVotes,
): TotalPollVotes {
    switch (total.kind) {
        case "anonymous_poll_votes":
            return {
                ...total,
                votes: { ...total.votes, [answerIdx]: (total.votes[answerIdx] ?? 1) - 1 },
            };
        case "hidden_poll_votes":
            return { ...total, votes: total.votes - 1 };
        case "visible_poll_votes":
            return {
                ...total,
                votes: {
                    ...total.votes,
                    [answerIdx]: (total.votes[answerIdx] ?? []).filter((u) => u !== userId),
                },
            };
    }
}

export function canImportToCommunity(chat: ChatSummary): boolean {
    return chat.kind === "group_chat" && !chat.frozen && hasOwnerRights(chat.membership.role);
}

export function canChangePermissions(chat: ChatSummary): boolean {
    return (
        (chat.kind === "group_chat" || chat.kind === "channel") &&
        chat.membership !== undefined &&
        !chat.frozen &&
        hasOwnerRights(chat.membership.role)
    );
}

export function canChangeRoles(
    chat: ChatSummary,
    currRole: MemberRole,
    newRole: MemberRole,
): boolean {
    if (chat.kind === "direct_chat" || currRole === newRole || chat.frozen) {
        return false;
    }

    const myRole = chat.membership.role;
    return (
        isSameOrSenior(myRole, currRole) &&
        isSameOrSenior(myRole, newRole) &&
        isPermitted(myRole, chat.permissions.changeRoles)
    );
}

export function canRemoveMembers(chat: ChatSummary): boolean {
    if (chat.kind !== "direct_chat") {
        return !chat.frozen && isPermitted(chat.membership.role, chat.permissions.removeMembers);
    } else {
        return false;
    }
}

export function canBlockUsers(chat: ChatSummary): boolean {
    if (chat.kind !== "direct_chat") {
        return (
            chat.public &&
            !chat.frozen &&
            isPermitted(chat.membership.role, chat.permissions.removeMembers)
        );
    } else {
        return true;
    }
}

export function canUnblockUsers(chat: ChatSummary): boolean {
    if (chat.kind !== "direct_chat") {
        return (
            chat.public &&
            !chat.frozen &&
            isPermitted(chat.membership.role, chat.permissions.removeMembers)
        );
    } else {
        return true;
    }
}

export function canDeleteOtherUsersMessages(chat: ChatSummary): boolean {
    if (chat.kind !== "direct_chat") {
        return !chat.frozen && isPermitted(chat.membership.role, chat.permissions.deleteMessages);
    } else {
        return true;
    }
}

// Whether the user can delete the message: one they sent, a bot's response to a command they used
// (once confirmed: before then it's the placeholder shown while the bot works), or anyone's where
// they can delete other users' messages. A call can't be deleted until it ends.
export function userCanDeleteMessage(
    msg: Pick<Message, "sender" | "senderContext" | "content">,
    confirmed: boolean,
    userId: string,
    canDeleteOthers: boolean,
): boolean {
    const mine =
        msg.sender === userId ||
        (confirmed &&
            msg.senderContext?.kind === "bot" &&
            msg.senderContext.command?.initiator === userId);
    return (
        (canDeleteOthers || mine) &&
        !(msg.content.kind === "video_call_content" && msg.content.ended === undefined)
    );
}

export function canEditGroupDetails(chat: ChatSummary): boolean {
    if (chat.kind !== "direct_chat" && !chat.frozen) {
        return isPermitted(chat.membership.role, chat.permissions.updateGroup);
    } else {
        return false;
    }
}

export function canStartVideoCalls(chat: ChatSummary, userLookup: UserLookup): boolean {
    if (chat.kind === "direct_chat") {
        const user = userLookup.get(chat.them.userId);
        return user !== undefined && user.kind === "user";
    } else {
        return !chat.frozen && isPermitted(chat.membership.role, chat.permissions.startVideoCall);
    }
}

export function canPinMessages(chat: ChatSummary): boolean {
    if (chat.kind !== "direct_chat" && !chat.frozen) {
        return isPermitted(chat.membership.role, chat.permissions.pinMessages);
    } else {
        return false;
    }
}

export function canInviteUsers(chat: ChatSummary): boolean {
    return (
        chat.kind !== "direct_chat" &&
        !chat.frozen &&
        isPermitted(chat.membership.role, chat.permissions.inviteUsers)
    );
}

export function canAddMembers(chat: ChatSummary): boolean {
    return (
        chat.kind === "channel" &&
        !chat.frozen &&
        isPermitted(chat.membership.role, chat.permissions.addMembers)
    );
}

export function permittedMessagesInGroup(
    user: CreatedUser,
    chat: MultiUserChat,
    mode: "message" | "thread",
): Map<MessagePermission, boolean> {
    return new Map(
        messagePermissionsList.map((m: MessagePermission) => [
            m,
            canSendGroupMessage(user, chat, mode, m),
        ]),
    );
}

const PERMISSIONS_BLOCKED_FOR_NEW_USERS: MessagePermission[] = [
    "audio",
    "file",
    "giphy",
    "image",
    "video",
];

export function canSendGroupMessage(
    user: CreatedUser,
    chat: MultiUserChat,
    mode: "message" | "thread" | "any",
    permission?: MessagePermission,
): boolean {
    if (mode === "any") {
        return (
            canSendGroupMessage(user, chat, "message", permission) ||
            canSendGroupMessage(user, chat, "thread", permission)
        );
    }

    if (permission === undefined) {
        return messagePermissionsList.some((mp: MessagePermission) =>
            canSendGroupMessage(user, chat, mode, mp as MessagePermission),
        );
    }

    const messagePermissions =
        mode === "thread"
            ? (chat.permissions.threadPermissions ?? chat.permissions.messagePermissions)
            : chat.permissions.messagePermissions;

    if (permission === "prize" && mode === "thread") {
        return false;
    }

    if (
        chat.public &&
        user.diamondStatus.kind === "inactive" &&
        PERMISSIONS_BLOCKED_FOR_NEW_USERS.includes(permission)
    ) {
        const isNewUser = Date.now() - Number(user.dateCreated) < 24 * 60 * 60 * 1000; // 1 day
        if (isNewUser) {
            return false;
        }
    }

    return (
        !chat.frozen &&
        isPermitted(
            chat.membership.role,
            messagePermissions[permission] ?? messagePermissions.default,
        )
    );
}

function toSet(map: Map<MessagePermission, boolean>): Set<MessagePermission> {
    return [...map.entries()].reduce((s, [k, v]) => {
        if (v) {
            s.add(k);
        }
        return s;
    }, new Set<MessagePermission>());
}

/**
 * What may be sent in the selected chat: to a DM's other user (`recipient`, undefined while they
 * aren't loaded), or by the current user (`user`) in a group or channel.
 */
export function getMessagePermissionsForSelectedChat(
    chat: ChatSummary | undefined,
    recipient: UserSummary | undefined,
    user: CreatedUser,
    mode: "thread" | "message",
): Set<MessagePermission> {
    if (chat !== undefined) {
        if (chat.kind === "direct_chat") {
            if (recipient !== undefined) {
                return toSet(
                    permittedMessagesInDirectChat(
                        recipient,
                        mode,
                        import.meta.env.OC_PROPOSALS_BOT_CANISTER!,
                    ),
                );
            }
        } else {
            return toSet(permittedMessagesInGroup(user, chat, mode));
        }
    }
    return new Set();
}

export function permittedMessagesInDirectChat(
    recipient: UserSummary,
    mode: "message" | "thread",
    proposalsBotUserId: string,
): Map<MessagePermission, boolean> {
    return new Map(
        messagePermissionsList.map((m: MessagePermission) => [
            m,
            canSendDirectMessage(recipient, mode, proposalsBotUserId, m),
        ]),
    );
}

export function canSendDirectMessage(
    recipient: UserSummary,
    mode: "message" | "thread" | "any",
    proposalsBotUserId: string,
    permission?: MessagePermission,
): boolean {
    if (mode === "thread") {
        return false;
    }

    if (recipient.suspended) {
        return false;
    }

    if (
        (recipient.kind === "bot" && recipient.userId === OPENCHAT_BOT_USER_ID) ||
        recipient.userId === proposalsBotUserId
    ) {
        return false;
    }

    // A bot has no wallet: its id isn't an account anyone controls, so tokens sent to it would be lost
    if (recipient.kind === "bot" && (permission === "crypto" || permission === "p2pSwap")) {
        return false;
    }

    return permission !== "poll" && permission !== "prize";
}

export function canReactToMessages(chat: ChatSummary): boolean {
    if (chat.kind !== "direct_chat") {
        return !chat.frozen && isPermitted(chat.membership.role, chat.permissions.reactToMessages);
    } else {
        return true;
    }
}

export function canTipMessages(chat: ChatSummary): boolean {
    if (chat.kind !== "direct_chat") {
        return !chat.frozen && isPermitted(chat.membership.role, chat.permissions.tipMessages);
    } else {
        return true;
    }
}

export function canMentionAllMembers(chat: ChatSummary): boolean {
    if (chat.kind !== "direct_chat" && !chat.frozen) {
        return isPermitted(chat.membership.role, chat.permissions.mentionAllMembers);
    } else {
        return false;
    }
}

export function canLeaveGroup(thing: AccessControlled & HasMembershipRole): boolean {
    if (!thing.frozen) {
        // TODO - this is not really correct - you should be able to leave if you are not the *only* owner
        return thing.membership.role !== ROLE_OWNER;
    } else {
        return false;
    }
}

export function canDeleteGroup(thing: AccessControlled & HasMembershipRole): boolean {
    return !thing.frozen && hasOwnerRights(thing.membership.role);
}

export function canConvertToCommunity(thing: AccessControlled & HasMembershipRole): boolean {
    return !thing.frozen && hasOwnerRights(thing.membership.role);
}

export function canChangeVisibility(thing: AccessControlled & HasMembershipRole): boolean {
    return !thing.frozen && hasOwnerRights(thing.membership.role);
}

export function mergeChatMetrics(a: Metrics, b: Metrics): Metrics {
    return {
        audioMessages: a.audioMessages + b.audioMessages,
        edits: a.edits + b.edits,
        cryptoMessages: a.cryptoMessages + b.cryptoMessages,
        giphyMessages: a.giphyMessages + b.giphyMessages,
        deletedMessages: a.deletedMessages + b.deletedMessages,
        reportedMessages: a.reportedMessages + b.reportedMessages,
        fileMessages: a.fileMessages + b.fileMessages,
        pollVotes: a.pollVotes + b.pollVotes,
        textMessages: a.textMessages + b.textMessages,
        imageMessages: a.imageMessages + b.imageMessages,
        replies: a.replies + b.replies,
        videoMessages: a.videoMessages + b.videoMessages,
        polls: a.polls + b.polls,
        reactions: a.reactions + b.reactions,
    };
}

export function metricsEqual(a: Metrics, b: Metrics): boolean {
    return Object.keys(a).reduce<boolean>(
        (same, k) => same && a[k as keyof Metrics] === b[k as keyof Metrics],
        true,
    );
}

export function canForward(content: MessageContent): boolean {
    return (
        content.kind === "text_content" ||
        content.kind === "file_content" ||
        content.kind === "image_content" ||
        content.kind === "meme_fighter_content" ||
        content.kind === "video_content" ||
        content.kind === "audio_content" ||
        content.kind === "giphy_content" ||
        // a bot posts a chart, but anyone can forward one
        content.kind === "price_chart_content"
    );
}

export function buildUserAvatarUrl(pattern: string, userId: string, avatarId?: bigint): string {
    return avatarId !== undefined
        ? buildBlobUrl(pattern, userId, avatarId, "avatar")
        : userId === OPENCHAT_BOT_USER_ID
          ? OPENCHAT_BOT_AVATAR_URL
          : userId === OPENCHAT_VIDEO_CALL_USER_ID
            ? OPENCHAT_VIDEO_CALL_AVATAR_URL
            : buildIdenticonUrl(userId);
}

export function buildUserBackgroundUrl(
    pattern: string,
    userId: string,
    backgroundId?: bigint,
): string | undefined {
    return backgroundId !== undefined
        ? buildBlobUrl(pattern, userId, backgroundId, "profile_background")
        : undefined;
}

// The avatar of the author of a message a bridge bot relayed from another platform. Once their
// profile has loaded, a Telegram or Twitch user with no image gets a generated avatar, as an OpenChat
// user with no avatar does. Until then it's the unknown user's, since a linked account then shows its
// OpenChat user's avatar, which would be a second generated one.
export function buildBridgedUserAvatarUrl(
    id: BridgedUserId,
    summary: BridgedUserSummary | undefined,
    bridgeAvatarsUrl: string,
): string {
    return (
        bridgedAuthorAvatarUrl(id, summary, bridgeAvatarsUrl) ??
        (summary === undefined ? userAvatarUrl() : buildIdenticonUrl(bridgedUserKey(id)!))
    );
}

const IDENTICON_URL_PREFIX = "data:image/svg+xml;base64,";

export function buildIdenticonUrl(id: string): string {
    if (!id) return "";
    const identicon = new Identicon(md5(id), {
        margin: 0,
        format: "svg",
    });
    return `${IDENTICON_URL_PREFIX}${identicon}`;
}

/**
 * A user's own picture: their avatar, a bot's (its own, else the bot picture the client gives it)
 * or a system user's. Undefined for a user without an avatar, whom the client gives a generated
 * identicon (buildUserAvatarUrl), and for a user not loaded. Where the old trees show those
 * (userAvatarUrl), the new web UI shows Avatar's swatch.
 */
export function ownUserAvatarUrl(
    user: Pick<UserSummary, "blobUrl"> | undefined,
): string | undefined {
    const url = user?.blobUrl;
    return url === undefined || url.startsWith(IDENTICON_URL_PREFIX) ? undefined : url;
}

/** What a group's or channel's own picture is looked up from (the client's state). */
export type GroupAvatarLookups = {
    /** An SNS's logo, by its governance canister. */
    snsLogo: (governanceCanisterId: string) => string | undefined;
    /** A channel's community's picture, if it has one. */
    communityAvatar: (channelId: ChannelIdentifier) => string | undefined;
};

/**
 * A group's or channel's own picture: its avatar, else a proposals chat's SNS logo, else a
 * channel's community's (`lookups`). Undefined when it has none: the old trees' groupAvatarUrl
 * then shows the default group picture, the new web UI Avatar's swatch.
 */
export function ownGroupAvatarUrl(
    chat: { id: MultiUserChatIdentifier; blobUrl?: string; subtype?: GroupSubtype },
    lookups: GroupAvatarLookups,
): string | undefined {
    if (chat.blobUrl !== undefined) return chat.blobUrl;
    if (chat.subtype?.kind === "governance_proposals") {
        return lookups.snsLogo(chat.subtype.governanceCanisterId);
    }
    if (chat.id.kind === "channel") return lookups.communityAvatar(chat.id);
    return undefined;
}

export function mergeSendMessageResponse(
    msg: Message,
    resp: SendMessageSuccess | TransferSuccess,
): EventWrapper<Message> {
    const content =
        resp.kind === "transfer_success" && msg.content.kind === "crypto_content"
            ? {
                  ...msg.content,
                  transfer: resp.transfer,
              }
            : msg.content;

    return {
        index: resp.eventIndex,
        timestamp: resp.timestamp,
        expiresAt: resp.expiresAt,
        event: {
            ...msg,
            content,
            messageIndex: resp.messageIndex,
        },
    };
}

export function mergeEventsAndLocalUpdates(
    events: EventWrapper<ChatEvent>[],
    unconfirmed: EventWrapper<Message>[],
    expiredEventRanges: DRange,
    translations: MessageMap<string>,
    selectedChatBlockedOrSuspendedUsers: Set<string>,
    messageLocalUpdates: MessageMap<MessageLocalUpdates>,
    recentlySentMessages: MessageMap<bigint>,
    messageFilters: MessageFilter[],
): EventWrapper<ChatEvent>[] {
    return mergeEventsAndLocalUpdatesWithRange(
        events,
        unconfirmed,
        expiredEventRanges,
        translations,
        selectedChatBlockedOrSuspendedUsers,
        messageLocalUpdates,
        recentlySentMessages,
        messageFilters,
    ).events;
}

// As mergeEventsAndLocalUpdates, but also returns the DRange of loaded event
// indexes (expired ranges + every event in the result) that the merge has to
// compute anyway, so callers don't need to rebuild it.
export function mergeEventsAndLocalUpdatesWithRange(
    events: EventWrapper<ChatEvent>[],
    unconfirmed: EventWrapper<Message>[],
    expiredEventRanges: DRange,
    translations: MessageMap<string>,
    selectedChatBlockedOrSuspendedUsers: Set<string>,
    messageLocalUpdates: MessageMap<MessageLocalUpdates>,
    recentlySentMessages: MessageMap<bigint>,
    messageFilters: MessageFilter[],
): { events: EventWrapper<ChatEvent>[]; range: DRange } {
    const eventIndexes = new DRange();
    eventIndexes.add(expiredEventRanges);
    const confirmedMessageIds = new Set<bigint>();

    const noBlockedOrFilters =
        selectedChatBlockedOrSuspendedUsers.size === 0 && messageFilters.length === 0;

    function processEvent(e: EventWrapper<ChatEvent>): EventWrapper<ChatEvent> {
        eventIndexes.add(e.index);

        if (e.event.kind === "message") {
            confirmedMessageIds.add(e.event.messageId);
            const updates = messageLocalUpdates.get(e.event.messageId);
            const translation = translations.get(e.event.messageId);

            const repliesTo =
                e.event.repliesTo?.kind === "rehydrated_reply_context"
                    ? e.event.repliesTo.messageId
                    : undefined;

            const [replyContextUpdates, replyTranslation] =
                repliesTo !== undefined
                    ? [messageLocalUpdates.get(repliesTo), translations.get(repliesTo)]
                    : [undefined, undefined];

            const restricted = messageRestricted(e.event);
            const repliesToRestricted =
                e.event.repliesTo?.kind === "rehydrated_reply_context" &&
                messageFlagsRestricted(e.event.repliesTo.moderationFlags);

            // Fast path: nothing local applies to this message (or its reply
            // context) and there are no blocked users / filters, so skip the
            // remaining per-message checks. Output is identical to falling
            // through, which would return `e` anyway.
            if (
                noBlockedOrFilters &&
                updates === undefined &&
                translation === undefined &&
                replyContextUpdates === undefined &&
                replyTranslation === undefined &&
                !restricted &&
                !repliesToRestricted
            ) {
                return e;
            }

            const tallyUpdate =
                e.event.content.kind === "proposal_content" ? updates?.proposalTally : undefined;

            const senderBlocked = selectedChatBlockedOrSuspendedUsers.has(e.event.sender);
            const repliesToSenderBlocked =
                e.event.repliesTo?.kind === "rehydrated_reply_context" &&
                selectedChatBlockedOrSuspendedUsers.has(e.event.repliesTo.senderId);

            // Don't hide the sender's own messages
            const failedMessageFilter =
                e.event.sender !== currentUserIdStore.value
                    ? doesMessageFailFilter(e.event.content, messageFilters) !== undefined
                    : false;

            if (
                updates !== undefined ||
                replyContextUpdates !== undefined ||
                tallyUpdate !== undefined ||
                translation !== undefined ||
                replyTranslation !== undefined ||
                senderBlocked ||
                repliesToSenderBlocked ||
                restricted ||
                repliesToRestricted ||
                failedMessageFilter
            ) {
                return {
                    ...e,
                    event: mergeLocalUpdates(
                        { ...e.event },
                        updates,
                        replyContextUpdates,
                        tallyUpdate,
                        translation,
                        replyTranslation,
                        senderBlocked,
                        repliesToSenderBlocked,
                        failedMessageFilter,
                    ),
                };
            }
        }
        return e;
    }
    const merged = events.map((e) => processEvent(e));

    if (unconfirmed.length > 0) {
        unconfirmed.sort(sortByTimestampThenEventIndex);

        const unconfirmedAdded = new Set<bigint>();
        for (const message of unconfirmed) {
            // Only include unconfirmed events that are either contiguous with the loaded confirmed events, or are the
            // first events in a new chat
            if (
                !confirmedMessageIds.has(message.event.messageId) &&
                ((eventIndexes.length === 0 && message.index <= 1) ||
                    eventIndexes
                        .subranges()
                        .some((s) => s.low - 1 <= message.index && message.index <= s.high + 1))
            ) {
                merged.push(processEvent(message));
                unconfirmedAdded.add(message.event.messageId);
            }
        }
        if (unconfirmedAdded.size > 0) {
            const sortFn = createMessageSortFunction(unconfirmedAdded, recentlySentMessages);
            merged.sort(sortFn);
        }
    }

    return { events: merged, range: eventIndexes };
}

export function doesMessageFailFilter(
    messageContent: MessageContent,
    filters: MessageFilter[],
): bigint | undefined {
    const text = getContentAsText(messageContent);

    if (text !== undefined) {
        for (const f of filters) {
            if (f.regex.test(text)) {
                return f.id;
            }
        }
    }
}

function mergeLocalUpdates(
    message: Message,
    localUpdates: MessageLocalUpdates | undefined,
    replyContextLocalUpdates: MessageLocalUpdates | undefined,
    tallyUpdate: Tally | undefined,
    translation: string | undefined,
    replyTranslation: string | undefined,
    senderBlocked: boolean,
    repliesToSenderBlocked: boolean,
    failedMessageFilter: boolean,
): Message {
    if (localUpdates?.deleted !== undefined) {
        message.deleted = true;
        message.content = {
            kind: "deleted_content",
            deletedBy: localUpdates.deleted.deletedBy,
            timestamp: localUpdates.deleted.timestamp,
        };
        return message;
    }

    if (
        localUpdates?.hiddenMessageRevealed !== true &&
        message.content.kind !== "deleted_content" &&
        (senderBlocked || failedMessageFilter)
    ) {
        message.content = {
            kind: "blocked_content",
        };
        return message;
    }

    // In the app store build, messages with moderation flags are hidden
    if (message.content.kind !== "deleted_content" && messageRestricted(message)) {
        message.content = {
            kind: "restricted_content",
        };
    }

    if (localUpdates?.cancelledReminder !== undefined) {
        message.content = localUpdates.cancelledReminder;
    }

    if (localUpdates?.editedContent !== undefined) {
        message.content = localUpdates.editedContent;
        message.edited = true;
    }

    if (localUpdates?.ogPreviews !== undefined) {
        message.ogPreviews = localUpdates.ogPreviews;
    }

    if (localUpdates?.messagePreviews !== undefined) {
        message.messagePreviews = localUpdates.messagePreviews;
    }

    if (localUpdates?.undeletedContent !== undefined) {
        message.content = localUpdates.undeletedContent;
        message.deleted = false;
    }

    if (localUpdates?.revealedContent !== undefined) {
        message.content = localUpdates.revealedContent;
        message.deleted = true;
    }

    if (localUpdates?.prizeClaimed && message.content.kind === "prize_content") {
        message.content = prizeWithYourClaim(message.content);
    }

    if (localUpdates?.blockLevelMarkdown !== undefined) {
        message.blockLevelMarkdown = localUpdates.blockLevelMarkdown;
    }

    if (localUpdates?.p2pSwapStatus !== undefined && message.content.kind === "p2p_swap_content") {
        const status = swapStatusWithLocal(message.content.status, localUpdates.p2pSwapStatus);
        if (status !== message.content.status) {
            message.content = { ...message.content, status };
        }
    }

    if (localUpdates?.reactions !== undefined) {
        // each with its own set of users: applyLocalReaction adds to and takes from the set, and
        // the message's own belongs to the server's chat
        let reactions = message.reactions.map((r) => ({ ...r, userIds: new Set(r.userIds) }));
        for (const localReaction of localUpdates.reactions) {
            reactions = applyLocalReaction(localReaction, reactions);
        }
        message.reactions = reactions;
    }

    if (localUpdates?.tips !== undefined) {
        message.tips = mergeLocalTips(message.tips, localUpdates.tips);
    }

    if (localUpdates?.pollVotes !== undefined && message.content.kind === "poll_content") {
        message.content = updatePollContent(message.content, localUpdates.pollVotes);
    }

    if (localUpdates?.threadSummary !== undefined) {
        const current = message.thread ?? defaultThreadSummary();
        const participantIds = new Set<string>([
            ...current.participantIds,
            ...(localUpdates.threadSummary.participantIds ?? []),
        ]);

        message.thread = {
            participantIds,
            followedByMe: localUpdates.threadSummary.followedByMe ?? current.followedByMe,
            numberOfReplies: Math.max(
                localUpdates.threadSummary.numberOfReplies ?? 0,
                current.numberOfReplies,
            ),
            latestEventIndex: Math.max(
                localUpdates.threadSummary.latestEventIndex ?? 0,
                current.latestEventIndex,
            ),
            latestEventTimestamp: bigIntMax(
                localUpdates.threadSummary.latestEventTimestamp ?? BigInt(0),
                current.latestEventTimestamp,
            ),
        };
    }

    const threadFollow = localUpdates?.threadFollows.at(-1);
    if (threadFollow !== undefined) {
        message.thread = {
            ...(message.thread ?? defaultThreadSummary()),
            followedByMe: threadFollow.followed,
        };
    }

    if (
        message.repliesTo?.kind === "rehydrated_reply_context" &&
        (replyContextLocalUpdates !== undefined ||
            replyTranslation !== undefined ||
            repliesToSenderBlocked ||
            messageFlagsRestricted(message.repliesTo.moderationFlags))
    ) {
        // Its own copy of what it replies to: the one given belongs to the server's event, and
        // what is written to it here would stay once the local change it came from had gone (a
        // translation taken off, an edit or a deletion that failed, a sender unblocked)
        const repliesTo = { ...message.repliesTo };
        message.repliesTo = repliesTo;
        if (replyContextLocalUpdates?.deleted !== undefined) {
            repliesTo.content = {
                kind: "deleted_content",
                deletedBy: replyContextLocalUpdates.deleted.deletedBy,
                timestamp: replyContextLocalUpdates.deleted.timestamp,
            };
        } else if (
            repliesToSenderBlocked &&
            replyContextLocalUpdates?.hiddenMessageRevealed !== true
        ) {
            repliesTo.content = {
                kind: "blocked_content",
            };
        } else if (messageFlagsRestricted(repliesTo.moderationFlags)) {
            repliesTo.content = {
                kind: "restricted_content",
            };
        } else {
            if (replyContextLocalUpdates?.editedContent !== undefined) {
                repliesTo.content = replyContextLocalUpdates.editedContent;
            }
            if (replyContextLocalUpdates?.revealedContent !== undefined) {
                repliesTo.content = replyContextLocalUpdates.revealedContent;
            }
            if (
                replyContextLocalUpdates?.pollVotes !== undefined &&
                repliesTo.content.kind === "poll_content"
            ) {
                repliesTo.content = updatePollContent(
                    repliesTo.content,
                    replyContextLocalUpdates.pollVotes,
                );
            }
            if (replyTranslation !== undefined) {
                repliesTo.content = applyTranslation(repliesTo.content, replyTranslation);
            }
        }
    }

    if (
        tallyUpdate !== undefined &&
        message.content.kind === "proposal_content" &&
        tallyUpdate.timestamp > message.content.proposal.tally.timestamp
    ) {
        message.content = {
            ...message.content,
            proposal: {
                ...message.content.proposal,
                tally: tallyUpdate,
            },
        };
    }

    if (translation !== undefined) {
        message.content = applyTranslation(message.content, translation);
    }
    return message;
}

export function mergeLocalTips(existing?: TipsReceived, local?: LocalTipsReceived): TipsReceived {
    const merged: TipsReceived = {};
    for (const ledger in existing) {
        merged[ledger] = { ...existing[ledger] };
    }

    if (local !== undefined) {
        for (const [ledger] of local) {
            if (!merged[ledger]) {
                merged[ledger] = {};
            }
            const users = local.get(ledger);
            if (users !== undefined) {
                for (const [userId] of users) {
                    merged[ledger][userId] = local.get(ledger)?.get(userId) ?? 0n;
                }
            }
        }
    }
    return merged;
}

function defaultThreadSummary(): ThreadSummary {
    return {
        participantIds: new Set<string>(),
        followedByMe: false,
        numberOfReplies: 0,
        latestEventIndex: 0,
        latestEventTimestamp: BigInt(0),
    };
}

export function applyTranslation(content: MessageContent, translation: string): MessageContent {
    switch (content.kind) {
        case "text_content": {
            return {
                ...content,
                text: translation,
            };
        }
        case "audio_content":
        case "image_content":
        case "video_content":
        case "file_content":
        case "crypto_content": {
            return {
                ...content,
                caption: translation,
            };
        }

        case "poll_content": {
            return {
                ...content,
                config: {
                    ...content.config,
                    text: translation,
                },
            };
        }

        case "proposal_content": {
            return {
                ...content,
                proposal: {
                    ...content.proposal,
                    summary: translation,
                },
            };
        }

        default:
            return content;
    }
}

export function applyLocalReaction(local: LocalReaction, reactions: Reaction[]): Reaction[] {
    const r = reactions.find((r) => r.reaction === local.reaction);
    if (r === undefined) {
        if (local.kind === "add") {
            reactions.push({ reaction: local.reaction, userIds: new Set([local.userId]) });
        }
    } else {
        if (local.kind === "add") {
            r.userIds.add(local.userId);
        } else {
            r.userIds.delete(local.userId);
            if (r.userIds.size === 0) {
                reactions = reactions.filter((r) => r.reaction !== local.reaction);
            }
        }
    }
    return reactions;
}

export function findMessageById(
    messageId: bigint,
    events: EventWrapper<ChatEvent>[],
): EventWrapper<Message> | undefined {
    for (const event of events) {
        if (event.event.kind === "message" && event.event.messageId === messageId) {
            return event as EventWrapper<Message>;
        }
    }
    return undefined;
}

export function buildTransactionLink(
    formatter: MessageFormatter,
    transfer: CryptocurrencyTransfer,
    cryptoLookup: ReadonlyMap<string, CryptocurrencyDetails>,
): string | undefined {
    const url = buildTransactionUrl(transfer, cryptoLookup);
    return url !== undefined
        ? formatter("tokenTransfer.viewTransaction", { values: { url } })
        : undefined;
}

export function buildTransactionUrl(
    transfer: CryptocurrencyTransfer,
    cryptoLookup: ReadonlyMap<string, CryptocurrencyDetails>,
): string | undefined {
    if (transfer.kind === "completed") {
        return buildTransactionUrlByIndex(transfer.blockIndex, transfer.ledger, cryptoLookup);
    }
}

export function buildTransactionUrlByIndex(
    transactionIndex: bigint,
    ledger: string,
    cryptoLookup: ReadonlyMap<string, CryptocurrencyDetails>,
): string | undefined {
    return cryptoLookup
        .get(ledger)
        ?.transactionUrlFormat.replace("{transaction_index}", transactionIndex.toString());
}

export function buildCryptoTransferText(
    formatter: MessageFormatter,
    myUserId: string,
    senderId: string,
    content: CryptocurrencyContent,
    me: boolean,
    cryptoLookup: ReadonlyMap<string, CryptocurrencyDetails>,
): string | undefined {
    if (content.transfer.kind !== "completed" && content.transfer.kind !== "pending") {
        return undefined;
    }

    function username(userId: string): string {
        return userId === myUserId ? formatter("you") : `@UserId(${userId})`;
    }

    const tokenDetails = cryptoLookup.get(content.transfer.ledger);
    if (tokenDetails === undefined) return undefined;

    const values = {
        amount: formatTokens(content.transfer.amountE8s, tokenDetails.decimals),
        receiver: username(content.transfer.recipient),
        sender: username(senderId),
        token: tokenDetails.symbol,
    };

    const key =
        content.transfer.kind === "completed"
            ? "confirmedSent"
            : me
              ? "pendingSentByYou"
              : "pendingSent";

    return formatter(`tokenTransfer.${key}`, { values });
}

// Who the selected chat's WebRTC messages go to. A DM's go to the other user, known from the chat
// id even before they've sent anything. Other chats' go to the users seen in the loaded events.
export function rtcMessageRecipients(chatId: ChatIdentifier): string[] {
    return chatId.kind === "direct_chat" ? [chatId.userId] : [...selectedChatUserIdsStore.value];
}

export function stopTyping(
    id: ChatIdentifier,
    userId: string,
    threadRootMessageIndex?: number,
): void {
    rtcConnectionsManager.sendMessage(rtcMessageRecipients(id), {
        kind: "remote_user_stopped_typing",
        id,
        userId,
        threadRootMessageIndex,
    });
}

export function startTyping(
    id: ChatIdentifier,
    userId: string,
    threadRootMessageIndex?: number,
): void {
    rtcConnectionsManager.sendMessage(rtcMessageRecipients(id), {
        kind: "remote_user_typing",
        id,
        userId,
        threadRootMessageIndex,
    });
}

export function getTypingString(
    formatter: MessageFormatter,
    users: UserLookup,
    key: MessageContext,
    typing: TypersByKey,
): string | undefined {
    const typers = typing.get(key);
    if (typers === undefined || typers.size === 0) return undefined;

    if (typers.size > 1) {
        return formatter("membersAreTyping", { values: { number: typers.size } });
    } else {
        const userIds = [...typers];
        const username = users.get(userIds[0])?.username ?? formatter("unknown");
        return formatter("memberIsTyping", { values: { username } });
    }
}

export function getMessageText(content: MessageContent): string | undefined {
    switch (content.kind) {
        case "text_content":
            return content.text;

        case "audio_content":
        case "image_content":
        case "video_content":
        case "file_content":
        case "crypto_content":
            return content.caption;

        case "poll_content":
            return content.config.text;

        case "proposal_content":
            return content.proposal.summary;

        default:
            return undefined;
    }
}

export function diffGroupPermissions(
    original: ChatPermissions,
    updated: ChatPermissions,
): OptionalChatPermissions | undefined {
    if (JSON.stringify(original) === JSON.stringify(updated)) {
        return undefined;
    }

    const diff: OptionalChatPermissions = defaultOptionalChatPermissions();

    if (original.changeRoles !== updated.changeRoles) {
        diff.changeRoles = updated.changeRoles;
    }
    if (original.updateGroup !== updated.updateGroup) {
        diff.updateGroup = updated.updateGroup;
    }
    if (original.inviteUsers !== updated.inviteUsers) {
        diff.inviteUsers = updated.inviteUsers;
    }
    if (original.addMembers !== updated.addMembers) {
        diff.addMembers = updated.addMembers;
    }
    if (original.removeMembers !== updated.removeMembers) {
        diff.removeMembers = updated.removeMembers;
    }
    if (original.deleteMessages !== updated.deleteMessages) {
        diff.deleteMessages = updated.deleteMessages;
    }
    if (original.startVideoCall !== updated.startVideoCall) {
        diff.startVideoCall = updated.startVideoCall;
    }
    if (original.pinMessages !== updated.pinMessages) {
        diff.pinMessages = updated.pinMessages;
    }
    if (original.reactToMessages !== updated.reactToMessages) {
        diff.reactToMessages = updated.reactToMessages;
    }
    if (original.tipMessages !== updated.tipMessages) {
        diff.tipMessages = updated.tipMessages;
    }
    if (original.mentionAllMembers !== updated.mentionAllMembers) {
        diff.mentionAllMembers = updated.mentionAllMembers;
    }

    diff.messagePermissions = diffMessagePermissions(
        original.messagePermissions,
        updated.messagePermissions,
    );

    if (original.threadPermissions === undefined && updated.threadPermissions === undefined) {
        diff.threadPermissions = undefined;
    } else if (updated.threadPermissions === undefined) {
        diff.threadPermissions = "set_to_none";
    } else {
        const threadPermissionsDiff = diffMessagePermissions(
            original.threadPermissions ?? { default: ROLE_MEMBER },
            updated.threadPermissions,
        );
        diff.threadPermissions =
            threadPermissionsDiff === undefined ? undefined : { value: threadPermissionsDiff };
    }

    return diff;
}

function diffMessagePermissions(
    original: MessagePermissions,
    updated: MessagePermissions,
): OptionalMessagePermissions | undefined {
    if (JSON.stringify(original) === JSON.stringify(updated)) {
        return undefined;
    }

    const diff: OptionalMessagePermissions = defaultOptionalMessagePermissions();

    diff.default = original.default !== updated.default ? updated.default : undefined;
    diff.text = updateFromOptions(original.text, updated.text);
    diff.image = updateFromOptions(original.image, updated.image);
    diff.video = updateFromOptions(original.video, updated.video);
    diff.audio = updateFromOptions(original.audio, updated.audio);
    diff.file = updateFromOptions(original.file, updated.file);
    diff.poll = updateFromOptions(original.poll, updated.poll);
    diff.crypto = updateFromOptions(original.crypto, updated.crypto);
    diff.giphy = updateFromOptions(original.giphy, updated.giphy);
    diff.prize = updateFromOptions(original.prize, updated.prize);
    diff.memeFighter = updateFromOptions(original.memeFighter, updated.memeFighter);
    diff.p2pSwap = updateFromOptions(original.p2pSwap, updated.p2pSwap);

    return diff;
}

// True when every index in [low, high] is contained in the given subranges
// (as returned by DRange.subranges(), which merges adjacent ranges). Same
// answer as `range.clone().intersect(low, high).length === high - low + 1`
// without the clone.
export function subrangesCover(
    subranges: { low: number; high: number }[],
    low: number,
    high: number,
): boolean {
    if (high < low) return true;
    return subranges.some((s) => s.low <= low && high <= s.high);
}

export function eventIndexesLoaded(chatId: ChatIdentifier): DRange {
    const selected = selectedChatIdStore.value;
    return selected !== undefined && chatIdentifiersEqual(selected, chatId)
        ? eventIndexesLoadedStore.value
        : new DRange();
}

export function confirmedEventIndexesLoaded(chatId: ChatIdentifier): DRange {
    const selected = selectedChatIdStore.value;
    return selected !== undefined && chatIdentifiersEqual(selected, chatId)
        ? confirmedEventIndexesLoadedStore.value
        : new DRange();
}

function isContiguousInternal(
    range: DRange,
    events: EventWrapper<ChatEvent>[],
    expiredEventRanges: ExpiredEventsRange[],
): boolean {
    if (range.length === 0 || events.length === 0) return true;

    const indexes = [events[0].index, events[events.length - 1].index];
    const minIndex = Math.min(...indexes, ...expiredEventRanges.map((e) => e.start));
    const maxIndex = Math.max(...indexes, ...expiredEventRanges.map((e) => e.end));
    const contiguousCheck = new DRange(minIndex - 1, maxIndex + 1);

    const isContiguous = range.clone().intersect(contiguousCheck).length > 0;

    if (!isContiguous) {
        console.log(
            "Events in response are not contiguous with the loaded events",
            range,
            minIndex,
            maxIndex,
        );
    }

    return isContiguous;
}

export function isContiguousInThread(
    threadId: ThreadIdentifier,
    events: EventWrapper<ChatEvent>[],
): boolean {
    return (
        messageContextsEqual(threadId, selectedThreadIdStore.value) &&
        isContiguousInternal(threadEventIndexesLoadedStore.value, events, [])
    );
}

export function isContiguous(
    chatId: ChatIdentifier,
    events: EventWrapper<ChatEvent>[],
    expiredEventRanges: ExpiredEventsRange[],
): boolean {
    return (
        chatIdentifiersEqual(chatId, selectedChatIdStore.value) &&
        isContiguousInternal(eventIndexesLoaded(chatId), events, expiredEventRanges)
    );
}

export function newDefaultChannel(id: ChannelIdentifier, name: string): ChannelSummary {
    return {
        kind: "channel",
        id,
        name,
        description: "",
        public: true,
        historyVisible: true,
        minVisibleEventIndex: 0,
        minVisibleMessageIndex: 0,
        latestMessage: undefined,
        latestEventIndex: 0,
        latestMessageIndex: 0,
        lastUpdated: BigInt(0),
        blobReference: undefined,
        memberCount: 1,
        permissions: defaultChatPermissions(),
        metrics: emptyChatMetrics(),
        subtype: undefined,
        frozen: false,
        dateLastPinned: undefined,
        dateReadPinned: undefined,
        gateConfig: { gate: { kind: "no_gate" }, expiry: undefined },
        level: "channel",
        eventsTTL: undefined,
        eventsTtlLastUpdated: BigInt(0),
        videoCallInProgress: undefined,
        membership: {
            ...nullMembership(),
            role: ROLE_OWNER,
        },
        isInvited: false,
        messagesVisibleToNonMembers: true,
        externalUrl: undefined,
    };
}

function nextEventAndMessageIndex(context: MessageContext): [number, number] {
    const chat = allServerChatsStore.value.get(context.chatId);
    const unconfirmedMessages = localUpdates.unconfirmedMessages(context);

    let [eventIndex, messageIndex] = [0, 0];

    if (unconfirmedMessages !== undefined) {
        for (const event of unconfirmedMessages.values()) {
            if (event.index >= eventIndex) {
                eventIndex = event.index + 1;
            }
            if (event.event.messageIndex >= messageIndex) {
                messageIndex = event.event.messageIndex + 1;
            }
        }
    }

    let summary: { latestEventIndex: number; latestMessageIndex: number | undefined } | undefined =
        undefined;
    let events: EventWrapper<ChatEvent>[] = [];
    if (chat !== undefined) {
        if (context.threadRootMessageIndex === undefined) {
            summary = chat;

            if (chatIdentifiersEqual(context.chatId, selectedChatIdStore.value)) {
                events = eventsStore.value;
            }
        } else {
            const thread = chat.membership.latestThreads.find(
                (t) => t.threadRootMessageIndex === context.threadRootMessageIndex,
            );

            if (thread) {
                summary = thread;

                if (messageContextsEqual(context, selectedThreadIdStore.value)) {
                    events = threadEventsStore.value;
                }
            }
        }
    }

    if (summary) {
        if (summary.latestEventIndex >= eventIndex) {
            eventIndex = summary.latestEventIndex + 1;
        }
        if (
            summary.latestMessageIndex !== undefined &&
            summary.latestMessageIndex >= messageIndex
        ) {
            messageIndex = summary.latestMessageIndex + 1;
        }
    }

    const [eventIndexFromEvents, messageIndexFromEvents] =
        latestEventAndMessageIndexesFromEvents(events);

    if (eventIndexFromEvents !== undefined && eventIndexFromEvents >= eventIndex) {
        eventIndex = eventIndexFromEvents + 1;
    }
    if (messageIndexFromEvents !== undefined && messageIndexFromEvents >= messageIndex) {
        messageIndex = messageIndexFromEvents + 1;
    }

    return [eventIndex, messageIndex];
}

function latestEventAndMessageIndexesFromEvents(
    events: EventWrapper<ChatEvent>[],
): [number | undefined, number | undefined] {
    let eventIndex: number | undefined = undefined;
    let messageIndex: number | undefined = undefined;

    for (let i = events.length - 1; i >= 0; i--) {
        const event = events[i];
        if (eventIndex === undefined) {
            eventIndex = event.index;
        }
        if (event.event.kind === "message") {
            messageIndex = event.event.messageIndex;
            break;
        }
    }

    return [eventIndex, messageIndex];
}

/**
 * Whether a chat matches a chat-list search (lower case): a group or channel by its name or
 * description, a direct chat by the other person's username or display name.
 */
export function chatMatchesSearch(search: string, chat: ChatSummary, users: UserLookup): boolean {
    if (chat.kind === "group_chat" || chat.kind === "channel") {
        return (
            chat.name.toLowerCase().indexOf(search) >= 0 ||
            chat.description.toLowerCase().indexOf(search) >= 0
        );
    }
    const user = users.get(chat.them.userId);
    return (
        user !== undefined &&
        (user.username.toLowerCase().indexOf(search) >= 0 ||
            (user.displayName !== undefined && user.displayName.toLowerCase().indexOf(search) >= 0))
    );
}

/**
 * The chat a chat list with nothing selected opens, in every tree: the one last opened in its
 * scope while it's still in the list, else the first that isn't archived.
 */
export function defaultChat(
    chats: readonly ChatSummary[],
    lastSelected: ChatIdentifier | undefined,
): ChatSummary | undefined {
    const last =
        lastSelected === undefined
            ? undefined
            : chats.find((c) => chatIdentifiersEqual(c.id, lastSelected));
    return last ?? chats.find((c) => !c.membership.archived);
}

/**
 * The size an image, video, meme or GIF message shows at, or undefined for other content. A GIF
 * uses the giphy rendition for the layout: its mobile one when `narrow` (one column, as a
 * phone's), else its desktop one.
 */
export function messageContentDimensions(
    content: MessageContent,
    narrow: boolean,
): Dimensions | undefined {
    switch (content.kind) {
        case "image_content":
        case "video_content":
        case "meme_fighter_content":
            return { width: content.width, height: content.height };
        case "giphy_content": {
            const rendition = narrow ? content.mobile : content.desktop;
            return { width: rendition.width, height: rendition.height };
        }
        default:
            return undefined;
    }
}

/**
 * Where archiving the open chat goes: the scope's first other chat that isn't archived on a wide
 * screen, else the scope's list. Never the archived chat itself, whether or not the list has
 * marked it archived yet. Going to another chat replaces the archived chat's history entry, or
 * Back would reopen the chat and so un-archive it; going to the list steps back to it as usual.
 */
export function navigationAfterArchivingOpenChat(
    archived: ChatIdentifier,
    scope: ChatListScope,
    chats: readonly ChatSummary[],
    narrow: boolean,
): { url: string; intent?: "auto" } {
    const next = narrow
        ? undefined
        : chats.find((c) => !c.membership.archived && !chatIdentifiersEqual(c.id, archived));
    return next
        ? { url: routeForChatIdentifier(scope.kind, next.id), intent: "auto" }
        : { url: routeForScope(scope) };
}

/**
 * The disappearing-messages change to send when the chat's TTL goes from `current` to `next`
 * (undefined: off): the new TTL, turning it off, or nothing when it was already off.
 */
export function eventsTTLUpdate(
    next: bigint | undefined,
    current: bigint | undefined,
): OptionUpdate<bigint> {
    if (next !== undefined) return { value: next };
    return current !== undefined ? "set_to_none" : undefined;
}

/**
 * Disappearing messages start at a week when turned on: a long default deletes the fewest
 * messages if they're turned on by mistake.
 */
export const DEFAULT_EVENTS_TTL = 604_800_000n;

/**
 * The disappearing-messages change to send for a settings panel's choice: on for `afterMs`
 * milliseconds, or off.
 */
export function disappearingMessagesUpdate(
    on: boolean,
    afterMs: number,
    current: bigint | undefined,
): OptionUpdate<bigint> {
    return eventsTTLUpdate(on ? BigInt(afterMs) : undefined, current);
}
