import { ROLE_OWNER, type CommunitySummary } from "@client";

// Where a group can be imported as a channel (the web's Import into community dialog, the native
// details' Manage row): the communities the user owns, as the backend allows and the old pages had it.

export function importTargets(communities: Iterable<CommunitySummary>): CommunitySummary[] {
    return [...communities].filter((c) => c.membership.role === ROLE_OWNER);
}
