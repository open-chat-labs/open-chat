import {
    ChatMap,
    MessageContextMap,
    bigIntMax,
    chatIdentifierToString,
    emptyUnreadCounts,
    latestMessageExpired,
    latestUnreadableReply,
    mergeUnreadCounts,
    type ChatIdentifier,
    type ChatSummary,
    type CombinedUnreadCounts,
    type MarkReadRequest,
    type MarkReadResponse,
    type Mention,
    type MessageContext,
    type ThreadRead,
    type ThreadSyncDetails,
} from "@shared";
import { type Subscriber, type Unsubscriber } from "svelte/store";
import type { OpenChat } from "../../openchat";
import { offlineStore } from "../../stores";
import { withPausedStores, writable } from "../../utils/stores";
import { localUpdates } from "../localUpdates";
import { notEq } from "../utils";

const MARK_READ_INTERVAL = 10 * 1000;
// How soon `sendSoon` sends, so that several replies sent in quick succession go together
const SEND_SOON_DELAY = 1000;

export interface MarkMessagesRead {
    markMessagesRead: (request: MarkReadRequest) => Promise<MarkReadResponse>;
}

// What the tracker needs of the client: sending what has been read to the server
type MarkReadSender = Pick<OpenChat, "sendMarkReadRequest">;

export class MessagesRead {
    readUpTo?: number;
    threads = new Map<number, number>();
    dateReadPinned?: bigint;

    get threadsList(): ThreadRead[] {
        return [...this.threads.entries()].map(([threadRootMessageIndex, readUpTo]) => ({
            threadRootMessageIndex: Number(threadRootMessageIndex),
            readUpTo,
        }));
    }

    get empty() {
        return (
            this.readUpTo === undefined &&
            this.threads.size === 0 &&
            this.dateReadPinned === undefined
        );
    }

    markReadUpTo(index: number): void {
        this.readUpTo = Math.max(this.readUpTo ?? 0, index);
    }

    updateThread(rootIndex: number, readUpTo: number): void {
        const current = this.threads.get(rootIndex);
        if (current === undefined || current < readUpTo) {
            this.threads.set(rootIndex, readUpTo);
        }
    }

    setThreads(threads: ThreadRead[]): void {
        this.threads = threads.reduce((rec, t) => {
            rec.set(t.threadRootMessageIndex, t.readUpTo);
            return rec;
        }, new Map<number, number>());
    }

    markReadPinned(dateReadPinned: bigint | undefined): void {
        this.dateReadPinned = dateReadPinned;
    }
}

type MessagesReadByChat = ChatMap<MessagesRead>;

export type MessageReadState = {
    serverState: MessagesReadByChat;
    waiting: MessageContextMap<Map<bigint, number>>;
    state: MessagesReadByChat;
};

// The unread contribution of one chat, valid while the chat object and the
// read state version of the chat are unchanged
type UnreadContribution = {
    chat: ChatSummary;
    version: number;
    unreadMessages: number;
    muted: boolean;
    mentions: boolean;
    unreadThreads: number;
};

/**
 * Let's try to leave this logic alone as much as we can
 * and just focus on converting the actual underlying state to svelte 5 runes
 */
export class MessageReadTracker {
    #timeout: number | undefined;
    #stopped: boolean = false;
    #api: MarkReadSender | undefined;
    // What the timer is for: the loop's next turn, or a send soon (`sendSoon`)
    #timerKind: "loop" | "soon" | undefined;
    // The send to the server on its way, if any, after which the loop carries on by itself
    #inFlight: Promise<void> | undefined;
    // `sendSoon` was asked for while a send was on its way
    #sendSoonPending: boolean = false;
    // Bumped whenever the read state of a chat changes, keyed by chat id string
    #versions = new Map<string, number>();
    #contributions = new Map<string, UnreadContribution>();

    #store = writable<MessageReadState>(
        {
            serverState: new ChatMap<MessagesRead>(),
            waiting: new MessageContextMap<Map<bigint, number>>(),
            state: new ChatMap<MessagesRead>(),
        },
        undefined,
        notEq,
    );

    get dirty() {
        return this.#store.dirty;
    }

    get value() {
        return this.#store.value;
    }

    subscribe(sub: Subscriber<MessageReadState>, invalidate?: () => void) {
        return this.#store.subscribe(sub, invalidate);
    }

    // The one timer that sends to the server: scheduling replaces it, so there is only ever one
    // loop, even when the tracker is started again while a send is on its way
    #schedule(api: MarkReadSender, kind: "loop" | "soon"): void {
        window.clearTimeout(this.#timeout);
        this.#timerKind = kind;
        this.#timeout = window.setTimeout(
            () => {
                this.#timerKind = undefined;
                void this.#sendToServer(api);
            },
            kind === "soon" ? SEND_SOON_DELAY : MARK_READ_INTERVAL,
        );
    }

    #triggerLoop(api: MarkReadSender): void {
        if (!this.#stopped) {
            this.#schedule(api, "loop");
        }
    }

    // `runLoop`: off in the test env, where the app-wide tracker is never stopped; a spec turns it
    // on for its own tracker
    start(api: MarkReadSender, runLoop: boolean = import.meta.env.OC_NODE_ENV !== "test"): void {
        console.log("starting the mark read poller");
        this.#stopped = false;
        this.#api = api;
        if (runLoop) {
            this.#triggerLoop(api);
        }
        if (import.meta.env.OC_NODE_ENV !== "test") {
            // Returns nothing: a value returned from `onbeforeunload` asks the user to stay
            window.onbeforeunload = () => {
                void this.#sendToServer(api);
            };
        }
    }

    stop(): void {
        console.log("stopping the mark read poller");
        this.#stopped = true;
        this.#sendSoonPending = false;
        this.#timerKind = undefined;
        if (this.#timeout !== undefined) {
            window.clearTimeout(this.#timeout);
        }
    }

    // Settles once the send is back, whether it succeeded or not
    #sendToServer(api: MarkReadSender): Promise<void> {
        const req = this.value.state.reduce<MarkReadRequest>((req, [chatId, data]) => {
            if (!data.empty) {
                req.push({
                    chatId,
                    readUpTo: data.readUpTo,
                    threads: data.threadsList,
                    dateReadPinned: data.dateReadPinned,
                });
            }
            return req;
        }, [] as MarkReadRequest);

        if (req.length === 0) {
            this.#triggerLoop(api);
            return Promise.resolve();
        }
        const sent = this.#send(api, req);
        this.#inFlight = sent;
        return sent;
    }

    async #send(api: MarkReadSender, req: MarkReadRequest): Promise<void> {
        console.log("Sending messages read to the server: ", JSON.stringify(req));
        try {
            await api.sendMarkReadRequest(req);
        } catch (err) {
            console.log("Error calling markMessagesRead", err);
        } finally {
            this.#inFlight = undefined;
            // A reply confirmed while this was on its way goes a second from now
            const soon = this.#sendSoonPending;
            this.#sendSoonPending = false;
            if (soon && !this.#stopped) {
                this.#schedule(api, "soon");
            } else {
                this.#triggerLoop(api);
            }
        }
    }

    /**
     * Sends what has been read now, rather than at the loop's next turn (up to 10s away), and
     * settles once the server has it or the send failed. For an operation whose request must
     * reach the server after the read: archiving a chat, which another device would otherwise
     * unarchive for its unread messages (see `archiveChat`). Nothing is sent while the tracker is
     * stopped (offline or signed out). A send already on its way is waited for first: two sends
     * at once would each reschedule as if it were the only one, and the later could replace a
     * `sendSoon` timer with the loop's.
     */
    async sendNow(): Promise<void> {
        while (this.#inFlight !== undefined) {
            await this.#inFlight;
        }
        const api = this.#api;
        if (api === undefined || this.#stopped) return;
        window.clearTimeout(this.#timeout);
        this.#timerKind = undefined;
        await this.#sendToServer(api);
    }

    /**
     * Sends what has been read in a moment, rather than at the loop's next turn (up to 10s away).
     * For the user's own thread replies: unlike a chat's latest message, which the client marks
     * read on any device once it sees it is the user's own (`#markReadIfLatestMessageOwn`), a
     * thread's summary doesn't say who sent its latest reply. So until the read reaches the server
     * the reply is only read on this page, and counts as new after a reload (#10761).
     */
    sendSoon(): void {
        const api = this.#api;
        if (api === undefined || this.#stopped) return;
        if (this.#inFlight !== undefined) {
            // The send on its way may not have this read: the next goes a second after it's back
            this.#sendSoonPending = true;
            return;
        }
        // One already due within the second takes this read too, so the wait is never longer
        if (this.#timerKind === "soon") return;
        this.#schedule(api, "soon");
    }

    #touch(chatId: ChatIdentifier): void {
        const key = chatIdentifierToString(chatId);
        this.#versions.set(key, (this.#versions.get(key) ?? 0) + 1);
    }

    #stateForId(chatId: ChatIdentifier, state: MessagesReadByChat): MessagesRead {
        if (!state.has(chatId)) {
            state.set(chatId, new MessagesRead());
        }
        return state.get(chatId)!;
    }

    markMessageRead(
        context: MessageContext,
        messageIndex: number,
        messageId: bigint | undefined,
    ): void {
        const { state, waiting } = this.value;
        withPausedStores(() => {
            this.#touch(context.chatId);
            const chatState = this.#stateForId(context.chatId, state);
            if (messageId !== undefined && localUpdates.isUnconfirmed(context, messageId)) {
                // if a message is unconfirmed we will just tuck it away until we are told it has been confirmed
                if (!waiting.has(context)) {
                    waiting.set(context, new Map<bigint, number>());
                }
                waiting.get(context)?.set(messageId, messageIndex);
            } else if (context.threadRootMessageIndex !== undefined) {
                chatState.updateThread(context.threadRootMessageIndex, messageIndex);
            } else {
                // Mark the chat as read up to the new messageIndex
                chatState.markReadUpTo(messageIndex);
            }
            this.#store.update((s) => ({ ...s, state, waiting }));
        });
    }

    markReadUpTo(context: MessageContext, index: number): void {
        const { state } = this.value;
        this.#touch(context.chatId);
        const chatState = this.#stateForId(context.chatId, state);
        if (context.threadRootMessageIndex !== undefined) {
            chatState.updateThread(context.threadRootMessageIndex, index);
        } else {
            chatState.markReadUpTo(index);
        }
        this.#store.update((s) => ({ ...s, state }));
    }

    markPinnedMessagesRead(chatId: ChatIdentifier, dateLastPinned: bigint): void {
        const { state } = this.value;
        this.#touch(chatId);
        this.#stateForId(chatId, state).markReadPinned(dateLastPinned);
        this.#store.update((s) => ({ ...s, state }));
    }

    // `own`: the message is the user's own (others' messages relayed over WebRTC are unconfirmed
    // too until the server's copy arrives)
    confirmMessage(
        context: MessageContext,
        messageIndex: number,
        messageId: bigint,
        own: boolean,
    ): boolean {
        // this is called when a message is confirmed so that we can move it from
        // the unconfirmed read to the confirmed read. This means that it will get
        // marked as read on the back end
        return withPausedStores(() => {
            if (this.removeUnconfirmedMessage(context, messageId)) {
                this.markMessageRead(context, messageIndex, messageId);
                if (own && context.threadRootMessageIndex !== undefined) {
                    this.sendSoon();
                }
                return true;
            }
            return false;
        });
    }

    removeUnconfirmedMessage(context: MessageContext, messageId: bigint): boolean {
        const { waiting } = this.value;
        const deleted = waiting.get(context)?.delete(messageId) ?? false;
        if (deleted) {
            this.#touch(context.chatId);
            this.#store.update((s) => ({ ...s, waiting }));
        }
        return deleted;
    }

    staleThreadCountForChat(chatId: ChatIdentifier, threads: ThreadSyncDetails[]): number {
        return threads
            .map<number>((thread) => {
                return this.threadReadUpTo(chatId, thread.threadRootMessageIndex) <
                    latestUnreadableReply(thread)
                    ? 1
                    : 0;
            })
            .reduce((total, n) => total + n, 0);
    }

    threadReadUpTo(chatId: ChatIdentifier, threadRootMessageIndex: number): number {
        const { state, serverState, waiting } = this.value;
        const local = state.get(chatId)?.threads.get(threadRootMessageIndex) ?? -1;
        const server = serverState.get(chatId)?.threads.get(threadRootMessageIndex) ?? -1;
        const unconfirmedReadCount = waiting.get({ chatId, threadRootMessageIndex })?.size ?? 0;
        return Math.max(local + unconfirmedReadCount, server);
    }

    staleThreadsCount(threads: ChatMap<ThreadSyncDetails[]>): number {
        return threads.reduce((total, [chatId, threads]) => {
            const forChat = this.staleThreadCountForChat(chatId, threads);
            return forChat > 0 ? total + forChat : total;
        }, 0);
    }

    unreadThreadMessageCount(
        chatId: ChatIdentifier,
        threadRootMessageIndex: number,
        latestMessageIndex: number,
    ): number {
        return Math.max(
            latestMessageIndex - this.threadReadUpTo(chatId, threadRootMessageIndex),
            0,
        );
    }

    /** A chat's unread messages: none once its latest message has disappeared. */
    unreadMessagesInChat(chat: ChatSummary): number {
        return latestMessageExpired(chat)
            ? 0
            : this.unreadMessageCount(chat.id, chat.latestMessage?.event.messageIndex);
    }

    unreadMessageCount(chatId: ChatIdentifier, latestMessageIndex: number | undefined): number {
        const { state, serverState, waiting } = this.value;

        // previewed chats will not exist in this.serverState
        if (latestMessageIndex === undefined || !serverState.has(chatId)) {
            return 0;
        }

        const readUpToServer = serverState.get(chatId)?.readUpTo;
        const readUpToLocal = state.get(chatId)?.readUpTo;

        const readUpToConfirmed = Math.max(readUpToServer ?? -1, readUpToLocal ?? -1);
        const readUnconfirmedCount = waiting.get({ chatId })?.size ?? 0;

        const total = latestMessageIndex - readUpToConfirmed - readUnconfirmedCount;
        return Math.max(total, 0);
    }

    unreadPinned(chatId: ChatIdentifier, dateLastPinned: bigint | undefined): boolean {
        const { state, serverState } = this.value;
        const readServer = serverState.get(chatId)?.dateReadPinned ?? BigInt(0);
        const readLocal = state.get(chatId)?.dateReadPinned ?? BigInt(0);
        const dateReadPinned = bigIntMax(readServer, readLocal);
        return (dateLastPinned ?? BigInt(0)) > dateReadPinned;
    }

    getFirstUnreadMessageIndex(
        chatId: ChatIdentifier,
        latestMessageIndex: number | undefined,
    ): number | undefined {
        if (latestMessageIndex === undefined) {
            return undefined;
        }

        const { state, serverState, waiting } = this.value;
        const readUpToServer = serverState.get(chatId)?.readUpTo;
        const readUpToLocal = state.get(chatId)?.readUpTo;

        const readUpToConfirmed = Math.max(readUpToServer ?? -1, readUpToLocal ?? -1);

        if (readUpToConfirmed < latestMessageIndex) {
            const readUnconfirmed = waiting.get({ chatId }) ?? new Map();
            const unconfirmedMessageIndexes = [...readUnconfirmed.values()];

            for (let i = readUpToConfirmed + 1; i <= latestMessageIndex; i++) {
                if (!unconfirmedMessageIndexes.includes(i)) {
                    return i;
                }
            }
        }
        return undefined;
    }

    // The oldest unread mention, whatever order they're held in
    getFirstUnreadMention(chat: ChatSummary): Mention | undefined {
        let first: Mention | undefined;
        for (const m of chat.membership.mentions) {
            if (
                (first === undefined || m.messageIndex < first.messageIndex) &&
                !this.isRead({ chatId: chat.id }, m.messageIndex, m.messageId)
            ) {
                first = m;
            }
        }
        return first;
    }

    markAllRead(chat: ChatSummary) {
        withPausedStores(() => {
            const latestMessageIndex = chat.latestMessage?.event.messageIndex;
            if (latestMessageIndex !== undefined) {
                if (!this.isRead({ chatId: chat.id }, latestMessageIndex, undefined)) {
                    this.markReadUpTo({ chatId: chat.id }, latestMessageIndex);
                }

                if (chat.kind !== "direct_chat") {
                    for (const thread of chat.membership.latestThreads) {
                        const context = {
                            chatId: chat.id,
                            threadRootMessageIndex: thread.threadRootMessageIndex,
                        };
                        if (!this.isRead(context, thread.latestMessageIndex, undefined)) {
                            this.markReadUpTo(context, thread.latestMessageIndex);
                        }
                    }
                }
            }
        });
    }

    syncWithServer(
        chatId: ChatIdentifier,
        readUpTo: number | undefined,
        threads: ThreadRead[],
        dateReadPinned: bigint | undefined,
    ): void {
        const { state } = this.value;
        this.#touch(chatId);
        const serverState = new MessagesRead();
        serverState.readUpTo = readUpTo;
        serverState.setThreads(threads);
        serverState.markReadPinned(dateReadPinned);

        const chatState = state.get(chatId);
        if (chatState) {
            if (
                readUpTo !== undefined &&
                chatState.readUpTo !== undefined &&
                chatState.readUpTo <= readUpTo
            ) {
                chatState.readUpTo = undefined;
            }

            // for each thread we get from the server
            // remove the corresponding thread data from the client state unless the client state is more recent
            threads.forEach((t) => {
                const readUpTo = chatState.threads.get(t.threadRootMessageIndex);
                if (readUpTo !== undefined && readUpTo <= t.readUpTo) {
                    chatState.threads.delete(t.threadRootMessageIndex);
                }
            });

            if (
                dateReadPinned !== undefined &&
                chatState.dateReadPinned !== undefined &&
                chatState.dateReadPinned <= dateReadPinned
            ) {
                chatState.dateReadPinned = undefined;
            }
        }
        this.#store.update((s) => {
            s.serverState.set(chatId, serverState);
            if (chatState !== undefined && !chatState.empty) {
                s.state.set(chatId, chatState);
            } else {
                s.state.delete(chatId);
            }
            return s;
        });
    }

    isRead(context: MessageContext, messageIndex: number, messageId: bigint | undefined): boolean {
        const { state, serverState, waiting } = this.value;
        if (messageId !== undefined && localUpdates.isUnconfirmed(context, messageId)) {
            return waiting.get(context)?.has(messageId) ?? false;
        } else if (messageId !== undefined && localUpdates.isEphemeral(context, messageId)) {
            return true;
        } else if (context.threadRootMessageIndex !== undefined) {
            const serverStateForChat = serverState.get(context.chatId);
            if (
                (serverStateForChat?.threads.get(context.threadRootMessageIndex) ?? -1) >=
                messageIndex
            )
                return true;
            const localStateForChat = state.get(context.chatId);
            if (
                (localStateForChat?.threads.get(context.threadRootMessageIndex) ?? -1) >=
                messageIndex
            )
                return true;
        } else {
            const serverStateForChat = serverState.get(context.chatId);
            if (
                serverStateForChat?.readUpTo !== undefined &&
                serverStateForChat.readUpTo >= messageIndex
            )
                return true;
            const localStateForChat = state.get(context.chatId);
            if (
                localStateForChat?.readUpTo !== undefined &&
                localStateForChat.readUpTo >= messageIndex
            )
                return true;
        }
        return false;
    }

    combinedUnreadCountForChats(chats: Iterable<ChatSummary | undefined>): CombinedUnreadCounts {
        let counts: CombinedUnreadCounts = {
            chats: emptyUnreadCounts(),
            threads: emptyUnreadCounts(),
        };
        for (const chat of chats) {
            if (chat === undefined) continue;

            const { unreadMessages, muted, mentions, unreadThreads } =
                this.#unreadContribution(chat);
            counts = {
                chats: mergeUnreadCounts(unreadMessages, muted, mentions, counts.chats),
                threads: mergeUnreadCounts(
                    unreadThreads,
                    muted,
                    false,
                    counts.threads,
                    unreadThreads,
                ),
            };
        }
        return counts;
    }

    // Per-chat unread work is only redone when the chat object or its read state has changed
    #unreadContribution(chat: ChatSummary): UnreadContribution {
        const key = chatIdentifierToString(chat.id);
        const version = this.#versions.get(key) ?? 0;
        let contribution = this.#contributions.get(key);
        if (
            contribution === undefined ||
            contribution.chat !== chat ||
            contribution.version !== version
        ) {
            const unreadMessages = this.unreadMessagesInChat(chat);
            contribution = {
                chat,
                version,
                unreadMessages,
                muted: chat.membership.notificationsMuted,
                mentions: unreadMessages > 0 && this.#hasUnreadMentions(chat),
                unreadThreads: this.staleThreadCountForChat(chat.id, chat.membership.latestThreads),
            };
            this.#contributions.set(key, contribution);
        }
        return contribution;
    }

    // Assumes mentions from the server always carry confirmed message ids: isRead also consults
    // localUpdates.isUnconfirmed/isEphemeral, which are not versioned inputs of the contribution
    // cache. A feature that produces local (unconfirmed) mentions must bump the chat's version.
    #hasUnreadMentions(chat: ChatSummary): boolean {
        if (chat.kind === "direct_chat") return false;
        return (
            chat.membership.mentions.filter(
                (m) => !this.isRead({ chatId: chat.id }, m.messageIndex, m.messageId),
            ).length > 0
        );
    }
}

export const messagesRead = new MessageReadTracker();

let networkUnsub: Unsubscriber | undefined;

export function startMessagesReadTracker(api: OpenChat): void {
    if (networkUnsub !== undefined) {
        networkUnsub();
    }
    networkUnsub = offlineStore.subscribe((offline) => {
        if (offline) {
            messagesRead.stop();
        } else {
            messagesRead.start(api);
        }
    });
}
