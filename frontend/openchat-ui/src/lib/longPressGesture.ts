// A long-press, timers only: held LONG_PRESS_MS without moving more than MOVE_TOLERANCE, or a context menu (a right
// click; Android's own long-press), fires once, and the click that ends that press is swallowed. The native kit's
// rows (`use:longPress`, native/longPress) and ReactionChips' chips (their popover) both use it.

/** How long a press is held before it opens the menu. */
export const LONG_PRESS_MS = 450;
/** How far (|dx| + |dy|, px) a press may move before it's a scroll or a swipe instead. */
export const MOVE_TOLERANCE = 10;

export class LongPressGesture {
  #fire: () => void;
  #delay: number;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #x = 0;
  #y = 0;
  /** This press opened the menu. */
  #fired = false;
  /** The next click is this press's own: swallow it. */
  #swallow = false;
  /** A pointer is down: what opens the menu now ends in a click. */
  #pressing = false;

  constructor(fire: () => void, delay: number = LONG_PRESS_MS) {
    this.#fire = fire;
    this.#delay = delay;
  }

  /** A press is down: a context menu now is its own (a touch held), not a right click or the keyboard's. */
  get pressing(): boolean {
    return this.#pressing;
  }

  /** A press starts (a primary pointer goes down). */
  down(x: number, y: number): void {
    clearTimeout(this.#timer);
    this.#fired = false;
    this.#swallow = false;
    this.#pressing = true;
    this.#x = x;
    this.#y = y;
    this.#timer = setTimeout(() => this.#trigger(), this.#delay);
  }

  /** The pointer moves: past the tolerance it's a scroll or a swipe, not a long-press. */
  move(x: number, y: number): void {
    if (Math.abs(x - this.#x) + Math.abs(y - this.#y) > MOVE_TOLERANCE) clearTimeout(this.#timer);
  }

  /** The press ends (up or cancelled): before the delay, nothing opens. */
  up(): void {
    clearTimeout(this.#timer);
    this.#pressing = false;
  }

  /** A context menu: opens the menu now, unless this press already did (Android fires one after its own delay). One
   *  from the keyboard (the Menu key, Shift+F10) or a right click ends in no click, so nothing is swallowed. */
  contextMenu(): void {
    clearTimeout(this.#timer);
    if (!(this.#pressing && this.#fired)) this.#trigger();
  }

  /** Whether a click should be swallowed: the one that ends a press that opened the menu. Answers true once. */
  takeClick(): boolean {
    const swallow = this.#swallow;
    this.#swallow = false;
    return swallow;
  }

  /** Stops a pending long-press (the row is going away). */
  dispose(): void {
    clearTimeout(this.#timer);
  }

  #trigger(): void {
    this.#fired = true;
    this.#swallow = this.#pressing;
    this.#fire();
  }
}
