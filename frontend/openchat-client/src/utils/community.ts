import {
    type AccessControlled,
    type CommunityAndRules,
    type CommunityChanges,
    type CommunityIdentifier,
    type CommunitySummary,
    type CreateCommunityResponse,
    ErrorCode,
    type GroupChangeConfirmation,
    type HasMembershipRole,
    i18nKey,
    type MemberRole,
    ModerationFlags,
    type ResourceKey,
    ROLE_NONE,
    stripSuspendedGate,
    type UpdateCommunityOutcome,
    type UpdateCommunityResponse,
} from "@shared";
import { hasAccessGateChanged, imageChange } from "./group.svelte";
import { mergeKeepingOnlyChanged } from "./object";
import { hasOwnerRights, isPermitted, isSameOrSenior } from "./permissions";

export function canChangeRoles(
    { membership, permissions }: CommunitySummary,
    currRole: MemberRole,
    newRole: MemberRole,
): boolean {
    if (currRole === newRole) {
        return false;
    }

    return (
        isSameOrSenior(membership.role, currRole) &&
        isSameOrSenior(membership.role, newRole) &&
        isPermitted(membership.role, permissions.changeRoles)
    );
}

export function canEditCommunity({ membership, permissions }: CommunitySummary): boolean {
    return isPermitted(membership.role, permissions.updateDetails);
}

export function canCreatePublicChannel({ membership, permissions }: CommunitySummary): boolean {
    return isPermitted(membership.role, permissions.createPublicChannel);
}

export function canCreatePrivateChannel({ membership, permissions }: CommunitySummary): boolean {
    return isPermitted(membership.role, permissions.createPrivateChannel);
}

/** Why the user can't create a public (or private) channel in the community, if they can't. */
export function channelVisibilityProblem(
    community: CommunitySummary,
    isPublic: boolean,
): ResourceKey | undefined {
    if (isPublic ? canCreatePublicChannel(community) : canCreatePrivateChannel(community)) {
        return undefined;
    }
    return i18nKey(
        isPublic
            ? "communities.errors.cantCreatePublicChannel"
            : "communities.errors.cantCreatePrivateChannel",
    );
}

export function canManageUserGroups({ membership, permissions }: CommunitySummary): boolean {
    return isPermitted(membership.role, permissions.manageUserGroups);
}

export function canChangeCommunityRoles({ membership, permissions }: CommunitySummary): boolean {
    return isPermitted(membership.role, permissions.changeRoles);
}

export function canChangeCommunityPermissions({ membership }: CommunitySummary): boolean {
    return hasOwnerRights(membership.role);
}

export function isCommunityLapsed({ membership }: CommunitySummary): boolean {
    return membership.lapsed;
}

/**
 * Whether the user has joined a community. The communities the client holds include those being
 * previewed, which have no role in them.
 */
export function isCommunityMember({ membership }: HasMembershipRole): boolean {
    return membership.role !== ROLE_NONE;
}

/**
 * Whether a community (or a group or channel) is being previewed: the user hasn't joined it, or
 * their membership has lapsed. The one rule for it: cancelling a preview, the gates joining asks
 * for and the preview bar all go by it.
 */
export function isPreviewingCommunity({ membership }: HasMembershipRole): boolean {
    return membership.role === ROLE_NONE || membership.lapsed;
}

// A community the user hasn't joined (or whose membership has lapsed) hides its channels'
// messages unless it is public and ungated (a suspended unique person gate counts as no gate)
export function isPrivateCommunityPreview(
    community: (HasMembershipRole & Pick<AccessControlled, "public" | "gateConfig">) | undefined,
): boolean {
    return (
        community !== undefined &&
        isPreviewingCommunity(community) &&
        (!community.public || stripSuspendedGate(community.gateConfig.gate).kind !== "no_gate")
    );
}

/**
 * Whether the backend refuses the user the events of every channel in the community, whatever the
 * channel's own settings (`get_caller_for_events`: `!is_public || has_payment_gate()`, the
 * top-level gate only): they're previewing it, and it's private or has a payment gate.
 */
export function previewHidesChannels(
    community: HasMembershipRole & Pick<AccessControlled, "public" | "gateConfig">,
): boolean {
    return (
        isPreviewingCommunity(community) &&
        (!community.public || community.gateConfig.gate.kind === "payment_gate")
    );
}

export function canDeleteCommunity({ membership }: CommunitySummary): boolean {
    return hasOwnerRights(membership.role);
}

export function canBlockUsers(community: CommunitySummary): boolean {
    return (
        community.public &&
        isPermitted(community.membership.role, community.permissions.removeMembers)
    );
}

export function canUnblockUsers(community: CommunitySummary): boolean {
    return (
        community.public &&
        isPermitted(community.membership.role, community.permissions.removeMembers)
    );
}

export function canInviteUsers(community: CommunitySummary): boolean {
    return isPermitted(community.membership.role, community.permissions.inviteUsers);
}

export function canRemoveMembers(community: CommunitySummary): boolean {
    return isPermitted(community.membership.role, community.permissions.removeMembers);
}

/**
 * What the user has changed about a community they are editing, holding only the fields that differ.
 * A community with no changes gives an empty object.
 */
export function communityChanges(
    { community: original, rules: originalRules }: CommunityAndRules,
    { community: candidate, rules }: CommunityAndRules,
): CommunityChanges {
    const changes: CommunityChanges = {};
    if (candidate.name !== original.name) changes.name = candidate.name;
    if (candidate.description !== original.description) {
        changes.description = candidate.description;
    }
    if (rules.enabled !== originalRules.enabled || rules.text !== originalRules.text) {
        changes.rules = rules;
    }
    if (
        Object.keys(mergeKeepingOnlyChanged(original.permissions, candidate.permissions)).length > 0
    ) {
        changes.permissions = candidate.permissions;
    }
    const avatar = imageChange(original.avatar, candidate.avatar);
    if (avatar !== undefined) changes.avatar = avatar;
    const banner = imageChange(original.banner, candidate.banner);
    if (banner !== undefined) changes.banner = banner;
    if (hasAccessGateChanged(candidate.gateConfig, original.gateConfig)) {
        changes.gateConfig = candidate.gateConfig;
    }
    if (candidate.public !== original.public) changes.isPublic = candidate.public;
    if (candidate.primaryLanguage !== original.primaryLanguage) {
        changes.primaryLanguage = candidate.primaryLanguage;
    }
    return changes;
}

// The first of the changes the user has yet to confirm, in the order they are asked. Only making a
// community private needs confirming, not making it public.
export function communityChangeConfirmationNeeded(
    original: CommunitySummary,
    changes: CommunityChanges,
    confirmed: GroupChangeConfirmation[],
): GroupChangeConfirmation | undefined {
    if (changes.name !== undefined && original.verified && !confirmed.includes("verified_name")) {
        return "verified_name";
    }
    if (changes.isPublic === false && !confirmed.includes("visibility")) {
        return "visibility";
    }
    return undefined;
}

function communityFailure(
    resp: Exclude<UpdateCommunityResponse | CreateCommunityResponse, { kind: "success" }>,
    fallback: string,
): ResourceKey {
    if (resp.kind === "offline") return i18nKey("offlineError");
    if (resp.kind === "error") {
        // as a group's: "The community name is too short"
        const reason = (key: string) => i18nKey(key, undefined, "community", true);
        switch (resp.code) {
            case ErrorCode.NameTaken:
                return i18nKey("communities.errors.name_taken");
            case ErrorCode.NameTooShort:
                return reason("groupNameTooShort");
            case ErrorCode.NameTooLong:
                return reason("groupNameTooLong");
            case ErrorCode.NameReserved:
                return reason("groupNameReserved");
            case ErrorCode.DescriptionTooLong:
                return reason("groupDescTooLong");
            case ErrorCode.InvalidAccessGate:
                return i18nKey("access.gateInvalid");
        }
    }
    return i18nKey(fallback);
}

export function communityUpdateResult(resp: UpdateCommunityResponse): UpdateCommunityOutcome {
    switch (resp.kind) {
        case "success":
            return { kind: "success" };
        case "error":
        case "offline":
            return {
                kind: "failed",
                message: communityFailure(resp, "communities.errors.saveFailed"),
            };
        default:
            return resp satisfies never;
    }
}

/** The labels a community's moderation flags give it where it's listed (Explore). */
export function communityFlagLabels(flags: number): ResourceKey[] {
    const labels: ResourceKey[] = [];
    if (flags & ModerationFlags.Adult) labels.push(i18nKey("communities.adult"));
    if (flags & ModerationFlags.Offensive) labels.push(i18nKey("communities.offensive"));
    if (flags & ModerationFlags.UnderReview) labels.push(i18nKey("communities.underReview"));
    return labels;
}

export function communityCreationFailure(
    resp: Exclude<CreateCommunityResponse, { kind: "success" }>,
): ResourceKey {
    if (resp.kind === "error") {
        switch (resp.code) {
            case ErrorCode.NotDiamondMember:
                return i18nKey("communities.errors.notDiamond");
            case ErrorCode.MaxCommunitiesCreated:
                return i18nKey("communities.errors.maxCreated");
        }
    }
    return communityFailure(resp, "communities.errors.failure");
}

/**
 * The community to open when none is chosen (the mobile bottom bar's and the native tree's
 * Communities tab): the one last selected, while the user still has it, else their first one (as
 * sorted) that isn't archived.
 */
export function defaultCommunity<C extends { membership: { archived: boolean } }>(
    lastSelected: CommunityIdentifier | undefined,
    lookup: (id: CommunityIdentifier) => C | undefined,
    sorted: C[],
): C | undefined {
    const recent = lastSelected !== undefined ? lookup(lastSelected) : undefined;
    return recent ?? sorted.find((c) => !c.membership.archived);
}
