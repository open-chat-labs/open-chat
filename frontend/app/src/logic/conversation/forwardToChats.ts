import { i18nKey, type ChatIdentifier, type Message, type OpenChat } from "@client";
import type { PendingToastAction } from "../moderation/pendingToast";

/**
 * Forwarding a message to the chats ticked in the picker, without opening them
 * (`forwardMessageToChats`), as a pending toast: "Forwarding to 3 chats…", then how it went.
 */
export function forwardToChats(
    client: Pick<OpenChat, "forwardMessageToChats">,
    chatIds: ChatIdentifier[],
    message: Message,
    note: string,
): PendingToastAction {
    const count = chatIds.length;
    return {
        pending: i18nKey("native.conversation.forward.forwarding", { count }),
        run: async () => {
            const outcome = await client.forwardMessageToChats(chatIds, message, note);
            switch (outcome.kind) {
                case "forwarded":
                    return {
                        kind: "success",
                        message: i18nKey("native.conversation.forward.forwarded", { count }),
                    };
                case "throttled":
                    return {
                        kind: "failed",
                        message: i18nKey("native.conversation.forward.throttled"),
                    };
                case "failed":
                    return {
                        kind: "failed",
                        message: i18nKey("native.conversation.forward.failed"),
                    };
            }
        },
    };
}
