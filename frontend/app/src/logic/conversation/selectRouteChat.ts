import {
    chatIdentifiersEqual,
    chatSummariesStore,
    selectedChatIdStore,
    type OpenChat,
    type RouteParams,
} from "@client";

/** A route that names a chat: a DM or group (global), or a channel. */
export type ChatRoute = Extract<
    RouteParams,
    { kind: "selected_channel_route" | "global_chat_selected_route" }
>;

/** Selects the chat the route names. `not_found`: it doesn't exist, or the user can't see it. */
export async function selectRouteChat(
    client: Pick<OpenChat, "setSelectedChat">,
    { chatId, messageIndex, threadMessageIndex, scope }: ChatRoute,
): Promise<"selected" | "not_found" | "moved_on"> {
    await client.setSelectedChat(chatId, messageIndex, threadMessageIndex);
    if (chatSummariesStore.value.get(chatId) !== undefined) return "selected";
    // a link to one that isn't a favourite: the client goes on to it outside the favourites,
    // without looking it up. Or the route has gone to another chat meanwhile (a group moved into
    // a community).
    if (scope.kind === "favourite" || !chatIdentifiersEqual(chatId, selectedChatIdStore.value)) {
        return "moved_on";
    }
    return "not_found";
}
