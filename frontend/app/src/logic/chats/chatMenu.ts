import { i18nKey, ROLE_NONE, type ChatSummary, type ResourceKey } from "@client";
import type { DirectBotStatus } from "@src/logic/bots/directBotInstall";
import { canDeleteDirectChat } from "@src/utils/directChat";
import { isEmbeddedChannel } from "@src/utils/externalContent";

/**
 * The leave, delete and block items a chat's menus offer, in the header and on its list row, and
 * the header's for a direct chat's bot.
 */
export type ChatMenuAction =
    | "leave"
    | "delete"
    | "block"
    | "unblock"
    | "bot_permissions"
    | "remove_bot";

/**
 * A group or channel can be left when the user is a member and the client allows it; a DM with a person can be blocked or
 * unblocked; a DM can be deleted, except the OpenChat bot's. A DM's bot that's installed for the user
 * (`directBotStatus`) can have its permissions reviewed or be removed, which takes the DM with it:
 * deleting only the DM would leave the bot installed, so that isn't offered, loaded or not.
 */
export function chatMenuActions(
    chat: ChatSummary,
    {
        canLeave,
        blocked,
        isBot,
        bot,
    }: { canLeave: boolean; blocked: boolean; isBot: boolean; bot: DirectBotStatus },
): ChatMenuAction[] {
    if (chat.kind !== "direct_chat") {
        // a group previewed but not joined has nothing to leave
        return canLeave && chat.membership.role !== ROLE_NONE ? ["leave"] : [];
    }
    const actions: ChatMenuAction[] = isBot ? [] : [blocked ? "unblock" : "block"];
    if (bot === "installed") actions.push("bot_permissions", "remove_bot");
    if (bot === "not_installed" && canDeleteDirectChat(chat)) actions.push("delete");
    return actions;
}

/** An item of a chat list row's menu. */
export type ChatRowAction =
    | "pin"
    | "unpin"
    | "favourite"
    | "unfavourite"
    | "mute"
    | "unmute"
    | "mark_read"
    | "archive"
    | "unarchive"
    | "leave"
    | "delete"
    | "remove_bot"
    | "remove";

/** What a row's menu depends on besides the chat. */
export type ChatRowMenuState = {
    /** Pinned in the list's scope. */
    pinned: boolean;
    favourite: boolean;
    /** The row's unread count. */
    unread: number;
    /** A group or channel the client lets the user leave (`canLeaveGroup`). */
    canLeave: boolean;
    /** A preview, or a DM with no messages, that can be taken off the list (`canRemoveFromList`). */
    canRemove: boolean;
    /** Whether the DM's bot is installed for the user (`directBotStatus`). */
    bot: DirectBotStatus;
};

/**
 * Whether a chat list row has a menu (the web's "…") at all: not on a preview, a group or channel
 * the user isn't a member of, guest or signed in (the design's preview mode: "channel row menus
 * off"). A lapsed member is still a member: their row keeps its menu (leave, mute, archive …).
 */
export function chatRowHasMenu(chat: ChatSummary): boolean {
    return chat.kind === "direct_chat" || chat.membership.role !== ROLE_NONE;
}

/**
 * A chat list row's menu, in the native design's order (notes §3.2), on the web too: pin,
 * favourite, mute, mark as read while there's something unread, archive (or un-archive) a DM or a
 * chat the user is in, leave a group, delete a DM or remove its bot (`chatMenuActions`; no block on
 * a row), and remove a preview from the list. An embedded channel has no messages, so nothing to mute or read.
 */
export function chatRowMenu(chat: ChatSummary, state: ChatRowMenuState): ChatRowAction[] {
    const embedded = isEmbeddedChannel(chat);
    const actions: ChatRowAction[] = [
        state.pinned ? "unpin" : "pin",
        state.favourite ? "unfavourite" : "favourite",
    ];
    if (!embedded) actions.push(chat.membership.notificationsMuted ? "unmute" : "mute");
    if (state.unread > 0 && !embedded) actions.push("mark_read");
    if (chat.kind === "direct_chat" || chat.membership.role !== ROLE_NONE) {
        actions.push(chat.membership.archived ? "unarchive" : "archive");
    }
    const leaveOrDelete = chatMenuActions(chat, {
        canLeave: state.canLeave,
        blocked: false,
        isBot: false,
        bot: state.bot,
    });
    if (leaveOrDelete.includes("leave")) actions.push("leave");
    if (leaveOrDelete.includes("delete")) actions.push("delete");
    if (leaveOrDelete.includes("remove_bot")) actions.push("remove_bot");
    if (state.canRemove && state.bot === "not_installed") actions.push("remove");
    return actions;
}

/**
 * A row menu item's words, the same in every tree: "Leave group" names the chat's level (group,
 * channel). A tree may still word one of its own (native says "Mark as read").
 */
export function chatRowActionLabel(action: ChatRowAction, chat: ChatSummary): ResourceKey {
    switch (action) {
        case "pin":
            return i18nKey("pinChat.menuItem");
        case "unpin":
            return i18nKey("pinChat.unpinMenuItem");
        case "favourite":
            return i18nKey("communities.addToFavourites");
        case "unfavourite":
            return i18nKey("communities.removeFromFavourites");
        case "mute":
            return i18nKey("muteNotifications");
        case "unmute":
            return i18nKey("unmuteNotifications");
        case "mark_read":
            return i18nKey("markAllRead");
        case "archive":
            return i18nKey("archiveChat");
        case "unarchive":
            return i18nKey("unarchiveChat");
        case "leave":
            return i18nKey(
                "leaveGroup",
                undefined,
                chat.kind === "direct_chat" ? "group" : chat.level,
                true,
            );
        case "delete":
            return i18nKey("deleteChat");
        case "remove_bot":
            return i18nKey("bots.manage.remove");
        case "remove":
            return i18nKey("removeChat");
    }
}
