import type { PublicProfile, UserBadges } from "@client";
import { ttlDurationId } from "@src/logic/chats/disappearingMessages";
import { senderColor } from "@src/logic/conversation/messageRow";
import { cssImage } from "../profile/profile.adapter";

// DmPanel's props from the other person's profile and the DM's settings, as the screen has loaded
// and formatted them.

export type DmPanelInput = {
    name: string;
    // the other person: their swatch, without a picture of their own
    userId: string;
    profile: PublicProfile;
    // their own picture (profileAvatarUrl); none shows their swatch
    avatarUrl: string | undefined;
    // their profile background (buildUserBackgroundUrl), the panel's cover; none leaves it plain
    coverUrl: string | undefined;
    online: boolean;
    // their account is suspended (by a platform moderator)
    suspended: boolean;
    joined: string;
    // their CHIT badges, which userBadges leaves out when the viewer has turned CHIT off
    chit: UserBadges["chit"];
    eventsTTL: bigint | undefined;
    muted: boolean;
    favourite: boolean;
    blocked: boolean;
};

/** The DM's own settings: known with the chat, before the other person's profile has loaded. */
export type DmChatInput = Pick<DmPanelInput, "eventsTTL" | "muted" | "favourite" | "blocked">;

/** DmPanel's props from the DM's settings alone: what its loading state shows for real (#10779). */
export function dmChatProps(input: DmChatInput) {
    return {
        fav: input.favourite,
        muted: input.muted ? ("always" as const) : null,
        disappearOn: input.eventsTTL !== undefined,
        disappearAfter: ttlDurationId(input.eventsTTL),
        blocked: input.blocked,
    };
}

/**
 * DmPanel's props while the other person's profile loads (#10779), with `loading`: no person yet
 * (their picture, name and dates shimmer) and the DM's own settings where the chat is known
 * (dmChatProps); without it, the panel's defaults, inert meanwhile.
 */
export function dmLoadingProps(chat: ReturnType<typeof dmChatProps> | undefined) {
    return { title: "", memberSince: "", ...chat };
}

export function dmPanelProps(input: DmPanelInput) {
    return {
        ...dmChatProps(input),
        title: input.name,
        handle: input.profile.username,
        about: input.profile.bio,
        avatar: input.avatarUrl === undefined ? undefined : cssImage(input.avatarUrl),
        cover: input.coverUrl === undefined ? "" : cssImage(input.coverUrl),
        color: senderColor(input.userId),
        online: input.online,
        suspended: input.suspended,
        memberSince: input.joined,
        chit: input.chit?.earned.toLocaleString(),
    };
}
