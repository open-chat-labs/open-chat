import {
    muteNotificationsFailureMessage,
    type ChatSummary,
    type CommunityIdentifier,
    type MessageFormatter,
    type OpenChat,
    type ResourceKey,
} from "@client";

// A community's mutes, each of every one of the user's channels in it: what the community menus
// offer (the web's header and rail menus, the native header's and long-press menus) and the native
// details' switch.

type Channel = Pick<ChatSummary, "membership">;

function inAll(channels: Iterable<Channel>, on: (channel: Channel) => boolean): boolean {
    let any = false;
    for (const c of channels) {
        any = true;
        if (!on(c)) return false;
    }
    return any;
}

/**
 * Whether the community is muted: every one of the user's channels in it is (the old menus' rule),
 * so none muted, or some, reads as not muted. A community with no channels of the user's isn't.
 */
export function allChannelsMuted(channels: Iterable<Channel>): boolean {
    return inAll(channels, (c) => c.membership.notificationsMuted);
}

/** The same for @everyone: muted in every one of the user's channels in the community. */
export function everyoneMutedInAll(channels: Iterable<Channel>): boolean {
    return inAll(channels, (c) => c.membership.atEveryoneMuted);
}

/** What a community's menu says is muted now, so it offers the other way. */
export type CommunityMutes = { muted: boolean; everyoneMuted: boolean };

export const NOT_MUTED: CommunityMutes = { muted: false, everyoneMuted: false };

/** The mutes of the community these are the user's channels of. */
export function communityMutes(channels: Channel[]): CommunityMutes {
    return { muted: allChannelsMuted(channels), everyoneMuted: everyoneMutedInAll(channels) };
}

/**
 * Every community's mutes, by community id, from the user's chats: a community with none of the
 * user's channels has no entry (`NOT_MUTED`).
 */
export function mutesByCommunity(chats: Iterable<ChatSummary>): Map<string, CommunityMutes> {
    const channels = new Map<string, ChatSummary[]>();
    for (const chat of chats) {
        if (chat.kind !== "channel") continue;
        const own = channels.get(chat.id.communityId);
        if (own === undefined) channels.set(chat.id.communityId, [chat]);
        else own.push(chat);
    }
    return new Map([...channels].map(([id, own]) => [id, communityMutes(own)]));
}

/** Whether two `mutesByCommunity` say the same, so a list built from one can be kept. */
export function sameMutes(a: Map<string, CommunityMutes>, b: Map<string, CommunityMutes>): boolean {
    return (
        a.size === b.size &&
        [...a].every(([id, mutes]) => {
            const other = b.get(id);
            return (
                other !== undefined &&
                other.muted === mutes.muted &&
                other.everyoneMuted === mutes.everyoneMuted
            );
        })
    );
}

/** The menus' mutes, each of every one of the user's channels in the community. */
export type MuteAllAction = "mute_all" | "unmute_all" | "mute_everyone" | "unmute_everyone";

const mutes = (action: MuteAllAction) => action === "mute_all" || action === "mute_everyone";

/**
 * Runs a menu's mute through the client's muteAllChannels: Mute all mutes every channel, Unmute
 * all unmutes every one, and Mute or Unmute @everyone changes only their @everyone (`atEveryone`,
 * which leaves each channel's own mute as it is). `muted` is always passed: the client's defaults
 * to true. Whether it went through.
 */
export function muteAll(
    client: Pick<OpenChat, "muteAllChannels">,
    id: CommunityIdentifier,
    action: MuteAllAction,
): Promise<boolean> {
    const atEveryone = action === "mute_everyone" || action === "unmute_everyone";
    return client.muteAllChannels(id, atEveryone, mutes(action));
}

/**
 * A community's mute switch (the web's Manage About page): on mutes every one of the user's
 * channels in it, off unmutes them (`muteAll`). Rejects when it didn't go through, which rolls the
 * switch back.
 */
export async function switchMuteAll(
    client: Pick<OpenChat, "muteAllChannels">,
    id: CommunityIdentifier,
    on: boolean,
): Promise<void> {
    if (!(await muteAll(client, id, on ? "mute_all" : "unmute_all"))) {
        throw new Error(on ? "can't mute every channel" : "can't unmute every channel");
    }
}

/** The message to show when `muteAll` fails. */
export function muteAllFailureMessage(
    action: MuteAllAction,
    formatter: MessageFormatter,
): ResourceKey {
    return muteNotificationsFailureMessage(mutes(action), undefined, formatter);
}
