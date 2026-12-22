import Identicon from "identicon.js";
import md5 from "md5";
import type {
    ChatMembership,
    CommunityCanisterCommunitySummaryUpdates,
    CommunityDetails,
    CommunityDetailsUpdates,
    DirectChatSummary,
    DirectChatSummaryUpdates,
    GroupCanisterGroupChatSummary,
    GroupCanisterGroupChatSummaryUpdates,
    GroupCanisterThreadDetails,
    GroupChatDetails,
    GroupChatDetailsUpdates,
    GroupChatSummary,
    Member,
    Mention,
    Metrics,
    PinDetails,
    UpdatedEvent,
    UserCanisterGroupChatSummary,
    UserCanisterGroupChatSummaryUpdates,
    UserGroupDetails,
} from "@shared";
import {
    applyOptionUpdate,
    bigIntMax,
    buildBlobUrl,
    ChatMap,
    mapOptionUpdate,
    OPENCHAT_BOT_AVATAR_URL,
    OPENCHAT_BOT_USER_ID,
    OPENCHAT_VIDEO_CALL_AVATAR_URL,
    OPENCHAT_VIDEO_CALL_USER_ID,
} from "@shared";
import { toRecord } from "./list";
import { identity } from "./mapping";

// `expiresAt` is an epoch-millis timestamp, so `now` must be wall-clock time (eg. Date.now()), not
// performance.now()
export function isExpired(event: { expiresAt?: number }, now: number): boolean {
    return event.expiresAt !== undefined && event.expiresAt < now;
}

// this is used to merge both the overall list of chats with updates and also the list of participants
// within a group chat
function mergeThings<A, U>(
    keyFn: (a: A | U) => string,
    mergeFn: (existing: A | undefined, updated: U) => A | undefined,
    things: A[],
    updates: { added: A[]; updated: U[]; removed: Set<string> },
): A[] {
    // if there's nothing to do - do nothing
    if (updates.added.length === 0 && updates.updated.length === 0 && updates.removed.size === 0)
        return things;

    // create a lookup of all existing and added things
    const dict = toRecord(things.concat(updates.added), keyFn);

    // delete all removed things
    updates.removed.forEach((key) => {
        delete dict[key];
    });

    // merge in all updates
    const updated = updates.updated.reduce((dict, updated) => {
        const key = keyFn(updated);
        const merged = mergeFn(dict[key], updated);
        if (merged) {
            dict[key] = merged;
        }
        return dict;
    }, dict);

    // return the result
    return Object.values(updated);
}

export function mergeCommunityDetails(
    previous: CommunityDetails,
    updates: CommunityDetailsUpdates,
): CommunityDetails {
    return {
        kind: "success",
        lastUpdated: updates.lastUpdated,
        moreMembersAfter: previous.moreMembersAfter,
        members: mergeThings((p) => p.userId, mergeParticipants, previous.members, {
            added: [],
            updated: updates.membersAddedOrUpdated,
            removed: updates.membersRemoved,
        }),
        blockedUsers: new Set<string>(
            mergeThings(identity, identity, [...previous.blockedUsers], {
                added: [...updates.blockedUsersAdded],
                updated: [],
                removed: updates.blockedUsersRemoved,
            }),
        ),
        referrals: new Set<string>(
            mergeThings(identity, identity, [...previous.referrals], {
                added: [...updates.referralsAdded],
                updated: [],
                removed: updates.referralsRemoved,
            }),
        ),
        invitedUsers: updates.invitedUsers ?? previous.invitedUsers,
        rules: updates.rules ?? previous.rules,
        userGroups: mergeUserGroups(
            previous.userGroups,
            updates.userGroups,
            updates.userGroupsDeleted,
        ),
        bots: mergeThings(
            (b) => b.id,
            (_, updated) => updated,
            previous.bots,
            {
                added: [],
                updated: updates.botsAddedOrUpdated,
                removed: updates.botsRemoved,
            },
        ),
    };
}

function mergeUserGroups(
    previous: Map<number, UserGroupDetails>,
    updated: UserGroupDetails[],
    deleted: Set<number>,
): Map<number, UserGroupDetails> {
    deleted.forEach((id) => previous.delete(id));
    updated.forEach((g) => previous.set(g.id, g));
    return new Map(previous);
}

export function mergeGroupChatDetails(
    previous: GroupChatDetails,
    updates: GroupChatDetailsUpdates,
): GroupChatDetails {
    return {
        timestamp: updates.timestamp,
        moreMembersAfter: previous.moreMembersAfter,
        members: mergeThings((p) => p.userId, mergeParticipants, previous.members, {
            added: [],
            updated: updates.membersAddedOrUpdated,
            removed: updates.membersRemoved,
        }),
        blockedUsers: new Set<string>(
            mergeThings(identity, identity, [...previous.blockedUsers], {
                added: [...updates.blockedUsersAdded],
                updated: [],
                removed: updates.blockedUsersRemoved,
            }),
        ),
        invitedUsers: updates.invitedUsers ?? previous.invitedUsers,
        pinnedMessages: mergePinnedMessages(
            previous.pinnedMessages,
            updates.pinnedMessagesAdded,
            updates.pinnedMessagesRemoved,
        ),
        rules: updates.rules ?? previous.rules,
        bots: mergeThings(
            (b) => b.id,
            (_, updated) => updated,
            previous.bots,
            {
                added: [],
                updated: updates.botsAddedOrUpdated,
                removed: updates.botsRemoved,
            },
        ),
        webhooks: updates.webhooks ?? previous.webhooks,
    };
}

function mergePinnedMessages(
    current: Map<number, PinDetails>,
    added: Map<number, PinDetails>,
    removed: Set<number>,
): Map<number, PinDetails> {
    removed.forEach((m) => current.delete(m));
    added.forEach((pin, m) => current.set(m, pin));
    return current;
}

function mergeParticipants(_: Member | undefined, updated: Member) {
    return updated;
}

export function mergeDirectChatUpdates(
    directChats: DirectChatSummary[],
    updates: DirectChatSummaryUpdates[],
    removed: string[],
): DirectChatSummary[] {
    if (updates.length === 0 && removed.length === 0) return directChats;

    const lookup = ChatMap.fromList(updates);
    const toRemove = new Set<string>(removed);

    return directChats
        .filter((c) => !toRemove.has(c.them.userId))
        .map((c) => {
            const u = lookup.get(c.id);

            if (u === undefined) return c;

            return {
                kind: "direct_chat",
                id: c.id,
                them: c.them,
                readByThemUpTo: u.readByThemUpTo ?? c.readByThemUpTo,
                dateCreated: c.dateCreated,
                lastUpdated: u.lastUpdated,
                latestEventIndex: u.latestEventIndex ?? c.latestEventIndex,
                latestMessage: u.latestMessage ?? c.latestMessage,
                latestMessageIndex: u.latestMessageIndex ?? c.latestMessageIndex,
                metrics: u.metrics ?? c.metrics,
                eventsTTL: applyOptionUpdate(c.eventsTTL, u.eventsTTL),
                eventsTtlLastUpdated: bigIntMax(
                    c.eventsTtlLastUpdated ?? BigInt(0),
                    u.eventsTtlLastUpdated ?? BigInt(0),
                ),
                videoCallInProgress: applyOptionUpdate(
                    c.videoCallInProgress,
                    u.videoCallInProgress,
                ),
                membership: {
                    ...c.membership,
                    readByMeUpTo: u.readByMeUpTo ?? c.membership.readByMeUpTo,
                    notificationsMuted: u.notificationsMuted ?? c.membership.notificationsMuted,
                    myMetrics: u.myMetrics ?? c.membership.myMetrics,
                    archived: u.archived ?? c.membership.archived,
                    rulesAccepted: false,
                    lapsed: false,
                },
            };
        });
}

export function mergeGroupChatUpdates(
    groupChats: GroupChatSummary[],
    userCanisterUpdates: UserCanisterGroupChatSummaryUpdates[],
    groupCanisterUpdates: GroupCanisterGroupChatSummaryUpdates[],
): GroupChatSummary[] {
    if (userCanisterUpdates.length === 0 && groupCanisterUpdates.length === 0) return groupChats;

    const userLookup = ChatMap.fromList(userCanisterUpdates);
    const groupLookup = ChatMap.fromList(groupCanisterUpdates);

    return groupChats.map((c) => {
        const u = userLookup.get(c.id);
        const g = groupLookup.get(c.id);

        if (u === undefined && g === undefined) return c;

        const latestMessageIndex = g?.latestMessageIndex ?? c.latestMessageIndex;
        let latestMessage = g?.latestMessage ?? c.latestMessage;
        if (
            latestMessage !== undefined &&
            latestMessage.event.messageIndex !== latestMessageIndex
        ) {
            latestMessage = undefined;
        }
        const readByMeUpTo = u?.readByMeUpTo ?? c.membership.readByMeUpTo;

        const blobReferenceUpdate = mapOptionUpdate(g?.avatarId, (avatarId) => ({
            blobId: avatarId,
            canisterId: c.id.groupId,
        }));

        return {
            kind: "group_chat",
            id: c.id,
            name: g?.name ?? c.name,
            description: g?.description ?? c.description,
            minVisibleEventIndex: c.minVisibleEventIndex,
            minVisibleMessageIndex: c.minVisibleMessageIndex,
            lastUpdated: g?.lastUpdated ?? c.lastUpdated,
            detailsLastUpdated: g?.detailsLastUpdated ?? c.detailsLastUpdated,
            memberCount: g?.memberCount ?? c.memberCount,
            public: g?.public ?? c.public,
            permissions: g?.permissions ?? c.permissions,
            historyVisible: c.historyVisible,
            subtype: applyOptionUpdate(c.subtype, g?.subtype),
            previewed: false,
            frozen: applyOptionUpdate(c.frozen, g?.frozen) ?? false,
            latestEventIndex: g?.latestEventIndex ?? c.latestEventIndex,
            latestMessage,
            latestMessageIndex,
            metrics: g?.metrics ?? c.metrics,
            blobReference: applyOptionUpdate(c.blobReference, blobReferenceUpdate),
            dateLastPinned: g?.dateLastPinned ?? c.dateLastPinned,
            dateReadPinned: u?.dateReadPinned ?? c.dateReadPinned,
            gateConfig: applyOptionUpdate(c.gateConfig, g?.gateConfig) ?? {
                gate: { kind: "no_gate" },
                expiry: undefined,
            },
            level: "group",
            eventsTTL: applyOptionUpdate(c.eventsTTL, g?.eventsTTL),
            eventsTtlLastUpdated: bigIntMax(
                c.eventsTtlLastUpdated ?? BigInt(0),
                g?.eventsTtlLastUpdated ?? BigInt(0),
            ),
            membership: {
                ...c.membership,
                mentions:
                    g === undefined
                        ? c.membership.mentions
                        : mergeMentions(g?.membership?.mentions ?? [], c.membership.mentions),
                role: g?.membership?.myRole ?? c.membership.role,
                ...mergeThreads(
                    c.membership,
                    g?.membership?.latestThreads ?? [],
                    g?.membership?.unfollowedThreads ?? [],
                    u?.threadsRead ?? {},
                ),
                readByMeUpTo:
                    readByMeUpTo !== undefined && latestMessage !== undefined
                        ? Math.min(readByMeUpTo, latestMessage.event.messageIndex)
                        : readByMeUpTo,
                notificationsMuted:
                    g?.membership?.notificationsMuted ?? c.membership.notificationsMuted,
                atEveryoneMuted: g?.membership?.atEveryoneMuted ?? c.membership.atEveryoneMuted,
                myMetrics: g?.membership?.myMetrics ?? c.membership.myMetrics,
                archived: u?.archived ?? c.membership.archived,
                rulesAccepted: g?.membership?.rulesAccepted ?? c.membership.rulesAccepted,
                lapsed: g?.membership?.lapsed ?? c.membership.lapsed,
            },
            localUserIndex: c.localUserIndex,
            videoCallInProgress: applyOptionUpdate(c.videoCallInProgress, g?.videoCallInProgress),
            isInvited: false,
            messagesVisibleToNonMembers:
                g?.messagesVisibleToNonMembers ?? c.messagesVisibleToNonMembers,
            verified: g?.verified ?? c.verified,
            moderationFlags: g?.moderationFlags ?? c.moderationFlags ?? 0,
        };
    });
}

export function mergeGroupChats(
    userCanisterGroups: UserCanisterGroupChatSummary[],
    groupCanisterGroups: GroupCanisterGroupChatSummary[],
): GroupChatSummary[] {
    const userCanisterGroupLookup = ChatMap.fromList(userCanisterGroups);

    return groupCanisterGroups.map((g) => {
        const u = userCanisterGroupLookup.get(g.id);

        return {
            kind: "group_chat",
            id: g.id,
            name: g.name,
            description: g.description,
            minVisibleEventIndex: g.minVisibleEventIndex,
            minVisibleMessageIndex: g.minVisibleMessageIndex,
            lastUpdated: g.lastUpdated,
            detailsLastUpdated: g.detailsLastUpdated,
            memberCount: g.memberCount,
            public: g.public,
            permissions: g.permissions,
            historyVisible: g.historyVisible,
            subtype: g.subtype,
            previewed: false,
            frozen: g.frozen,
            latestEventIndex: g.latestEventIndex,
            latestMessage: g.latestMessage,
            latestMessageIndex: g.latestMessageIndex,
            metrics: g.metrics,
            blobReference:
                g.avatarId !== undefined
                    ? { blobId: g.avatarId, canisterId: g.id.groupId }
                    : undefined,
            dateLastPinned: g.dateLastPinned,
            dateReadPinned: u?.dateReadPinned,
            gateConfig: g.gateConfig,
            level: "group",
            eventsTTL: g.eventsTTL,
            eventsTtlLastUpdated: g.eventsTtlLastUpdated,
            membership: {
                ...g.membership,
                ...mergeThreads(
                    undefined,
                    g.membership.latestThreads,
                    [],
                    u?.threadsRead ?? {},
                ),
                readByMeUpTo:
                    u?.readByMeUpTo !== undefined && g.latestMessage !== undefined
                        ? Math.min(u?.readByMeUpTo, g.latestMessage.event.messageIndex)
                        : u?.readByMeUpTo,
                archived: u?.archived ?? false,
            },
            localUserIndex: g.localUserIndex,
            videoCallInProgress: g.videoCallInProgress,
            isInvited: false,
            messagesVisibleToNonMembers: g.messagesVisibleToNonMembers,
            verified: g.verified,
            moderationFlags: g.moderationFlags,
        };
    });
}

// Matches MAX_RETURNED_MENTIONS in the canister: each response is capped at the 50 most recent,
// so the merged array is capped too rather than growing for the life of the cache.
export const MAX_MENTIONS = 50;

// Both inputs are ordered newest first; `incoming` is prepended, duplicates (by messageId) are
// dropped and the result is capped at MAX_MENTIONS, keeping the newest.
export function mergeMentions(incoming: Mention[], existing: Mention[]): Mention[] {
    const seen = new Set<bigint>();
    const merged: Mention[] = [];
    for (const m of [...incoming, ...existing]) {
        if (seen.has(m.messageId)) continue;
        seen.add(m.messageId);
        merged.push(m);
        if (merged.length >= MAX_MENTIONS) break;
    }
    return merged;
}

/**
 * The user's canister reports how far a thread is read once, when that changes. That can be before
 * the group (or community) has listed the thread, as they're asked separately: after the user's
 * first reply in it, say. So the position is kept until the thread is listed. Dropped, the user's
 * own reply counted as unread until they next read the thread (#10760).
 */
export function mergeThreads(
    current: Pick<ChatMembership, "latestThreads" | "unlistedThreadsRead"> | undefined,
    groupCanisterUpdates: GroupCanisterThreadDetails[],
    groupCanisterUnfollowedThreads: number[],
    readUpToUpdates: Record<number, number>,
): Pick<ChatMembership, "latestThreads" | "unlistedThreadsRead"> {
    const currentThreads = current?.latestThreads ?? [];
    const unfollowed = new Set(groupCanisterUnfollowedThreads);
    const initial = currentThreads.filter((t) => !unfollowed.has(t.threadRootMessageIndex));
    const threadsRecord = toRecord(initial, (t) => t.threadRootMessageIndex);

    for (const groupUpdate of groupCanisterUpdates) {
        threadsRecord[groupUpdate.threadRootMessageIndex] = {
            ...threadsRecord[groupUpdate.threadRootMessageIndex],
            ...groupUpdate,
        };
    }

    const read: Record<number, number> = { ...current?.unlistedThreadsRead };
    for (const t of currentThreads) {
        if (t.readUpTo !== undefined) read[t.threadRootMessageIndex] = t.readUpTo;
    }
    for (const [key, readUpTo] of Object.entries(readUpToUpdates)) {
        const root = Number(key);
        read[root] = Math.max(read[root] ?? -1, readUpTo);
    }

    const latestThreads = Object.values(threadsRecord).map((t) => {
        const readUpTo = read[t.threadRootMessageIndex];
        delete read[t.threadRootMessageIndex];
        return readUpTo === t.readUpTo ? t : { ...t, readUpTo };
    });
    return { latestThreads, unlistedThreadsRead: read };
}

export function getUpdatedEvents(
    directChats: DirectChatSummaryUpdates[],
    groupChats: GroupCanisterGroupChatSummaryUpdates[],
    communities: CommunityCanisterCommunitySummaryUpdates[],
    directChatsAdded: DirectChatSummary[] = [],
): ChatMap<UpdatedEvent[]> {
    const result = new ChatMap<UpdatedEvent[]>();

    // The client can hold a new direct chat's events before an answer first reports the chat (its
    // own first message, loaded once sent), and a change to them in the same window, such as a
    // reaction, is folded into the chat's summary rather than listed. So every event of a chat
    // first reported here counts as updated (#10670). It was created since the last answer, so it
    // has few.
    directChatsAdded.forEach((c) =>
        result.set(
            c.id,
            Array.from({ length: c.latestEventIndex + 1 }, (_, eventIndex) => ({
                eventIndex,
                timestamp: c.lastUpdated,
            })),
        ),
    );

    directChats
        .filter((c) => c.updatedEvents.length > 0)
        .forEach((c) => result.set(c.id, c.updatedEvents));

    groupChats
        .filter((c) => c.updatedEvents.length > 0)
        .forEach((c) => result.set(c.id, c.updatedEvents));

    communities
        .flatMap((c) => c.channelsUpdated)
        .filter((c) => c.updatedEvents.length > 0)
        .forEach((c) => result.set(c.id, c.updatedEvents));

    return result;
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

// An identicon is a pure function of the userId, but generating one means md5 +
// SVG construction + base64. We rehydrate every avatarless user on every getUsers
// cycle (and the whole user cache at startup), so cache the results. Bounded so a
// long-lived worker cannot grow it without limit.
const MAX_IDENTICONS = 5000;
const identiconCache = new Map<string, string>();

export function buildIdenticonUrl(userId: string): string {
    const cached = identiconCache.get(userId);
    if (cached !== undefined) return cached;

    const identicon = new Identicon(md5(userId), {
        margin: 0,
        format: "svg",
    });
    const url = `data:image/svg+xml;base64,${identicon}`;

    if (identiconCache.size >= MAX_IDENTICONS) {
        // Maps iterate in insertion order, so this evicts the oldest entry.
        const oldest = identiconCache.keys().next();
        if (!oldest.done) {
            identiconCache.delete(oldest.value);
        }
    }
    identiconCache.set(userId, url);

    return url;
}

export function emptyChatMetrics(): Metrics {
    return {
        audioMessages: 0,
        edits: 0,
        cryptoMessages: 0,
        giphyMessages: 0,
        deletedMessages: 0,
        reportedMessages: 0,
        fileMessages: 0,
        pollVotes: 0,
        textMessages: 0,
        imageMessages: 0,
        replies: 0,
        videoMessages: 0,
        polls: 0,
        reactions: 0,
    };
}
