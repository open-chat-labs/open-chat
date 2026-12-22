import {
    permissionsToGrant,
    type BotInstallationLocation,
    type ExternalBotPermissions,
    type GrantedBotPermissions,
    type BotDefinition as AppBotDefinition,
} from "@client";

// A bot's permissions as BotDialog (and the native bot screen) lists them, and its toggles back as
// the permissions to grant.
// Each permission keeps the app's own name and scope in its key ("command:chat:pinMessages"), so
// what's granted is exactly what was toggled on: nothing is mapped onto the dialog's built-in
// vocabulary.

/** A permission as the bot screens list it (BotDialog's `BotPermissionInfo`, the native BotScreen). */
export type BotPermissionInfo = { key: string; label: string; group: string; risky?: boolean };

type Use = keyof GrantedBotPermissions; // "command" | "autonomous"
type Scope = "chat" | "community" | "message";

const LISTS: Record<Scope, keyof ExternalBotPermissions> = {
    chat: "chatPermissions",
    community: "communityPermissions",
    message: "messagePermissions",
};

// permissions that act on people, called out in the dialog's summary
const RISKY = new Set([
    "changeRoles",
    "updateGroup",
    "updateDetails",
    "removeMembers",
    "deleteMessages",
    "pinMessages",
    "mentionAllMembers",
    "inviteUsers",
    "addMembers",
]);

export type BotPermissionLabels = {
    /** The app's words for a permission: chat and community permissions, then message ones. */
    permission: (scope: Scope, name: string) => string;
    /** The heading a permission is listed under. */
    group: (use: Use, scope: Scope) => string;
};

function key(use: Use, scope: Scope, name: string): string {
    return `${use}:${scope}:${name}`;
}

function* entries(granted: GrantedBotPermissions): Generator<[Use, Scope, string]> {
    for (const use of ["command", "autonomous"] as const) {
        const perms = granted[use];
        if (perms === undefined) continue;
        for (const scope of ["chat", "community", "message"] as const) {
            for (const name of perms[LISTS[scope]]) yield [use, scope, name];
        }
    }
}

/**
 * What an installed bot may do, in the app's words, each once (a permission granted for its
 * commands and autonomously is one): chat permissions, then community ones, then message ones.
 */
export function grantedPermissionLabels(
    granted: GrantedBotPermissions,
    permission: BotPermissionLabels["permission"],
): string[] {
    const labels = new Set<string>();
    for (const scope of ["chat", "community", "message"] as const) {
        for (const [, s, name] of entries(granted)) {
            if (s === scope) labels.add(permission(scope, name));
        }
    }
    return [...labels];
}

/** The keys of a set of permissions, all on: what an installed bot has now. */
export function grantedKeys(granted: GrantedBotPermissions): Record<string, boolean> {
    return Object.fromEntries([...entries(granted)].map(([u, s, n]) => [key(u, s, n), true]));
}

/**
 * A bot's permissions as switches: all it asks for (`asked`) on until it's installed, then what it
 * has, with what the user has switched since (`changed`) over either. What it has can arrive with the
 * chat's details, after the switches show.
 */
export function permissionToggles(
    installed: GrantedBotPermissions | undefined,
    asked: readonly string[],
    changed: Record<string, boolean>,
): Record<string, boolean> {
    const start =
        installed === undefined
            ? Object.fromEntries(asked.map((key) => [key, true]))
            : grantedKeys(installed);
    return { ...start, ...changed };
}

/**
 * What the bot asks for here (its commands' and its autonomous permissions; community permissions
 * only in a community), as BotDialog's `perms` and `permissions`.
 */
export function botPermissions(
    definition: AppBotDefinition,
    location: BotInstallationLocation,
    labels: BotPermissionLabels,
): { perms: string[]; permissions: BotPermissionInfo[] } {
    const permissions = [...entries(permissionsToGrant(definition, location))].map(
        ([use, scope, name]): BotPermissionInfo => ({
            key: key(use, scope, name),
            label: labels.permission(scope, name),
            group: labels.group(use, scope),
            risky: RISKY.has(name),
        }),
    );
    return { perms: permissions.map((p) => p.key), permissions };
}

/** A command's permissions here, as the keys BotDialog greys it out by: a group has no community
 *  permissions to grant, so they don't block a command there. */
export function commandNeeds(
    permissions: ExternalBotPermissions,
    location: BotInstallationLocation,
): string[] {
    return [...entries({ command: permissions, autonomous: undefined })]
        .filter(([, scope]) => scope !== "community" || location.kind === "community")
        .map(([u, s, n]) => key(u, s, n));
}

/** Whether a command works here with what's switched on (`toggles`): it has all it needs. */
export function commandRuns(
    permissions: ExternalBotPermissions,
    location: BotInstallationLocation,
    toggles: Record<string, boolean>,
): boolean {
    return commandNeeds(permissions, location).every((key) => toggles[key]);
}

/**
 * The permissions to grant from BotDialog's toggles: exactly those of the bot's requested ones
 * (`requested`) that are on. A bot with no autonomous permissions gets none.
 */
export function grantedFromDialog(
    toggles: Record<string, boolean>,
    requested: GrantedBotPermissions,
): GrantedBotPermissions {
    const pick = (use: Use, perms: ExternalBotPermissions): ExternalBotPermissions => ({
        chatPermissions: perms.chatPermissions.filter((n) => toggles[key(use, "chat", n)]),
        communityPermissions: perms.communityPermissions.filter(
            (n) => toggles[key(use, "community", n)],
        ),
        messagePermissions: perms.messagePermissions.filter((n) => toggles[key(use, "message", n)]),
    });
    return {
        command: pick("command", requested.command),
        autonomous:
            requested.autonomous === undefined
                ? undefined
                : pick("autonomous", requested.autonomous),
    };
}
