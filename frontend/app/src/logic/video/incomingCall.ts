import {
    chatRestricted,
    type ChatIdentifier,
    type CommunitySummary,
    type OpenChat,
    type UserSummary,
    type VideoCallType,
} from "@client";
import { chatHeaderAvatar, type Swatch } from "@src/logic/chats/chatRow";
import type { IncomingVideoCall } from "@src/stores/video";
import { videoCallChat } from "./callChat";

/** A call ringing here: the chat it's in and the type it was started as. */
export type RingingCall = { chatId: ChatIdentifier; callType: VideoCallType };

/** What answering a ring does, in each tree's own way. */
export interface RingHandlers {
    /** Stops ringing here. The call keeps ringing on the user's other devices. */
    clear(): void;
    /** Declines the call: a direct call ends for the caller too. */
    decline(chatId: ChatIdentifier): void;
    /** Opens the call's chat. */
    open(chatId: ChatIdentifier): void;
    /** Joins the call. */
    join(request: { chatId: ChatIdentifier; callType: VideoCallType; join: true }): void;
}

/**
 * The incoming call card's three ways out. Accept opens the chat and joins the call as the type it
 * was started as. Decline declines it. Dismiss (the card's ✕, Esc, or the card going away) only
 * stops the ring here, and never declines: the user may answer on another device.
 */
export function ringActions(call: RingingCall, handlers: RingHandlers) {
    return {
        accept() {
            handlers.clear();
            handlers.open(call.chatId);
            handlers.join({ chatId: call.chatId, callType: call.callType, join: true });
        },
        decline() {
            handlers.clear();
            handlers.decline(call.chatId);
        },
        dismiss() {
            handlers.clear();
        },
    };
}

/** A ringing call's card: what `ringCard` gives it. */
export type RingCard = {
    name: string;
    /**
     * The chat's own picture, as its header has it (`chatHeaderAvatar`): a DM's user's photo, a
     * group's avatar, a channel's own else its community's. None without one: `initial` on `color`.
     */
    avatarUrl: string | undefined;
    /** The first letter of the person's name in a DM, else of the group's or channel's. */
    initial: string;
    color: Swatch;
    line: string;
    caller: string;
};

/**
 * What a ringing call's card says: the chat's name and picture, and who is calling, with the line
 * for its kind (an app string key, `{name}` the caller). Undefined until the chat and the caller
 * are known here, and in an app store build for a restricted chat (chatRestricted), which doesn't
 * ring at all rather than show its name and picture.
 */
export function ringCard(
    client: Pick<
        OpenChat,
        | "lookupChatSummary"
        | "displayName"
        | "userAvatarUrl"
        | "groupAvatarUrl"
        | "tryGetNervousSystem"
        | "getCommunityForChannel"
    >,
    call: IncomingVideoCall,
    users: ReadonlyMap<string, UserSummary>,
    communities: {
        get(id: { kind: "community"; communityId: string }): CommunitySummary | undefined;
    },
): RingCard | undefined {
    const chat = client.lookupChatSummary(call.chatId);
    const initiator = users.get(call.userId);
    if (chat === undefined || chatRestricted(chat) || initiator === undefined) return undefined;
    const { name } = videoCallChat(client, chat, users, communities);
    const community =
        chat.kind === "channel"
            ? communities.get({ kind: "community", communityId: chat.id.communityId })
            : undefined;
    const avatar = chatHeaderAvatar(client, chat, users, community);
    // a channel's card is named "Community > Channel": its initial is the channel's
    const own = chat.kind === "direct_chat" ? name : chat.name;
    return {
        name,
        avatarUrl: avatar.url,
        initial: (Array.from(own)[0] ?? "").toUpperCase(),
        color: avatar.color,
        line: call.callType === "audio" ? "videoCall.audioRemoteStart" : "videoCall.remoteStart",
        caller: client.displayName(initiator),
    };
}
