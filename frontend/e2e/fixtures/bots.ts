import { expect } from "@playwright/test";
import type { User } from "./users";

/**
 * Adds the bot published as `name` to a group through its owner's client, able to send text: the
 * setup for specs about using one. Adding one through the UI is its own spec.
 */
export async function installBot(owner: User, groupId: string, name: string): Promise<void> {
    const installed = await owner.page.evaluate(
        async ({ groupId, name }) => {
            const client = window.__ocTest!.client;
            const group = { kind: "group_chat" as const, groupId };
            const found = await client.exploreBots(undefined, 0, 50, group, true);
            const bot = found.matches?.find((b) => b.name === name);
            if (bot === undefined) return false;
            return client.installBot(group, bot.id, {
                command: {
                    chatPermissions: [],
                    communityPermissions: [],
                    messagePermissions: ["text"],
                },
                autonomous: undefined,
            });
        },
        { groupId, name },
    );
    expect(installed, `adding ${name} (the seed's: replica/bots.mjs)`).toBe(true);
}
