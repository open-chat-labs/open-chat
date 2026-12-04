import {
    chitBands,
    findClosestChitBand,
    i18nKey,
    roleAsText,
    ROLE_MEMBER,
    streakBand,
    type ChatSummary,
    type DirectChatIdentifier,
    type Member,
    type MemberRole,
    type ReadonlyMap,
    type ResourceKey,
    type UserBadges,
    type UserSummary,
} from "@client";
import type { ProfileLinkClickedEvent } from "@webcomponents/profileLink";

// A user's profile card, opened by a name clicked in a message (`<profile-link>`): one card at a
// time, in every tree.

/** The card a clicked name asks for. */
export type ProfileCard = {
    userId: string;
    // what the link allows: a Chat button, and the user's global profile rather than the chat's
    chatButton: boolean;
    inGlobalContext: boolean;
};

/** The card for a `profile-clicked` event. */
export function profileCard(event: ProfileLinkClickedEvent): ProfileCard {
    return {
        userId: event.userId,
        chatButton: event.chatButton,
        inGlobalContext: event.inGlobalContext,
    };
}

/**
 * Whether the card shows for its user, as far as the user is known yet: a bot has no card. Checked
 * as the user loads, so a card for a user who turns out to be a bot closes.
 */
export function profileCardShows(user: UserSummary | undefined): boolean {
    return user?.kind !== "bot";
}

/** The chat the card's Chat button opens (`chatWith`): a DM with its user. */
export function profileCardChat(card: ProfileCard): DirectChatIdentifier {
    return { kind: "direct_chat", userId: card.userId };
}

/**
 * The badges a card shows under the name, as the old card's (`Badges`): Diamond unless it has
 * lapsed, the streak milestone reached from three days, and the CHIT band reached from 10k (the
 * CHIT ones only while the viewer has CHIT on: `userBadges`).
 */
export type ProfileCardBadges = {
    diamond: ResourceKey | undefined;
    streak: ResourceKey | undefined;
    // "10k", "1m" …
    chitBand: string | undefined;
};

export function profileCardBadges(badges: UserBadges): ProfileCardBadges {
    const streak = badges.chit === undefined ? 0 : streakBand(badges.chit.streak);
    return {
        diamond:
            badges.diamond === "lifetime"
                ? i18nKey("profile.card.lifetimeDiamond")
                : badges.diamond === "active"
                  ? i18nKey("profile.card.diamond")
                  : undefined,
        streak: streak === 0 ? undefined : i18nKey("profile.card.streak", { days: streak }),
        chitBand:
            badges.chit === undefined
                ? undefined
                : chitBands.get(findClosestChitBand(badges.chit.earned)),
    };
}

/**
 * The card's user's roles in the chat it was opened over, as the old card's role icons: in a
 * channel their community's role, then the group's or channel's. A plain member's role isn't
 * shown, and there are none over a DM or no chat.
 */
export function profileCardRoles(
    userId: string,
    chat: ChatSummary | undefined,
    chatMembers: ReadonlyMap<string, Member>,
    communityMembers: ReadonlyMap<string, Member>,
): ResourceKey[] {
    if (chat === undefined || chat.kind === "direct_chat") return [];
    const roles: ResourceKey[] = [];
    const add = (level: "community" | "group" | "channel", role: MemberRole | undefined) => {
        if (role !== undefined && role > ROLE_MEMBER) {
            roles.push(i18nKey(`profile.card.role.${level}.${roleAsText(role)}`));
        }
    };
    if (chat.kind === "channel") {
        add("community", communityMembers.get(userId)?.role);
        add("channel", chatMembers.get(userId)?.role);
    } else {
        add("group", chatMembers.get(userId)?.role);
    }
    return roles;
}
