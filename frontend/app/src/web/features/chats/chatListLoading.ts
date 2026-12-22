/**
 * Whether the chat list is still loading, so it shows its skeleton rather than its rows or the
 * "No conversations yet" empty state (#10705): until the user's chats are first in, and in a
 * community's list until that community is (a community being previewed, or opened from a link
 * before it has loaded, has no channels to list yet).
 */
export function chatListLoading(
    chatsInitialised: boolean,
    scope: { kind: "community"; communityId: string } | { kind: "other" },
    loadedCommunityId: string | undefined,
): boolean {
    if (!chatsInitialised) return true;
    return scope.kind === "community" && scope.communityId !== loadedCommunityId;
}
