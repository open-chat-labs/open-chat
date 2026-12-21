import { describe, expect, test } from 'vitest';
import { ImageFingers, panSpan, pinchView, type Point, type View } from './imageGesture';

// where the image point that was under `p` in view `from` sits in view `to` (points from the image's resting centre)
const follow = (p: Point, from: View, to: View): Point => ({
  x: to.x + ((p.x - from.x) * to.z) / from.z,
  y: to.y + ((p.y - from.y) * to.z) / from.z,
});

describe('pinchView', () => {
  test('the image point under the fingers stays under them as they spread and move', () => {
    const from: View = { x: 30, y: -10, z: 1.5 };
    const to = pinchView(from, [{ x: -100, y: -40 }, { x: -60, y: -40 }], [{ x: -120, y: 0 }, { x: 0, y: 0 }], 4);
    expect(to.z).toBeCloseTo(4);
    const under = follow({ x: -80, y: -40 }, from, to);
    expect(under.x).toBeCloseTo(-60);
    expect(under.y).toBeCloseTo(0);
  });

  test('pinched in to 1x the image is back where it rests', () => {
    expect(pinchView({ x: 80, y: 40, z: 3 }, [{ x: 0, y: 0 }, { x: 300, y: 0 }], [{ x: 140, y: 0 }, { x: 160, y: 0 }], 4)).toEqual({ x: 0, y: 0, z: 1 });
  });
});

describe('panSpan', () => {
  test('an axis unlocking as the zoom grows leaves an image that rests off-centre where it is', () => {
    // an 800px viewport with 84px edges unlocks at 632px; the image rests 48px above the viewport's centre
    expect(panSpan(632, 352, 800, 84)).toEqual([0, 0]);
    const [min, max] = panSpan(634, 352, 800, 84);
    expect(min).toBeLessThanOrEqual(0);
    expect(max).toBeGreaterThanOrEqual(0);
  });

  test('a zoomed image pans until either edge is the margin in from the viewport', () => {
    expect(panSpan(1000, 400, 800, 84)).toEqual([-184, 184]);
  });
});

describe('ImageFingers', () => {
  const view: View = { x: 0, y: 0, z: 1 };

  test('a pinch going down to one finger does not move the image, whichever finger is left', () => {
    const fingers = new ImageFingers(4);
    fingers.down(1, { x: -50, y: 0 }, view);
    fingers.down(2, { x: 50, y: 0 }, view);
    const pinched = fingers.move(2, { x: 150, y: 0 })!;
    expect(pinched.z).toBeCloseTo(2);
    fingers.up(1, pinched);
    // the finger left pans from where the image is, by how far it moves
    expect(fingers.move(2, { x: 155, y: 5 })).toEqual({ x: pinched.x + 5, y: pinched.y + 5, z: pinched.z });
  });

  test('a third finger taking over from one of the first two does not change the zoom', () => {
    const fingers = new ImageFingers(4);
    fingers.down(1, { x: -30, y: 0 }, view);
    fingers.down(2, { x: 30, y: 0 }, view);
    const pinched = fingers.move(2, { x: 60, y: 0 })!;
    fingers.down(3, { x: -150, y: 300 }, pinched);
    fingers.up(2, pinched);
    const after = fingers.move(1, { x: -30, y: 0 })!;
    expect(after.z).toBeCloseTo(pinched.z);
    expect(after.x).toBeCloseTo(pinched.x);
    expect(after.y).toBeCloseTo(pinched.y);
  });

  test('a finger that is not down steers nothing', () => {
    const fingers = new ImageFingers(4);
    fingers.down(1, { x: 0, y: 0 }, view);
    expect(fingers.move(7, { x: 90, y: 90 })).toBeUndefined();
  });
});
