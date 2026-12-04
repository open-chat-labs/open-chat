import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { SCROLL_IDLE_MS, scrollActivity } from './scrollActivity';

type Scroller = { name: string };

function setup() {
  const marked = new Set<Scroller>();
  const calls = { mark: 0, unmark: 0, timers: 0 };
  const scrolled = scrollActivity<Scroller>({
    mark: (s) => (calls.mark++, marked.add(s)),
    unmark: (s) => (calls.unmark++, marked.delete(s)),
    now: () => Date.now(),
    setTimeout: (fn, ms) => (calls.timers++, setTimeout(fn, ms)),
  });
  return { scrolled, marked, calls };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('scrollActivity', () => {
  test('a scroll marks the scroller, and the mark clears once it has been still for the idle time', () => {
    const { scrolled, marked } = setup();
    const list = { name: 'list' };
    scrolled(list);
    expect(marked.has(list)).toBe(true);
    vi.advanceTimersByTime(SCROLL_IDLE_MS - 1);
    expect(marked.has(list)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(marked.has(list)).toBe(false);
  });

  test('scrolling on keeps the mark until the idle time after the last scroll', () => {
    const { scrolled, marked } = setup();
    const list = { name: 'list' };
    scrolled(list);
    for (let i = 0; i < 10; i++) {
      vi.advanceTimersByTime(300);
      scrolled(list);
    }
    vi.advanceTimersByTime(SCROLL_IDLE_MS - 1);
    expect(marked.has(list)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(marked.has(list)).toBe(false);
  });

  test('a burst of scroll events writes the mark once and keeps one timer, not one per event', () => {
    const { scrolled, calls } = setup();
    const list = { name: 'list' };
    for (let i = 0; i < 60; i++) {
      scrolled(list);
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
    const { scrolled, marked } = setup();
    const list = { name: 'list' };
    const panel = { name: 'panel' };
    scrolled(list);
    vi.advanceTimersByTime(500);
    scrolled(panel);
    expect(vi.getTimerCount()).toBe(2);
    vi.advanceTimersByTime(300);
    expect(marked.has(list)).toBe(false);
    expect(marked.has(panel)).toBe(true);
    vi.advanceTimersByTime(500);
    expect(marked.has(panel)).toBe(false);
  });

  test('a scroller scrolled again after its mark cleared is marked again', () => {
    const { scrolled, marked, calls } = setup();
    const list = { name: 'list' };
    scrolled(list);
    vi.advanceTimersByTime(SCROLL_IDLE_MS);
    scrolled(list);
    expect(marked.has(list)).toBe(true);
    expect(calls.mark).toBe(2);
    vi.advanceTimersByTime(SCROLL_IDLE_MS);
    expect(marked.has(list)).toBe(false);
  });
});
