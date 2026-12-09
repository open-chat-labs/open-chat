import { describe, expect, test } from 'vitest';
import { platePlace } from './tabPlate';

// a 300px bar (padding box) with 4px padding, three 96px tabs 2px apart: left edges at 4, 102, 200
describe('platePlace', () => {
  test("left to right, is the tab's offset from the left edge", () => {
    expect(platePlace({ offsetLeft: 4, offsetWidth: 96 }, 300, false)).toEqual({ start: 4, width: 96 });
    expect(platePlace({ offsetLeft: 200, offsetWidth: 96 }, 300, false)).toEqual({ start: 200, width: 96 });
  });

  test("right to left, is the tab's offset from the right edge", () => {
    // the first tab sits at the right: its box at 200..296, 4px in from the right
    expect(platePlace({ offsetLeft: 200, offsetWidth: 96 }, 300, true)).toEqual({ start: 4, width: 96 });
    // the last tab sits at the left
    expect(platePlace({ offsetLeft: 4, offsetWidth: 96 }, 300, true)).toEqual({ start: 200, width: 96 });
  });

  test('the middle tab is as far from either start', () => {
    expect(platePlace({ offsetLeft: 102, offsetWidth: 96 }, 300, true)).toEqual(platePlace({ offsetLeft: 102, offsetWidth: 96 }, 300, false));
  });

  test('a tab with no width has no place', () => {
    expect(platePlace({ offsetLeft: 0, offsetWidth: 0 }, 0, false)).toBeNull();
    expect(platePlace({ offsetLeft: 0, offsetWidth: 0 }, 300, true)).toBeNull();
  });
});
