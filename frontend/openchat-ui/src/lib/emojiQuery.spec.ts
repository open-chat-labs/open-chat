import { describe, expect, test } from 'vitest';
import { emojiQueryAt, inCodeText, insertEmojiAt, stripLeft, suggestionsFor } from './emojiQuery';

const at = (text: string, inCode = false) => emojiQueryAt(text, text.length, inCode);

describe('the ":name" being typed', () => {
  test('is what follows a ":" at the start or after a space or punctuation, up to the caret', () => {
    expect(at(':thu')).toEqual({ start: 0, query: 'thu', closed: false });
    expect(at('hi :thu')).toEqual({ start: 3, query: 'thu', closed: false });
    expect(at('hi\n:thu')).toEqual({ start: 3, query: 'thu', closed: false });
    expect(at('(:thu')).toEqual({ start: 1, query: 'thu', closed: false });
    expect(at('ok🙂:thu')).toEqual({ start: 4, query: 'thu', closed: false });
    // the caret mid-name: what's before it
    expect(emojiQueryAt('hi :thumbsup', 6)).toEqual({ start: 3, query: 'th', closed: false });
  });

  test('takes a custom emoji\'s name, with "_" and "-" in it', () => {
    expect(at(':popular_blob-dance')).toEqual({ start: 0, query: 'popular_blob-dance', closed: false });
  });

  test('needs two characters, and not more than 32', () => {
    expect(at(':t')).toBeUndefined();
    expect(at(':D')).toBeUndefined();
    expect(at(':th')).toEqual({ start: 0, query: 'th', closed: false });
    expect(at(`:${'a'.repeat(32)}`)?.query).toHaveLength(32);
    expect(at(`:${'a'.repeat(33)}`)).toBeUndefined();
  });

  test('is closed by a second ":"', () => {
    expect(at('hi :thumbsup:')).toEqual({ start: 3, query: 'thumbsup', closed: true });
    expect(at('hi :thumbsup: ')).toBeUndefined();
  });

  test('is none mid-word, after "::", in a time, in a URL, or for an emoticon', () => {
    expect(at('abc:de')).toBeUndefined();
    expect(at('10:30')).toBeUndefined();
    expect(at('std::vector')).toBeUndefined();
    expect(at('https://example.com')).toBeUndefined();
    expect(at('see https://example.com/(:thu')).toBeUndefined();
    expect(at('www.example.com/(:thu')).toBeUndefined();
    expect(at(':-)')).toBeUndefined();
    expect(at(': thu')).toBeUndefined();
  });

  test('is none in code', () => {
    expect(at(':thu', true)).toBeUndefined();
    expect(at('see `x :thu')).toBeUndefined();
    expect(at('see `x` :thu')).toEqual({ start: 8, query: 'thu', closed: false });
    expect(at('```\nlet x = :thu')).toBeUndefined();
    expect(at('```\ncode\n```\n:thu')).toEqual({ start: 13, query: 'thu', closed: false });
  });
});

describe('plain text ending in code', () => {
  test('is inside an open "```" block or an odd number of "`" on its line', () => {
    expect(inCodeText('a `b')).toBe(true);
    expect(inCodeText('a `b` c')).toBe(false);
    expect(inCodeText('`a\nb')).toBe(false);
    expect(inCodeText('  ```ts\nx')).toBe(true);
    expect(inCodeText('```\nx\n```\ny')).toBe(false);
  });
});

describe('an emoji picked', () => {
  test('replaces the ":name" (or ":name:") up to the caret, the caret after it', () => {
    expect(insertEmojiAt('hi :thu', 3, 7, '👍')).toEqual({ text: 'hi 👍', caret: 5 });
    expect(insertEmojiAt('hi :thumbsup: there', 3, 13, '👍')).toEqual({ text: 'hi 👍 there', caret: 5 });
  });
});

describe('the suggestions shown', () => {
  const given = { query: 'th', items: ['👍'] };

  test('are those for the ":name", or for what it started as while the newer ones come', () => {
    expect(suggestionsFor('th', given)).toEqual(['👍']);
    expect(suggestionsFor('thu', given)).toEqual(['👍']);
    expect(suggestionsFor('TH', given)).toEqual(['👍']);
  });

  test('are none for another name, or before any', () => {
    expect(suggestionsFor('t', given)).toEqual([]);
    expect(suggestionsFor('sm', given)).toEqual([]);
    expect(suggestionsFor('th', undefined)).toEqual([]);
  });
});

describe('the strip', () => {
  test('starts under the ":", kept inside the box', () => {
    expect(stripLeft(100, 10, 200, 500)).toBe(90);
    expect(stripLeft(5, 10, 200, 500)).toBe(0);
    expect(stripLeft(450, 10, 200, 500)).toBe(300);
    // a box narrower than the strip: its start
    expect(stripLeft(100, 10, 600, 500)).toBe(0);
  });
});
