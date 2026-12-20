import { describe, expect, test } from 'vitest';
import type { ThreadItem } from './chats';
import { CHAT_ROWS } from './data';
import { rootOf, threadEntries, threadGroups, threadView, unreadThreads, withThreadLinks, type ThreadEntry, type ThreadState } from './threads';

const fresh = (): ThreadState => ({ seen: {}, mine: {} });

describe('threadEntries', () => {
  test('two sample threads in the first group, one in the first DM', () => {
    const e = threadEntries(CHAT_ROWS, false, []);
    expect(e.map((x) => [x.chat, x.key])).toEqual([
      ['The Awesome Group', 'scale'],
      ['The Awesome Group', 'tokens'],
      ['Alice Anderson', 'dm'],
    ]);
  });

  test("a community's first two channels; started threads only where they belong", () => {
    const rows = [{ title: 'general' }, { title: 'engineering' }];
    const started = { id: 'general|new-1-0', chat: 'general', key: 'new-1-0' } as ThreadEntry;
    const other = { id: 'x|new', chat: 'x', key: 'new' } as ThreadEntry;
    expect(threadEntries(rows, true, [started, other]).map((x) => x.id)).toEqual(['general|scale', 'engineering|tokens', 'general|new-1-0']);
  });
});

describe('threadView', () => {
  const [scale] = threadEntries(CHAT_ROWS, false, []);

  test('unread replies stay apart until you open it', () => {
    expect(threadView(scale, fresh())).toMatchObject({ total: 4 });
    expect(threadView(scale, fresh()).fresh).toHaveLength(1);
    const read = threadView(scale, { seen: { [scale.id]: true }, mine: {} });
    expect(read.fresh).toHaveLength(0);
    expect(read.replies).toHaveLength(4);
    // the open thread keeps its New divider while you read
    expect(threadView(scale, { seen: { [scale.id]: true }, mine: {} }, true).fresh).toHaveLength(1);
  });

  test('your replies count, and mark it as just now', () => {
    const v = threadView(scale, { seen: {}, mine: { [scale.id]: [{ text: 'ok', time: '9:00' }] } });
    expect(v.total).toBe(5);
    expect(v.last).toBe('just now');
  });

  test("other people's replies carry their badges; yours don't", () => {
    const v = threadView(scale, fresh());
    expect(v.replies[0].badges).toEqual({ diamond: 'active' });
    expect(v.replies[2].badges).toBeNull();
  });
});

describe('links under root messages', () => {
  const thread: ThreadItem[] = [
    { divider: 'Today', tone: 'neutral' },
    { side: 'received', name: 'Ana Ferreira', messages: [{ text: "Agreed. Let's decide on the scale", time: '11:15' }] },
  ];
  const entries = threadEntries(CHAT_ROWS, false, []).filter((e) => e.chat === 'The Awesome Group');

  test('a sample thread hangs off its root by text', () => {
    expect(rootOf(entries[0], thread)).toEqual([1, 0]);
    expect(rootOf(entries[1], thread)).toBeNull();
  });

  test('the root message gets the reply link, and opening it reports the thread', () => {
    let opened = '';
    const out = withThreadLinks(thread, entries, fresh(), null, (e) => (opened = e.id));
    const m = (out[1] as { messages: Record<string, unknown>[] }).messages[0];
    expect(m).toMatchObject({ threadCount: 4, threadNew: 1, threadActive: false });
    (m.onOpenThread as () => void)();
    expect(opened).toBe('The Awesome Group|scale');
    // the original isn't changed
    expect((thread[1] as { messages: Record<string, unknown>[] }).messages[0].threadCount).toBeUndefined();
  });

  test('the thread list groups by chat and counts unread threads', () => {
    const all = threadEntries(CHAT_ROWS, false, []);
    const groups = threadGroups(all, fresh(), null, () => {});
    expect(groups.map((g) => [g.name, g.threads.length])).toEqual([
      ['The Awesome Group', 2],
      ['Alice Anderson', 1],
    ]);
    expect(unreadThreads(all, fresh())).toBe(2);
  });
});
