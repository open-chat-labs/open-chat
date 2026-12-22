import {
    i18nKey,
    roleAsText,
    ROLE_ADMIN,
    ROLE_MEMBER,
    ROLE_MODERATOR,
    ROLE_OWNER,
    type ChatSummary,
    type Member,
    type MemberRole,
    type ReadonlyMap,
    type ResourceKey,
} from "@client";

// The roles a user has in a chat, as their profile card names them and their messages mark them, in
// every tree.

/** A role someone has above a plain member's, and where they have it. */
export type ChatRole = { level: "community" | "group" | "channel"; role: MemberRole };

/**
 * A user's roles in a chat: in a channel their community's, then the group's or channel's. A plain
 * member's isn't one, and there are none in a DM or no chat.
 */
export function chatRoles(
    userId: string,
    chat: ChatSummary | undefined,
    chatMembers: ReadonlyMap<string, Member>,
    communityMembers: ReadonlyMap<string, Member>,
): ChatRole[] {
    if (chat === undefined || chat.kind === "direct_chat") return [];
    const roles: ChatRole[] = [];
    const add = (level: ChatRole["level"], role: MemberRole | undefined) => {
        if (role !== undefined && role > ROLE_MEMBER) roles.push({ level, role });
    };
    if (chat.kind === "channel") add("community", communityMembers.get(userId)?.role);
    add(chat.kind === "channel" ? "channel" : "group", chatMembers.get(userId)?.role);
    return roles;
}

/** "Community owner", "Group admin", … */
export function chatRoleLabel({ level, role }: ChatRole): ResourceKey {
    return i18nKey(`profile.card.role.${level}.${roleAsText(role)}`);
}

/** The mark by a sender's name for a role: its picture and what it's called. */
export type RoleMark = { url: string; label: ResourceKey };

/**
 * The marks by a message's sender's name for their roles in the chat (`chatRoles`), as the old trees'
 * RoleIcon draws them. A community has no moderators' mark, as it had none.
 */
export function senderRoleMarks(...args: Parameters<typeof chatRoles>): RoleMark[] {
    return chatRoles(...args).flatMap((held) => {
        const icon = roleIcon(held);
        return icon === undefined
            ? []
            : [{ url: `/assets/roles/${icon}.svg`, label: chatRoleLabel(held) }];
    });
}

function roleIcon({ level, role }: ChatRole): string | undefined {
    const where = level === "community" ? "community" : "chat";
    switch (role) {
        case ROLE_OWNER:
            return `${where}_owner`;
        case ROLE_ADMIN:
            return `${where}_admin`;
        case ROLE_MODERATOR:
            return where === "chat" ? "chat_moderator" : undefined;
        default:
            return undefined;
    }
}
