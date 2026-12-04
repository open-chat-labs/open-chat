import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { INPUT_RECENT_MS, SCROLL_IDLE_MS, isScrollKey, scrollActivity, scrollHover } from './scrollActivity';

type Scroller = { name: string };

function setup() {
  const marked = new Set<Scroller>();
  const calls = { mark: 0, unmark: 0, timers: 0 };
  const activity = scrollActivity<Scroller>({
    mark: (s) => (calls.mark++, marked.add(s)),
    unmark: (s) => (calls.unmark++, marked.delete(s)),
    now: () => Date.now(),
    setTimeout: (fn, ms) => (calls.timers++, setTimeout(fn, ms)),
  });
  // a scroll the user makes: their input, then the scroll it causes
  const userScrolled = (s: Scroller) => (activity.input(), activity.scrolled(s));
  return { activity, userScrolled, marked, calls };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('scrollActivity', () => {
  test("a user's scroll marks the scroller, and the mark clears once it has been still for the idle time", () => {
    const { userScrolled, marked } = setup();
    const list = { name: 'list' };
    userScrolled(list);
    expect(marked.has(list)).toBe(true);
    vi.advanceTimersByTime(SCROLL_IDLE_MS - 1);
    expect(marked.has(list)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(marked.has(list)).toBe(false);
  });

  test("the app's own scroll (no recent input) doesn't mark the scroller", () => {
    const { activity, marked, calls } = setup();
    const list = { name: 'list' };
    activity.scrolled(list);
    expect(marked.has(list)).toBe(false);
    // input long enough ago doesn't count either
    activity.input();
    vi.advanceTimersByTime(INPUT_RECENT_MS + 1);
    activity.scrolled(list);
    expect(marked.has(list)).toBe(false);
    expect(calls.mark).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  test('a scroll within the input window after an input marks the scroller', () => {
    const { activity, marked } = setup();
    const list = { name: 'list' };
    activity.input();
    vi.advanceTimersByTime(INPUT_RECENT_MS);
    activity.scrolled(list);
    expect(marked.has(list)).toBe(true);
  });

  test('once marked, scrolls without input (momentum, smooth scrolling) keep the mark', () => {
    const { activity, userScrolled, marked } = setup();
    const list = { name: 'list' };
    userScrolled(list);
    for (let i = 0; i < 10; i++) {
      vi.advanceTimersByTime(300);
      activity.scrolled(list);
    }
    vi.advanceTimersByTime(SCROLL_IDLE_MS - 1);
    expect(marked.has(list)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(marked.has(list)).toBe(false);
  });

  test('a burst of scroll events writes the mark once and keeps one timer, not one per event', () => {
    const { activity, userScrolled, calls } = setup();
    const list = { name: 'list' };
    userScrolled(list);
    for (let i = 0; i < 60; i++) {
      activity.scrolled(list);
      vi.advanceTimersByTime(16);
    }
    expect(calls.mark).toBe(1);
    expect(vi.getTimerCount()).toBe(1);
    vi.runAllTimers();
    expect(calls.unmark).toBe(1);
    // ~1s of scrolling at 60fps, then 0.8s still: a couple of re-arms, not sixty timers
    expect(calls.timers).toBeLessThanOrEqual(3);
  });

  test('each scroller has its own mark and timer', () => {
    const { userScrolled, marked } = setup();
    const list = { name: 'list' };
    const panel = { name: 'panel' };
    userScrolled(list);
    vi.advanceTimersByTime(500);
    userScrolled(panel);
    expect(vi.getTimerCount()).toBe(2);
    vi.advanceTimersByTime(300);
    expect(marked.has(list)).toBe(false);
    expect(marked.has(panel)).toBe(true);
    vi.advanceTimersByTime(500);
    expect(marked.has(panel)).toBe(false);
  });

  test('a scroller scrolled again after its mark cleared is marked again only by a new input', () => {
    const { activity, userScrolled, marked, calls } = setup();
    const list = { name: 'list' };
    userScrolled(list);
    vi.advanceTimersByTime(SCROLL_IDLE_MS);
    activity.scrolled(list);
    expect(marked.has(list)).toBe(false);
    userScrolled(list);
    expect(marked.has(list)).toBe(true);
    expect(calls.mark).toBe(2);
    vi.advanceTimersByTime(SCROLL_IDLE_MS);
    expect(marked.has(list)).toBe(false);
  });
});

describe('isScrollKey', () => {
  test('the keys that scroll count as input; others do not', () => {
    for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' ']) {
      expect(isScrollKey(k)).toBe(true);
    }
    for (const k of ['a', 'Enter', 'Tab', 'Escape', 'Shift']) expect(isScrollKey(k)).toBe(false);
  });
});

describe('scrollHover', () => {
  type Node = { name: string; parent: Node | null; scrolls?: boolean };
  const node = (name: string, parent: Node | null, scrolls = false): Node => ({ name, parent, scrolls });

  function hoverSetup() {
    const root = node('root', null, true);
    const body = node('body', root, true);
    const panel = node('panel', body, true);
    const list = node('list', panel, true);
    const row = node('row', list);
    const other = node('other', panel, true);
    const otherRow = node('otherRow', other);
    const marked = new Set<string>();
    const log: string[] = [];
    let reads = 0;
    const hover = scrollHover<Node>({
      parent: (n) => n.parent,
      scrolls: (n) => (reads++, !!n.scrolls),
      skip: (n) => n === root || n === body,
      mark: (n) => (log.push(`+${n.name}`), marked.add(n.name)),
      unmark: (n) => (log.push(`-${n.name}`), marked.delete(n.name)),
    });
    return { hover, marked, log, reads: () => reads, row, list, otherRow, body };
  }

  test('marks the scrollers above the hovered element, not the root or body', () => {
    const { hover, marked, row } = hoverSetup();
    hover.over(row);
    expect([...marked].sort()).toEqual(['list', 'panel']);
  });

  test('moving to another scroller unmarks only the one left and marks only the one entered', () => {
    const { hover, marked, log, row, otherRow } = hoverSetup();
    hover.over(row);
    log.length = 0;
    hover.over(otherRow);
    expect(log).toEqual(['-list', '+other']);
    expect([...marked].sort()).toEqual(['other', 'panel']);
  });

  test('moving within the same scrollers writes nothing', () => {
    const { hover, log, row, list } = hoverSetup();
    hover.over(row);
    log.length = 0;
    hover.over(list);
    hover.over(row);
    expect(log).toEqual([]);
  });

  test('leaving the page unmarks every hovered scroller', () => {
    const { hover, marked, row } = hoverSetup();
    hover.over(row);
    hover.over(null);
    expect(marked.size).toBe(0);
  });

  test('whether an element scrolls is read once per element', () => {
    const { hover, reads, row, otherRow, body } = hoverSetup();
    hover.over(row);
    const first = reads();
    hover.over(otherRow);
    hover.over(row);
    hover.over(body);
    // otherRow and other are new; everything else is cached
    expect(reads()).toBe(first + 2);
  });
});
