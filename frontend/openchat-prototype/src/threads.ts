// Thread replies in the prototype, as the design prototype has them: sample threads on a few root messages, threads
// started from any message in the session, read state, your own replies. Pure: the shell holds the state.
import type { BadgeData } from '@openchat/ui';
import type { GroupMessage } from '@openchat/ui/src/lib/types';
import type { ThreadItem } from './chats';
import { USER_BADGES } from './data';

type Color = 'violet' | 'blue' | 'teal' | 'amber' | 'plum';

export const GRADIENTS: Record<string, string> = {
  violet: 'linear-gradient(140deg,#ff5f9e,#6a2bff)',
  amber: 'linear-gradient(140deg,#ffb03d,#ff4d4d)',
  teal: 'linear-gradient(140deg,#2EE6A8,#1FB6FF)',
  blue: 'linear-gradient(140deg,#5FA8FF,#8C6BFF)',
  rose: 'linear-gradient(140deg,#ff7a9c,#d6336c)',
  plum: 'linear-gradient(140deg,#b06bff,#5b2a86)',
  slate: 'linear-gradient(140deg,#8a93a6,#3b4252)',
};

export interface Reply {
  side: 'sent' | 'received';
  name: string;
  color: Color;
  badges: BadgeData | null;
  messages: GroupMessage[];
}

const reply = (side: Reply['side'], name: string, color: Color, text: string, time: string): Reply => ({
  side,
  name,
  color,
  badges: side === 'sent' ? null : (USER_BADGES[name] ?? null),
  messages: [(side === 'sent' ? { text, time, status: 'delivered' } : { text, time }) as GroupMessage],
});

export interface Root {
  author: string;
  color: Color;
  text: string;
  time: string;
}

interface Fixture {
  root: Root;
  replies: Reply[];
  /** Replies you haven't seen yet. */
  fresh: Reply[];
  faces: Color[];
  last: string;
  when: string;
  followOnly?: boolean;
}

/** One thread: where it lives and what it hangs off. */
export interface ThreadEntry {
  /** "chat|key". */
  id: string;
  chat: string;
  label: string;
  grad: string;
  radius: string;
  key: string;
  /** DM sample: who it's with. */
  peer?: string;
  peerColor?: Color;
  /** Started in this session: its root, and the message it hangs off (thread item, message). */
  root?: Root;
  at?: [number, number];
}

function fixture(e: ThreadEntry): Fixture {
  if (e.root) return { root: e.root, replies: [], fresh: [], faces: [e.root.color], last: '', when: 'Now' };
  if (e.key === 'scale') {
    return {
      root: { author: 'Ana Ferreira', color: 'violet', text: "Agreed. Let's decide on the scale before anyone touches a component.", time: '11:15' },
      replies: [
        reply('received', 'Marcus Webb', 'amber', "I'd go 4px base, with 2 and 6 as the only exceptions.", '11:20'),
        reply('received', 'Danielle Moreau', 'teal', '4px works. Can we write it down before Thursday?', '11:31'),
        reply('sent', 'You', 'plum', "I'll draft it in the doc.", '11:40'),
      ],
      fresh: [reply('received', 'Ana Ferreira', 'violet', 'Draft looks good. One comment on the 6.', '13:05')],
      faces: ['violet', 'amber', 'teal', 'plum'],
      last: '13:05',
      when: '13:05',
    };
  }
  if (e.key === 'tokens') {
    return {
      root: { author: 'Tom Beckett', color: 'blue', text: "Can we add ten minutes for the token migration? There's more in it than we thought.", time: '16:48' },
      replies: [
        reply('received', 'Ana Ferreira', 'violet', "Ten is fine. We'll trim the roadmap bit.", '16:55'),
        reply('received', 'Marcus Webb', 'amber', "I can walk through the audit, it's mostly the colour tokens.", '17:10'),
      ],
      fresh: [],
      faces: ['blue', 'violet', 'amber'],
      last: 'Wed',
      when: 'Wed',
      followOnly: true,
    };
  }
  const peer = e.peer ?? 'Alice Anderson';
  const color = e.peerColor ?? 'violet';
  return {
    root: { author: peer, color, text: 'Kicking off the onboarding rework today. Starting with the step counter.', time: '09:41' },
    replies: [reply('sent', 'You', 'plum', "Yes, the counter's the riskiest step.", '09:50')],
    fresh: [reply('received', peer, color, 'Sending the first draft tonight.', '18:20')],
    faces: [color, 'plum'],
    last: '18:20',
    when: '12 Mar',
  };
}

/** The sample threads among your chats: two in the first group, one in the first DM; in a community, one in each of its
 *  first two channels. Then the ones started in this session. */
export function threadEntries(rows: { title: string; kind?: string; color?: string }[], community: boolean, started: ThreadEntry[]): ThreadEntry[] {
  const out: ThreadEntry[] = [];
  const entry = (chat: string, label: string, color: string | undefined, radius: string, key: string, extra: Partial<ThreadEntry> = {}): ThreadEntry => ({
    id: `${chat}|${key}`, chat, label, grad: GRADIENTS[color ?? 'violet'] ?? GRADIENTS.violet, radius, key, ...extra,
  });
  if (community) {
    const [a, b] = rows;
    if (a) out.push(entry(a.title, '#' + a.title, 'teal', '6px', 'scale'));
    if (b) out.push(entry(b.title, '#' + b.title, 'amber', '6px', 'tokens'));
  } else {
    const g = rows.find((r) => r.kind === 'group');
    const d = rows.find((r) => !r.kind || r.kind === 'user');
    if (g) out.push(entry(g.title, g.title, g.color, '6px', 'scale'), entry(g.title, g.title, g.color, '6px', 'tokens'));
    if (d) out.push(entry(d.title, d.title, d.color, '50%', 'dm', { peer: d.title, peerColor: d.color as Color }));
  }
  return [...out, ...started.filter((s) => rows.some((r) => r.title === s.chat))];
}

export interface ThreadState {
  /** Threads you've opened. */
  seen: Record<string, boolean>;
  /** Your replies, by thread. */
  mine: Record<string, { text: string; time: string }[]>;
}

export interface ThreadView extends Fixture {
  total: number;
}

/** A thread as it stands: the sample, what you've seen of it, your replies. `keepNew` keeps the fresh ones apart (the
 *  open thread keeps its New divider while you read). */
export function threadView(e: ThreadEntry, s: ThreadState, keepNew = false): ThreadView {
  const f = fixture(e);
  const seen = !!s.seen[e.id] && !keepNew;
  const mine = (s.mine[e.id] ?? []).map((m) => reply('sent', 'You', 'plum', m.text, m.time));
  const replies = [...f.replies, ...(seen ? f.fresh : []), ...mine];
  const fresh = seen ? [] : f.fresh;
  return {
    ...f,
    replies,
    fresh,
    faces: mine.length && !f.faces.includes('plum') ? [...f.faces, 'plum'] : f.faces,
    last: mine.length ? 'just now' : f.last,
    when: mine.length ? 'Now' : f.when,
    total: replies.length + fresh.length,
  };
}

/** Which message a thread hangs off in its chat: the sample roots by their text, a DM's on the first message from them,
 *  a started one where it was started. [thread item, message], or null. */
export function rootOf(e: ThreadEntry, thread: ThreadItem[]): [number, number] | null {
  if (e.at) return e.at;
  const idx = thread.findIndex((it) => {
    if (!('side' in it)) return false;
    const first = it.messages[0]?.text ?? '';
    if (e.key === 'scale') return first.startsWith('Agreed.');
    if (e.key === 'tokens') return first.startsWith('Can we add ten');
    return it.side === 'received';
  });
  return idx < 0 ? null : [idx, 0];
}

/** The thread with reply links under the messages that have threads (ChatBubble draws them). */
export function withThreadLinks(thread: ThreadItem[], entries: ThreadEntry[], s: ThreadState, openId: string | null, open: (e: ThreadEntry) => void): ThreadItem[] {
  const out = thread.map((it) => ('side' in it ? { ...it, messages: [...it.messages] } : it));
  for (const e of entries) {
    const at = rootOf(e, thread);
    if (!at) continue;
    const v = threadView(e, s);
    if (!v.total) continue;
    const item = out[at[0]] as { messages: Record<string, unknown>[] };
    item.messages[at[1]] = {
      ...item.messages[at[1]],
      threadCount: v.total,
      threadLastAt: v.last,
      threadNew: v.fresh.length,
      threadActive: openId === e.id,
      threadFaces: v.faces.slice(0, 3).map((c) => GRADIENTS[c] ?? GRADIENTS.violet),
      onOpenThread: () => open(e),
    };
  }
  return out;
}

/** ThreadList's groups: the threads by chat, newest activity as the sample has it. */
export function threadGroups(entries: ThreadEntry[], s: ThreadState, openId: string | null, open: (e: ThreadEntry) => void) {
  const groups: {
    name: string;
    grad: string;
    radius: string;
    threads: { author: string; grad: string; time: string; text: string; count: string; unread: number; followOnly: boolean; selected: boolean; onOpen: () => void }[];
  }[] = [];
  for (const e of entries) {
    const v = threadView(e, s);
    if (!v.total) continue;
    let g = groups.find((x) => x.name === e.label);
    if (!g) groups.push((g = { name: e.label, grad: e.grad, radius: e.radius, threads: [] }));
    g.threads.push({
      author: v.root.author,
      grad: GRADIENTS[v.root.color] ?? GRADIENTS.violet,
      time: v.when,
      text: v.root.text,
      count: `${v.total} ${v.total === 1 ? 'reply' : 'replies'}`,
      unread: v.fresh.length,
      followOnly: !!v.followOnly,
      selected: openId === e.id,
      onOpen: () => open(e),
    });
  }
  return groups;
}

/** Threads with replies you haven't seen. */
export const unreadThreads = (entries: ThreadEntry[], s: ThreadState) => entries.filter((e) => threadView(e, s).fresh.length > 0).length;
