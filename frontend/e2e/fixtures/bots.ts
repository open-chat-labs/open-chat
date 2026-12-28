import { expect } from "@playwright/test";
import type { User } from "./users";

/** The id of the bot published as `name`, which a direct chat with it is under. */
export async function botId(user: User, name: string): Promise<string> {
    const id = await user.page.evaluate(async (name) => {
        const found = await window.__ocTest!.client.exploreBots(undefined, 0, 50, undefined, true);
        return found.matches?.find((b) => b.name === name)?.id;
    }, name);
    expect(id, `finding ${name} (the seed's: replica/bots.mjs)`).toBeDefined();
    return id!;
}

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

/** Removes the bot published as `name` from a group through its owner's client. */
export async function uninstallBot(owner: User, groupId: string, name: string): Promise<void> {
    const id = await botId(owner, name);
    const removed = await owner.page.evaluate(
        ({ groupId, id }) =>
            window.__ocTest!.client.uninstallBot({ kind: "group_chat", groupId }, id),
        { groupId, id },
    );
    expect(removed, `removing ${name}`).toBe(true);
}

/**
 * Puts a bot's price chart called `title` in a group through a member's client. Only a bot can post
 * one and the sample bot doesn't, but anyone can forward one, so the member does.
 */
export async function forwardPriceChart(
    member: User,
    groupId: string,
    title: string,
): Promise<void> {
    const outcome = await member.page.evaluate(
        async ({ groupId, title }) => {
            const end = Date.now();
            const day = 24 * 60 * 60 * 1000;
            const content = {
                kind: "price_chart_content",
                title,
                start: end - 3 * day,
                end,
                series: [
                    {
                        token: { kind: "coin", id: "cardano" },
                        symbol: "ADA",
                        name: "Cardano",
                        points: [
                            { timestamp: end - 3 * day, usd: 0.5 },
                            { timestamp: end - 2 * day, usd: 0.8 },
                            { timestamp: end - day, usd: 0.6 },
                        ],
                    },
                ],
                sources: [{ name: "CoinGecko", url: "https://www.coingecko.com" }],
            };
            return window.__ocTest!.client.forwardMessageToChats(
                [{ kind: "group_chat", groupId }],
                { content, blockLevelMarkdown: false, ogPreviews: [] },
                "",
            );
        },
        { groupId, title },
    );
    expect(outcome.kind, JSON.stringify(outcome)).toBe("forwarded");
}
