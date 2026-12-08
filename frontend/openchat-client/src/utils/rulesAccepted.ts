import {
    chatIdentifierToString,
    type AcceptedRules,
    type ChatIdentifier,
    type VersionedRules,
} from "@shared";
import type { RulesRefusal } from "./rulesRefusal";

// The versions of a chat's rules (and its community's) the user has accepted in this session.
// A chat's membership says the rules are accepted only once a send carrying them has gone and the
// chat's next sync brings it, so a send in the meantime (a second message while the first is on
// its way) found them still to be accepted and asked again (#10899). It carries the versions
// accepted already instead, as the first send did. A newer version than the one accepted is
// still asked about.

/** One set of rules as a send finds them, and the version of them accepted in this session. */
export type RulesAcceptedAtSend = {
    rules: VersionedRules | undefined;
    accepted: boolean;
    acceptedVersion: number | undefined;
};

/**
 * What a send accepts because the user accepted these rules in this session: the version of each
 * set that's enabled, as the pre-send prompt's acceptance has, if every set still to be accepted is
 * one accepted in this session at its current version. Otherwise none, and the user is asked.
 */
export function rulesAcceptedBefore(
    chat: RulesAcceptedAtSend,
    community: RulesAcceptedAtSend,
): AcceptedRules | undefined {
    const toAccept = [chat, community].filter((r) => (r.rules?.enabled ?? false) && !r.accepted);
    if (toAccept.length === 0) return undefined;
    if (toAccept.some((r) => r.acceptedVersion !== r.rules?.version)) return undefined;
    return {
        chat: chat.rules?.enabled ? chat.rules.version : undefined,
        community: community.rules?.enabled ? community.rules.version : undefined,
    };
}

/**
 * The versions of the rules accepted in this session: each chat's, and each community's, which
 * covers all of its channels.
 */
export class RulesAcceptedInSession {
    #chats = new Map<string, number>();
    #communities = new Map<string, number>();

    /**
     * The rules a send to `chatId` carries, accepted: the chat's, and its community's (a channel's).
     * The latest version accepted is kept: a queued message going with the version accepted when it
     * was written doesn't take the place of a newer one accepted since.
     */
    record(chatId: ChatIdentifier, accepted: AcceptedRules): void {
        if (accepted.chat !== undefined) {
            keepLatest(this.#chats, chatIdentifierToString(chatId), accepted.chat);
        }
        const communityId = communityIdOf(chatId);
        if (accepted.community !== undefined && communityId !== undefined) {
            keepLatest(this.#communities, communityId, accepted.community);
        }
    }

    /** The version of the chat's rules accepted in this session. */
    chatVersion(chatId: ChatIdentifier): number | undefined {
        return this.#chats.get(chatIdentifierToString(chatId));
    }

    /** The version of the rules of the chat's community (a channel's) accepted in this session. */
    communityVersion(chatId: ChatIdentifier): number | undefined {
        const communityId = communityIdOf(chatId);
        return communityId === undefined ? undefined : this.#communities.get(communityId);
    }

    /**
     * A send to `chatId` carrying `sentWith` was refused for the rules (`refusal`): the version it
     * carried is no longer the one to accept, so it's forgotten. A send that carried none says
     * nothing of a version accepted since, which stays.
     */
    forget(
        refusal: RulesRefusal,
        chatId: ChatIdentifier,
        sentWith: AcceptedRules | undefined,
    ): void {
        switch (refusal) {
            case "chat": {
                const key = chatIdentifierToString(chatId);
                if (sentWith?.chat !== undefined && this.#chats.get(key) === sentWith.chat) {
                    this.#chats.delete(key);
                }
                return;
            }
            case "community": {
                const communityId = communityIdOf(chatId);
                if (
                    communityId !== undefined &&
                    sentWith?.community !== undefined &&
                    this.#communities.get(communityId) === sentWith.community
                ) {
                    this.#communities.delete(communityId);
                }
                return;
            }
        }
    }

    clear(): void {
        this.#chats.clear();
        this.#communities.clear();
    }
}

function keepLatest(versions: Map<string, number>, key: string, version: number) {
    const kept = versions.get(key);
    if (kept === undefined || version > kept) versions.set(key, version);
}

function communityIdOf(chatId: ChatIdentifier): string | undefined {
    return chatId.kind === "channel" ? chatId.communityId : undefined;
}
