import { describe, expect, test } from 'vitest';
import { atStartEdge, backProgress, backRelease, EDGE_SWIPE } from './edgeSwipe';

describe('the back swipe from the edge', () => {
  test('starts within EDGE_SWIPE px of the inline start edge: the left, or the right in RTL', () => {
    expect(atStartEdge(EDGE_SWIPE, 400, false)).toBe(true);
    expect(atStartEdge(EDGE_SWIPE + 1, 400, false)).toBe(false);
    expect(atStartEdge(400 - EDGE_SWIPE, 400, true)).toBe(true);
    expect(atStartEdge(4, 400, true)).toBe(false);
  });

  test('follows the finger towards the inline end, and no further than the width', () => {
    expect(backProgress(100, 400, false)).toBe(0.25);
    expect(backProgress(-100, 400, true)).toBe(0.25);
    expect(backProgress(-30, 400, false)).toBe(0);
    expect(backProgress(600, 400, false)).toBe(1);
  });

  test('goes back past half the width, or on a flick towards the inline end', () => {
    expect(backRelease(210, 400, 0, false)).toBe(true);
    expect(backRelease(190, 400, 0, false)).toBe(false);
    expect(backRelease(60, 400, 0.8, false)).toBe(true);
    expect(backRelease(-60, 400, -0.8, true)).toBe(true);
    // a tap's jitter isn't a flick
    expect(backRelease(10, 400, 0.8, false)).toBe(false);
  });

  test('a flick back towards the edge stays, however far it went', () => {
    expect(backRelease(300, 400, -0.8, false)).toBe(false);
    expect(backRelease(-300, 400, 0.8, true)).toBe(false);
  });
});
