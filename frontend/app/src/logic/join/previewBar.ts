import {
    i18nKey,
    isCompositeGate,
    isLocked,
    isPreviewingCommunity,
    isUniquePersonGate,
    previewHidesChannels,
    stripSuspendedGate,
    type AccessGate,
    type ChatListScope,
    type CommunityPreviewOrigin,
    type CommunitySummary,
    type EnhancedAccessGate,
    type Level,
    type MultiUserChat,
    type OpenChat,
    type ResourceKey,
} from "@client";
import type { JoinTarget } from "./joinFlow.svelte";

// What the bar in place of a preview's composer says and offers (the design's CommunityPreviewBar,
// used for a group or channel preview too): what's previewed, whether joining has requirements,
// Join (or Rejoin, Locked, Sign in to join) and Back. Every tree can use it; the web tree does.

/** The bar's look: preview (Join), gated (Review and join), guest (Sign in to join). */
export type PreviewBarState = "preview" | "gated" | "guest";

/**
 * Back: to where the community's preview was opened from (Explore: the bar's own "Back to
 * Explore"), back to the list, or none (a lapsed member is still a member, so there's nothing to
 * cancel: the old desktop footer hid Leave for them).
 */
export type PreviewBack = "explore" | "back" | "none";

export type PreviewBar = {
    target: JoinTarget;
    /** What the bar names: the chat, or the community whose bar a channel of it shows. */
    name: string;
    /** The community whose bar it is, for a channel of a community being previewed. */
    community: CommunitySummary | undefined;
    state: PreviewBarState;
    /** gated: how many requirements joining has that the user doesn't meet yet. */
    requirements: number;
    /** In place of the bar's own hint for its state; none keeps it. */
    hint: ResourceKey | undefined;
    /** In place of the bar's own Join label for its state; none keeps it. */
    joinLabel: ResourceKey | undefined;
    back: PreviewBack;
    /** A locked gate: Join can't be pressed. */
    locked: boolean;
    /** The membership lapsed (the community's, for its bar): Join rejoins. */
    lapsed: boolean;
};

export type PreviewBarInput = {
    /** The group or channel being previewed. */
    chat: MultiUserChat;
    /** Its community, for a channel. */
    community: CommunitySummary | undefined;
    /** The chat, or its community, has lapsed (`client.isLapsed`). */
    lapsed: boolean;
    /**
     * The gates joining the chat asks for (`client.accessGatesForChat(chat, true)`: those an
     * invitation bypasses left out): its community's, then its own.
     */
    gates: EnhancedAccessGate[];
    guest: boolean;
    /**
     * The community whose preview was opened from another page, and which page
     * (`setCommunityPreviewOrigin`): only Explore's gets "Back to Explore".
     */
    origin: Pick<CommunityPreviewOrigin, "communityId" | "from"> | undefined;
    /** Whether the user meets a gate from what the client knows (`client.doesUserMeetAccessGate`). */
    meets: (gate: AccessGate) => boolean;
};

/** Whether a community is being previewed: not joined, or lapsed (`isPreviewingCommunity`). */
export function previewingCommunity(community: CommunitySummary | undefined): boolean {
    return community !== undefined && isPreviewingCommunity(community);
}

/**
 * Whether joining a community asks anything of the user: it has a gate (a lone suspended
 * unique-person gate is none) and they weren't invited (an invitation bypasses it).
 */
export function communityGatesInEffect(community: CommunitySummary | undefined): boolean {
    return (
        community !== undefined &&
        stripSuspendedGate(community.gateConfig.gate).kind !== "no_gate" &&
        !community.isInvited
    );
}

/**
 * How many requirements some gates have that the user doesn't meet (`meets`; `() => false` counts
 * them all). An "any" gate is one requirement however many ways in it has, and none once one is
 * met; an "all" gate is each of its leaves not met yet. The suspended unique-person gate is never
 * asked for, so it's none.
 */
export function requirementCount(
    gates: AccessGate[],
    meets: (gate: AccessGate) => boolean,
): number {
    return gates.map(stripSuspendedGate).reduce((n, g) => {
        if (g.kind === "no_gate" || meets(g)) return n;
        if (!isCompositeGate(g)) return n + 1;
        if (g.operator === "or") return n + 1;
        return n + g.gates.filter((l) => !isUniquePersonGate(l) && !meets(l)).length;
    }, 0);
}

/**
 * The bar for a preview. A channel of a community being previewed (or lapsed) shows the
 * community's bar (its name, "Join community", Back cancelling the community's preview), but Join
 * joins the channel, as the old footers did: the backend joins the community with it, and the gate
 * dialog asks for both levels' requirements, the community's first. A locked channel in a
 * community that isn't locked can't be joined, but its community can: Join joins the community
 * alone, with the community's requirements. Otherwise it's the group's or channel's.
 */
export function previewBar(input: PreviewBarInput): PreviewBar {
    const { chat, community, guest, meets } = input;
    const ofCommunity = chat.kind === "channel" && previewingCommunity(community);
    const level = ofCommunity ? "community" : chat.level;
    const lapsed = ofCommunity ? community?.membership.lapsed === true : input.lapsed;
    const communityLevel = input.gates.filter((g) => g.level === "community");
    const communityOnly =
        ofCommunity &&
        community !== undefined &&
        input.gates.some((g) => g.level !== "community" && isLocked(g)) &&
        !communityLevel.some((g) => isLocked(g));
    const gates = communityOnly ? communityLevel : input.gates;
    const locked = gates.some((g) => isLocked(g));
    const count = requirementCount(gates, meets);
    const state = barState(guest, count, locked);

    const target: JoinTarget =
        communityOnly && community !== undefined
            ? { kind: "community", community }
            : { kind: "group", chat };
    const barCommunity = ofCommunity ? community : undefined;
    const name = barCommunity?.name ?? chat.name;

    const back: PreviewBack = lapsed
        ? "none"
        : ofCommunity &&
            input.origin?.from === "explore" &&
            community?.id.communityId === input.origin.communityId
          ? "explore"
          : "back";

    // the old footers' labels: locked, then lapsed, then join
    const words = lockedOrLapsedWords(locked, lapsed, level);
    let joinLabel = words?.joinLabel;
    let hint = words?.hint;
    if (words === undefined && !ofCommunity && state !== "guest") {
        // the bar's own copy is a community's ("Join community", "Only public channels are shown")
        if (state === "preview") joinLabel = i18nKey("joinGroup", undefined, level, true);
        hint =
            state === "gated"
                ? i18nKey("access.previewGatedHint", { count })
                : i18nKey("access.previewHint");
    }

    return {
        target,
        name,
        community: barCommunity,
        state,
        requirements: count,
        hint,
        joinLabel,
        back,
        locked,
        lapsed,
    };
}

/**
 * The bar for a community being previewed, at its own page (its preview's Join): Join joins the
 * community alone, with its requirements (those an invitation bypasses left out). Reads the
 * client's stores through `.value`, as `chatPreviewBar` does.
 */
export function communityPreviewBar(
    client: Pick<OpenChat, "accessGatesForCommunity" | "doesUserMeetAccessGate">,
    community: CommunitySummary,
    guest: boolean,
): PreviewBar {
    const gates = client.accessGatesForCommunity(community, true);
    const locked = gates.some((g) => isLocked(g));
    const lapsed = community.membership.lapsed;
    const requirements = requirementCount(gates, (gate) => client.doesUserMeetAccessGate(gate));
    const words = lockedOrLapsedWords(locked, lapsed, "community");
    return {
        target: { kind: "community", community },
        name: community.name,
        community,
        state: barState(guest, requirements, locked),
        requirements,
        hint: words?.hint,
        joinLabel: words?.joinLabel,
        back: lapsed ? "none" : "back",
        locked,
        lapsed,
    };
}

/**
 * The bar a chat list with no chat open shows (#11224): the community's own (`communityPreviewBar`),
 * while the list is that of a community being previewed. None otherwise: the open chat's bar offers
 * Join. A community whose channels are all private gives someone previewing it, or invited to it, no
 * channel to open, so this is their only Join. `community`: the selected one, if it's known.
 */
export function noChatPreviewBar(
    client: Pick<OpenChat, "accessGatesForCommunity" | "doesUserMeetAccessGate">,
    chatList: ChatListScope | undefined,
    community: CommunitySummary | undefined,
    guest: boolean,
): PreviewBar | undefined {
    if (
        chatList?.kind !== "community" ||
        community === undefined ||
        community.id.communityId !== chatList.id.communityId ||
        !isPreviewingCommunity(community)
    ) {
        return undefined;
    }
    return communityPreviewBar(client, community, guest);
}

function barState(guest: boolean, requirements: number, locked: boolean): PreviewBarState {
    return guest ? "guest" : requirements > 0 && !locked ? "gated" : "preview";
}

/** The old footers' words for a locked gate, then a lapse; none for anything else. */
function lockedOrLapsedWords(
    locked: boolean,
    lapsed: boolean,
    level: Level,
): { joinLabel: ResourceKey; hint: ResourceKey } | undefined {
    if (locked) {
        return {
            joinLabel: i18nKey("access.lockedGate", undefined, level, true),
            hint: i18nKey("access.lockedGateInfo", undefined, level, true),
        };
    }
    if (lapsed) {
        return {
            joinLabel: i18nKey("access.lapsed.rejoin", undefined, level, true),
            hint: i18nKey("access.lapsed.label"),
        };
    }
    return undefined;
}

/**
 * The bar for a group or channel being previewed, from what the client knows of it (as joining
 * asks for its gates: those an invitation bypasses left out). Reads the client's stores through
 * `.value`, so a view following it reads the communities, the user and the balances too.
 */
export function chatPreviewBar(
    client: Pick<OpenChat, "isLapsed" | "accessGatesForChat" | "doesUserMeetAccessGate">,
    chat: MultiUserChat,
    context: Pick<PreviewBarInput, "community" | "guest" | "origin">,
): PreviewBar {
    return previewBar({
        chat,
        ...context,
        lapsed: client.isLapsed(chat.id),
        gates: client.accessGatesForChat(chat, true),
        meets: (gate) => client.doesUserMeetAccessGate(gate),
    });
}

/**
 * What a previewed group or channel shows in place of its messages, when its own settings hide them
 * from non-members (private, or messages not visible to non-members: `maskChatMessages`, the
 * backend's rule), or when it's a channel of a community whose channels the backend gives to
 * members only (`previewHidesChannels`; #10902: the list waited for them forever). Any other
 * gate, the chat's or its community's, never hides them; the join bar shows either way. A private
 * chat or community is joined by invitation; a public one that hides its messages is members only.
 *
 * `community`: the channel's community, if it's known.
 */
export function hiddenMessagesNotice(
    client: Pick<OpenChat, "maskChatMessages">,
    chat: MultiUserChat,
    community: CommunitySummary | undefined,
): { title: ResourceKey; body: ResourceKey } | undefined {
    if (
        chat.kind === "channel" &&
        community?.id.communityId === chat.id.communityId &&
        previewHidesChannels(community)
    ) {
        return hiddenNotice(!community.public, "community");
    }
    if (!client.maskChatMessages(chat)) return undefined;
    return hiddenNotice(!chat.public, chat.level);
}

function hiddenNotice(
    invitationOnly: boolean,
    level: Level,
): { title: ResourceKey; body: ResourceKey } {
    const [title, body] = invitationOnly
        ? ["group.privateGroup", "group.privateGroupInfo"]
        : ["group.membersOnly", "group.membersOnlyInfo"];
    return {
        title: i18nKey(title, undefined, level, true),
        body: i18nKey(body, undefined, level, true),
    };
}
