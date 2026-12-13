import {
    chatIdentifierToString,
    i18nKey,
    type ChatIdentifier,
    type ChatMap,
    type OpenChat,
    type ResourceKey,
    type ThreadPreview,
    type ThreadSyncDetails,
} from "@client";

const threadKey = (chatId: ChatIdentifier, rootIndex: number): string =>
    `${chatIdentifierToString(chatId)}/${rootIndex}`;

const previewKey = (thread: ThreadPreview): string =>
    threadKey(thread.chatId, thread.rootMessage.event.messageIndex);

/**
 * The threads unfollowed from a list of threads (the web's and the native one's): they leave the
 * list at once, before their chat's next sync drops them.
 */
export class UnfollowedThreads {
    #keys = $state.raw<ReadonlySet<string>>(new Set<string>());

    /** The threads still listed: those not unfollowed here. */
    listed(threads: ThreadPreview[]): ThreadPreview[] {
        return threads.filter((t) => !this.#keys.has(previewKey(t)));
    }

    /**
     * The followed threads changed: an unfollowed one stays hidden only while the chats still list
     * it as followed. Once a sync drops it, following it again shows it.
     */
    followedChanged(threadsByChat: ChatMap<ThreadSyncDetails[]>): void {
        if (this.#keys.size === 0) return;
        const followed = new Set<string>();
        for (const [chatId, threads] of threadsByChat.entries()) {
            for (const t of threads) followed.add(threadKey(chatId, t.threadRootMessageIndex));
        }
        this.#keys = new Set([...this.#keys].filter((k) => followed.has(k)));
    }

    /** Unfollows a thread; if that fails it's listed again, and the failure to show comes back. */
    async unfollow(
        client: Pick<OpenChat, "followThread">,
        thread: ThreadPreview,
    ): Promise<ResourceKey | undefined> {
        const key = previewKey(thread);
        this.#keys = new Set([...this.#keys, key]);
        if (await client.followThread(thread.chatId, thread.rootMessage.event, false)) {
            return undefined;
        }
        this.#keys = new Set([...this.#keys].filter((k) => k !== key));
        return i18nKey("unfollowThreadFailed");
    }
}
