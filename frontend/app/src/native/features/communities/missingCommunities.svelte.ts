import type { CommunityIdentifier } from "@client";
import { SvelteSet } from "svelte/reactivity";

// The communities a URL named that the client couldn't find for the user (RouteEffects'
// onCommunityNotFound: private and they're not invited, or not there), so the page stops waiting
// for one and says so. One that turns up later (an invite link) shows as it does.

const missing = new SvelteSet<string>();

export function communityNotFound(id: CommunityIdentifier): void {
    missing.add(id.communityId);
}

/** A new lookup starts (the community selected again): its page waits for it, as at first. */
export function communityLookupStarted(id: CommunityIdentifier): void {
    missing.delete(id.communityId);
}

/** Whether the lookup for this community found none (reactive). */
export function communityMissing(id: CommunityIdentifier): boolean {
    return missing.has(id.communityId);
}
