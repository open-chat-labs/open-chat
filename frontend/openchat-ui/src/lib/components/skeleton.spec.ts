// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import { pinSkeletonWait } from './skeleton';

describe('pinSkeletonWait', () => {
  test('keeps the carried wait it mounted with, inline', () => {
    const el = document.createElement('div');
    el.style.setProperty('--skeleton-delay-from', '0ms');
    el.style.setProperty('--skeleton-fade', '1ms');
    document.body.append(el);
    pinSkeletonWait(el);
    expect(el.style.getPropertyValue('--skeleton-delay-from')).toBe('0ms');
    expect(el.style.getPropertyValue('--skeleton-fade')).toBe('1ms');
    el.remove();
  });

  test('none carried: pinned as none (`initial`), so a carry set later passes it by', () => {
    const el = document.createElement('div');
    document.body.append(el);
    pinSkeletonWait(el);
    expect(el.style.getPropertyValue('--skeleton-delay-from')).toBe('initial');
    expect(el.style.getPropertyValue('--skeleton-fade')).toBe('initial');
    el.remove();
  });
});
