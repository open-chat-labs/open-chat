import { describe, expect, test } from 'vitest';
import { addMessage, chatOf, threadFor, type ThreadItem } from './chats';
import { COMMUNITIES } from './data';
import { searchMatches } from './dialogs';

describe('chatOf', () => {
  test('a title is one of your chats, by default the first', () => {
    expect(chatOf('The Awesome Group', null)).toMatchObject({ id: 'The Awesome Group', kind: 'group' });
    expect(chatOf('nobody', null).id).toBe('Alice Anderson');
  });

  test("in a community it's one of its channels", () => {
    const oc = COMMUNITIES[0];
    expect(chatOf('general', oc)).toMatchObject({ id: 'oc/general', kind: 'channel', visibility: 'Public' });
  });
});

describe('threadFor', () => {
  const dm: ThreadItem[] = [
    { divider: 'Today', tone: 'neutral' },
    { side: 'received', name: 'Alice Anderson', color: 'violet', messages: [{ text: 'hi', time: '09:00' }] },
    { side: 'sent', name: 'You', color: 'plum', messages: [{ text: 'hey', time: '09:01' }] },
  ];

  test("a DM's sample puts the person you're talking to in it", () => {
    const t = threadFor(chatOf('Robert Kim', null), dm, []);
    expect(t[1]).toMatchObject({ name: 'Robert Kim', color: 'amber' });
    expect(t[2]).toMatchObject({ name: 'You' });
  });

  test('groups and channels get the group sample', () => {
    const group: ThreadItem[] = [{ divider: 'x', tone: 'neutral' }];
    expect(threadFor(chatOf('Design Guild', null), dm, group)).toBe(group);
  });
});

describe('addMessage', () => {
  const at = new Date(2026, 11, 17, 9, 5);

  test('joins your last group when it is the newest', () => {
    const t = addMessage([{ side: 'sent', name: 'You', messages: [{ text: 'a' }] }], 'b', at);
    expect(t).toHaveLength(1);
    expect((t[0] as { messages: unknown[] }).messages).toEqual([{ text: 'a' }, { text: 'b', time: '09:05', status: 'sent' }]);
  });

  test("starts a new group after someone else's", () => {
    const t = addMessage([{ side: 'received', name: 'Alice', messages: [] }], 'b', at);
    expect(t).toHaveLength(2);
    expect(t[1]).toMatchObject({ side: 'sent', name: 'You' });
  });
});

describe('searchMatches', () => {
  const thread = [{ messages: [{ text: 'Ship it' }, { text: 'no' }] }, {}, { messages: [{ text: 'shipping notes' }, { kind: 'voice' } as { text?: unknown }] }];

  test("finds every message containing the query, any case, oldest first", () => {
    expect(searchMatches(thread, 'SHIP')).toEqual([[0, 0], [2, 0]]);
    expect(searchMatches(thread, '  ')).toEqual([]);
    expect(searchMatches(thread, 'zzz')).toEqual([]);
  });
});
