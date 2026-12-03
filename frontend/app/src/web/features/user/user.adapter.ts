import type { PublicProfile, UserBadges } from "@client";
import { senderColor } from "@src/logic/conversation/messageRow";
import { cssImage } from "../profile/profile.adapter";

// UserDialog's props from someone's profile, as the screen has loaded and formatted it.

export type UserDialogInput = {
    // their name where the card was opened (a community display name in a community)
    name: string;
    // whose card it is: their swatch, without a picture of their own
    userId: string;
    profile: PublicProfile;
    // their own picture (profileAvatarUrl); none shows their swatch
    avatarUrl: string | undefined;
    // their profile background, if they've set one
    coverUrl: string | undefined;
    online: boolean;
    // their account is suspended (by a platform moderator)
    suspended: boolean;
    // when they were last online (lastOnlineStatus), empty until it's known
    lastSeen: string;
    joined: string;
    // their CHIT badges, which userBadges leaves out when the viewer has turned CHIT off
    chit: UserBadges["chit"];
    // their badges' text (profileCardBadges), and their roles' where the card was opened
    // (profileCardRoles)
    diamond: string | undefined;
    streak: string | undefined;
    chitBand: string | undefined;
    roles: string[];
};

type DialogBadge = { label: string; variant: "tag" | "neutral" | "chit" };

function badges(input: UserDialogInput): DialogBadge[] {
    const badges: DialogBadge[] = [];
    if (input.diamond !== undefined) badges.push({ label: input.diamond, variant: "tag" });
    if (input.streak !== undefined) badges.push({ label: input.streak, variant: "neutral" });
    if (input.chitBand !== undefined) badges.push({ label: input.chitBand, variant: "chit" });
    return [...badges, ...input.roles.map((label) => ({ label, variant: "neutral" as const }))];
}

/**
 * The user card's props while the person's profile loads (#10779): it opens at once, in its
 * loading state, with what's known already (their swatch from their id) and the facts' labels
 * (their values shimmer), laid out as the loaded card's: Member since, and CHIT earned beside it
 * unless the viewer has turned CHIT off (the loaded card leaves it out then, as userBadges does).
 */
export function userDialogLoadingProps(userId: string, chitShown: boolean) {
    return {
        title: "",
        color: senderColor(userId),
        cover: "",
        loading: true,
        facts: [
            { label: "ui.dmPanel.memberSince", value: "" },
            ...(chitShown ? [{ label: "ui.dmPanel.chitEarned", value: "", highlight: true }] : []),
        ],
    };
}

export function userDialogProps(input: UserDialogInput) {
    return {
        title: input.name,
        handle: input.profile.username,
        about: input.profile.bio,
        avatar: input.avatarUrl === undefined ? undefined : cssImage(input.avatarUrl),
        color: senderColor(input.userId),
        cover: input.coverUrl === undefined ? "" : cssImage(input.coverUrl),
        online: input.online,
        suspended: input.suspended,
        lastSeen: input.lastSeen,
        badges: badges(input),
        // the unique-person badge is suspended (userBadges has none)
        verified: false,
        facts: [
            { label: "ui.dmPanel.memberSince", value: input.joined },
            ...(input.chit === undefined
                ? []
                : [
                      {
                          label: "ui.dmPanel.chitEarned",
                          value: input.chit.earned.toLocaleString(),
                          highlight: true,
                      },
                  ]),
        ],
    };
}
