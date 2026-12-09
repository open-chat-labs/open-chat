import { describe, expect, test } from 'vitest';
import { changedPermissions, generalPermissionRows, MESSAGE_TYPES, startingPermissions } from './groupPermissions';
import type { GroupSettings } from './types';

type Permissions = GroupSettings['permissions'];

// a group's defaults as the app has them: swap offers for nobody, threads following messages
const defaults: Permissions = {
  general: { roles: 'admin', edit: 'admin', invite: 'admin', pin: 'admin', everyone: 'member' },
  messages: { default: 'member', text: 'inherit', poll: 'inherit', p2p: 'nobody' },
  threads: null,
};
const keys = Object.keys(defaults.general);

describe('changedPermissions', () => {
  test('permissions that are the defaults show none as changed', () => {
    expect(changedPermissions(structuredClone(defaults), defaults, keys)).toEqual({ general: 0, messages: 0, threads: 0 });
  });

  test('counts each general role and message role that differs from the defaults', () => {
    const perms: Permissions = {
      general: { ...defaults.general, pin: 'moderator', invite: 'member' },
      messages: { ...defaults.messages, default: 'moderator', poll: 'admin', p2p: 'inherit' },
      threads: null,
    };
    expect(changedPermissions(perms, defaults, keys)).toEqual({ general: 2, messages: 3, threads: 0 });
  });

  test('only the general keys asked about count', () => {
    const perms = { ...defaults, general: { ...defaults.general, edit: 'owner' as const } };
    expect(changedPermissions(perms, defaults, ['roles']).general).toBe(0);
  });

  test("a message type missing from the permissions follows the default, as 'inherit' does", () => {
    const perms = { ...defaults, messages: { default: 'member' as const, p2p: 'nobody' as const } };
    expect(changedPermissions(perms, defaults, keys).messages).toBe(0);
  });

  test('threads of their own count one, plus each role set apart from following', () => {
    const perms: Permissions = { ...defaults, threads: { default: 'member', text: 'inherit' } };
    expect(changedPermissions(perms, defaults, keys).threads).toBe(1);
    perms.threads = { default: 'admin', text: 'moderator' };
    expect(changedPermissions(perms, defaults, keys).threads).toBe(3);
  });

  // a community has only general permissions, and its defaults are all admin
  test("a community's defaults count against its own rows", () => {
    const community: Permissions = { general: { roles: 'admin', invite: 'admin', userGroups: 'admin' }, messages: { default: 'member' }, threads: null };
    const perms = { ...community, general: { ...community.general, invite: 'member' as const } };
    expect(changedPermissions(perms, community, Object.keys(community.general))).toEqual({ general: 1, messages: 0, threads: 0 });
  });
});

describe('startingPermissions', () => {
  const rows = [
    { key: 'roles', def: 'owner' as const },
    { key: 'invite', def: 'member' as const },
  ];

  test("without the host's defaults, each row's own and every type following member", () => {
    const start = startingPermissions(rows);
    expect(start.general).toEqual({ roles: 'owner', invite: 'member' });
    expect(start.messages.default).toBe('member');
    expect(MESSAGE_TYPES.every((key) => start.messages[key] === 'inherit' && start.threads[key] === 'inherit')).toBe(true);
  });

  // what CreateGroupDialog starts with and GroupSettingsDialog's "Reset to defaults" sets, so a new one shows nothing
  // changed
  test("with the host's defaults, exactly those, which count as nothing changed", () => {
    const start = startingPermissions(rows, defaults);
    expect(start.general).toEqual({ roles: 'admin', invite: 'admin' });
    expect(start.messages.p2p).toBe('nobody');
    expect(changedPermissions({ ...start, threads: null }, defaults, ['roles', 'invite'])).toEqual({ general: 0, messages: 0, threads: 0 });
  });
});

describe('generalPermissionRows', () => {
  // GroupPanel and GroupSettingsDialog count the same rows, so their "changed" agree
  test('a group has Add members only where it is offered; a community has its own rows', () => {
    expect(generalPermissionRows('group', false).some((r) => r.key === 'addMembers')).toBe(false);
    expect(generalPermissionRows('group', true).some((r) => r.key === 'addMembers')).toBe(true);
    expect(generalPermissionRows('community', true).map((r) => r.key)).toEqual(['roles', 'edit', 'invite', 'remove', 'pubChannels', 'privChannels', 'userGroups']);
  });
});
