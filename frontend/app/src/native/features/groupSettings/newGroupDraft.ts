import {
    channelVisibilityProblem,
    defaultChatRules,
    type CandidateGroupChat,
    type CommunityIdentifier,
    type CommunitySummary,
} from "@client";
import type { UpdateCommunityState } from "@src/logic/groupOrCommunity/community.svelte";
import type { UpdateGroupState } from "@src/logic/groupOrCommunity/group.svelte";
import { newChatPermissions } from "@src/logic/groupOrCommunity/newChatPermissions";

// Create group's draft, held while its screen is open, for the pages it pushes over itself (its
// gates, rules and permissions: `new_group_settings`), which edit the same group. A local screen
// is pushed as data, so the draft can't go with it. Create group can be open twice (pushed again
// from New chat over the first): each holds its own, and the pages get the newest one's, which
// is the one they're pushed from; once it goes, the one under it is the newest again. Create
// community's (`new_community_settings`) is held apart, so an open Create group on another tab
// never gets its pages.

function holder<T>() {
    let held: T[] = [];
    return {
        hold(draft: T): () => void {
            held = [...held, draft];
            return () => {
                held = held.filter((d) => d !== draft);
            };
        },
        newest(): T | undefined {
            return held[held.length - 1];
        },
    };
}

const groups = holder<UpdateGroupState>();
const communities = holder<UpdateCommunityState>();

/** Holds `draft` for the pages Create group pushes; returns what lets it go (as the screen goes). */
export const holdNewGroup = groups.hold;

/** The draft of the newest Create group open, if one is. */
export const newGroupDraft = groups.newest;

/** Holds `draft` for the pages Create community pushes; returns what lets it go. */
export const holdNewCommunity = communities.hold;

/** The draft of the newest Create community open, if one is. */
export const newCommunityDraft = communities.newest;

/** A new group's blank: the client's, with the permissions v3 starts one with (`newChatPermissions`). */
export function newGroupCandidate(
    blank: CandidateGroupChat | undefined,
): CandidateGroupChat | undefined {
    return blank && { ...blank, permissions: newChatPermissions() };
}

/**
 * A new channel's blank in `community`, made from the client's blank group (`blank`). The client's
 * own blank channel is in the community the chat list shows, but New channel can be pushed from
 * the Channels page of another (a community opened from the switcher's long-press), so the channel
 * is put in `community` here: its id, its level, a channel's default rules in place of a
 * group's, and the visibility it starts with (`isPublic`, `newChannelVisibility`). An embedded
 * channel's blank has the URL the client's has. Undefined if there's no blank to start from.
 */
export function newChannelCandidate(
    blank: CandidateGroupChat | undefined,
    community: CommunityIdentifier,
    isPublic: boolean,
): CandidateGroupChat | undefined {
    const group = newGroupCandidate(blank);
    if (group === undefined) return undefined;
    return {
        ...group,
        id: { kind: "channel", communityId: community.communityId, channelId: 0 },
        level: "channel",
        rules: { ...defaultChatRules("channel"), newVersion: false },
        public: isPublic,
    };
}

/**
 * Whether a new channel starts public, and whether that's fixed: the community's permissions may
 * let the user make only public channels, or only private ones (the web's
 * `channelVisibilityProblem`). Then it starts as the one they may make and can't be switched
 * (Public channel read only); with both, it starts private, as the client's blank does. With
 * neither (New channel isn't offered then), it starts private and the create says why it can't.
 */
export type NewChannelVisibility = { isPublic: boolean; fixed: boolean };

export function newChannelVisibility(community: CommunitySummary): NewChannelVisibility {
    const mayPublic = channelVisibilityProblem(community, true) === undefined;
    const mayPrivate = channelVisibilityProblem(community, false) === undefined;
    return { isPublic: mayPublic && !mayPrivate, fixed: mayPublic !== mayPrivate };
}
