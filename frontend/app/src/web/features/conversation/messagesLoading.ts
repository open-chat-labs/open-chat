/**
 * What a conversation's or a thread's message list shows while its first messages load (#10705):
 * - `none`: the list as it is (messages are in, or there's nothing to wait for);
 * - `skeleton`: the message skeleton in the list's place. A thread's list, until its replies
 *   start to come in (the client loads them as it opens, so the list needn't be there);
 * - `skeleton_over_list`: the skeleton laid over the list, which stays mounted under it. A chat's
 *   list, until its first messages are in: ChatEventList loads them and says when it's done
 *   (`initialised`), so it has to be there.
 */
export type MessagesLoading = "none" | "skeleton" | "skeleton_over_list";

export type MessagesLoadingArgs = {
    /** The list is a thread's (its replies), not a chat's. */
    thread: boolean;
    /** A thread's root says it has replies (a new thread has none to wait for). */
    threadHasReplies: boolean;
    /** ChatEventList's `initialised`: it has loaded and placed its first messages. */
    initialised: boolean;
    /** The events the list has so far (a chat's, or a thread's replies). */
    eventCount: number;
};

/** The most message runs the skeleton draws: enough to fill a tall window's list. */
export const MESSAGE_SKELETON_ROWS = 8;

/**
 * How many runs the message skeleton draws: a thread's replies, as many as its root says it has
 * (so a thread of two doesn't flash eight), and a chat's list in full.
 */
export function messageSkeletonRows(threadReplies: number | undefined): number {
    if (threadReplies === undefined) return MESSAGE_SKELETON_ROWS;
    return Math.min(MESSAGE_SKELETON_ROWS, Math.max(1, threadReplies));
}

export function messagesLoading({
    thread,
    threadHasReplies,
    initialised,
    eventCount,
}: MessagesLoadingArgs): MessagesLoading {
    if (initialised || eventCount > 0) return "none";
    if (thread) return threadHasReplies ? "skeleton" : "none";
    return "skeleton_over_list";
}
