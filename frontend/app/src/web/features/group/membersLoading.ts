import type { RemoteData } from "@src/utils/remoteData";
import {
    chatIdentifiersEqual,
    type ChatIdentifier,
    type CommunityIdentifier,
    type MultiUserChatIdentifier,
} from "@client";

/**
 * Whether a group's, channel's or community's members are still loading, so the panel shows the
 * member skeleton rather than an empty list (#10705): they come with the selected chat's or
 * community's details, which load after it's selected. Until details for this one are in (none
 * yet, or still the last one's), they're loading. Not while offline: the details aren't asked for
 * then, so the list says what it holds (nothing) rather than loading for good. (A failed load
 * isn't told apart: it shows loading until a later load brings them.)
 */
export function membersLoading(
    collection:
        | { kind: "community"; id: CommunityIdentifier }
        | { kind: "chat"; id: MultiUserChatIdentifier },
    chatDetailsFor: ChatIdentifier | undefined,
    communityDetailsFor: CommunityIdentifier | undefined,
    offline: boolean,
): boolean {
    if (offline) return false;
    if (collection.kind === "community") {
        return communityDetailsFor?.communityId !== collection.id.communityId;
    }
    return chatDetailsFor === undefined || !chatIdentifiersEqual(chatDetailsFor, collection.id);
}

/**
 * Whether the pinned view shows its loading state (#10705) rather than its list or "Nothing
 * pinned": while PinnedMessages hasn't loaded them (not asked for yet, or on their way), unless
 * offline, when they won't come until the connection does.
 */
export function pinnedLoading(
    kind: RemoteData<unknown, unknown>["kind"],
    offline: boolean,
): boolean {
    return !offline && (kind === "idle" || kind === "loading");
}
