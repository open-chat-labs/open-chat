// A message's swipe by trackpad (MessageGroup): two fingers moving sideways over its bubble. The same fingers scroll
// the chat, and never quite straight, so a gesture has to be clearly sideways to be a swipe, and what it is gets
// decided once: a scroll that drifts sideways later stays a scroll.

/** A pause this long (ms) in the wheel events ends the gesture: they have no end of their own. */
export const WHEEL_END_MS = 140;
/** How far sideways (px) a gesture has to go to be a swipe. */
export const WHEEL_SWIPE_START = 30;
/** How far up or down (px) makes it a scroll. */
export const WHEEL_SCROLL_START = 10;
/** A swipe goes at least this many times as far sideways as up or down. */
export const WHEEL_SWIPE_RATIO = 2;

export class WheelSwipe {
  #state: 'undecided' | 'swipe' | 'scroll' = 'scroll';
  #x = 0;
  #y = 0;
  #last = -Infinity;

  /**
   * A wheel event at `time` (ms). `overBubble` is asked only as a gesture starts: one started beside the bubble is
   * never a swipe. Returns how far the message has been swiped (px, rightwards positive), undefined if it isn't.
   */
  wheel(deltaX: number, deltaY: number, time: number, overBubble: () => boolean): number | undefined {
    if (time - this.#last > WHEEL_END_MS) {
      this.#x = this.#y = 0;
      this.#state = overBubble() ? 'undecided' : 'scroll';
    }
    this.#last = time;
    if (this.#state === 'scroll') return undefined;
    this.#x -= deltaX;
    this.#y += deltaY;
    if (this.#state === 'undecided') {
      const x = Math.abs(this.#x), y = Math.abs(this.#y);
      const sideways = x >= y * WHEEL_SWIPE_RATIO;
      if (sideways && x >= WHEEL_SWIPE_START) {
        this.#state = 'swipe';
        // the message starts from rest, not from the distance it took to decide
        this.#x = 0;
      } else if (!sideways && y >= WHEEL_SCROLL_START) this.#state = 'scroll';
    }
    return this.#state === 'swipe' ? this.#x : undefined;
  }

  /** The swipe was let go: the rest of its gesture (late events, momentum) starts no other. */
  end(): void {
    this.#state = 'scroll';
  }
}

/** The one trackpad's gesture, shared by every message: a scroll moves others under the pointer as it goes. */
export const wheelSwipe = new WheelSwipe();
