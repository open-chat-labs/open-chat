import { allUsersStore, type OpenChat } from "@client";

/** Loads a bot's owner if they aren't held, for a bot's screen to name them. */
export function loadBotOwner(client: Pick<OpenChat, "getUser">, ownerId: string): void {
    if (allUsersStore.value.get(ownerId) !== undefined) return;
    client.getUser(ownerId, true).catch((e) => console.warn("Couldn't load the bot's owner", e));
}
