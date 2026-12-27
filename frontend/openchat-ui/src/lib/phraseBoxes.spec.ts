import { describe, expect, test } from 'vitest';
import { boxWords, placeWords } from './phraseBoxes';

const PHRASE = 'legal winner thank year wave sausage worth useful legal winner thank yellow';
const empty = boxWords('');

describe('placeWords', () => {
  test('a whole phrase fills every box, in order, whichever box it is pasted into and however it was written down', () => {
    const numbered = PHRASE.split(' ')
      .map((w, i) => `${i + 1}. ${w}`)
      .join('\n');
    for (const text of [PHRASE, `  ${PHRASE}\n`, numbered]) {
      expect(placeWords(empty, 4, text).words.join(' ')).toBe(PHRASE);
    }
  });

  test('part of a phrase fills the boxes from where it is pasted, and leaves the others', () => {
    const { words, focus } = placeWords(boxWords('legal'), 1, 'winner thank');
    expect(words.join(' ').trim()).toBe('legal winner thank');
    expect(focus).toBe(3);
  });

  test('a word stays in its box, and a space moves on without changing the next one', () => {
    const words = boxWords('legal  thank');
    expect(placeWords(words, 1, 'winner')).toEqual({ words: boxWords('legal winner thank'), focus: 1 });
    expect(placeWords(words, 1, 'winner ')).toEqual({ words: boxWords('legal winner thank'), focus: 2 });
    expect(placeWords(words, 1, ' ')).toEqual({ words, focus: 1 });
  });
});
