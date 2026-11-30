import type { CustomEmoji } from "@client";
import type { SuggestedEmoji } from "@src/utils/emojiCategories";

// The emoji the composer suggests for a ":name" being typed (#10704): those the picker's search
// finds (custom emoji whose code has the name in it, and the emoji data's matches), best first: a
// name that's the one typed, then one that starts with it, then a word in one that does, then one
// with it anywhere in it, then the rest (found by a keyword). At each step the closest first (the
// shortest name matched: `:fir` puts 🔥 "fire" before 🧑‍🚒 "firefighter"), and among those as close,
// the user's own custom emoji first, as the picker's search puts them first, then the others, then
// custom emoji from a pack not bought yet (so a locked `popular_fire` doesn't stand in front of 🔥
// for `:fire`, nor stop `:fire:` putting 🔥 in). The first few are offered.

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

/**
 * The suggestions for `query` from the custom emoji and the others the search found, best first;
 * `locked` says which custom emoji aren't the user's yet. The one named exactly that is the first
 * that's the user's to put in, else a locked one (which isn't put in by itself).
 */
export function rankEmojiSuggestions(
    query: string,
    custom: readonly CustomEmoji[],
    native: readonly SuggestedEmoji[],
    locked: (emoji: CustomEmoji) => boolean = () => false,
    max: number = EMOJI_SUGGESTIONS,
): RankedEmoji {
    const q = query.trim().toLowerCase();
    const ranked = [
        ...custom.map((emoji) => ({
            item: { kind: "custom" as const, emoji },
            ...nameMatch(q, customNames(emoji)),
            group: locked(emoji) ? LOCKED : OWN,
        })),
        ...native.map((emoji) => ({
            item: { kind: "native" as const, emoji },
            ...nameMatch(q, nativeNames(emoji)),
            group: NATIVE,
        })),
    ]
        // a stable sort: the search's order for the rest
        .sort((a, b) => a.rank - b.rank || a.length - b.length || a.group - b.group);
    const exact = ranked.find((r) => r.rank === EXACT)?.item;
    return { items: ranked.slice(0, max).map((r) => r.item), exact };
}

// within a step: the user's custom emoji, the others, then the locked custom ones
const OWN = 0;
const NATIVE = 1;
const LOCKED = 2;

const EXACT = 0;
const PREFIX = 1;
const WORD_PREFIX = 2;
const CONTAINS = 3;
const OTHER = 4;

/** How well `q` matches one of `names`: the best step any of them reaches. */
export function nameRank(q: string, names: readonly string[]): number {
    return nameMatch(q, names).rank;
}

/** The best step any of `names` reaches for `q`, and the shortest name that reaches it (0 for
 *  none: found by a keyword). */
export function nameMatch(q: string, names: readonly string[]): { rank: number; length: number } {
    let rank = OTHER;
    let length = 0;
    for (const name of names) {
        const r = stepOf(q, name);
        if (r < rank || (r === rank && r !== OTHER && name.length < length)) {
            rank = r;
            length = name.length;
        }
    }
    return { rank, length };
}

function stepOf(q: string, name: string): number {
    if (name === q) return EXACT;
    if (name.startsWith(q)) return PREFIX;
    if (name.split(/[\s_-]+/).some((w) => w.startsWith(q))) return WORD_PREFIX;
    if (name.includes(q)) return CONTAINS;
    return OTHER;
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
