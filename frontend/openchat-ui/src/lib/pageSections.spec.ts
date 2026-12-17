import { describe, expect, test } from 'vitest';
import { pageSections } from './pageSections';

const sections = [
  { label: 'Pinned', rows: ['a', 'b'] },
  { label: 'Chats', rows: ['c', 'd', 'e'] },
  { label: 'Other channels', rows: ['f'] },
];

describe('a page of a list in sections', () => {
  test('runs on from one section to the next, each with its count in all', () => {
    expect(pageSections(sections, 3)).toEqual([
      { label: 'Pinned', rows: ['a', 'b'], total: 2 },
      { label: 'Chats', rows: ['c'], total: 3 },
    ]);
  });

  test('is every row once the pages reach the end', () => {
    expect(pageSections(sections, 30).flatMap((s) => s.rows)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });
});
