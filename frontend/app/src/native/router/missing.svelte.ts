import { chatIdentifierToString, type ChatIdentifier, type CommunityIdentifier } from "@client";
import { SvelteSet } from "svelte/reactivity";

// The communities and chats a URL named that the client couldn't find for the user (RouteEffects'
// onCommunityNotFound and onChatNotFound: private and they're not invited, or not there), so the
// page stops waiting for one and says so. One that turns up later (an invite link) shows as it does.
class Missing<Id> {
    #keys = new SvelteSet<string>();
    #key: (id: Id) => string;

    constructor(key: (id: Id) => string) {
        this.#key = key;
    }

    /** The lookup found none. */
    add(id: Id): void {
        this.#keys.add(this.#key(id));
    }

    /** A new lookup starts (it's selected again): its page waits for it, as at first. */
    lookupStarted(id: Id): void {
        this.#keys.delete(this.#key(id));
    }

    /** Whether the lookup found none (reactive). */
    has(id: Id): boolean {
        return this.#keys.has(this.#key(id));
    }
}

export const missingCommunities = new Missing<CommunityIdentifier>((id) => id.communityId);
export const missingChats = new Missing<ChatIdentifier>(chatIdentifierToString);
