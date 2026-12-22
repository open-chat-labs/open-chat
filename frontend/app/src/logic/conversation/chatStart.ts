import { i18nKey, type MultiUserChat, type ResourceKey } from "@client";

// The welcome block at the start of a group or channel (its first row, `chatStartItem`), for every
// tree. A DM's and a bot's are the old trees' InitialChatMessage's own.

export type ChatStart = {
    /** "Welcome to …". */
    title: ResourceKey;
    verified: boolean;
    /** Markdown. */
    description: string;
    /** "Public group with 12 members", for the new UIs: it has a whole phrase for each level. */
    members: ResourceKey;
};

export function chatStart(chat: MultiUserChat): ChatStart {
    return {
        title: i18nKey("group.welcome", { groupName: chat.name }),
        verified: chat.kind === "group_chat" && chat.verified,
        description: chat.description,
        members: i18nKey(
            chat.public ? "publicGroupWithN" : "privateGroupWithN",
            { number: chat.memberCount },
            chat.level,
        ),
    };
}

/**
 * Whether the list has been loaded back to the chat's start, so its start block shows: an empty chat
 * always has, any other once its earliest event the reader can see is loaded.
 */
export function chatStartShows(state: {
    /** Whether the list has its first messages. */
    initialised: boolean;
    empty: boolean;
    /** The index of the first event loaded, and of the first the reader can see. */
    earliestLoaded: number | undefined;
    earliestAvailable: number;
}): boolean {
    if (!state.initialised) return false;
    if (state.empty) return true;
    if (state.earliestLoaded === undefined) return false;
    // For new direct chats the first event is the 'DirectChatCreated' event which we only load a short while after
    // sending the first message, so to prevent a short flicker with no avatar, we still show the avatar if the
    // earliest loaded event index is 1, even though event 0 is available
    return state.earliestLoaded <= Math.max(state.earliestAvailable, 1);
}
