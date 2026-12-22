import { describe, expect, test } from 'vitest';
import {
  EMOTICONS,
  emoticonAt,
  endsEmoticon,
  moveKept,
  replaceEmoticon,
  revertEmoticon,
  undoesEmoticon,
} from './emoticons';

// the text typed so far, with the caret at its end and its last character just typed
const typed = (text: string, kept: number[] = []) => replaceEmoticon(text, text.length, 1, kept);

describe('the emoticon table', () => {
  test.each([
    ['<3', '❤️'],
    ['</3', '💔'],
    [':)', '🙂'],
    [':-)', '🙂'],
    [':(', '🙁'],
    [':-(', '🙁'],
    [';)', '😉'],
    [';-)', '😉'],
    [':D', '😄'],
    [':-D', '😄'],
    [':P', '😛'],
    [':-P', '😛'],
    [':p', '😛'],
    [':O', '😮'],
    [':o', '😮'],
    [":'(", '😢'],
    [':|', '😐'],
    [':*', '😘'],
    ['xD', '😆'],
    ['XD', '😆'],
    ['o/', '👋'],
  ])('%s is %s', (emoticon, emoji) => {
    expect(EMOTICONS[emoticon]).toBe(emoji);
    expect(typed(`${emoticon} `)?.text).toBe(`${emoji} `);
  });

  test('leaves out the ones too likely to be meant as text', () => {
    expect(typed('plan B) ')).toBeUndefined();
    expect(typed('see above ^^ ')).toBeUndefined();
  });

  test('takes the case as typed', () => {
    expect(typed(':d ')).toBeUndefined();
    expect(typed('Xd ')).toBeUndefined();
  });

  test("isn't fooled by an object's own names", () => {
    expect(typed('constructor ')).toBeUndefined();
    expect(typed('__proto__ ')).toBeUndefined();
  });
});

describe('what finishes an emoticon', () => {
  test('a space or ". , ! ?"', () => {
    for (const c of [' ', '\n', '\t', '.', ',', '!', '?']) expect(endsEmoticon(c)).toBe(true);
  });

  test('not what makes it part of something longer, nor more than one character', () => {
    for (const c of [':', ')', '>', '3', 'a', '/', '-', '', '  ']) expect(endsEmoticon(c)).toBe(false);
  });
});

describe('an emoticon at the caret', () => {
  test('is a whole word: at the start, or after whitespace', () => {
    expect(emoticonAt('<3', 2)).toEqual({ start: 0, end: 2, emoticon: '<3', emoji: '❤️' });
    expect(emoticonAt('love you <3', 11)).toEqual({ start: 9, end: 11, emoticon: '<3', emoji: '❤️' });
    expect(emoticonAt('hi\n:)', 5)?.start).toBe(3);
    expect(emoticonAt('hi\t:)', 5)?.start).toBe(3);
  });

  test('is none mid-word', () => {
    expect(emoticonAt('a<3', 3)).toBeUndefined();
    expect(emoticonAt('hello:)', 7)).toBeUndefined();
    expect(emoticonAt('foo/o/', 6)).toBeUndefined();
    expect(emoticonAt('0xD', 3)).toBeUndefined();
    expect(emoticonAt('(:)', 3)).toBeUndefined();
  });

  test('is none in a URL or a path', () => {
    expect(emoticonAt('https://x.com/:)', 16)).toBeUndefined();
    expect(emoticonAt('see www.x.com/o/', 16)).toBeUndefined();
    expect(emoticonAt('cd src/o/', 9)).toBeUndefined();
  });

  test('is none as part of a longer token', () => {
    expect(emoticonAt('<3>', 3)).toBeUndefined();
    expect(emoticonAt(':):', 3)).toBeUndefined();
    expect(emoticonAt(':))', 3)).toBeUndefined();
    expect(emoticonAt('<3<3', 4)).toBeUndefined();
  });

  test('is none in code', () => {
    expect(emoticonAt('`a :)', 5)).toBeUndefined();
    expect(emoticonAt('```\nfoo :)', 10)).toBeUndefined();
    // the editor knows the caret's in code
    expect(emoticonAt(':)', 2, true)).toBeUndefined();
    // after a span or block that's closed, it counts
    expect(emoticonAt('`a` :)', 6)?.emoji).toBe('🙂');
    expect(emoticonAt('```\nfoo\n```\n:)', 14)?.emoji).toBe('🙂');
  });
});

describe('an emoticon turned into its emoji', () => {
  test('keeps what finished it, the caret after that', () => {
    expect(typed('hi :) ')).toEqual({ text: 'hi 🙂 ', caret: 6, start: 3, emoticon: ':)', emoji: '🙂' });
    expect(typed('hi :D.')?.text).toBe('hi 😄.');
    expect(typed('<3!')?.text).toBe('❤️!');
  });

  test('keeps what follows the caret', () => {
    const r = replaceEmoticon('a <3 b', 5, 1);
    expect(r?.text).toBe('a ❤️ b');
    expect(r?.caret).toBe(5);
  });

  test('with Enter, ends at the caret', () => {
    expect(replaceEmoticon('bye o/', 6, 0)?.text).toBe('bye 👋');
  });

  test('is none where it was taken back', () => {
    expect(typed('hi :) ', [3])).toBeUndefined();
    expect(typed('hi :) ', [0])?.emoji).toBe('🙂');
  });

  test('goes back to the emoticon as typed, the caret where it was', () => {
    const r = typed('hi </3 ')!;
    expect(revertEmoticon(r)).toEqual({ text: 'hi </3 ', caret: 7 });
    const mid = replaceEmoticon('a :( b', 5, 1)!;
    expect(revertEmoticon(mid)).toEqual({ text: 'a :( b', caret: 5 });
  });
});

describe('the keys that take an emoticon back', () => {
  const key = (k: string, mods: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey', boolean>> = {}) =>
    undoesEmoticon({ key: k, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });

  test('Backspace, and Ctrl or ⌘ + Z', () => {
    expect(key('Backspace')).toBe(true);
    expect(key('z', { ctrlKey: true })).toBe(true);
    expect(key('z', { metaKey: true })).toBe(true);
    expect(key('Z', { metaKey: true })).toBe(true);
  });

  test('not redo, a word delete or a plain "z"', () => {
    expect(key('z', { metaKey: true, shiftKey: true })).toBe(false);
    expect(key('Backspace', { altKey: true })).toBe(false);
    expect(key('Backspace', { metaKey: true })).toBe(false);
    expect(key('z')).toBe(false);
  });
});

describe('the emoticons taken back, as the text changes', () => {
  test('stay where an edit after them leaves them', () => {
    expect(moveKept([0], '<3 ', '<3')).toEqual([0]);
    expect(moveKept([0], '<3', '<3 more')).toEqual([0]);
  });

  test('move with an edit before them', () => {
    expect(moveKept([3], 'hi <3 ', 'oh hi <3 ')).toEqual([6]);
    expect(moveKept([3], 'hi <3 ', 'h <3 ')).toEqual([2]);
    expect(moveKept([0], '<3', 'x<3')).toEqual([1]);
  });

  test('go with an edit over them (emptied, or the emoticon deleted)', () => {
    expect(moveKept([3], 'ok <3 ', '')).toEqual([]);
    expect(moveKept([3], 'ok <3 ', 'ok ')).toEqual([]);
    expect(moveKept([3], 'hi <3 ', 'ok :) ')).toEqual([]);
  });

  test("a new one where an old one was isn't kept", () => {
    const kept = moveKept([3], 'hi <3 ', '');
    expect(typed('ok :) ', kept)?.emoji).toBe('🙂');
  });
});
