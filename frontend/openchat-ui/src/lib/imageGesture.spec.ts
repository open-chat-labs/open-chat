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

  test('crossing 1x during a pinch does not move the image', () => {
    // two fingers 100px apart at 1x, the hand since moved 40px to the right
    const at = (apart: number): View =>
      pinchView({ x: 0, y: 0, z: 1 }, [{ x: -50, y: 0 }, { x: 50, y: 0 }], [{ x: 40 - apart / 2, y: 0 }, { x: 40 + apart / 2, y: 0 }], 4);
    // a pixel of spread at a time, from pinched in past 1x to well past where the image counts as zoomed
    for (let apart = 98; apart < 106; apart++) expect(Math.abs(at(apart + 1).x - at(apart).x)).toBeLessThan(1);
  });
});

describe('panSpan', () => {
  // an 800px viewport with 84px edges; the image rests 48px above the viewport's centre, as the viewer's does
  test('an axis opens for panning from where the image rests, a side at a time, with no jump', () => {
    expect(panSpan(400, 352, 800, 84)).toEqual([0, 0]);
    // its near edge passes the margin at 536px, its far edge at 728px
    expect(panSpan(536, 352, 800, 84)).toEqual([0, 0]);
    expect(panSpan(538, 352, 800, 84)).toEqual([0, 1]);
    expect(panSpan(728, 352, 800, 84)).toEqual([0, 96]);
    expect(panSpan(730, 352, 800, 84)).toEqual([-1, 97]);
  });

  test('a zoomed image pans until either edge is the margin in from the viewport', () => {
    expect(panSpan(1000, 352, 800, 84)).toEqual([-136, 232]);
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
    expect(fingers.up(1, pinched)).toEqual(pinched);
    // the finger left pans from where the image is, by how far it moves
    expect(fingers.move(2, { x: 155, y: 5 })).toEqual({ x: pinched.x + 5, y: pinched.y + 5, z: pinched.z });
  });

  test('a pinch let go at (as good as) 1x goes back to where the image rests', () => {
    const fingers = new ImageFingers(4);
    fingers.down(1, { x: -50, y: 0 }, view);
    fingers.down(2, { x: 50, y: 0 }, view);
    expect(fingers.up(1, { x: 30, y: 0, z: 1.005 })).toEqual({ x: 0, y: 0, z: 1 });
  });

  test('a third finger neither steers nor, taking over from one of the first two, changes the zoom', () => {
    const fingers = new ImageFingers(4);
    fingers.down(1, { x: -30, y: 0 }, view);
    fingers.down(2, { x: 30, y: 0 }, view);
    const pinched = fingers.move(2, { x: 60, y: 0 })!;
    const same = (v: View | undefined) => {
      expect(v?.z).toBeCloseTo(pinched.z);
      expect(v?.x).toBeCloseTo(pinched.x);
      expect(v?.y).toBeCloseTo(pinched.y);
    };
    fingers.down(3, { x: -150, y: 300 }, pinched);
    same(fingers.move(3, { x: -140, y: 310 }));
    fingers.up(2, pinched);
    same(fingers.move(1, { x: -30, y: 0 }));
  });

  test('a finger that is not down steers nothing', () => {
    const fingers = new ImageFingers(4);
    fingers.down(1, { x: 0, y: 0 }, view);
    expect(fingers.move(7, { x: 90, y: 90 })).toBeUndefined();
  });
});
