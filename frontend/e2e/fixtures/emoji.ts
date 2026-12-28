import type { BrowserContext } from "@playwright/test";

// The app's emoji come from a CDN the first time it's asked for any: the quick reactions, the
// pickers and their search. The suite answers with these instead, so no test needs the network: the
// quick reactions' (app/src/stores/quickReactions.ts), the one the specs search for, and at least
// one for each of the picker's categories.
const EMOJI = (
    [
        ["😂", "face with tears of joy", ["joy", "lmao", "tears_of_joy"], 0, 8],
        ["🤔", "thinking face", ["thinking", "thinking_face", "wtf"], 0, 37],
        ["🤮", "face vomiting", ["face_vomiting", "vomiting"], 0, 68],
        ["❤️", "red heart", ["heart", "red_heart"], 0, 156],
        ["👍", "thumbs up", ["+1", "thumbsup", "yes"], 1, 354],
        ["🙏", "folded hands", ["folded_hands", "pray"], 1, 458],
        ["🐵", "monkey face", ["monkey_face"], 3, 3678],
        ["🍇", "grapes", ["grapes"], 4, 3846],
        ["🚀", "rocket", ["rocket"], 5, 4145],
        ["🎃", "jack-o-lantern", ["jack_o_lantern"], 6, 4250],
        ["👓", "glasses", ["eyeglasses", "glasses"], 7, 4346],
        ["🏧", "ATM sign", ["atm"], 8, 4664],
        ["🏁", "chequered flag", ["checkered_flag"], 9, 4969],
    ] as const
).map(([emoji, annotation, shortcodes, group, order]) => ({
    emoji,
    annotation,
    shortcodes: [...shortcodes],
    group,
    order,
    tags: [],
    version: 1,
}));

/**
 * Answers the emoji CDN in every page of `context` opened from now on. In the page rather than with
 * `context.route`, which would turn the browser's cache off for everything else too.
 */
export async function standInForEmojiCdn(context: BrowserContext): Promise<void> {
    await context.addInitScript((emoji) => {
        const { fetch } = window;
        window.fetch = (input, init) => {
            const url = input instanceof Request ? input.url : String(input);
            if (!url.includes("/emoji-picker-element-data@")) return fetch(input, init);
            const headers = { "content-type": "application/json", etag: "e2e" };
            return Promise.resolve(new Response(JSON.stringify(emoji), { headers }));
        };
    }, EMOJI);
}
