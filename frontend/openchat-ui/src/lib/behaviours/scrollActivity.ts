// Scrollbars show only while their area is scrolled by the user or hovered (global.css, #10896). The CSS can't tell
// a scroller from any other element, and showing the thumb on every hovered element made whole subtrees recalc
// their style on each pointer move, so the marks go on scrollers only:
// - [data-scroller]: an element found to scroll, kept: it carries the thumb's fade;
// - [data-scroll-hover]: the scrollers under the pointer (the page's own, the root's, never: the pointer is always
//   over it);
// - [data-scrolling]: a scroller the user is scrolling, cleared SCROLL_IDLE_MS after its last scroll.
// A scroller is marked scrolling only by a scroll within INPUT_RECENT_MS of a wheel, touch, scroll key or pointer
// press (on the bar, say), so the app's own scrolls (opening a chat, following new messages) don't flash the thumb.
// Once marked, every scroll keeps the mark, so smooth and momentum scrolling and a held drag of the bar keep it
// showing (and the pointer is over the bar while it drags, so the hover mark shows it too).
//
// Scroll and pointer events are hot, so: one passive, capturing listener per event type on the document; no layout
// reads (whether an element scrolls is its computed overflow, read once per element and cached); a mark is written
// only when it changes; each scroller has at most one timer, which re-arms for what's left of the idle time when it
// fires rather than being reset on every event.

export const SCROLL_IDLE_MS = 800;
export const INPUT_RECENT_MS = 500;
export const SCROLLER_ATTR = 'data-scroller';
export const SCROLLING_ATTR = 'data-scrolling';
export const SCROLL_HOVER_ATTR = 'data-scroll-hover';

/** The keys that scroll the focused or hovered area. */
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

export function isScrollKey(key: string): boolean {
  return SCROLL_KEYS.has(key);
}

export interface ScrollActivityDeps<T extends object> {
  mark(target: T): void;
  unmark(target: T): void;
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
}

export interface ScrollActivity<T extends object> {
  /** A scroll of `target`: marks it if the user is scrolling, and unmarks it `idleMs` after its last scroll. */
  scrolled(target: T): void;
  /** A wheel, touch, scroll key or pointer press: scrolls in the next `INPUT_RECENT_MS` are the user's. */
  input(): void;
}

export function scrollActivity<T extends object>(
  deps: ScrollActivityDeps<T>,
  idleMs: number = SCROLL_IDLE_MS,
  inputMs: number = INPUT_RECENT_MS,
): ScrollActivity<T> {
  // the time of the last scroll of each scroller that is marked; a scroller has an entry only while it is
  const lastScroll = new WeakMap<T, number>();
  let lastInput = -Infinity;

  function settle(target: T) {
    const still = deps.now() - (lastScroll.get(target) ?? 0);
    if (still >= idleMs) {
      lastScroll.delete(target);
      deps.unmark(target);
    } else {
      deps.setTimeout(() => settle(target), idleMs - still);
    }
  }

  return {
    scrolled(target) {
      const now = deps.now();
      const marked = lastScroll.has(target);
      // an already marked scroller keeps its mark through the tail of a user's scroll (smooth or momentum
      // scrolling outlasts the input that started it); an unmarked one is marked only by the user's scroll
      if (!marked && now - lastInput > inputMs) return;
      lastScroll.set(target, now);
      if (marked) return;
      deps.mark(target);
      deps.setTimeout(() => settle(target), idleMs);
    },
    input() {
      lastInput = deps.now();
    },
  };
}

export interface HoverDeps<T extends object> {
  parent(node: T): T | null;
  /** Whether `node` is a scroll container (read once per node, then cached). */
  scrolls(node: T): boolean;
  /** Nodes whose own scrollbar never shows on hover (the root and body, which the pointer is always over). */
  skip(node: T): boolean;
  mark(scroller: T): void;
  unmark(scroller: T): void;
}

/** Tracks the scrollers under the pointer: `over(target)` for the element the pointer is now over (null when it
 * leaves the page) marks the scrollers above it and unmarks those it has left. */
export function scrollHover<T extends object>(deps: HoverDeps<T>): { over(target: T | null): void } {
  const scrollsCache = new WeakMap<T, boolean>();
  let current: T[] = [];

  function scrolls(node: T): boolean {
    let s = scrollsCache.get(node);
    if (s === undefined) {
      s = deps.scrolls(node);
      scrollsCache.set(node, s);
    }
    return s;
  }

  return {
    over(target) {
      const next: T[] = [];
      for (let n = target; n; n = deps.parent(n)) {
        if (!deps.skip(n) && scrolls(n)) next.push(n);
      }
      for (const s of current) if (!next.includes(s)) deps.unmark(s);
      for (const s of next) if (!current.includes(s)) deps.mark(s);
      current = next;
    },
  };
}

let installed = false;

/**
 * Installs the page's scroll and pointer listeners, once (idempotent, SSR-safe). A host that shows scrollbars calls
 * it; without it no thumb shows.
 */
export function installScrollActivity(): void {
  if (typeof document === 'undefined') return;
  if (installed) return;
  installed = true;

  const root = document.documentElement;
  const scroller = (el: Element) => {
    if (!el.hasAttribute(SCROLLER_ATTR)) el.setAttribute(SCROLLER_ATTR, '');
  };

  const activity = scrollActivity<Element>({
    mark: (el) => (scroller(el), el.setAttribute(SCROLLING_ATTR, '')),
    unmark: (el) => el.removeAttribute(SCROLLING_ATTR),
    now: () => performance.now(),
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  });

  const hover = scrollHover<Element>({
    parent: (el) => el.parentElement,
    scrolls: (el) => {
      const cs = getComputedStyle(el);
      return /auto|scroll|overlay/.test(cs.overflowY) || /auto|scroll|overlay/.test(cs.overflowX);
    },
    skip: (el) => el === root || el === document.body,
    mark: (el) => (scroller(el), el.setAttribute(SCROLL_HOVER_ATTR, '')),
    unmark: (el) => el.removeAttribute(SCROLL_HOVER_ATTR),
  });

  const opts: AddEventListenerOptions = { capture: true, passive: true };
  const input = () => activity.input();
  document.addEventListener(
    'scroll',
    (e) => {
      // the page's own scroll is the document's: its scrollbar is the root element's
      const target = e.target === document ? (document.scrollingElement ?? root) : e.target;
      if (target instanceof Element) activity.scrolled(target);
    },
    opts,
  );
  document.addEventListener('wheel', input, opts);
  document.addEventListener('touchmove', input, opts);
  document.addEventListener('keydown', (e) => isScrollKey(e.key) && activity.input(), opts);
  document.addEventListener('pointerdown', input, opts);
  document.addEventListener(
    'pointerover',
    (e) => {
      if (e.pointerType !== 'touch' && e.target instanceof Element) hover.over(e.target);
    },
    opts,
  );
  document.addEventListener(
    'pointerout',
    (e) => {
      // out of the window
      if (e.relatedTarget === null) hover.over(null);
    },
    opts,
  );
}
