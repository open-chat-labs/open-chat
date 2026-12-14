import {
    ANON_USER_ID,
    chatIdentifiersEqual,
    chatSummariesStore,
    currentUserIdStore,
    routeStore,
    selectedChatIdStore,
    type ChatIdentifier,
    type OpenChat,
    type RouteParams,
} from "@client";

/** A route that names a chat: a DM or group (global), or a channel. */
export type ChatRoute = Extract<
    RouteParams,
    { kind: "selected_channel_route" | "global_chat_selected_route" }
>;

/** Selects the chat the route names, once: again only while there's none to show. */
export class RouteChatSelection {
    #loaded: ChatIdentifier | undefined;

    /** The route names no chat, or the chats start afresh: the next one is selected whatever it is. */
    reset(): void {
        this.#loaded = undefined;
    }

    /**
     * `not_found`: it doesn't exist, or the user can't see it. `undecided`: the answer isn't for
     * where the user is now, or who they are, and the chat is selected again for that.
     */
    async select(
        client: Pick<OpenChat, "setSelectedChat">,
        { chatId, messageIndex, threadMessageIndex, scope }: ChatRoute,
    ): Promise<"selected" | "not_found" | "undecided"> {
        if (chatIdentifiersEqual(this.#loaded, chatId)) return "selected";
        this.#loaded = undefined;

        const userId = currentUserIdStore.value;
        const favourite = scope.kind === "favourite";
        await client.setSelectedChat(chatId, messageIndex, threadMessageIndex);

        if (
            currentUserIdStore.value !== userId ||
            // a group moved into a community, or the user went elsewhere
            !chatIdentifiersEqual(chatId, selectedChatIdStore.value) ||
            // the client takes a link to one that isn't a favourite out of the favourites, without
            // selecting it
            (routeStore.value.scope.kind === "favourite") !== favourite
        ) {
            return "undecided";
        }
        if (chatSummariesStore.value.get(chatId) !== undefined) {
            this.#loaded = chatId;
            return "selected";
        }
        // one a guest can't see may be theirs once they sign in
        return favourite || userId === ANON_USER_ID ? "undecided" : "not_found";
    }
}
