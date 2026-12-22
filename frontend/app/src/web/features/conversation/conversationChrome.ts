import type { ChatIdentifier } from "@client";

/**
 * The conversation header's kind for a chat's kind: a DM's is a user's (a round picture), a
 * group's a group's (a squircle), a channel's a channel's ("#name"). Known from the route before
 * the chat itself has loaded, so the loading header has the picture's shape already (#10705).
 */
export type ConversationHeaderKind = "user" | "group" | "channel";

export function conversationHeaderKind(
    chatKind: ChatIdentifier["kind"] | undefined,
): ConversationHeaderKind {
    switch (chatKind) {
        case "direct_chat":
            return "user";
        case "group_chat":
            return "group";
        default:
            return "channel";
    }
}
