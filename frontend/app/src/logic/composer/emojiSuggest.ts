import type { CustomEmoji } from "@client";
import type { SuggestedEmoji } from "@src/utils/emojiCategories";

// The emoji the composer suggests for a ":name" being typed (#10704): those the picker's search
// finds (custom emoji whose code has the name in it, and the emoji data's matches), best first: a
// name that's the one typed, then one that starts with it, then a word in one that does, then one
// with it anywhere in it, then the rest (found by a keyword); custom emoji first at each step, as
// the picker's search puts them first. The first few are offered.

/** How many are offered. */
export const EMOJI_SUGGESTIONS = 8;

/** An emoji suggested: one of OpenChat's own, or a character. */
export type EmojiSuggestion =
    | { kind: "custom"; emoji: CustomEmoji }
    | { kind: "native"; emoji: SuggestedEmoji };

/** What's offered for a name, and the one that's named exactly that (":name:" typed in full). */
export type RankedEmoji = {
    items: EmojiSuggestion[];
    exact: EmojiSuggestion | undefined;
};

/** The suggestions for `query` from the custom emoji and the others the search found, best first. */
export function rankEmojiSuggestions(
    query: string,
    custom: readonly CustomEmoji[],
    native: readonly SuggestedEmoji[],
    max: number = EMOJI_SUGGESTIONS,
): RankedEmoji {
    const q = query.trim().toLowerCase();
    const ranked = [
        ...custom.map((emoji) => ({
            item: { kind: "custom" as const, emoji },
            rank: nameRank(q, customNames(emoji)),
            custom: 0,
        })),
        ...native.map((emoji) => ({
            item: { kind: "native" as const, emoji },
            rank: nameRank(q, nativeNames(emoji)),
            custom: 1,
        })),
    ]
        // a stable sort: the search's order within each step
        .sort((a, b) => a.rank - b.rank || a.custom - b.custom);
    const exact = ranked.find((r) => r.rank === EXACT)?.item;
    return { items: ranked.slice(0, max).map((r) => r.item), exact };
}

const EXACT = 0;
const PREFIX = 1;
const WORD_PREFIX = 2;
const CONTAINS = 3;
const OTHER = 4;

/** How well `q` matches one of `names`: the best step any of them reaches. */
export function nameRank(q: string, names: readonly string[]): number {
    let best = OTHER;
    for (const name of names) {
        if (name === q) return EXACT;
        if (name.startsWith(q)) best = Math.min(best, PREFIX);
        else if (name.split(/[\s_-]+/).some((w) => w.startsWith(q)))
            best = Math.min(best, WORD_PREFIX);
        else if (name.includes(q)) best = Math.min(best, CONTAINS);
    }
    return best;
}

// a custom emoji's code ("popular_blob-dance"), and without its pack's prefix ("blob-dance")
function customNames(emoji: CustomEmoji): string[] {
    const code = emoji.code.toLowerCase();
    const bare = code.slice(code.indexOf("_") + 1);
    return bare === code ? [code] : [code, bare];
}

// an emoji's shortcodes, and its name as one ("thumbs up" → "thumbs_up")
function nativeNames(emoji: SuggestedEmoji): string[] {
    const name = emoji.name.toLowerCase();
    return [...emoji.shortcodes, name, name.replace(/\s+/g, "_")];
}
