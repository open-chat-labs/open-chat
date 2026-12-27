// What PhraseBoxes makes of what was typed or pasted into one of its boxes. Pure.

export const PHRASE_LENGTH = 12;

export interface PlacedWords {
  /** One for each box, empty where there's none yet. */
  words: string[];
  /** The box to be in next. */
  focus: number;
}

/** The phrase's words by box: the string PhraseBoxes binds has a single space between boxes, empty ones too. */
export function boxWords(value: string): string[] {
  const words = value.split(' ');
  return Array.from({ length: PHRASE_LENGTH }, (_, i) => words[i] ?? '');
}

/**
 * `text` is now what's in box `at`. One word stays there, and a space after it moves on to the next box. Several fill the
 * boxes from there on, or from the first when it's a whole phrase. Numbers, commas and line breaks around them are dropped.
 */
export function placeWords(words: string[], at: number, text: string): PlacedWords {
  const last = PHRASE_LENGTH - 1;
  const found = text.match(/\p{L}+/gu) ?? [];
  const placed = [...words];
  if (found.length < 2) {
    placed[at] = found[0] ?? '';
    return { words: placed, focus: found.length === 1 && /\s$/.test(text) ? Math.min(at + 1, last) : at };
  }
  const from = found.length >= PHRASE_LENGTH ? 0 : at;
  const fitting = found.slice(0, PHRASE_LENGTH - from);
  placed.splice(from, fitting.length, ...fitting);
  return { words: placed, focus: Math.min(from + fitting.length, last) };
}
