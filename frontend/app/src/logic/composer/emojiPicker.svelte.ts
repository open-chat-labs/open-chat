import {
    customEmojis,
    emojiReaction,
    reactionCustomEmoji,
    type CustomEmoji,
    type PremiumItem,
} from "@client";
import type { EmojiPickerSource, PickerEmojiItem } from "@openchat/ui/src/lib/types";
import { customEmojiMatching, type CustomEmojiPack } from "@src/logic/composer/customEmoji";
import { EmojiSections } from "@src/logic/composer/emojiSections.svelte";
import { countEmojiPicked } from "@src/utils/emojis";
import { composerEmojiSource } from "./composerEmoji";

// The emoji an emoji picker offers (the library's EmojiPicker `source`), the same in the
// composer's picker and the message menu's reaction picker, in the web tree and the native one
// (EmojiGrid): Recent and every emoji by category, got as the picker first opens (again after
// they failed), and the custom emoji packs.

type Translate = (key: string, options?: { values: Record<string, string> }) => string;

export class EmojiPickerEmoji {
    readonly sections: EmojiSections;
    #query = $state("");
    #asked = false;

    constructor(userId: string) {
        this.sections = new EmojiSections(userId);
    }

    dispose(): void {
        this.sections.dispose();
    }

    /** The picker's `source`, its words translated with `t`. */
    source(packs: readonly CustomEmojiPack[], t: Translate): EmojiPickerSource {
        const query = this.#query;
        return composerEmojiSource({
            recent: this.sections.recent,
            categories: this.sections.categories,
            loading: this.sections.loading,
            failed: this.sections.failed,
            packs,
            customMatches:
                query.trim() === "" ? undefined : customEmojiMatching(query, customEmojis),
            query,
            matches: this.sections.matches,
            matchesFor: this.sections.matchesFor,
            labels: {
                recent: t("native.composer.emoji.recent"),
                categories: {
                    smileys: t("native.composer.emoji.smileys"),
                    people: t("native.composer.emoji.people"),
                    animals: t("native.composer.emoji.animals"),
                    food: t("native.composer.emoji.food"),
                    travel: t("native.composer.emoji.travel"),
                    activities: t("native.composer.emoji.activities"),
                    objects: t("native.composer.emoji.objects"),
                    symbols: t("native.composer.emoji.symbols"),
                    flags: t("native.composer.emoji.flags"),
                },
                unavailable: t("native.composer.emoji.unavailable"),
                categoriesBar: t("native.composer.emoji.categories"),
                price: (chit) =>
                    t("premiumItem.priceTooltip", { values: { price: chit.toLocaleString() } }),
            },
            onQuery: (q) => this.search(q),
            onOpen: () => this.open(),
        });
    }

    /** Searches for what's typed once typing pauses (the custom emoji at once). */
    search(query: string): void {
        this.#query = query;
        this.sections.search(query);
    }

    /** Ends the search now. */
    clearSearch(): void {
        this.#query = "";
        this.sections.clearSearch();
    }

    /** An emoji picked goes to the front of Recent, a custom one as its reaction (`@CE(code)`); a
     *  character counts towards the emoji data's favourites too (as the old pickers). */
    picked(item: PickerEmojiItem): void {
        if (item.kind === "image") {
            const emoji = customEmojis.get(item.code);
            if (emoji !== undefined) this.sections.picked(emojiReaction(emoji));
            return;
        }
        this.sections.picked(item.char);
        countEmojiPicked(item.base ?? this.#base(item.char));
    }

    /** The picker opened: no search, and the emoji got (again after they failed). */
    open(): void {
        this.clearSearch();
        if (!this.#asked || this.sections.failed) {
            this.#asked = true;
            this.sections.failed = false;
            void this.sections.load();
        }
    }

    // the emoji without its skin tone, which its use is counted by
    #base(char: string): string {
        for (const list of [this.sections.matches, ...this.sections.categories]) {
            const found = list?.find((e) => e.char === char);
            if (found !== undefined) return found.base;
        }
        return char;
    }
}

/** What an emoji picked for a reaction does: react with it, or (from a pack not bought yet) offer
 *  to buy its pack first. */
export type PickedReaction =
    | { kind: "react"; reaction: string }
    | { kind: "buy"; item: PremiumItem; reaction: string }
    | { kind: "none" };

/** A custom emoji reacts as `@CE(code)`, as the old trees' pickers send it. */
export function pickedReaction(
    item: PickerEmojiItem,
    custom: ReadonlyMap<string, CustomEmoji>,
): PickedReaction {
    if (item.kind === "char") return { kind: "react", reaction: item.char };
    const emoji = custom.get(item.code);
    if (emoji === undefined) return { kind: "none" };
    const reaction = emojiReaction(emoji);
    return item.locked
        ? { kind: "buy", item: emoji.premiumItem, reaction }
        : { kind: "react", reaction };
}

/** `item` is one of the user's `reactions` on a message already (a custom emoji under either of
 *  its keys, `@CE(code)` or the older `@CustomEmoji(code)`): picking it takes it off. */
export function alreadyReacted(
    item: PickerEmojiItem,
    reactions: readonly string[],
    custom: ReadonlyMap<string, CustomEmoji>,
): boolean {
    if (item.kind === "char") return reactions.includes(item.char);
    return reactions.some((r) => reactionCustomEmoji(r, custom)?.code === item.code);
}
