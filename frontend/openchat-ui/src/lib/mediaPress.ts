// MediaViewer with a mouse: whether a press on the media is a click, which hides or shows the chrome, or a drag, and
// whether the pointer has really moved since. A click jitters by a pixel or two, and that mustn't bring the chrome
// back as it hides, nor may a hand still settling. Pure: the viewer feeds it positions.
import type { Point } from './imageGesture';

/** How far (px) a press may stray and still be a click, not a drag. */
export const PRESS_SLOP = 4;
/** How far (px) the pointer may stray from a click and still count as resting there: more, as the hand is often moving. */
export const CLICK_SLOP = 12;

export class MediaPress {
  /** Where the press, then its click, was; undefined once the pointer has moved off, or before any press. */
  #at: Point | undefined;
  #slop = PRESS_SLOP;

  /** The mouse goes down on the media. */
  down(p: Point): void {
    this.#at = p;
    this.#slop = PRESS_SLOP;
  }

  /** Whether the pointer, now at `p`, is still where it pressed or clicked. Once it has left, coming back doesn't count. */
  resting(p: Point): boolean {
    if (this.#at && Math.hypot(p.x - this.#at.x, p.y - this.#at.y) > this.#slop) this.#at = undefined;
    return this.#at !== undefined;
  }

  /** The press ended in a click event at `p`: whether it was a click and not a drag. The pointer rests there from now on. */
  click(p: Point): boolean {
    if (!this.resting(p)) return false;
    this.#at = p;
    this.#slop = CLICK_SLOP;
    return true;
  }

  /** The chrome came back some other way: any movement counts again. */
  clear(): void {
    this.#at = undefined;
  }
}
