import {
    chatIdentifiersEqual,
    publish,
    type ChatIdentifier,
    type ChatSummary,
    type OpenChat,
} from "@client";
import { activeVideoCall, type ActiveVideoCall } from "@src/stores/video";
import { headerCall, type HeaderCall } from "./call.adapter";

/**
 * The call a chat offers (`headerCall`), for the conversation header's call buttons and the group
 * panel's Video call tile: none in a chat the user can only read (a preview: they aren't in it),
 * nor in a DM with someone they've blocked.
 */
export function chatCall(
    client: OpenChat,
    chat: ChatSummary,
    active: ActiveVideoCall | undefined,
    blocked: Pick<ReadonlySet<string>, "has">,
): HeaderCall {
    if (client.isChatReadOnly(chat.id)) return { show: false };
    const inCall = active !== undefined && chatIdentifiersEqual(active.chatId, chat.id);
    return headerCall({
        canStart:
            !(chat.kind === "direct_chat" && blocked.has(chat.them.userId)) &&
            client.canStartVideoCalls(chat.id),
        isPublic: !client.isChatPrivate(chat),
        chatCall: chat.videoCallInProgress?.callType,
        activeCall: inCall
            ? { callType: active.callType, showing: active.view !== "minimised" }
            : undefined,
    });
}

/** Starts or joins the call `call` offers, or goes back to the user's own call. */
export function startChatCall(call: HeaderCall, chatId: ChatIdentifier): void {
    if (!call.show) return;
    if (call.primary.kind === "return") {
        activeVideoCall.setView("default");
    } else {
        publish("startVideoCall", {
            chatId,
            callType: call.primary.callType,
            join: call.primary.join,
        });
    }
}
