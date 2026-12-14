// A group's, channel's or community's permissions as the dialogs and the panel show them: the general rows, the set a
// new one starts with (CreateGroupDialog's first value, GroupSettingsDialog's "Reset to defaults"), and how far a set
// has been changed from it (both dialogs' and GroupPanel's counts), so they can't disagree.
import type { GroupRole, GroupSettings } from './types';

type Permissions = GroupSettings['permissions'];
type MessageRoles = Record<string, GroupRole | 'inherit'>;
type Scope = 'community' | 'group';

const INHERIT = 'inherit';

/** The message types, by the key each has in `GroupSettings['permissions'].messages` (and threads). */
export const MESSAGE_TYPES = ['text', 'image', 'video', 'audio', 'file', 'poll', 'crypto', 'giphy', 'prize', 'meme', 'p2p'];

// only: the rows a community or a group doesn't have (a community has no messages of its own)
// communityDef: a community's default where it differs. A community's defaults are all admin, as the backend's
// (a community has no moderators)
/** The general rows, by the key each has in `GroupSettings['permissions'].general`. */
export const GENERAL_PERMISSIONS: { key: string; label: string; group: string; def: GroupRole; communityDef?: GroupRole; only?: Scope }[] = [
  { key: 'roles', label: 'ui.groupSettingsDialog.perm.roles', group: 'Members', def: 'owner', communityDef: 'admin' },
  { key: 'edit', label: 'ui.groupSettingsDialog.perm.edit', group: 'Members', def: 'admin' },
  { key: 'invite', label: 'ui.groupSettingsDialog.perm.invite', group: 'Members', def: 'member', communityDef: 'admin' },
  // shown only with `addMembers`
  { key: 'addMembers', label: 'ui.groupSettingsDialog.perm.addMembers', group: 'Members', def: 'admin', only: 'group' },
  { key: 'remove', label: 'ui.groupSettingsDialog.perm.remove', group: 'Members', def: 'moderator', communityDef: 'admin' },
  { key: 'delete', label: 'ui.groupSettingsDialog.perm.delete', group: 'Moderation', def: 'moderator', only: 'group' },
  { key: 'pin', label: 'ui.groupSettingsDialog.perm.pin', group: 'Moderation', def: 'moderator', only: 'group' },
  { key: 'react', label: 'ui.groupSettingsDialog.perm.react', group: 'Moderation', def: 'member', only: 'group' },
  { key: 'tip', label: 'ui.groupSettingsDialog.perm.tip', group: 'Moderation', def: 'member', only: 'group' },
  { key: 'everyone', label: 'ui.groupSettingsDialog.perm.everyone', group: 'Moderation', def: 'admin', only: 'group' },
  { key: 'calls', label: 'ui.groupSettingsDialog.perm.calls', group: 'Moderation', def: 'member', only: 'group' },
  // communities only, matching CreateGroupDialog
  { key: 'pubChannels', label: 'ui.groupSettingsDialog.perm.pubChannels', group: 'Channels', def: 'admin', only: 'community' },
  { key: 'privChannels', label: 'ui.groupSettingsDialog.perm.privChannels', group: 'Channels', def: 'admin', only: 'community' },
  { key: 'userGroups', label: 'ui.groupSettingsDialog.perm.userGroups', group: 'Channels', def: 'admin', only: 'community' },
];

/** The general rows a community or a group (or channel) has; Add members only where it's offered (`addMembers`). */
export function generalPermissionRows(scope: Scope, addMembers: boolean): typeof GENERAL_PERMISSIONS {
  return GENERAL_PERMISSIONS.filter((p) => (!p.only || p.only === scope) && (p.key !== 'addMembers' || addMembers));
}

/**
 * The set a new one starts with, every type and thread role filled in: each general row's role from the host's
 * `defaults` where they have it, else the row's own (`def`); the message and thread roles from the defaults, else
 * member, with every type following it.
 */
export function startingPermissions(
  rows: { key: string; def: GroupRole }[],
  defaults?: { general?: Record<string, GroupRole>; messages?: MessageRoles; threads?: MessageRoles | null },
): { general: Record<string, GroupRole>; messages: MessageRoles; threads: MessageRoles } {
  const general: Record<string, GroupRole> = {};
  for (const row of rows) general[row.key] = defaults?.general?.[row.key] ?? row.def;
  const fill = (roles: MessageRoles | null | undefined): MessageRoles => {
    const out: MessageRoles = { default: roles?.default ?? 'member' };
    for (const key of MESSAGE_TYPES) out[key] = roles?.[key] ?? INHERIT;
    return out;
  };
  return { general, messages: fill(defaults?.messages), threads: fill(defaults?.threads) };
}

/** Threads' roles when they have none of their own: every type follows a default of member. */
const FOLLOWING: MessageRoles = { default: 'member' };

// a type without a role of its own follows the default
const roleOf = (roles: MessageRoles, key: string) => roles[key] ?? INHERIT;

function messagesChanged(roles: MessageRoles, base: MessageRoles): number {
  const types = new Set([...Object.keys(roles), ...Object.keys(base)].filter((key) => key !== 'default'));
  return (
    (roleOf(roles, 'default') !== (base.default ?? 'member') ? 1 : 0) +
    [...types].filter((key) => roleOf(roles, key) !== roleOf(base, key)).length
  );
}

/**
 * How many permissions differ from `defaults` (the ones a new group, channel or community gets): the general ones
 * named in `keys`, the messages' (the default role, and each type's role or none), and the threads'. Threads with a
 * set of their own where the defaults have none count one, plus a default role other than member and each type with
 * a role of its own.
 */
export function changedPermissions(perms: Permissions, defaults: Permissions, keys: string[]): { general: number; messages: number; threads: number } {
  const general = keys.filter((key) => perms.general[key] !== defaults.general[key]).length;
  const messages = messagesChanged(perms.messages, defaults.messages);
  let threads = 0;
  if (perms.threads !== null) {
    threads = (defaults.threads === null ? 1 : 0) + messagesChanged(perms.threads, defaults.threads ?? FOLLOWING);
  } else if (defaults.threads !== null) {
    threads = 1;
  }
  return { general, messages, threads };
}
