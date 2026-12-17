// The dialogs the prototype opens with the library docs' demo data: from CHIT, the profile, the composer's attach menu,
// a group's panel and the chat list. Each gets its demo props plus how it closes (and goes back, where it can).
import type { Component } from 'svelte';
import {
  AchievementsDialog, BotDialog, ClaimHistoryDialog, ConvertToCommunityDialog, CreateGroupDialog, DeleteGroupDialog,
  DiamondDialog, ImportToCommunityDialog, LeaderboardDialog, LeaveGroupDialog, MemeFighterDialog, NewChannelDialog,
  PollBuilderDialog, PrizeBuilderDialog, PuzzleDialog, SendCryptoDialog, StreakInsuranceDialog, SwapOfferDialog,
  UserDialog, WebhookDialog,
} from '@openchat/ui/src/features/index';

export const DIALOGS = {
  insurance: StreakInsuranceDialog,
  achievements: AchievementsDialog,
  leaderboard: LeaderboardDialog,
  history: ClaimHistoryDialog,
  puzzle: PuzzleDialog,
  diamond: DiamondDialog,
  poll: PollBuilderDialog,
  prize: PrizeBuilderDialog,
  crypto: SendCryptoDialog,
  swap: SwapOfferDialog,
  memeFighter: MemeFighterDialog,
  bot: BotDialog,
  webhook: WebhookDialog,
  user: UserDialog,
  leave: LeaveGroupDialog,
  delete: DeleteGroupDialog,
  newchannel: NewChannelDialog,
  convert: ConvertToCommunityDialog,
  import: ImportToCommunityDialog,
  createGroup: CreateGroupDialog,
} as const satisfies Record<string, Component<never>>;

export type DialogKey = keyof typeof DIALOGS;

/** The library component's name for a dialog (its demo props are filed under it). */
export const DEMO_NAME: Record<DialogKey, string> = {
  insurance: 'StreakInsuranceDialog',
  achievements: 'AchievementsDialog',
  leaderboard: 'LeaderboardDialog',
  history: 'ClaimHistoryDialog',
  puzzle: 'PuzzleDialog',
  diamond: 'DiamondDialog',
  poll: 'PollBuilderDialog',
  prize: 'PrizeBuilderDialog',
  crypto: 'SendCryptoDialog',
  swap: 'SwapOfferDialog',
  memeFighter: 'MemeFighterDialog',
  bot: 'BotDialog',
  webhook: 'WebhookDialog',
  user: 'UserDialog',
  leave: 'LeaveGroupDialog',
  delete: 'DeleteGroupDialog',
  newchannel: 'NewChannelDialog',
  convert: 'ConvertToCommunityDialog',
  import: 'ImportToCommunityDialog',
  createGroup: 'CreateGroupDialog',
};

/** Dialogs CHIT opens, which come back to it. */
export const FROM_CHIT: Partial<Record<string, DialogKey>> = {
  insurance: 'insurance',
  earn: 'achievements',
  leaderboard: 'leaderboard',
  calendar: 'history',
  puzzle: 'puzzle',
};

/** A chat's messages that contain the query (case-insensitive), as [thread item, message], oldest first. */
export function searchMatches(thread: { messages?: { text?: unknown }[] }[], query: string): [number, number][] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const out: [number, number][] = [];
  thread.forEach((it, gi) => it.messages?.forEach((m, mi) => typeof m.text === 'string' && m.text.toLowerCase().includes(q) && out.push([gi, mi])));
  return out;
}
