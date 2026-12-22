import { MAX_NAME_LENGTH, MIN_NAME_LENGTH } from "@src/logic/groupOrCommunity/group.svelte";

// A new community's channels' names, as the backend checks them before it makes the community.

/** Why a channel's name can't be made: its length (trimmed) or another channel's having it. */
export type ChannelNameProblem = "length" | "duplicate";

/**
 * Each of a new community's channels' problems, in their order, as the backend checks them
 * (`default_channels_valid`): trimmed, 3 to 40 characters (a group's name's lengths, counted as
 * the backend counts them: code points, so an emoji is one), and no two the same ignoring case.
 * The second of two the same is the duplicate.
 */
export function channelNameProblems(names: readonly string[]): (ChannelNameProblem | undefined)[] {
    const seen = new Set<string>();
    return names.map((name) => {
        const trimmed = name.trim();
        const length = [...trimmed].length;
        if (length < MIN_NAME_LENGTH || length > MAX_NAME_LENGTH) return "length";
        const key = trimmed.toLowerCase();
        if (seen.has(key)) return "duplicate";
        seen.add(key);
        return undefined;
    });
}

/** Whether a new community's channels can be made: at least one, none with a problem. */
export function channelNamesValid(names: readonly string[]): boolean {
    return names.length > 0 && channelNameProblems(names).every((p) => p === undefined);
}

/**
 * The channels Create sends: the names trimmed (as they're checked), or none while the backend
 * would refuse one, so nothing is sent then.
 */
export function channelsToCreate(names: readonly string[]): string[] | undefined {
    return channelNamesValid(names) ? names.map((name) => name.trim()) : undefined;
}
