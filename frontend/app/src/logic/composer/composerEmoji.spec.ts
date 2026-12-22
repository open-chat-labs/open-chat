import { PremiumItem, type CustomEmoji } from "@client";
import type { CustomEmojiPack } from "@src/logic/composer/customEmoji";
import { EMOJI_CATEGORIES } from "@src/utils/emojiCategories";
import { describe, expect, test, vi } from "vitest";
import {
    composerEmojiSource,
    composerEmojiSuggestions,
    type ComposerEmojiInput,
} from "./composerEmoji";

const robot: CustomEmoji = {
    kind: "custom",
    code: "bots_robot",
    url: "/assets/emoji/bots/robot.gif",
    filename: "robot.gif",
    premiumItem: PremiumItem.BotEmojis,
};
const cat: CustomEmoji = { ...robot, code: "popular_cat", premiumItem: PremiumItem.PopularEmojis };

const pack = (emoji: CustomEmoji, locked: boolean): CustomEmojiPack => ({
    item: emoji.premiumItem,
    name: `pack ${emoji.premiumItem}`,
    price: 10,
    locked,
    emoji: [emoji],
});

function input(over: Partial<ComposerEmojiInput> = {}): ComposerEmojiInput {
    return {
        recent: ["👍"],
        categories: EMOJI_CATEGORIES.map(() => undefined),
        loading: true,
        failed: false,
        packs: [pack(robot, true), pack(cat, false)],
        customMatches: undefined,
        query: "",
        matches: undefined,
        matchesFor: undefined,
        labels: {
            recent: "Recent",
            categories: Object.fromEntries(
                EMOJI_CATEGORIES.map((c) => [c.name, c.name.toUpperCase()]),
            ) as ComposerEmojiInput["labels"]["categories"],
            unavailable: "unavailable",
            categoriesBar: "Categories",
            price: (chit) => `${chit} CHIT`,
        },
        onQuery: vi.fn(),
        onOpen: vi.fn(),
        ...over,
    };
}

describe("composerEmojiSource", () => {
    test("Recent, the custom packs, then the categories", () => {
        const source = composerEmojiSource(input());
        expect(source.sections.map((s) => s.id)).toEqual([
            "recent",
            `pack-${PremiumItem.BotEmojis}`,
            `pack-${PremiumItem.PopularEmojis}`,
            ...EMOJI_CATEGORIES.map((c) => c.name),
        ]);
        expect(source.sections[0].items).toEqual([{ kind: "char", char: "👍", name: "👍" }]);
        expect(source.sections[3].label).toBe("SMILEYS");
        expect(source.categoriesLabel).toBe("Categories");
    });

    test("a custom emoji goes in as the editor's markdown for it, locked with its pack", () => {
        const [, bots, popular] = composerEmojiSource(input()).sections;
        expect(bots.items).toEqual([
            {
                kind: "image",
                code: "bots_robot",
                url: robot.url,
                name: "bots_robot",
                text: "!emoji(bots_robot)",
                locked: true,
            },
        ]);
        expect(bots.lockedNote).toBe("10 CHIT");
        expect(popular.lockedNote).toBeUndefined();
        expect(popular.items[0]).toMatchObject({ kind: "image", locked: false });
    });

    test("a custom emoji in Recent is locked with its pack, so picking it offers the pack", () => {
        const [recent] = composerEmojiSource(
            input({ recent: ["👍", "@CE(bots_robot)", "@CE(popular_cat)", "@CE(gone)"] }),
        ).sections;
        expect(recent.items).toEqual([
            { kind: "char", char: "👍", name: "👍" },
            expect.objectContaining({ kind: "image", code: "bots_robot", locked: true }),
            expect.objectContaining({ kind: "image", code: "popular_cat", locked: false }),
        ]);
    });

    test("loading, failed, then ready", () => {
        expect(composerEmojiSource(input()).status).toEqual({ kind: "loading" });
        expect(composerEmojiSource(input({ failed: true })).status).toEqual({
            kind: "failed",
            text: "unavailable",
        });
        const ready = composerEmojiSource(
            input({
                loading: false,
                categories: EMOJI_CATEGORIES.map(() => [{ char: "😀", base: "😀", name: "grin" }]),
            }),
        );
        expect(ready.status).toEqual({ kind: "ready" });
        expect(ready.sections[3].items).toEqual([{ kind: "char", char: "😀", name: "grin" }]);
    });

    test("no search, no matches", () => {
        expect(composerEmojiSource(input({ matches: [] })).matches).toBeUndefined();
    });

    test("custom emoji found show before the others are in", () => {
        const source = composerEmojiSource(input({ customMatches: [robot] }));
        expect(source.matches?.map((m) => m.kind === "image" && m.code)).toEqual(["bots_robot"]);
    });

    test("nothing found yet is no answer yet, not none", () => {
        expect(composerEmojiSource(input({ customMatches: [] })).matches).toBeUndefined();
        expect(
            composerEmojiSource(
                input({ customMatches: [], query: "zzz", matches: [], matchesFor: "zzz" }),
            ).matches,
        ).toEqual([]);
    });

    test("custom emoji first, then the others", () => {
        const source = composerEmojiSource(
            input({
                customMatches: [cat],
                query: " cat ",
                matches: [{ char: "🐱", base: "🐱", name: "cat" }],
                matchesFor: "cat",
            }),
        );
        expect(source.matches).toEqual([
            expect.objectContaining({ kind: "image", code: "popular_cat", locked: false }),
            { kind: "char", char: "🐱", name: "cat" },
        ]);
    });

    test("the last search's results aren't shown for a query changed since", () => {
        const lastSearch = {
            matches: [{ char: "🐱", base: "🐱", name: "cat" }],
            matchesFor: "cat",
        };
        // no custom match for the new query: nothing yet, not the old results
        expect(
            composerEmojiSource(input({ customMatches: [], query: "heart", ...lastSearch }))
                .matches,
        ).toBeUndefined();
        // a custom match for the new query: it alone, until the search for it is in
        expect(
            composerEmojiSource(input({ customMatches: [robot], query: "rob", ...lastSearch }))
                .matches,
        ).toEqual([expect.objectContaining({ kind: "image", code: "bots_robot" })]);
    });
});

describe("composerEmojiSuggestions", () => {
    const thumbs = { char: "👍", base: "👍", name: "thumbs up", shortcodes: ["thumbsup"] };
    const fire = { char: "🔥", base: "🔥", name: "fire", shortcodes: ["fire"] };
    const popularFire: CustomEmoji = { ...cat, code: "popular_fire" };
    const packs = [pack(robot, true), pack(cat, false)];
    const price = (chit: number) => `${chit} CHIT`;

    test("none while there's no name", () => {
        expect(composerEmojiSuggestions(undefined, packs, price)).toBeUndefined();
    });

    test("the emoji found: the user's custom ones, the others, then those from a pack not bought yet, with its price", () => {
        const found = composerEmojiSuggestions(
            { query: "yes", custom: [robot, cat], native: [thumbs] },
            packs,
            price,
        );
        expect(found?.query).toBe("yes");
        expect(found?.items).toEqual([
            expect.objectContaining({ kind: "image", code: "popular_cat", locked: false }),
            { kind: "char", char: "👍", name: "thumbs up" },
            expect.objectContaining({
                kind: "image",
                code: "bots_robot",
                locked: true,
                lockedNote: "10 CHIT",
            }),
        ]);
        expect(found?.items[0]).not.toHaveProperty("lockedNote");
    });

    test("a locked custom emoji named the same doesn't stand in for the one that's the user's (:fire:)", () => {
        const locked = [pack(popularFire, true)];
        const found = composerEmojiSuggestions(
            { query: "fire", custom: [popularFire], native: [fire] },
            locked,
            price,
        );
        expect(found?.items.map((i) => (i.kind === "char" ? i.char : i.code))).toEqual([
            "🔥",
            "popular_fire",
        ]);
        expect(found?.exact).toEqual({ kind: "char", char: "🔥", name: "fire" });
        // bought, it's the user's: first, and the one ":fire:" puts in
        const owned = composerEmojiSuggestions(
            { query: "fire", custom: [popularFire], native: [fire] },
            [pack(popularFire, false)],
            price,
        );
        expect(owned?.exact).toEqual(
            expect.objectContaining({ kind: "image", code: "popular_fire" }),
        );
    });

    test("an emoji in a skin tone says what it is without one", () => {
        const toned = { char: "👍🏽", base: "👍", name: "thumbs up", shortcodes: ["thumbsup"] };
        const found = composerEmojiSuggestions(
            { query: "thu", custom: [], native: [toned] },
            [],
            price,
        );
        expect(found?.items).toEqual([{ kind: "char", char: "👍🏽", name: "thumbs up", base: "👍" }]);
    });
});
