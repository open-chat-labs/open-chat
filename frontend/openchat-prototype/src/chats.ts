// What the prototype's shell needs to know about a chat, and its thread: pure, so it's tested without the UI.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { CHAT_ROWS } from './data';

type Color = 'violet' | 'blue' | 'teal' | 'amber' | 'plum';

export interface ChatRef {
  /** The chat's key: its title, or "community/channel" for a community's channel. */
  id: string;
  title: string;
  kind: 'user' | 'group' | 'channel';
  color: Color;
  online?: boolean;
  visibility?: 'Public' | 'Private';
  members?: number;
}

export type ThreadItem =
  | { divider: string; tone: 'accent' | 'neutral' }
  | { call: true; state: 'live' | 'ended' | 'missed'; media: 'voice' | 'video'; startedBy?: string; time?: string }
  | { side: 'sent' | 'received'; name: string; color?: Color; messages: any[] };

/** The chat a title stands for: one of your chats, or a channel of the open community. */
export function chatOf(title: string, community: { key: string; channels: any[] } | null): ChatRef {
  if (community) {
    const ch = community.channels.find((c) => c.title === title) ?? community.channels[0];
    return { id: `${community.key}/${ch.title}`, title: ch.title, kind: 'channel', color: ch.color, visibility: ch.visibility, members: ch.members };
  }
  const row = CHAT_ROWS.find((r: any) => r.title === title) ?? CHAT_ROWS[0];
  return { id: row.title, title: row.title, kind: row.kind ?? 'user', color: row.color, online: row.online };
}

/** A chat's opening thread from the samples: the DM sample with this person in it, or the group sample. */
export function threadFor(chat: ChatRef, dm: ThreadItem[], group: ThreadItem[]): ThreadItem[] {
  if (chat.kind !== 'user') return group;
  const peer = (dm.find((i) => 'side' in i && i.side === 'received') as { name: string } | undefined)?.name;
  return dm.map((i) => ('side' in i && i.side === 'received' && i.name === peer ? { ...i, name: chat.title, color: chat.color } : i));
}

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** The thread with your message added: into your last group when it's the newest, otherwise as a new group. */
export function addMessage(thread: ThreadItem[], text: string, at: Date): ThreadItem[] {
  const message = { text, time: hhmm(at), status: 'sent' };
  const last = thread[thread.length - 1];
  if (last && 'side' in last && last.side === 'sent') {
    return [...thread.slice(0, -1), { ...last, messages: [...last.messages, message] }];
  }
  return [...thread, { side: 'sent', name: 'You', color: 'plum', messages: [message] }];
}

/** A chat's messages that contain the query (case-insensitive), as [thread item, message], oldest first. */
export function searchMatches(thread: { messages?: { text?: unknown }[] }[], query: string): [number, number][] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const out: [number, number][] = [];
  thread.forEach((it, gi) => it.messages?.forEach((m, mi) => typeof m.text === 'string' && m.text.toLowerCase().includes(q) && out.push([gi, mi])));
  return out;
}
