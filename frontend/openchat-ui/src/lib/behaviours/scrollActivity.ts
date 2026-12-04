// Scrollbars show only while their area scrolls or is hovered (global.css, #10896). This marks a scroller that is
// scrolling with [data-scrolling] and clears the mark once it has been still for SCROLL_IDLE_MS; the CSS then fades
// the thumb out.
//
// Scroll events are hot, so: one passive, capturing listener on the document serves every scroller (the page's too),
// no layout is read, the mark is written once per burst of scrolling, and each scroller has at most one timer, which
// rather than being reset on every event re-arms itself for what's left of the idle time when it fires.

export const SCROLL_IDLE_MS = 800;
export const SCROLLING_ATTR = 'data-scrolling';

export interface ScrollActivityDeps<T extends object> {
  mark(target: T): void;
  unmark(target: T): void;
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
}

/** Returns the handler for a scroll of `target`: marks it, and unmarks it `idleMs` after its last scroll. */
export function scrollActivity<T extends object>(
  deps: ScrollActivityDeps<T>,
  idleMs: number = SCROLL_IDLE_MS,
): (target: T) => void {
  // the time of the last scroll of each scroller that is marked; a scroller has an entry only while it is
  const lastScroll = new WeakMap<T, number>();

  function settle(target: T) {
    const still = deps.now() - (lastScroll.get(target) ?? 0);
    if (still >= idleMs) {
      lastScroll.delete(target);
      deps.unmark(target);
    } else {
      deps.setTimeout(() => settle(target), idleMs - still);
    }
  }

  return function scrolled(target: T) {
    const marked = lastScroll.has(target);
    lastScroll.set(target, deps.now());
    if (marked) return;
    deps.mark(target);
    deps.setTimeout(() => settle(target), idleMs);
  };
}

let installed = false;

/**
 * Installs the page's scroll listener, once (idempotent, SSR-safe). A host that shows scrollbars calls it; without
 * it a thumb shows only while hovered.
 */
export function installScrollActivity(): void {
  if (typeof document === 'undefined') return;
  if (installed) return;
  installed = true;

  const scrolled = scrollActivity<Element>({
    mark: (el) => el.setAttribute(SCROLLING_ATTR, ''),
    unmark: (el) => el.removeAttribute(SCROLLING_ATTR),
    now: () => performance.now(),
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  });

  document.addEventListener(
    'scroll',
    (e) => {
      // the page's own scroll is the document's: its scrollbar is the root element's
      const target = e.target === document ? (document.scrollingElement ?? document.documentElement) : e.target;
      if (target instanceof Element) scrolled(target);
    },
    { capture: true, passive: true },
  );
}
