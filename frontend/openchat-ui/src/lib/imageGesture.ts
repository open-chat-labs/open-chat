// The fingers on a zoomable image (MediaViewer): one pans it, two pinch it. A pinch scales the image by how far apart
// the fingers have moved and keeps the point of the image under their midpoint under it, so it also pans as the hand
// moves. Whenever a finger lands or lifts, the gesture starts again from where the image is, so the image never jumps:
// not when a pinch goes down to one finger, and not when a third finger takes over from one of the first two. A pinch
// let go at (as good as) 1x goes back to where the image rests. Pure, so the viewer only feeds it pointer positions and
// applies its own pan limits to what comes back.

export type Point = { x: number; y: number };
/** Where the image is: moved `x`, `y` px from where it rests and scaled `z` times about its centre. */
export type View = { x: number; y: number; z: number };
/** How far the image may move on one axis. */
export type Span = [min: number, max: number];

/** Above this zoom the image counts as zoomed. */
export const ZOOMED_ABOVE = 1.01;

const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** The view once two fingers that were at `start` when the view was `from` have moved to `now`. Points are measured
 *  from the image's resting centre. */
export function pinchView(from: View, start: [Point, Point], now: [Point, Point], maxZoom: number): View {
  const z = Math.max(1, Math.min(maxZoom, (from.z * apart(...now)) / Math.max(1, apart(...start))));
  const k = z / from.z;
  const m0 = mid(...start), m1 = mid(...now);
  return { x: m1.x - (m0.x - from.x) * k, y: m1.y - (m0.y - from.y) * k, z };
}

/** How far an image `size` px across (as zoomed), resting with its centre `centre` px into a viewport `viewport` px
 *  across, may move on that axis: towards either side only once its edge on the other is past the line `edge` in from
 *  the viewport's, and then as far as brings that edge back to the line. So each side opens from where the image
 *  rests as the zoom grows, and nothing jumps when it does. */
export function panSpan(size: number, centre: number, viewport: number, edge: number): Span {
  return [Math.min(0, viewport - edge - size / 2 - centre), Math.max(0, edge + size / 2 - centre)];
}

export class ImageFingers {
  #maxZoom: number;
  #at = new Map<number, Point>();
  /** The view and the steering fingers when a finger last landed or lifted. */
  #from: { view: View; a: Point; b: Point | undefined } | undefined;

  constructor(maxZoom: number) {
    this.#maxZoom = maxZoom;
  }

  /** How many fingers are down. */
  get count(): number {
    return this.#at.size;
  }

  has(id: number): boolean {
    return this.#at.has(id);
  }

  /** A finger lands at `p` (from the image's resting centre), the image being at `view`. */
  down(id: number, p: Point, view: View): void {
    this.#at.set(id, p);
    this.#grip(view);
  }

  /** A finger lifts (or is cancelled), the image being at `view`. Where the image goes: back to where it rests when
   *  that ends a pinch at (as good as) 1x, otherwise nowhere. */
  up(id: number, view: View): View {
    const pinched = this.#at.size === 2;
    this.#at.delete(id);
    const to = pinched && view.z <= ZOOMED_ABOVE ? { x: 0, y: 0, z: 1 } : view;
    this.#grip(to);
    return to;
  }

  /** A finger moves: where the fingers have taken the image, before any pan limits. Nothing for a finger that isn't
   *  down. The first two fingers down steer; any others are ignored until they are among the first two. */
  move(id: number, p: Point): View | undefined {
    if (!this.#at.has(id) || !this.#from) return undefined;
    this.#at.set(id, p);
    const { view, a, b } = this.#from;
    const [a1, b1] = [...this.#at.values()];
    if (b && b1) return pinchView(view, [a, b], [a1, b1], this.#maxZoom);
    return { x: view.x + a1.x - a.x, y: view.y + a1.y - a.y, z: view.z };
  }

  #grip(view: View): void {
    const [a, b] = [...this.#at.values()];
    this.#from = a ? { view, a, b } : undefined;
  }
}
