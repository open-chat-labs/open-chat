import { userBadges, type DiamondMembershipStatus, type UserSummary } from "@client";
import { keepSame } from "@openchat/ui/src/lib/keepSame";
import {
    userBadges as badgesShown,
    type BadgeData,
    type DiamondStatus,
} from "@openchat/ui/src/lib/userBadges";

// The badges beside a person's name in the new UIs (UserBadges): their Diamond membership, their
// streak and the CHIT they've earned, from their user summary, as the old trees' Badges show them
// (`userBadges`: no streak or CHIT badge while the viewer has turned CHIT off). Which of them show
// (a streak from 3 days, CHIT from 10k) is UserBadges' rule (`lib/userBadges`).

/** What a person's badges are worked out from: their user summary's fields. */
export type BadgeUser = Pick<UserSummary, "diamondStatus" | "streak" | "totalChitEarned">;

function diamond(status: DiamondMembershipStatus["kind"] | undefined): DiamondStatus {
    return status === "active" || status === "lifetime" ? status : "";
}

/**
 * Someone's badges as UserBadges takes them, or null when none would show (not a member, a short
 * streak, little CHIT, or nobody known): a row with none is the same whoever it is.
 */
export function badgeData(user: BadgeUser | undefined, chitOff: boolean): BadgeData | null {
    if (user === undefined) return null;
    const badges = userBadges(
        {
            diamondStatus: user.diamondStatus,
            streak: user.streak,
            chitEarned: user.totalChitEarned,
        },
        chitOff,
    );
    const data: BadgeData = {
        diamond: diamond(badges.diamond),
        streak: badges.chit?.streak ?? 0,
        chit: badges.chit?.earned ?? 0,
    };
    return badgesShown(data).length === 0 ? null : data;
}

/**
 * A function that gives each person's badges back as the object they were while they're the same
 * (`keepSame`), so a row, a member or a sender name built again as users and chats update isn't
 * redone for them.
 */
export function badgeKeeper(): (userId: string, data: BadgeData | null) => BadgeData | null {
    const keep = keepSame<BadgeData>();
    return (userId, data) => (data === null ? null : keep(userId, data));
}
