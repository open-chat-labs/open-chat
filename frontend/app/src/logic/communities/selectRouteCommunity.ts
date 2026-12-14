import {
    ANON_USER_ID,
    communitiesStore,
    communityIdentifiersEqual,
    currentUserIdStore,
    selectedCommunityIdStore,
    type CommunityIdentifier,
    type OpenChat,
} from "@client";

/** Selects the community the route names, once: again only while there's none to show. */
export class RouteCommunitySelection {
    #loaded: CommunityIdentifier | undefined;

    /** The route names no community, or the chats start afresh: the next one is selected whatever it is. */
    reset(): void {
        this.#loaded = undefined;
    }

    /**
     * `previewed`: selected, and it isn't the user's. `not_found`: it doesn't exist, or the user
     * can't see it. `undecided`: the answer isn't for where the user is now, or who they are, and
     * the community is selected again for that.
     */
    async select(
        client: Pick<OpenChat, "setSelectedCommunity">,
        id: CommunityIdentifier,
    ): Promise<"selected" | "previewed" | "not_found" | "undecided"> {
        if (communityIdentifiersEqual(this.#loaded, id)) return "selected";
        this.#loaded = undefined;

        const userId = currentUserIdStore.value;
        const previewed = await client.setSelectedCommunity(id);

        const current =
            currentUserIdStore.value === userId &&
            communityIdentifiersEqual(id, selectedCommunityIdStore.value);
        const found = communitiesStore.value.get(id) !== undefined;
        if (current && found) this.#loaded = id;
        if (previewed) return "previewed";
        if (!current) return "undecided";
        if (found) return "selected";
        // one a guest can't see may be theirs once they sign in
        return userId === ANON_USER_ID ? "undecided" : "not_found";
    }
}
