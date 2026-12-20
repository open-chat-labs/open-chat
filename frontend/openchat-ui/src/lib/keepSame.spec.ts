import { describe, expect, test } from 'vitest';
import { keepSame } from './keepSame';

type Row = { title: string; unread?: number };

describe('keepSame', () => {
  test('a row that comes out the same is the object it was', () => {
    const keep = keepSame<Row>();
    const a = keep('a', { title: 'Alex', unread: 1 });
    const b = keep('b', { title: 'Alex', unread: 1 });
    expect(b).not.toBe(a);
    expect(keep('a', { title: 'Alex', unread: 1 })).toBe(a);
    expect(keep('b', { title: 'Alex', unread: 1 })).toBe(b);
  });

  test('a row with a field changed, added or gone is the new one, and is kept from then on', () => {
    const keep = keepSame<Row>();
    keep('a', { title: 'Alex' });
    for (const next of [{ title: 'Alexa' }, { title: 'Alexa', unread: 1 }, { title: 'Alexa' }]) {
      expect(keep('a', next)).toBe(next);
      expect(keep('a', { ...next })).toBe(next);
    }
  });
});
