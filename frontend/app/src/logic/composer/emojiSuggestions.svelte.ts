import { customEmojis, type CustomEmoji } from "@client";
import { customEmojiMatching } from "@src/logic/composer/customEmoji";
import type { SuggestedEmoji } from "@src/utils/emojiCategories";
import { emojiSuggesting } from "@src/utils/emojis";

// The emoji the composer suggests for the ":name" being typed (#10704), found with the picker's
// search as each name comes (no pause: the emoji data is on the device by then, or on its way).
// They're ranked where it's known which custom emoji are locked (rankEmojiSuggestions, by the
// composer's adapter), so a pack bought re-ranks them.

/** What the search found for a name: the custom emoji, and the others (the emoji data's). */
export type FoundEmoji = {
    query: string;
    custom: CustomEmoji[];
    native: SuggestedEmoji[];
};

/** Where they're found: the picker's (custom emoji by code, the emoji data's search). */
export type EmojiSuggestionSource = {
    custom: (query: string) => CustomEmoji[];
    native: (query: string) => Promise<SuggestedEmoji[]>;
};

const SHARED: EmojiSuggestionSource = {
    custom: (query) => customEmojiMatching(query, customEmojis),
    native: emojiSuggesting,
};

export class EmojiSuggestions {
    /** What was found for the name last asked for, once it's in; undefined while there's no name. */
    found = $state.raw<FoundEmoji | undefined>();

    readonly #source: EmojiSuggestionSource;
    // the search running: one started later, or the name gone, drops what an earlier one finds
    #run = 0;

    constructor(source: EmojiSuggestionSource = SHARED) {
        this.#source = source;
    }

    /** Finds the emoji for `query` (the name typed, without its ":"); none ends it. */
    async search(query: string | undefined): Promise<void> {
        const run = ++this.#run;
        if (query === undefined) {
            this.found = undefined;
            return;
        }
        const custom = this.#source.custom(query);
        let native: SuggestedEmoji[] = [];
        try {
            native = await this.#source.native(query);
        } catch (err) {
            // the custom ones are still offered
            console.warn("Couldn't search the emoji", err);
        }
        if (run !== this.#run) return;
        this.found = { query, custom, native };
    }

    /** The composer's gone: a search on its way is dropped. */
    dispose(): void {
        this.#run += 1;
    }
}
