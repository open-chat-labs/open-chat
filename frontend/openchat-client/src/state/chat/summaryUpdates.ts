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
    /** The message indexes of the roots of the threads unfollowed here (never empty) */
    unfollowedThreads?: ReadonlySet<number>;

    isEmpty(): boolean {
        return Object.values(this).every((v) => v === undefined);
    }
}

export const chatSummaryLocalUpdates = writable<ChatMap<ChatSummaryUpdates>>(
    new ChatMap(),
    undefined,
    notEq,
);
