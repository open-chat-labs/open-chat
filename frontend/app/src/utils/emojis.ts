import { Database } from "emoji-picker-element";
import type { EmojiSkin, NativeEmoji } from "emoji-picker-element/shared";
import {
    type CustomEmojiSummary,
    type EmojiSummary,
    type NativeEmojiSummary,
    type SelectedEmoji,
    customEmojis as allCustomEmojis,
    premiumItemsStore,
    reactionCustomEmoji,
} from "@client";
import {
    pickerEmoji,
    suggestedEmoji,
    type PickerEmoji,
    type SuggestedEmoji,
} from "./emojiCategories";

const emojiSet = new Set<string>();
const emojiRegex = /^\p{Extended_Pictographic}$/u;
let initializing = false;

let database: Database | undefined;

// Constructing a Database immediately opens IndexedDB and fires an ETag request
// at the emoji CDN, so build it lazily and share the single instance.
// A Database whose first load fails (eg. the CDN errors while IndexedDB is still
// empty) rejects every later call, so drop it and build a fresh one next time.
export function getEmojiDatabase(): Database {
    if (database === undefined) {
        const db = (database = new Database());
        db.ready().catch(() => {
            if (database === db) {
                database = undefined;
            }
        });
    }
    return database;
}

// The fonts emoji-picker-element draws emoji with, and the emoji it tests to find the newest emoji
// version the device can draw (one per version, newest first). Copied from its picker.js, which
// emojis.spec.ts checks, so a library upgrade that changes them fails the tests.
const EMOJI_FONT_FAMILY =
    '"Twemoji Mozilla","Apple Color Emoji","Segoe UI Emoji","Segoe UI Symbol",' +
    '"Noto Color Emoji","EmojiOne Color","Android Emoji",sans-serif';
const versionTestEmojis: [string, number][] = [
    ["🫨", 15.1],
    ["🫠", 14],
    ["🥲", 13.1],
    ["🥻", 12.1],
    ["🥰", 11],
    ["🤩", 5],
    ["\u{1F471}\u200D\u2640\uFE0F", 4], // 👱‍♀️
    ["🤣", 3],
    ["\u{1F441}\uFE0F\u200D\u{1F5E8}\uFE0F", 2], // 👁️‍🗨️
    ["😀", 1],
    ["\u{1F610}\uFE0F", 0.7], // 😐️
    ["😃", 0.6],
];

// Every emoji added in an x.1 version is earlier emoji joined by zero width joiners, so a font
// without them still draws them in colour, just as two emoji side by side, and the colour test
// can't tell x.1 from x.0. The library hides those by measuring each one, which emojiVersion turns
// off, so instead this measures one emoji from the x.1 version and drops to x.0 if it's too wide.
const joinedTestEmojis: Record<number, string> = {
    15.1: "\u{1F426}\u200D\u{1F525}", // 🐦‍🔥 phoenix
    13.1: "\u{1F62E}\u200D\u{1F4A8}", // 😮‍💨 face exhaling
    12.1: "\u{1F9D1}\u200D\u{1F9B0}", // 🧑‍🦰 person: red hair
};

let emojiSupportLevel: number | undefined;

// What each emoji reacted with is called, looked up once: in the old trees every reaction chip asks
// as it mounts, and each lookup is a read of the emoji database in IndexedDB
const nativeShortcodes = new Map<string, Promise<string | undefined>>();

/**
 * What a reaction is called in its popover's "reacted with …" (as the old trees' reaction tooltips):
 * ":code:" for a custom emoji, else the emoji's last shortcode, else its annotation in quotes.
 */
export async function reactionShortcode(reaction: string): Promise<string> {
    const custom = reactionCustomEmoji(reaction, allCustomEmojis);
    if (custom !== undefined) return `:${custom.code}:`;

    let lookup = nativeShortcodes.get(reaction);
    if (lookup === undefined) {
        lookup = nativeShortcode(reaction);
        nativeShortcodes.set(reaction, lookup);
    }
    // the next to ask looks it up again
    const forget = () => {
        if (nativeShortcodes.get(reaction) === lookup) nativeShortcodes.delete(reaction);
    };
    try {
        const shortcode = await lookup;
        // An emoji the database doesn't know isn't kept: it answers from the data it has while it
        // brings itself up to date, and may know the emoji by the next time
        if (shortcode === undefined) forget();
        return shortcode ?? reaction;
    } catch (err) {
        // the emoji database couldn't be read
        forget();
        throw err;
    }
}

async function nativeShortcode(reaction: string): Promise<string | undefined> {
    const emoji = (await getEmojiDatabase().getEmojiByUnicodeOrName(reaction)) as
        | NativeEmoji
        | undefined;
    if (!emoji) return undefined;
    return emoji.shortcodes !== undefined
        ? `:${emoji.shortcodes[emoji.shortcodes.length - 1]}:`
        : `"${emoji.annotation}"`;
}

/** What a reaction chip's popover says after who reacted: "reacted with :thumbs_up:". */
export async function reactedWith(
    translate: (key: string) => string,
    reaction: string,
): Promise<string> {
    return `${translate("reactions.reactedWith")} ${await reactionShortcode(reaction)}`;
}

// emoji-picker-element shows no emoji until it has worked out which emoji version the device
// supports, and it only does that in a requestIdleCallback with no timeout. Just after a cold start
// the app can keep the main thread busy for long enough that the picker opens empty. So the pickers
// make the same check here instead, synchronously and once, and pass the result in as their
// emojiVersion, which skips the library's own check.
export function getEmojiSupportLevel(): number {
    emojiSupportLevel ??= detectEmojiSupportLevel();
    return emojiSupportLevel;
}

function detectEmojiSupportLevel(): number {
    try {
        const supported = versionTestEmojis.find(([emoji]) => drawsInColour(emoji));
        if (supported !== undefined) {
            const [, version] = supported;
            const joined = joinedTestEmojis[version];
            return joined === undefined || drawsAsOne(joined) ? version : Math.floor(version);
        }
    } catch (err) {
        console.warn("Failed to check which emoji versions are supported: ", err);
    }
    // Like the library, assume every emoji is supported if none draw in colour or the canvas fails
    // (eg. blocked by an anti-fingerprinting extension): grey boxes are better than no emoji
    return versionTestEmojis[0][1];
}

// A colour emoji comes out the same whatever the text colour, and isn't black
function drawsInColour(emoji: string): boolean {
    const inBlack = drawnPixel(emoji, "#000");
    return inBlack === drawnPixel(emoji, "#fff") && !inBlack.startsWith("0,0,0,");
}

// The RGBA of the emoji drawn 100px high and then scaled down to a single pixel
function drawnPixel(emoji: string, textColour: string): string {
    const ctx = emojiCanvas();
    ctx.textBaseline = "top";
    ctx.fillStyle = textColour;
    ctx.scale(0.01, 0.01);
    ctx.fillText(emoji, 0, 0);
    return ctx.getImageData(0, 0, 1, 1).data.join(",");
}

// The library's threshold: a joined emoji the font doesn't support is twice as wide as a single
// one, but Windows draws some it does support up to half as wide again
function drawsAsOne(joined: string): boolean {
    const ctx = emojiCanvas();
    return ctx.measureText(joined).width / 1.8 < ctx.measureText("😀").width;
}

function emojiCanvas(): CanvasRenderingContext2D {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
        throw new Error("No 2d canvas context");
    }
    ctx.font = `100px ${EMOJI_FONT_FAMILY}`;
    return ctx;
}

const customEmojiRegex = /^!emoji\([^)]+\)$/;

export function summaryToSelectedEmoji(match: EmojiSummary): SelectedEmoji {
    if (match.kind === "native") {
        return { kind: "native", unicode: match.unicode };
    }
    return allCustomEmojis.get(match.code)!;
}

export function searchAllEmojis(query: string) {
    const db = getEmojiDatabase();
    return db
        .getPreferredSkinTone()
        .then((tone) => {
            return db.getEmojiBySearchQuery(query!).then((m) => {
                const native: NativeEmojiSummary[] = (m as NativeEmoji[])
                    .filter((m) => m.version < 14)
                    .map((match) => {
                        const unicode =
                            match.skins?.find((s) => s.tone === tone)?.unicode ?? match.unicode;
                        return {
                            kind: "native" as const,
                            unicode,
                            code: match.shortcodes
                                ? match.shortcodes[match.shortcodes.length - 1]
                                : match.annotation,
                        };
                    });
                return [...searchCustomEmojis(query), ...native];
            });
        })
        .catch((err) => {
            // the emoji database can transiently fail if the browser has closed the
            // IndexedDB connection (eg. Android backgrounding the app)
            console.error("Emoji search failed: ", err);
            return searchCustomEmojis(query);
        });
}

export function searchCustomEmojis(query: string): CustomEmojiSummary[] {
    const lower = query.toLowerCase();
    return [...allCustomEmojis.values()]
        .filter(
            (e) =>
                premiumItemsStore.value.has(e.premiumItem) && e.code.toLowerCase().includes(lower),
        )
        .map((e) => ({ kind: "custom", url: e.url, code: e.code }));
}

export function isSingleEmoji(text: string): boolean {
    if (customEmojiRegex.test(text)) return true;
    initEmojiSet();
    return emojiSet.has(text) || emojiRegex.test(text);
}

// Reads the whole emoji table out of IndexedDB so that multi-codepoint sequences
// (ZWJ, skin tones, flags) can be recognised - the regex above only matches a
// single Extended_Pictographic character. Kicked off by the first isSingleEmoji
// call rather than at module load. TODO: replace the set with /^\p{RGI_Emoji}$/v
// once we have confirmed support in the Tauri WebViews.
function initEmojiSet(): void {
    if (emojiSet.size > 0 || initializing) return;
    initializing = true;

    getAllNativeEmojis()
        .then((emojis: NativeEmoji[]) => {
            emojis.forEach((e: NativeEmoji) => {
                emojiSet.add(e.unicode);
                e.skins?.forEach((s: EmojiSkin) => emojiSet.add(s.unicode));
            });
        })
        .catch((err: Error) => {
            console.error("Failed to initialize emoji database:", err);
        })
        .finally(() => (initializing = false));
}

function getAllNativeEmojis(): Promise<NativeEmoji[]> {
    const emojiDb = getEmojiDatabase();
    return emojiDb.ready().then(
        () =>
            new Promise<NativeEmoji[]>((resolve, reject) => {
                const request = indexedDB.open("emoji-picker-element-en");

                request.onerror = () =>
                    reject(request.error ?? new Error("Failed to open emoji database"));

                request.onsuccess = () => {
                    const db = request.result;
                    const transaction = db.transaction("emoji", "readonly");
                    const store = transaction.objectStore("emoji");
                    const index = store.index("group-order");
                    const getAllRequest = index.getAll();

                    getAllRequest.onerror = () => {
                        db.close();
                        reject(getAllRequest.error ?? new Error("Failed to read emoji database"));
                    };

                    getAllRequest.onsuccess = () => {
                        db.close();
                        resolve(getAllRequest.result as NativeEmoji[]);
                    };
                };
            }),
    );
}

/** A picker's category (emojiCategories' group): its emoji the device draws, in the user's tone. */
export async function emojiInCategory(group: number): Promise<PickerEmoji[]> {
    const db = getEmojiDatabase();
    const [emoji, tone] = await Promise.all([db.getEmojiByGroup(group), db.getPreferredSkinTone()]);
    return pickerEmoji(emoji, getEmojiSupportLevel(), tone);
}

/** The emoji whose names or keywords match what's typed, as a picker shows them. */
export async function emojiMatching(query: string): Promise<PickerEmoji[]> {
    const db = getEmojiDatabase();
    const [found, tone] = await Promise.all([
        db.getEmojiBySearchQuery(query),
        db.getPreferredSkinTone(),
    ]);
    return pickerEmoji(found, getEmojiSupportLevel(), tone);
}

/** The emoji whose names or keywords match a ":name" typed, as the composer suggests them (the picker's search). */
export async function emojiSuggesting(query: string): Promise<SuggestedEmoji[]> {
    const db = getEmojiDatabase();
    const [found, tone] = await Promise.all([
        db.getEmojiBySearchQuery(query),
        db.getPreferredSkinTone(),
    ]);
    return suggestedEmoji(found, getEmojiSupportLevel(), tone);
}

/** Counts an emoji picked (by its base, without a skin tone) towards the frequently used. */
export function countEmojiPicked(base: string): void {
    getEmojiDatabase()
        .incrementFavoriteEmojiCount(base)
        .catch((err) => console.warn("Couldn't count the emoji picked", err));
}
