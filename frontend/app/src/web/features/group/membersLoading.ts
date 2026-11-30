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
 * yet, or still the last one's), they're loading.
 */
export function membersLoading(
    collection:
        | { kind: "community"; id: CommunityIdentifier }
        | { kind: "chat"; id: MultiUserChatIdentifier },
    chatDetailsFor: ChatIdentifier | undefined,
    communityDetailsFor: CommunityIdentifier | undefined,
): boolean {
    if (collection.kind === "community") {
        return communityDetailsFor?.communityId !== collection.id.communityId;
    }
    return chatDetailsFor === undefined || !chatIdentifiersEqual(chatDetailsFor, collection.id);
}
