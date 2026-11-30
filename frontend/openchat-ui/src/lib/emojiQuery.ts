// The ":name" being typed in a text field, for emoji suggestions: where its ":" is, what's typed after it, whether
// it's been closed with a second ":" (":thumbsup:"), and the text once one is picked.

import type { TextEdit } from './textEdit';

/** The fewest characters after the ":" that ask for suggestions (":D" or ":P" then Enter still sends). */
export const EMOJI_QUERY_MIN = 2;
/** The most: past it, it's not an emoji's name being typed. */
export const EMOJI_QUERY_MAX = 32;

/** The ":name" (or ":name:") that ends at the caret. */
export interface EmojiQueryAt {
  /** Where its first ":" is. */
  start: number;
  /** What's typed after the ":" (without a closing one). */
  query: string;
  /** It ends with a second ":" (":thumbsup:"): typed in full, not being typed. */
  closed: boolean;
}

// a ":" at the start or after anything but a letter, digit, "_" or ":" (not mid-word, "abc:de" or "10:30", nor "::"),
// then a name: letters, digits and "_" or "-" (not first, so ":-)" isn't one), maybe a closing ":"
const QUERY_BEFORE_CARET = new RegExp(
  `(^|[^\\p{L}\\p{N}_:]):([A-Za-z0-9_][A-Za-z0-9_-]{${EMOJI_QUERY_MIN - 1},${EMOJI_QUERY_MAX - 1}})(:?)$`,
  'u',
);

/**
 * The ":name" being typed at the caret, if there's one: none mid-word, in a URL or in code (`inCode`: the host knows
 * the caret's in code, as a rich-text editor does; in plain text, inside a "`" span or a "```" block).
 */
export function emojiQueryAt(text: string, caret: number, inCode = false): EmojiQueryAt | undefined {
  if (inCode) return undefined;
  const before = text.slice(0, caret);
  const m = QUERY_BEFORE_CARET.exec(before);
  if (!m) return undefined;
  const closed = m[3] === ':';
  const start = caret - m[2].length - 1 - (closed ? 1 : 0);
  if (inUrl(before.slice(0, start)) || inCodeText(before.slice(0, start))) return undefined;
  return { start, query: m[2], closed };
}

// the word the ":" ends is a URL's ("https://…", "www.…")
function inUrl(before: string): boolean {
  const word = /\S*$/.exec(before)?.[0] ?? '';
  return word.includes('://') || /^www\./i.test(word);
}

/** Plain text (markdown) ending inside code: a "```" block that's open, or an odd number of "`" on its last line. */
export function inCodeText(before: string): boolean {
  const lines = before.split('\n');
  const last = lines.pop() ?? '';
  const fences = lines.filter((l) => /^\s*```/.test(l)).length;
  if (fences % 2 === 1) return true;
  return (last.match(/`/g)?.length ?? 0) % 2 === 1;
}

/** `emoji` in place of the ":name" (or ":name:") from `start` to the caret, the caret after it. */
export function insertEmojiAt(text: string, start: number, caret: number, emoji: string): TextEdit {
  return { text: text.slice(0, start) + emoji + text.slice(caret), caret: start + emoji.length };
}

/** The ":name" the suggestions are for, from what's been asked: the newest matches while they're for it, or for
 *  what it started as (shown until the newer ones come, so the strip doesn't blink as each letter's typed). */
export function suggestionsFor<T>(query: string, given: { query: string; items: T[] } | undefined): T[] {
  if (!given) return [];
  const q = query.toLowerCase();
  const g = given.query.toLowerCase();
  return q === g || q.startsWith(g) ? given.items : [];
}

/**
 * Where a strip of suggestions goes along the text box, from the left of the box the composer draws it in: under its
 * ":" (`anchor`, less `inset`, so the first emoji sits over it), kept inside the box (`width` wide, `box` wide).
 */
export function stripLeft(anchor: number, inset: number, width: number, box: number): number {
  return Math.max(0, Math.min(anchor - inset, box - width));
}
