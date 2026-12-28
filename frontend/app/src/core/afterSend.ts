/** What the message list does once a message has been posted to the chat (or thread) it shows. */
export type AfterSend =
    /** keep the reading position */
    | "stay"
    /** ease the last bit down to the bottom */
    | "ease_to_bottom"
    /** go to the bottom at once */
    | "jump_to_bottom"
    /** the message isn't among those loaded (an older window is): load the latest, then go there */
    | "load_latest";

type OwnMessage = {
    /** the message is among the events the list holds */
    loaded: boolean;
    /** the list was at the very bottom as it was sent, with nothing newer to load */
    atLiveBottom: boolean;
};

/**
 * Your own message always comes into view, however far up you were. One from anyone else (or a
 * list that doesn't follow your own, as the old UIs') is `own: undefined`: it only eases down when
 * the reader was near the bottom, with nothing newer to load.
 *
 * Your own jumps unless the list was at the bottom already. Eased, it didn't get there: the list
 * keeps the reading position as a message is added below it, and that write to scrollTop comes
 * after the scroll has started and ends it. From far up it would also ease across rows that
 * aren't rendered.
 */
export function afterSend(
    own: OwnMessage | undefined,
    nearBottom: boolean,
    moreNewMessages: boolean,
): AfterSend {
    if (own === undefined) return nearBottom && !moreNewMessages ? "ease_to_bottom" : "stay";
    if (!own.loaded) return "load_latest";
    return own.atLiveBottom ? "ease_to_bottom" : "jump_to_bottom";
}
