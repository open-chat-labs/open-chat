import { pickedRecently, storedRecent, storeRecent } from "@src/logic/composer/recentEmoji";
import { EMOJI_CATEGORIES, type PickerEmoji } from "@src/utils/emojiCategories";
import { emojiInCategory, emojiMatching } from "@src/utils/emojis";

// The emoji a picker offers (native plan 07 "Emoji tab"): Recent, as kept on the device for the
// user, then every emoji the phone draws, by category; and those matching a search. The native
// composer's emoji panel and reaction sheet each make one as they open (EmojiGrid shows it), so both
// read and keep the same Recent; so does the web composer's emoji picker (its emoji, for the
// library's EmojiPicker: web/features/conversation/composerEmoji).

/** How long typing pauses before the search runs. */
export const EMOJI_SEARCH_DELAY_MS = 250;

/** Where the emoji come from: the emoji data the app's pickers share (utils/emojis). */
export type EmojiSource = {
    inCategory: (group: number) => Promise<PickerEmoji[]>;
    matching: (query: string) => Promise<PickerEmoji[]>;
};

const SHARED: EmojiSource = { inCategory: emojiInCategory, matching: emojiMatching };

/** Where Recent is kept. */
export type RecentStorage = Pick<Storage, "getItem" | "setItem">;

/** The device's storage, or none where it can't be had (it's blocked, or there's no window). */
function deviceStorage(): RecentStorage | undefined {
    try {
        return window.localStorage;
    } catch {
        return undefined;
    }
}

export class EmojiSections {
    /** Recent, newest first. */
    recent = $state.raw<string[]>([]);
    /** Each of EMOJI_CATEGORIES' emoji, in its order; undefined until it's in. */
    categories = $state.raw<(PickerEmoji[] | undefined)[]>(EMOJI_CATEGORIES.map(() => undefined));
    /** The emoji couldn't be had (they come from a CDN the first time: offline, there are none). */
    failed = $state(false);
    /** What the search found; undefined while there's no search. */
    matches = $state.raw<PickerEmoji[] | undefined>();
    /** What `matches` were found for (trimmed): they stay while the next search waits to run, so a
     *  picker that mustn't show the last search's results for a changed query checks this. */
    matchesFor = $state<string | undefined>();

    readonly #userId: string;
    readonly #storage: RecentStorage | undefined;
    readonly #source: EmojiSource;
    #timer: ReturnType<typeof setTimeout> | undefined;
    // the search running: one started later, or the search cleared, drops what an earlier one finds
    #run = 0;

    /** Recent is kept in `storage`: the device's, unless another is given. */
    constructor(
        userId: string,
        storage: RecentStorage | undefined = deviceStorage(),
        source: EmojiSource = SHARED,
    ) {
        this.#userId = userId;
        this.#storage = storage;
        this.#source = source;
        this.recent = storage === undefined ? [] : storedRecent(storage, userId);
    }

    /** No category is in yet, and none has failed. */
    get loading(): boolean {
        return this.categories.every((c) => c === undefined) && !this.failed;
    }

    /** Gets every category's emoji. */
    async load(): Promise<void> {
        try {
            this.categories = await Promise.all(
                EMOJI_CATEGORIES.map((c) => this.#source.inCategory(c.group)),
            );
        } catch (err) {
            console.warn("Couldn't load the emoji", err);
            this.failed = true;
        }
    }

    /** `char` was picked: it goes to the front of Recent, which is kept for next time. */
    picked(char: string): void {
        // another picker may have picked since this one was made: start from what's kept now
        const kept =
            this.#storage === undefined ? this.recent : storedRecent(this.#storage, this.#userId);
        this.recent = pickedRecently(kept, char);
        if (this.#storage !== undefined) storeRecent(this.#storage, this.#userId, this.recent);
    }

    /** Searches for what's typed once typing pauses; nothing typed ends the search. */
    search(query: string): void {
        clearTimeout(this.#timer);
        this.#timer = setTimeout(() => void this.#search(query), EMOJI_SEARCH_DELAY_MS);
    }

    async #search(query: string): Promise<void> {
        const run = ++this.#run;
        const q = query.trim();
        if (q === "") {
            this.matches = undefined;
            this.matchesFor = undefined;
            return;
        }
        try {
            const found = await this.#source.matching(q);
            if (run === this.#run) {
                this.matches = found;
                this.matchesFor = q;
            }
        } catch (err) {
            console.warn("Couldn't search the emoji", err);
        }
    }

    /** Ends the search now, dropping one on its way. */
    clearSearch(): void {
        clearTimeout(this.#timer);
        this.#run += 1;
        this.matches = undefined;
        this.matchesFor = undefined;
    }

    /** The picker's gone: a search on its way is dropped. */
    dispose(): void {
        clearTimeout(this.#timer);
        this.#run += 1;
    }
}
