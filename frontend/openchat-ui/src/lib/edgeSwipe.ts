// The back swipe from the window's inline start edge (iOS's, native design notes §2): a touch drag starting within
// EDGE_SWIPE px of the left edge (the right in RTL) drags the top screen off towards the other side, over the one under
// it, and goes back if let go past BACK_FRACTION of the width or flicked that way; otherwise it springs back. The edge
// belongs to it, or to the platform's own (Android's system back, a browser's), so a message's swipe doesn't start
// there (MessageGroup). Pure, so the shell only feeds it pointer positions.

/** How close to the window's inline start edge a drag has to start to be the back swipe (px). */
export const EDGE_SWIPE = 16;
/** The share of the width a back swipe goes past to go back on release. */
export const BACK_FRACTION = 0.5;
/** A release faster than this (px/ms) towards the inline end is a flick, which goes back. */
export const FLICK_VELOCITY = 0.35;
/** A flick has to have moved at least this far, so a tap's jitter isn't one. */
export const FLICK_MIN_DISTANCE = 24;

/** Whether a drag starting at `x` px across a window `width` wide starts at its inline start edge. */
export function atStartEdge(x: number, width: number, rtl: boolean): boolean {
  return rtl ? x >= width - EDGE_SWIPE : x <= EDGE_SWIPE;
}

/** How far along going back is (0–1) for a drag `dx` px across (rightwards positive) a window `width` wide. */
export function backProgress(dx: number, width: number, rtl: boolean): number {
  if (width <= 0) return 0;
  return Math.min(1, Math.max(0, (rtl ? -dx : dx) / width));
}

/** Whether letting go goes back: a drag `dx` px across a window `width` wide, moving at `velocity` px/ms
 *  (rightwards positive). A flick back towards the edge stays, however far it went. */
export function backRelease(dx: number, width: number, velocity: number, rtl: boolean): boolean {
  const along = rtl ? -dx : dx;
  const speed = rtl ? -velocity : velocity;
  if (speed < -FLICK_VELOCITY) return false;
  if (along > width * BACK_FRACTION) return true;
  return speed > FLICK_VELOCITY && along > FLICK_MIN_DISTANCE;
}
