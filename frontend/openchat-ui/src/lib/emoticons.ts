// Text emoticons typed in a text field ("<3", ":)") turned into emoji as they're finished: the table, when one counts,
// and the edit that puts the emoji in (and the one that takes it back out).

import { inCodeText } from './emojiQuery';
import type { TextEdit } from './textEdit';

/**
 * The emoticons turned into emoji, as typed (case counts: ":D" but not ":d"). Left out as too likely to be meant as
 * text: "B)" (a list's "A) … B) …", "plan B)") and "^^" ("see above ^^").
 */
export const EMOTICONS: Readonly<Record<string, string>> = {
  '<3': '❤️',
  '</3': '💔',
  ':)': '🙂',
  ':-)': '🙂',
  ':(': '🙁',
  ':-(': '🙁',
  ';)': '😉',
  ';-)': '😉',
  ':D': '😄',
  ':-D': '😄',
  ':P': '😛',
  ':-P': '😛',
  ':p': '😛',
  ':O': '😮',
  ':o': '😮',
  ":'(": '😢',
  // the same, with a typographic apostrophe (a keyboard's or an OS's smart quotes)
  ':’(': '😢',
  ':|': '😐',
  ':*': '😘',
  xD: '😆',
  XD: '😆',
  'o/': '👋',
};

/** A character typed after an emoticon that finishes it: a space (any whitespace) or ". , ! ?". Not ":" or ")"
 *  (":):", ":))"), nor ">" ("<3>"): those make it part of something longer. */
export function endsEmoticon(typed: string): boolean {
  return /^(\s|[.,!?])$/u.test(typed);
}

/** An emoticon in the text: where it starts and ends, and its emoji. */
export interface EmoticonAt {
  start: number;
  end: number;
  emoticon: string;
  emoji: string;
}

/**
 * The emoticon that ends at `end`, if there's one: a whole word of its own (whitespace or the text's start before it,
 * so none mid-word or in a URL, "https://x.com/:)"), not in code (`inCode`: the host knows, as a rich-text editor
 * does; in plain text, inside a "`" span or a "```" block that's open).
 */
export function emoticonAt(text: string, end: number, inCode = false): EmoticonAt | undefined {
  if (inCode) return undefined;
  const before = text.slice(0, end);
  const word = /\S+$/u.exec(before)?.[0];
  if (word === undefined) return undefined;
  const emoji = Object.prototype.hasOwnProperty.call(EMOTICONS, word) ? EMOTICONS[word] : undefined;
  if (emoji === undefined) return undefined;
  const start = end - word.length;
  if (inCodeText(before.slice(0, start))) return undefined;
  return { start, end, emoticon: word, emoji };
}

/** An emoticon turned into its emoji: the text and caret after, and what to take it back to (`revertEmoticon`). */
export interface EmoticonReplaced extends TextEdit {
  start: number;
  emoticon: string;
  emoji: string;
}

/**
 * The emoticon just finished at the caret turned into its emoji: `typed` characters (the one that finished it, or none
 * for Enter) are before the caret, the emoticon before them. None where it isn't one (`emoticonAt`), or where one was
 * taken back at its start (`kept`).
 */
export function replaceEmoticon(
  text: string,
  caret: number,
  typed: number,
  kept: readonly number[] = [],
): EmoticonReplaced | undefined {
  const at = emoticonAt(text, caret - typed);
  if (at === undefined || kept.includes(at.start)) return undefined;
  return {
    text: text.slice(0, at.start) + at.emoji + text.slice(at.end),
    caret: caret - at.emoticon.length + at.emoji.length,
    start: at.start,
    emoticon: at.emoticon,
    emoji: at.emoji,
  };
}

/** The emoticon back in the emoji's place, as it was typed (the caret after what followed it). */
export function revertEmoticon(r: EmoticonReplaced): TextEdit {
  return {
    text: r.text.slice(0, r.start) + r.emoticon + r.text.slice(r.start + r.emoji.length),
    caret: r.caret - r.emoji.length + r.emoticon.length,
  };
}

/**
 * Where the emoticons taken back start, after the text changed from `before` to `after` (one edit: what's between
 * their common start and end was replaced): the ones after the edit move with it, the ones it touched go.
 */
export function moveKept(kept: readonly number[], before: string, after: string): number[] {
  if (kept.length === 0 || before === after) return [...kept];
  let head = 0;
  const most = Math.min(before.length, after.length);
  while (head < most && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < most - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  const cut = before.length - tail;
  const shift = after.length - before.length;
  return kept.flatMap((at) => (at < head ? [at] : at >= cut ? [at + shift] : []));
}

/** A key that takes back an emoticon just turned into emoji: Backspace, or undo (Ctrl/⌘+Z). */
export function undoesEmoticon(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): boolean {
  if (e.key === 'Backspace') return !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
  return (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'z';
}
