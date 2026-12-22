import {
    type CommunityIdentifier,
    type GroupAndCommunitySummaryUpdatesArgs,
    type GroupAndCommunitySummaryUpdatesResponseBatch,
    type GroupChatIdentifier,
    type WaitAllResult,
    ErrorCode,
    ROLE_NONE,
    getOrAdd,
} from "@shared";

type SummarySource = {
    localUserIndex: string;
    // Absent for a chat that has just been added, which is fetched in full
    lastUpdated?: bigint;
};

/** The summary-updates requests for these groups and communities, by the local user index to ask */
export function summaryUpdatesArgsByLocalUserIndex(
    groups: (SummarySource & { id: GroupChatIdentifier })[],
    communities: (SummarySource & { id: CommunityIdentifier })[],
): Map<string, GroupAndCommunitySummaryUpdatesArgs[]> {
    const byLocalUserIndex: Map<string, GroupAndCommunitySummaryUpdatesArgs[]> = new Map();
    for (const group of groups) {
        getOrAdd(byLocalUserIndex, group.localUserIndex, []).push({
            canisterId: group.id.groupId,
            isCommunity: false,
            inviteCode: undefined,
            updatesSince: group.lastUpdated,
        });
    }
    for (const community of communities) {
        getOrAdd(byLocalUserIndex, community.localUserIndex, []).push({
            canisterId: community.id.communityId,
            isCommunity: true,
            inviteCode: undefined,
            updatesSince: community.lastUpdated,
        });
    }
    return byLocalUserIndex;
}

/**
 * Whether the answer to a request for one chat's full summary says the user isn't in it, having
 * joined at `joined`. An answer from a replica that hasn't reached the join says nothing.
 */
export function saysNotMember(
    batch: GroupAndCommunitySummaryUpdatesResponseBatch,
    canisterId: string,
    joined: bigint,
): boolean {
    if (batch.timestamp <= joined) return false;
    return (
        batch.notFound.includes(canisterId) ||
        batch.errors.some(
            ([id, error]) =>
                id === canisterId &&
                (error.code === ErrorCode.InitiatorNotInChat ||
                    error.code === ErrorCode.InitiatorNotInCommunity),
        ) ||
        // a public community answers someone who isn't in it too
        batch.updates.some(
            (u) =>
                u.kind === "community" &&
                u.value.id.communityId === canisterId &&
                u.value.membership.role === ROLE_NONE,
        )
    );
}

/** One result from several, skipping any that were never started */
export function mergeWaitAllResults<T>(
    results: (WaitAllResult<T> | undefined)[],
): WaitAllResult<T> {
    const success: T[] = [];
    const errors: unknown[] = [];
    for (const result of results) {
        if (result === undefined) continue;
        success.push(...result.success);
        errors.push(...result.errors);
    }
    return { success, errors };
}
