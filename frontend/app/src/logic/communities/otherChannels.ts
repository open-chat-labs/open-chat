import type { ChannelMatch } from "@client";

// A community's channels the user isn't in (the old mobile list's "Other channels", the native
// Communities tab's "Not joined · tap to read" rows), from what `exploreChannels` finds.

/**
 * Those found to list, in the order found: not the ones already gone from it (`gone`: the user is
 * in them, or they've been deleted), and only those the user can read. Someone who may delete the
 * community's channels (`canDelete`: its owner, `canDeleteGroup`) gets the private ones they can't
 * read too, as the old lists did: only to delete, as the backend refuses them the messages.
 */
export function otherChannels(
    found: readonly ChannelMatch[],
    gone: (id: ChannelMatch["id"]) => boolean,
    canDelete: boolean,
): ChannelMatch[] {
    return found.filter((c) => !gone(c.id) && (canDelete || canReadChannel(c)));
}

/**
 * Whether a channel the user isn't in can be opened to read: a public one, or one they're invited
 * to.
 */
export function canReadChannel(channel: Pick<ChannelMatch, "public" | "invited">): boolean {
    return channel.public || channel.invited;
}
