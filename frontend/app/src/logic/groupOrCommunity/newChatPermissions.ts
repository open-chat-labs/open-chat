import { defaultChatPermissions, ROLE_ADMIN, type ChatPermissions } from "@client";

/**
 * The permissions v3 starts a new group or channel with, and counts changes against and resets to:
 * the client's, but with @everyone kept to admins, as the design and the backend's default have it.
 * The old UIs create with the client's own (`defaultChatPermissions`), so it stays as it is.
 */
export function newChatPermissions(): ChatPermissions {
    return { ...defaultChatPermissions(), mentionAllMembers: ROLE_ADMIN };
}
