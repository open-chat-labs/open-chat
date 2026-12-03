import { describe, expect, test } from 'vitest';
import { REACTION_POPOVER_GAP as GAP, REACTION_POPOVER_MARGIN as M, reactionPopoverPlace } from './reactionPopover';

const viewport = { width: 1000, height: 800 };
const size = { width: 240, height: 100 };
const chip = (left: number, top: number) => ({ left, right: left + 50, top, bottom: top + 24 });

// the popover's box inside the viewport, keeping the margin
function inside(at: { left: number; top: number }, s = size) {
  expect(at.left).toBeGreaterThanOrEqual(M);
  expect(at.top).toBeGreaterThanOrEqual(M);
  expect(at.left + s.width).toBeLessThanOrEqual(viewport.width - M);
  expect(at.top + s.height).toBeLessThanOrEqual(viewport.height - M);
}

describe('a reaction popover never leaves the viewport', () => {
  test('above its chip, at its start edge, where there is room', () => {
    expect(reactionPopoverPlace(chip(300, 400), size, viewport)).toEqual({ left: 300, top: 400 - GAP - 100 });
  });

  test('under its chip near the top', () => {
    const at = reactionPopoverPlace(chip(300, 20), size, viewport);
    expect(at.top).toBe(20 + 24 + GAP);
    inside(at);
  });

  test('pulled in from the end edge, and from the start edge when mirrored', () => {
    inside(reactionPopoverPlace(chip(950, 400), size, viewport));
    inside(reactionPopoverPlace(chip(0, 400), size, viewport, true));
  });

  test('a tall one near the top of a short viewport stays inside it', () => {
    const tall = { width: 240, height: 700 };
    inside(reactionPopoverPlace(chip(300, 60), tall, viewport), tall);
  });
});
