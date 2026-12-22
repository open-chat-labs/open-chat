import {
    muteNotificationsFailureMessage,
    type ChatIdentifier,
    type MessageFormatter,
    type OpenChat,
    type ResourceKey,
} from "@client";
import type { MuteKey } from "@openchat/ui/src/lib/types";

/**
 * The mute lengths the group panel, the DM panel and the profile dialog offer. Only "until I turn
 * it back on": `toggleMuteNotifications` keeps no length (#1255), so "8 hours" or "1 week" would
 * mute for good while the panel named a length.
 */
export const OFFERED_MUTE_SPANS: MuteKey[] = ["always"];

/**
 * Mutes or unmutes a chat's notifications (`mute`) or its @everyone (`muteAtEveryone`); resolves
 * to the message to show if it failed.
 */
export async function muteChat(
    client: Pick<OpenChat, "toggleMuteNotifications">,
    chatId: ChatIdentifier,
    mute: boolean | undefined,
    muteAtEveryone: boolean | undefined,
    formatter: MessageFormatter,
): Promise<ResourceKey | undefined> {
    const success = await client.toggleMuteNotifications(chatId, mute, muteAtEveryone);
    return success ? undefined : muteNotificationsFailureMessage(mute, muteAtEveryone, formatter);
}
