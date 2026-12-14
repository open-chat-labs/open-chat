import {
    chatIdentifierToString,
    type AcceptedRules,
    type ChatIdentifier,
    type VersionedRules,
} from "@shared";
import type { RulesRefusal } from "./rulesRefusal";

// The versions of a chat's rules (and its community's) the user has accepted in this session
// (`rulesAcceptedInSessionStore`). A chat's membership says the rules are accepted only once a send
// carrying them has gone and the chat's next sync brings it, so a send in the meantime (a second
// message while the first is on its way) found them still to be accepted and asked again (#10899).
// It carries the versions accepted already instead, as the first send did. A newer version than
// the one accepted is still asked about, and leaving or joining again starts afresh.

/**
 * The versions of the rules accepted in this session: each chat's (by chatIdentifierToString), and
 * each community's (by its id), which covers all of its channels.
 */
export type RulesAcceptedInSession = {
    chats: ReadonlyMap<string, number>;
    communities: ReadonlyMap<string, number>;
};

export function noRulesAccepted(): RulesAcceptedInSession {
    return { chats: new Map(), communities: new Map() };
}

/** One set of rules as a send finds them, and the version of them accepted in this session. */
export type RulesAcceptedAtSend = {
    rules: VersionedRules | undefined;
    accepted: boolean;
    acceptedVersion: number | undefined;
    /** Whether `accepted` was synced at least as late as `rules` (`syncedSinceRules`). */
    synced?: boolean;
};

/**
 * Whether a chat's (or community's) summary, which says whether its rules are accepted, is at least
 * as recent as its details, which hold the rules. The summary was taken after every change up to its
 * `lastUpdated`, so if that reaches the details' timestamp, it's of these rules, or newer ones, that
 * it says they're accepted.
 */
export function syncedSinceRules(
    summary: { lastUpdated: bigint } | undefined,
    details: { timestamp: bigint } | undefined,
): boolean {
    return (
        summary !== undefined && details !== undefined && summary.lastUpdated >= details.timestamp
    );
}

/**
 * Whether these rules are accepted as they are now. The chat's (or community's) membership says
 * whether they are, but it comes with the summary and the rules with the details, each loaded on
 * its own. Details newer than the summary can hold a new version while the membership still says
 * the one accepted in this session is accepted: that one isn't enough (#10900). Once the summary has
 * caught up the membership is right, even if the new version was accepted on another device (#10954).
 */
export function rulesAcceptedNow(r: RulesAcceptedAtSend): boolean {
    if (!r.accepted) return false;
    return (
        r.rules === undefined ||
        r.acceptedVersion === undefined ||
        r.synced === true ||
        r.acceptedVersion >= r.rules.version
    );
}

/** Whether the rules' current version is one the user accepted in this session. */
export function acceptedInSession(r: RulesAcceptedAtSend): boolean {
    return r.acceptedVersion !== undefined && r.acceptedVersion === r.rules?.version;
}

/** Whether a send needs rules accepted first: either set enabled and not accepted as it is now. */
export function rulesNeedAccepting(
    chat: RulesAcceptedAtSend,
    community: RulesAcceptedAtSend,
): boolean {
    return stillToAccept(chat) || stillToAccept(community);
}

/**
 * What a send accepts because the user accepted these rules in this session: the version of each
 * set that's enabled, as the pre-send prompt's acceptance has, if every set still to be accepted is
 * one accepted in this session at its current version. Otherwise none, and the user is asked.
 */
export function rulesAcceptedEarlier(
    chat: RulesAcceptedAtSend,
    community: RulesAcceptedAtSend,
): AcceptedRules | undefined {
    const toAccept = [chat, community].filter(stillToAccept);
    if (toAccept.length === 0) return undefined;
    if (!toAccept.every(acceptedInSession)) return undefined;
    return {
        chat: chat.rules?.enabled ? chat.rules.version : undefined,
        community: community.rules?.enabled ? community.rules.version : undefined,
    };
}

/**
 * The versions of the rules of `chatId` (and of its community, a channel's) accepted in this
 * session, as a send carries them.
 */
export function rulesAcceptedFor(
    state: RulesAcceptedInSession,
    chatId: ChatIdentifier,
): AcceptedRules {
    const communityId = communityIdOf(chatId);
    return {
        chat: state.chats.get(chatIdentifierToString(chatId)),
        community: communityId === undefined ? undefined : state.communities.get(communityId),
    };
}

/**
 * The rules a send to `chatId` carries, accepted: the chat's, and its community's (a channel's).
 * The latest version accepted is kept: a queued message going with the version accepted when it
 * was written doesn't take the place of a newer one accepted since.
 */
export function withRulesAccepted(
    state: RulesAcceptedInSession,
    chatId: ChatIdentifier,
    accepted: AcceptedRules,
): RulesAcceptedInSession {
    const communityId = communityIdOf(chatId);
    return {
        chats: withLatest(state.chats, chatIdentifierToString(chatId), accepted.chat),
        communities:
            communityId === undefined
                ? state.communities
                : withLatest(state.communities, communityId, accepted.community),
    };
}

/**
 * The user changed a community's rules, which accepts them for them (the backend marks the version
 * it saved accepted by whoever saved it): the version they're at now is the one accepted.
 */
export function withCommunityRulesAccepted(
    state: RulesAcceptedInSession,
    communityId: string,
    version: number,
): RulesAcceptedInSession {
    const communities = withLatest(state.communities, communityId, version);
    return communities === state.communities ? state : { ...state, communities };
}

/**
 * A send to `chatId` was refused for the rules (`refusal`): the version it carried, or (carrying
 * none) the one recorded as it started, is no longer the one to accept, so it's forgotten. A newer
 * version accepted since stays.
 */
export function withoutRefusedRules(
    state: RulesAcceptedInSession,
    refusal: RulesRefusal,
    chatId: ChatIdentifier,
    refused: AcceptedRules,
): RulesAcceptedInSession {
    switch (refusal) {
        case "chat": {
            const chats = withoutVersion(state.chats, chatIdentifierToString(chatId), refused.chat);
            return chats === state.chats ? state : { ...state, chats };
        }
        case "community": {
            const communityId = communityIdOf(chatId);
            if (communityId === undefined) return state;
            const communities = withoutVersion(state.communities, communityId, refused.community);
            return communities === state.communities ? state : { ...state, communities };
        }
    }
}

/** The user left (or joins again) a group or channel: its rules are asked for afresh. */
export function withoutChat(
    state: RulesAcceptedInSession,
    chatId: ChatIdentifier,
): RulesAcceptedInSession {
    const key = chatIdentifierToString(chatId);
    if (!state.chats.has(key)) return state;
    const chats = new Map(state.chats);
    chats.delete(key);
    return { ...state, chats };
}

/**
 * The user left (or joins again) a community: its rules, and those of its channels, are asked for
 * afresh.
 */
export function withoutCommunity(
    state: RulesAcceptedInSession,
    communityId: string,
): RulesAcceptedInSession {
    // a channel's key (chatIdentifierToString) is its community's id, "_" and the channel's
    const prefix = `${communityId}_`;
    const chats = new Map([...state.chats].filter(([key]) => !key.startsWith(prefix)));
    const communities = new Map(state.communities);
    communities.delete(communityId);
    return { chats, communities };
}

function stillToAccept(r: RulesAcceptedAtSend): boolean {
    return (r.rules?.enabled ?? false) && !rulesAcceptedNow(r);
}

function withLatest(
    versions: ReadonlyMap<string, number>,
    key: string,
    version: number | undefined,
): ReadonlyMap<string, number> {
    if (version === undefined) return versions;
    const kept = versions.get(key);
    if (kept !== undefined && kept >= version) return versions;
    return new Map(versions).set(key, version);
}

function withoutVersion(
    versions: ReadonlyMap<string, number>,
    key: string,
    version: number | undefined,
): ReadonlyMap<string, number> {
    if (version === undefined || versions.get(key) !== version) return versions;
    const without = new Map(versions);
    without.delete(key);
    return without;
}

function communityIdOf(chatId: ChatIdentifier): string | undefined {
    return chatId.kind === "channel" ? chatId.communityId : undefined;
}
