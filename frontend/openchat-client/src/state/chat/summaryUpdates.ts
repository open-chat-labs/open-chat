import {
    ChatMap,
    type AccessGateConfig,
    type EventWrapper,
    type Message,
    type OptionalChatPermissions,
    type OptionUpdate,
} from "@shared";
import { writable } from "../../utils/stores";
import { notEq } from "../utils";

/**
 * A thread followed or unfollowed here, by its root's message index. They're kept in order, and the
 * last one for a thread counts, so undoing one leaves the thread as the ones before it say.
 */
export type ThreadFollow = { messageIndex: number; followed: boolean };

export class ChatSummaryUpdates {
    notificationsMuted?: boolean;
    atEveryoneMuted?: boolean;
    archived?: boolean;
    rulesAccepted?: boolean;
    latestMessage?: EventWrapper<Message>;
    frozen?: boolean;
    name?: string;
    description?: string;
    permissions?: OptionalChatPermissions;
    gateConfig?: AccessGateConfig;
    eventsTTL?: OptionUpdate<bigint>;
    isPublic?: boolean;
    threadFollows: ThreadFollow[] = [];

    /** Whether the thread was unfollowed here, by its root's message index */
    isThreadUnfollowed(messageIndex: number): boolean {
        const last = this.threadFollows.filter((f) => f.messageIndex === messageIndex).at(-1);
        return last?.followed === false;
    }

    isEmpty(): boolean {
        return Object.values(this).every(
            (v) => v === undefined || (Array.isArray(v) && v.length === 0),
        );
    }
}

export const chatSummaryLocalUpdates = writable<ChatMap<ChatSummaryUpdates>>(
    new ChatMap(),
    undefined,
    notEq,
);
