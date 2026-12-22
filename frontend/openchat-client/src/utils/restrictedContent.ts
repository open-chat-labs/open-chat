import {
    emptyCombinedUnreadCounts,
    mergeListOfCombinedUnreadCounts,
    mergePairOfCombinedUnreadCounts,
    ModerationFlags,
    type ChatMap,
    type ChatSummary,
    type CombinedUnreadCounts,
    type CommunityIdentifier,
    type CommunitySummary,
    type Message,
    type ReadonlyMap,
    type UnreadCounts,
} from "@shared";
import { communitiesStore } from "../state/app/stores";

// True for app store builds which must hide Adult/Offensive content
export const appStoreBuild = import.meta.env.OC_APP_STORE === "true";

const RESTRICTED_FLAGS = ModerationFlags.Offensive | ModerationFlags.Adult;

// True if the given community/group level moderation flags mean the content must be hidden in
// this build. Community/group flags are the ModerationFlags enum where only Adult/Offensive
// indicate objectionable content (UnderReview must not hide anything).
export function moderationFlagsRestricted(moderationFlags: number | undefined): boolean {
    return appStoreBuild && ((moderationFlags ?? 0) & RESTRICTED_FLAGS) !== 0;
}

export function communityRestricted(community: CommunitySummary): boolean {
    return moderationFlagsRestricted(community.moderationFlags);
}

export function chatRestricted(chat: ChatSummary): boolean {
    if (chat.kind === "group_chat") {
        return moderationFlagsRestricted(chat.moderationFlags);
    }
    if (chat.kind === "channel") {
        // A channel is restricted if its parent community is
        const community = communitiesStore.value.get({
            kind: "community",
            communityId: chat.id.communityId,
        });
        return community !== undefined && communityRestricted(community);
    }
    return false;
}

// The chats an app store build may list: none that's restricted (chatRestricted). Every other
// build lists them all.
export function unrestrictedChats(chats: ChatMap<ChatSummary>): ChatMap<ChatSummary> {
    return appStoreBuild ? chats.filter((chat) => !chatRestricted(chat)) : chats;
}

// The communities an app store build may list: none that's restricted (communityRestricted).
// Every other build lists them all.
export function unrestrictedCommunities<C extends CommunitySummary>(communities: C[]): C[] {
    return appStoreBuild ? communities.filter((c) => !communityRestricted(c)) : communities;
}

// Message flags are the classifier's category bits (see MODERATION_CATEGORY_NAMES). The store
// build hides only what the store guidelines treat as objectionable: sexual content, graphic
// violence and threats. The classifier's plain violence, harassment, illicit and self-harm
// categories fire at its default thresholds on ordinary criticism, figures of speech, talk about
// scams and people discussing their own struggles, so they don't hide anything.
const RESTRICTED_MESSAGE_FLAGS =
    1 | // sexual
    2 | // sexual/minors
    8 | // violence/graphic
    32; // harassment/threatening (includes hate/threatening)

export function messageFlagsRestricted(moderationFlags: number | undefined): boolean {
    return appStoreBuild && ((moderationFlags ?? 0) & RESTRICTED_MESSAGE_FLAGS) !== 0;
}

export function messageRestricted(message: Message): boolean {
    return messageFlagsRestricted(message.moderationFlags);
}

// The unread chats of all the communities this build may list, from each one's counts
// (unreadCommunityChannelCountsStore): a restricted one's could never be opened to clear them.
export function unrestrictedCommunitiesUnread(
    communities: CommunitySummary[],
    unread: ReadonlyMap<CommunityIdentifier, CombinedUnreadCounts>,
): UnreadCounts {
    return mergeListOfCombinedUnreadCounts(
        unrestrictedCommunities(communities).map(
            (c) => unread.get(c.id) ?? emptyCombinedUnreadCounts(),
        ),
    ).chats;
}

// The unread direct chats and groups this build may list, from the counts of each
// (unreadDirectCountsStore, unreadGroupCountsStore): a restricted group could never be opened to
// clear its own, so an app store build counts the groups again without them (`count`:
// messagesRead's combinedUnreadCountForChats).
export function unrestrictedChatsUnread(
    direct: CombinedUnreadCounts,
    groups: CombinedUnreadCounts,
    groupChats: ChatMap<ChatSummary>,
    count: (chats: Iterable<ChatSummary>) => CombinedUnreadCounts,
): UnreadCounts {
    const listed = appStoreBuild ? count(unrestrictedChats(groupChats).values()) : groups;
    return mergePairOfCombinedUnreadCounts(direct, listed).chats;
}
