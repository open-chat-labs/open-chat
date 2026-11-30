import { PremiumItem, type CustomEmoji } from "@client";
import type { SuggestedEmoji } from "@src/utils/emojiCategories";
import { describe, expect, test, vi } from "vitest";
import { EmojiSuggestions, type EmojiSuggestionSource } from "./emojiSuggestions.svelte";

// the emoji data isn't touched: each test brings its own source
vi.mock("@src/utils/emojis", () => ({ emojiSuggesting: vi.fn() }));

const native = (char: string, shortcode: string): SuggestedEmoji => ({
    char,
    base: char,
    name: shortcode,
    shortcodes: [shortcode],
});

const party: CustomEmoji = {
    kind: "custom",
    code: "popular_party",
    url: "/assets/emoji/popular/party.gif",
    filename: "party.gif",
    premiumItem: PremiumItem.PopularEmojis,
};

function source(found: Record<string, SuggestedEmoji[]>): EmojiSuggestionSource {
    return {
        custom: (query) => (party.code.includes(query) ? [party] : []),
        native: vi.fn(async (query: string) => found[query] ?? []),
    };
}

const chars = (s: EmojiSuggestions) =>
    s.found?.items.map((i) => (i.kind === "native" ? i.emoji.char : i.emoji.code));

describe("the emoji the composer suggests", () => {
    test("are found for each name, custom ones and the others, with the one named exactly that", async () => {
        const s = new EmojiSuggestions(
            source({ par: [native("🎉", "tada")], tada: [native("🎉", "tada")] }),
        );
        await s.search("par");
        expect(s.found?.query).toBe("par");
        expect(chars(s)).toEqual(["popular_party", "🎉"]);
        expect(s.found?.exact).toBeUndefined();
        await s.search("party");
        expect(s.found?.exact?.kind).toBe("custom");
        await s.search("tada");
        expect(s.found?.exact?.kind).toBe("native");
    });

    test("for a name that's been replaced are dropped", async () => {
        let finish: (found: SuggestedEmoji[]) => void = () => {};
        const slow: EmojiSuggestionSource = {
            custom: () => [],
            native: vi.fn(
                (query: string) =>
                    new Promise<SuggestedEmoji[]>((resolve) => {
                        if (query === "th") finish = resolve;
                        else resolve([native("👍", "thumbsup")]);
                    }),
            ),
        };
        const s = new EmojiSuggestions(slow);
        const first = s.search("th");
        await s.search("thu");
        finish([native("🤔", "thinking")]);
        await first;
        expect(s.found?.query).toBe("thu");
        expect(chars(s)).toEqual(["👍"]);
    });

    test("are none once there's no name, and custom ones still if the search fails", async () => {
        const failing: EmojiSuggestionSource = {
            custom: () => [party],
            native: vi.fn(async () => {
                throw new Error("offline");
            }),
        };
        const s = new EmojiSuggestions(failing);
        vi.spyOn(console, "warn").mockImplementation(() => {});
        await s.search("party");
        expect(chars(s)).toEqual(["popular_party"]);
        await s.search(undefined);
        expect(s.found).toBeUndefined();
    });
});
