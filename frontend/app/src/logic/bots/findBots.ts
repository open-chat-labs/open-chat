import type { BotInstallationLocation, BotMatch, OpenChat } from "@client";

const PAGE_SIZE = 50;
// The user index refuses a shorter term
const MIN_TERM_BYTES = 2;

/** What to look for given what's typed: every bot ("") until there's enough to search by. */
export function botSearchTerm(typed: string): string {
    const term = typed.trim();
    return new TextEncoder().encode(term).length < MIN_TERM_BYTES ? "" : term;
}

/**
 * The bots a search finds, all of them for an empty term, or undefined when it couldn't be asked.
 * With no `location` they're the published ones, whoever owns them. With one, they're those that can
 * be installed there, the user's own unpublished bots included.
 */
export async function findBots(
    client: Pick<OpenChat, "exploreBots">,
    term: string,
    location?: BotInstallationLocation,
    excludeInstalled = false,
): Promise<{ matches: BotMatch[]; total: number } | undefined> {
    try {
        const response = await client.exploreBots(
            term === "" ? undefined : term,
            0,
            PAGE_SIZE,
            location,
            excludeInstalled,
        );
        return response.kind === "success" ? response : undefined;
    } catch (err) {
        console.warn("Finding a bot failed", err);
        return undefined;
    }
}
