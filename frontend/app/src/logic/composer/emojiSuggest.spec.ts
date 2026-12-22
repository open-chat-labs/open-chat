import { PremiumItem, type CustomEmoji } from "@client";
import type { SuggestedEmoji } from "@src/utils/emojiCategories";
import { describe, expect, test } from "vitest";
import { EMOJI_SUGGESTIONS, nameRank, rankEmojiSuggestions } from "./emojiSuggest";

const custom = (code: string): CustomEmoji => ({
    kind: "custom",
    code,
    url: `/assets/emoji/${code}.gif`,
    filename: `${code}.gif`,
    premiumItem: PremiumItem.PopularEmojis,
});

const native = (char: string, name: string, shortcodes: string[] = []): SuggestedEmoji => ({
    char,
    base: char,
    name,
    shortcodes,
});

const shown = (r: ReturnType<typeof rankEmojiSuggestions>) =>
    r.items.map((s) => (s.kind === "custom" ? s.emoji.code : s.emoji.char));

describe("how well a name matches", () => {
    test("exact, then a prefix, then a word's prefix, then anywhere, then not at all", () => {
        expect(nameRank("thumbsup", ["thumbsup", "+1"])).toBe(0);
        expect(nameRank("thu", ["thumbsup"])).toBe(1);
        expect(nameRank("up", ["thumbs up"])).toBe(2);
        expect(nameRank("umb", ["thumbsup"])).toBe(3);
        expect(nameRank("yes", ["thumbsup"])).toBe(4);
    });
});

describe("the emoji suggested", () => {
    test("are best first: exact, prefix, a word's prefix, anywhere, then by keyword", () => {
        const r = rankEmojiSuggestions(
            "cat",
            [],
            [
                native("🐱", "cat face", ["cat"]),
                native("😺", "grinning cat", ["smiley_cat"]),
                native("🐈", "cat", ["cat2"]),
                native("🙀", "weary face", ["scream_cat"]),
                native("🧑‍💻", "technologist", ["technologist"]), // a keyword
                native("🎓", "graduation", ["educated"]), // "cat" inside a name
            ],
        );
        expect(shown(r)).toEqual(["🐱", "🐈", "😺", "🙀", "🎓", "🧑‍💻"]);
    });

    test("put custom emoji first at each step, matching their code with or without the pack", () => {
        const r = rankEmojiSuggestions(
            "blob",
            [custom("popular_ablob"), custom("popular_blob-dance")],
            [native("🫧", "bubbles", ["blob"])],
        );
        expect(shown(r)).toEqual(["🫧", "popular_blob-dance", "popular_ablob"]);
        // as close: the custom one first
        const prefix = rankEmojiSuggestions(
            "blo",
            [custom("popular_blob")],
            [native("🫧", "bubbles", ["blob"])],
        );
        expect(shown(prefix)).toEqual(["popular_blob", "🫧"]);
    });

    test("put the closest first at each step: the shortest name matched", () => {
        const r = rankEmojiSuggestions(
            "fir",
            [custom("popular_fireworks"), custom("popular_fire")],
            [
                native("🧑‍🚒", "firefighter", ["firefighter"]),
                native("🚒", "fire engine", ["fire_engine"]),
                native("🔥", "fire", ["fire"]),
                native("🎆", "fireworks", ["fireworks"]),
            ],
            () => true,
        );
        // as long a name: the search's order
        expect(shown(r)).toEqual(["🔥", "popular_fire", "🎆", "popular_fireworks", "🧑‍🚒", "🚒"]);
    });

    test("put custom emoji not the user's yet after the others at each step", () => {
        const fire = native("🔥", "fire", ["fire"]);
        const popularFire = custom("popular_fire");
        const locked = () => true;
        const r = rankEmojiSuggestions("fire", [popularFire], [fire], locked);
        expect(shown(r)).toEqual(["🔥", "popular_fire"]);
        expect(r.exact).toEqual({ kind: "native", emoji: fire });
        // only a locked one named that: it's the one, though it isn't put in by itself
        expect(rankEmojiSuggestions("fire", [popularFire], [], locked).exact?.kind).toBe("custom");
        // the user's own: first
        expect(shown(rankEmojiSuggestions("fire", [popularFire], [fire]))).toEqual([
            "popular_fire",
            "🔥",
        ]);
    });

    test("are no more than eight", () => {
        const many = Array.from({ length: 20 }, (_, i) => native(`e${i}`, `thing ${i}`, []));
        expect(rankEmojiSuggestions("thing", [], many).items).toHaveLength(EMOJI_SUGGESTIONS);
        expect(EMOJI_SUGGESTIONS).toBe(8);
    });

    test("say which is named exactly that, by shortcode, name or code", () => {
        const thumbs = native("👍", "thumbs up", ["thumbsup", "+1"]);
        expect(rankEmojiSuggestions("thumbsup", [], [thumbs]).exact?.kind).toBe("native");
        expect(rankEmojiSuggestions("ThumbsUp", [], [thumbs]).exact?.kind).toBe("native");
        expect(rankEmojiSuggestions("thumbs_up", [], [thumbs]).exact?.kind).toBe("native");
        expect(rankEmojiSuggestions("thumbs", [], [thumbs]).exact).toBeUndefined();
        const dance = custom("popular_blob-dance");
        expect(rankEmojiSuggestions("blob-dance", [dance], []).exact).toEqual({
            kind: "custom",
            emoji: dance,
        });
    });
});
