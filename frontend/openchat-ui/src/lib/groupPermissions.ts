// How far a group's, channel's or community's permissions have been changed from the ones a new one gets, as
// GroupSettingsDialog's Permissions page and GroupPanel's Permissions row count them.
import type { GroupRole, GroupSettings } from './types';

type Permissions = GroupSettings['permissions'];
type MessageRoles = Record<string, GroupRole | 'inherit'>;

const INHERIT = 'inherit';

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
