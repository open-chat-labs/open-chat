import { defaultChatRules, type CandidateGroupChat, type CommunityIdentifier } from "@client";
import type { UpdateGroupState } from "@src/logic/groupOrCommunity/group.svelte";

// Create group's draft, held while its screen is open, for the pages it pushes over itself (its
// gates, rules and permissions: `new_group_settings`), which edit the same group. A local screen
// is pushed as data, so the draft can't go with it. Create group can be open twice (pushed again
// from New chat over the first): each holds its own, and the pages get the newest one's, which
// is the one they're pushed from; once it goes, the one under it is the newest again.

let held: UpdateGroupState[] = [];

/** Holds `draft` for the pages Create group pushes; returns what lets it go (as the screen goes). */
export function holdNewGroup(draft: UpdateGroupState): () => void {
    held = [...held, draft];
    return () => {
        held = held.filter((d) => d !== draft);
    };
}

/** The draft of the newest Create group open, if one is. */
export function newGroupDraft(): UpdateGroupState | undefined {
    return held[held.length - 1];
}

/**
 * A new channel's blank in `community`, made from the client's blank group (`blank`). The client's
 * own blank channel is in the community the chat list shows, but New channel can be pushed from
 * the Channels page of another (a community opened from the switcher's long-press), so the channel
 * is put in `community` here: its id, its level, and a channel's default rules in place of a
 * group's. Undefined if there's no blank to start from.
 */
export function newChannelCandidate(
    blank: CandidateGroupChat | undefined,
    community: CommunityIdentifier,
): CandidateGroupChat | undefined {
    if (blank === undefined) return undefined;
    return {
        ...blank,
        id: { kind: "channel", communityId: community.communityId, channelId: 0 },
        level: "channel",
        rules: { ...defaultChatRules("channel"), newVersion: false },
    };
}
