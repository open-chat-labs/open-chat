import { beforeEach, describe, expect, test } from 'vitest';
import { WHEEL_END_MS, WheelSwipe } from './wheelSwipe';

let swipe: WheelSwipe;
let time: number;

beforeEach(() => {
  swipe = new WheelSwipe();
  time = 1000;
});

/** `count` wheel events 16ms apart; the last one's answer. */
function wheel(dx: number, dy: number, count: number, over = true): number | undefined {
  let d: number | undefined;
  for (let n = 0; n < count; n++) d = swipe.wheel(dx, dy, (time += 16), () => over);
  return d;
}

describe('WheelSwipe', () => {
  test('two fingers moving sideways over the bubble swipe the message, from rest', () => {
    expect(wheel(-5, 1, 5)).toBeUndefined();
    expect(wheel(-5, 1, 1)).toBe(0);
    expect(wheel(-5, 1, 4)).toBe(20);
  });

  test('a gesture started beside the bubble never swipes, even once a bubble is under the pointer', () => {
    expect(wheel(-10, 0, 5, false)).toBeUndefined();
    expect(wheel(-10, 0, 20, true)).toBeUndefined();
  });

  test('a scroll that drifts sideways stays a scroll', () => {
    expect(wheel(2, 8, 10)).toBeUndefined();
    expect(wheel(-10, 0, 20)).toBeUndefined();
  });

  test('a diagonal movement is a scroll', () => {
    expect(wheel(-6, 5, 40)).toBeUndefined();
  });

  test('after a pause the next gesture is decided afresh', () => {
    wheel(0, 10, 10);
    time += WHEEL_END_MS;
    expect(wheel(-10, 0, 5)).toBe(20);
  });

  test('once let go, the rest of the gesture swipes nothing', () => {
    wheel(-10, 0, 5);
    swipe.end();
    expect(wheel(-10, 0, 20)).toBeUndefined();
  });
});
