// MediaViewer with a mouse: whether a press on the media is a click, which hides or shows the chrome, or a drag, and
// whether the pointer has really moved since. A click jitters by a pixel or two, and that mustn't bring the chrome
// back as it hides. Pure: the viewer feeds it positions.
import type { Point } from './imageGesture';

/** How far (px) the pointer may stray from a press, or from the click that ended it, and still count as there. */
export const PRESS_SLOP = 4;

export class MediaPress {
  /** Where the press, then its click, was; undefined once the pointer has moved off, or before any press. */
  #at: Point | undefined;

  /** The mouse goes down on the media. */
  down(p: Point): void {
    this.#at = p;
  }

  /** Whether the pointer, now at `p`, is still where it pressed or clicked. Once it has left, coming back doesn't count. */
  resting(p: Point): boolean {
    if (this.#at && Math.hypot(p.x - this.#at.x, p.y - this.#at.y) > PRESS_SLOP) this.#at = undefined;
    return this.#at !== undefined;
  }

  /** The press ended in a click event at `p`: whether it was a click and not a drag. The pointer rests there from now on. */
  click(p: Point): boolean {
    if (!this.resting(p)) return false;
    this.#at = p;
    return true;
  }

  /** The chrome came back some other way: any movement counts again. */
  clear(): void {
    this.#at = undefined;
  }
}
