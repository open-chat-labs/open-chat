import type {
    ComposerEmojiSuggestions,
    EmojiPickerSource,
    PickerEmojiItem,
    PickerEmojiSection,
} from "@openchat/ui/src/lib/types";
import { PremiumItem, reactionCustomEmoji, type CustomEmoji } from "@client";
import { customEmojiText, type CustomEmojiPack } from "@src/logic/composer/customEmoji";
import { rankEmojiSuggestions, type EmojiSuggestion } from "@src/logic/composer/emojiSuggest";
import type { FoundEmoji } from "@src/logic/composer/emojiSuggestions.svelte";
import { EMOJI_CATEGORIES, type PickerEmoji } from "@src/utils/emojiCategories";

// An emoji picker's emoji (the library's EmojiPicker `source`, which the native tree's EmojiGrid
// draws too): Recent, the custom emoji packs, then every emoji the device draws by category
// (EmojiSections'), and what a search found, custom emoji first (as the old trees' search).

// the category bar's line icons (the library's), in place of an emoji each
const CATEGORY_GLYPHS: Record<(typeof EMOJI_CATEGORIES)[number]["name"], string> = {
    smileys: "emoji",
    people: "person",
    animals: "paw",
    food: "coffee",
    travel: "globe",
    activities: "trophy",
    objects: "lightbulb",
    symbols: "hash",
    flags: "flag",
};

/** What the picker shows, as the app has it. */
export type ComposerEmojiInput = {
    /** Recent, newest first (EmojiSections'): a custom emoji as its reaction, `@CE(code)`. */
    recent: readonly string[];
    /** EMOJI_CATEGORIES' emoji, each undefined until it's in. */
    categories: readonly (readonly PickerEmoji[] | undefined)[];
    loading: boolean;
    failed: boolean;
    packs: readonly CustomEmojiPack[];
    /** What the search found (none while there's no search): custom emoji, then the others once in. */
    customMatches: readonly CustomEmoji[] | undefined;
    /** What's typed in the search now. */
    query: string;
    /** The last search's results (EmojiSections'), and what they were found for (trimmed): only
     *  shown while that's what's typed, not for a query changed since (its search yet to run). */
    matches: readonly PickerEmoji[] | undefined;
    matchesFor: string | undefined;
    /** Translated. */
    labels: {
        recent: string;
        /** By EMOJI_CATEGORIES' name. */
        categories: Record<(typeof EMOJI_CATEGORIES)[number]["name"], string>;
        unavailable: string;
        categoriesBar: string;
        /** A locked pack's price, after its heading. */
        price: (chit: number) => string;
    };
    onQuery: (query: string) => void;
    onOpen: () => void;
};

/** The emoji the composer's picker offers. */
export function composerEmojiSource(input: ComposerEmojiInput): EmojiPickerSource {
    const { labels } = input;
    const sections: PickerEmojiSection[] = [
        {
            id: "recent",
            label: labels.recent,
            icon: { kind: "char", char: "🕘", name: labels.recent },
            glyph: "clock",
            items: recentItems(input.recent, input.packs),
        },
        ...input.packs.map(
            (pack): PickerEmojiSection => ({
                id: `pack-${pack.item}`,
                label: pack.name,
                icon: customItem(pack.emoji[0], pack.locked),
                glyph: pack.item === PremiumItem.BotEmojis ? "bot" : "star",
                lockedNote: pack.locked ? labels.price(pack.price) : undefined,
                items: pack.emoji.map((e) => customItem(e, pack.locked)),
            }),
        ),
        ...EMOJI_CATEGORIES.map(
            (category, i): PickerEmojiSection => ({
                id: category.name,
                label: labels.categories[category.name],
                icon: { kind: "char", char: category.icon, name: labels.categories[category.name] },
                glyph: CATEGORY_GLYPHS[category.name],
                items: (input.categories[i] ?? []).map(charItem),
            }),
        ),
    ];
    return {
        sections,
        status: input.failed
            ? { kind: "failed", text: labels.unavailable }
            : input.loading
              ? { kind: "loading" }
              : { kind: "ready" },
        matches: matches(input),
        onQuery: input.onQuery,
        onOpen: input.onOpen,
        categoriesLabel: labels.categoriesBar,
    };
}

// a custom emoji in Recent is drawn as one, locked with its pack; one no pack has isn't shown
function recentItems(
    recent: readonly string[],
    packs: readonly CustomEmojiPack[],
): PickerEmojiItem[] {
    const custom = new Map(packs.flatMap((p) => p.emoji.map((e) => [e.code, e])));
    const locked = new Set(packs.filter((p) => p.locked).map((p) => p.item));
    return recent.flatMap((entry): PickerEmojiItem[] => {
        if (!entry.startsWith("@")) return [{ kind: "char", char: entry, name: entry }];
        const emoji = reactionCustomEmoji(entry, custom);
        return emoji === undefined ? [] : [customItem(emoji, locked.has(emoji.premiumItem))];
    });
}

// custom emoji found show at once; with none, nothing's shown until the others are in (not "no
// emoji for …" before the search has run). The others are the search's for what's typed now: the
// last search's stay until the next has run, and aren't shown (or picked) for a changed query.
function matches(input: ComposerEmojiInput): PickerEmojiItem[] | undefined {
    if (input.customMatches === undefined) return undefined;
    const locked = new Set(input.packs.filter((p) => p.locked).map((p) => p.item));
    const custom = input.customMatches.map((e) => customItem(e, locked.has(e.premiumItem)));
    const found = input.matchesFor === input.query.trim() ? input.matches : undefined;
    if (found === undefined) return custom.length > 0 ? custom : undefined;
    return [...custom, ...found.map(charItem)];
}

/**
 * The emoji suggested for the ":name" being typed (the library's MessageComposer
 * `emojiSuggestions`), as found (EmojiSuggestions), best first (rankEmojiSuggestions): a custom
 * one from a pack not bought yet is locked, after the others at each step, with the pack's price
 * (`price`, translated) to show beside it.
 */
export function composerEmojiSuggestions(
    found: FoundEmoji | undefined,
    packs: readonly CustomEmojiPack[],
    price: (chit: number) => string,
): ComposerEmojiSuggestions | undefined {
    if (found === undefined) return undefined;
    const locked = new Map(packs.filter((p) => p.locked).map((p) => [p.item, p.price]));
    const item = (s: EmojiSuggestion): PickerEmojiItem => {
        if (s.kind === "native") return charItem(s.emoji);
        const cost = locked.get(s.emoji.premiumItem);
        const custom = customItem(s.emoji, cost !== undefined);
        return cost === undefined ? custom : { ...custom, lockedNote: price(cost) };
    };
    const ranked = rankEmojiSuggestions(found.query, found.custom, found.native, (e) =>
        locked.has(e.premiumItem),
    );
    return {
        query: found.query,
        items: ranked.items.map(item),
        exact: ranked.exact === undefined ? undefined : item(ranked.exact),
    };
}

// one in a skin tone says what it's without one, which its use is counted by
function charItem(emoji: PickerEmoji): PickerEmojiItem {
    const item: PickerEmojiItem = { kind: "char", char: emoji.char, name: emoji.name };
    return emoji.base === emoji.char ? item : { ...item, base: emoji.base };
}

function customItem(emoji: CustomEmoji, locked: boolean): PickerEmojiItem & { kind: "image" } {
    return {
        kind: "image",
        code: emoji.code,
        url: emoji.url,
        name: emoji.code,
        text: customEmojiText(emoji.code),
        locked,
    };
}
