import { describe, expect, test } from 'vitest';
import { composerStacked, measuresMultiLine, oneLineHeight } from './composerLayout';

describe('whether the composer is stacked', () => {
  test('inline is always one row, stacked always two', () => {
    expect(composerStacked('inline', true, 'a\nb', true)).toBe(false);
    expect(composerStacked('stacked', false, '', false)).toBe(true);
  });

  test('auto: one row while the draft fits on one line', () => {
    expect(composerStacked('auto', false, '', false)).toBe(false);
    expect(composerStacked('auto', false, 'hello', false)).toBe(false);
  });

  test('auto: stacks once the text wraps', () => {
    expect(composerStacked('auto', false, 'a long reply', true)).toBe(true);
  });

  test('auto: stacks for a line break, measured or not', () => {
    expect(composerStacked('auto', false, 'one\n', false)).toBe(true);
    expect(composerStacked('auto', false, '\n', false)).toBe(true);
  });

  test('auto: stays stacked while there is a draft, even once it fits on one line again', () => {
    expect(composerStacked('auto', true, 'short', false)).toBe(true);
    expect(composerStacked('auto', true, ' ', false)).toBe(true);
  });

  test('auto: an empty draft (sent, cleared, deleted) is one row again, whatever is measured', () => {
    expect(composerStacked('auto', true, '', false)).toBe(false);
    // the text box not shrunk yet
    expect(composerStacked('auto', true, '', true)).toBe(false);
  });
});

describe("the text box's one-line height", () => {
  test('is measured while the draft is empty', () => {
    expect(oneLineHeight(undefined, 36, true)).toBe(36);
  });

  test('is not taken from a draft', () => {
    expect(oneLineHeight(undefined, 58, false)).toBeUndefined();
    expect(oneLineHeight(36, 58, false)).toBe(36);
  });

  test('keeps the least: a box measured as it emptied, before it shrank, does not stick', () => {
    expect(oneLineHeight(36, 58, true)).toBe(36);
    expect(oneLineHeight(58, 36, true)).toBe(36);
  });

  test('ignores a box not laid out', () => {
    expect(oneLineHeight(36, 0, true)).toBe(36);
    expect(oneLineHeight(undefined, 0, true)).toBeUndefined();
  });
});

describe('whether the text box holds more than one line', () => {
  test('one line, or one with an emoji a little taller than the text, is not', () => {
    expect(measuresMultiLine(36, 36)).toBe(false);
    expect(measuresMultiLine(40, 36)).toBe(false);
  });

  test('two lines are', () => {
    expect(measuresMultiLine(58, 36)).toBe(true);
    // a bigger interface size
    expect(measuresMultiLine(66, 40)).toBe(true);
  });

  test("without a measured line, the composer's 36px row", () => {
    expect(measuresMultiLine(36, undefined)).toBe(false);
    expect(measuresMultiLine(58, undefined)).toBe(true);
  });
});
