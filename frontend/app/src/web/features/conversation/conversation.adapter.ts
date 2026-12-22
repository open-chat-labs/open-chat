import type { OfferedAction } from "@src/logic/conversation/messageOffer";
import type { MenuItem } from "@openchat/ui/src/lib/types";
import type { ChatMenuAction } from "@src/logic/chats/chatMenu";
import type { ModeratorChatAction } from "@src/logic/moderation/chatModeration";
import type { HeaderSearchStatus } from "@openchat/ui/src/features/components/ConversationHeader.svelte";

// The web conversation's own props: its header's menu and a message's menu. Its messages are
// logic/conversation/messageRow's and its composer's props logic/composer/composerProps', which
// the native tree shows too.

// ── the header's menu ──

type HeaderMenuItem = MenuItem & { id: string };

const K = "ui.conversationHeader.menu.";
const icon = (name: string) => `var(--icon-${name}) center/contain no-repeat`;

export type HeaderMenuState = {
    kind: "user" | "group" | "channel";
    favourite: boolean;
    muted: boolean;
    everyoneMuted: boolean;
    /** A DM with a bot can't be muted. */
    isBot: boolean;
    /** There are unread messages to mark as read. */
    unread: boolean;
    /** Leave, delete, block and unblock, as logic/chats/chatMenu offers them. */
    actions: ChatMenuAction[];
    /** "Unblock user", which the library has no words for. */
    unblockLabel: string;
    /** A DM's bot's items, in the app's words. */
    botLabels: { permissions: string; remove: string };
    /** Someone who can edit the group or channel: "Manage", else its details. */
    canEdit: boolean;
    /**
     * "Invite {level} members", the app's words, for someone the chat's permissions let invite
     * (`chatDetailsPermissions`' `canInvite`); none for anyone else.
     */
    inviteLabel: string | undefined;
    /** "Share to chat", the app's words, where Invite & share opens (`canOpenInvite`); else none. */
    shareLabel: string | undefined;
    /**
     * "Filter proposals", in the app's words, in a proposals chat where the right column can show
     * its filters; none elsewhere.
     */
    proposalFilters?: string;
    /** "Make proposal", in the app's words, where one can be made (`makeProposalTo`); else none. */
    makeProposalLabel?: string;
    /**
     * A platform moderator's items (logic/moderation/chatModeration), with the app's words:
     * freeze or unfreeze a group, suspend or unsuspend the person in a DM (none on a channel).
     */
    moderation: { action: ModeratorChatAction; label: string }[];
};

/**
 * ConversationHeader's menu, as the design's (`_chatMenu`): for a group or channel, Manage (or its
 * details), Invite members (not in `_chatMenu`: the old desktop menu's), favourite, mute,
 * @everyone, mark as read, copy link and Share to chat, then leave; for a DM,
 * favourite, mute, chat settings, then block and delete. Leave, delete, block and unblock show only where the
 * app allows them. A proposals chat's filters follow Manage (`proposalFiltersItem`), then Make proposal. Last, a platform
 * moderator's items (`moderationMenuItems`). Picking one reports its id (`onMenu`, or `onLeave`).
 */
export function headerMenuItems(state: HeaderMenuState): HeaderMenuItem[] {
    const group = state.kind !== "user";
    const noun = state.kind === "channel" ? "Channel" : "Group";
    const items: HeaderMenuItem[] = [];
    if (group) {
        items.push({
            id: "manage",
            label: K + (state.canEdit ? `manage${noun}` : `${noun.toLowerCase()}Details`),
            mask: icon(state.canEdit ? "gear" : "info"),
        });
        if (state.inviteLabel !== undefined) {
            items.push({ id: "invite", label: state.inviteLabel, mask: icon("invite") });
        }
    }
    items.push(...proposalFiltersItem(state));
    // TODO(design): the design has no Make proposal
    if (state.makeProposalLabel !== undefined) {
        items.push({ id: "makeProposal", label: state.makeProposalLabel, mask: icon("edit") });
    }
    items.push(
        state.favourite
            ? { id: "unfavourite", label: K + "removeFromFavourites", mask: icon("heart") }
            : { id: "favourite", label: K + "addToFavourites", mask: icon("heart") },
    );
    if (!state.isBot) {
        items.push(
            state.muted
                ? { id: "unmute", label: K + "unmuteNotifications", mask: icon("bell") }
                : { id: "mute", label: K + "muteNotifications", mask: icon("bell-off") },
        );
    }
    if (!group) {
        items.push({ id: "chatSettings", label: K + "chatSettings", mask: icon("gear") });
    }
    if (group) {
        items.push(
            state.everyoneMuted
                ? { id: "unmuteEveryone", label: K + "unmuteEveryone", mask: icon("at") }
                : { id: "muteEveryone", label: K + "muteEveryone", mask: icon("at") },
        );
        if (state.unread) {
            items.push({ id: "markRead", label: K + "markAsRead", mask: icon("check") });
        }
        items.push({ id: "copyUrl", label: K + "copyUrl", mask: icon("link") });
        if (state.shareLabel !== undefined) {
            items.push({ id: "share", label: state.shareLabel, mask: icon("share") });
        }
    }
    for (const action of state.actions) {
        items.push(actionItem(action, state));
    }
    items.push(...moderationMenuItems(state));
    return items;
}

/**
 * A proposals chat's "Filter proposals" (id "proposalFilters"), which opens its filters in the right
 * column, as the old desktop header's filter button did. A preview has it too (`readonlyMenuItems`).
 * TODO(design): the design has no filters entry.
 */
export function proposalFiltersItem(state: HeaderMenuState): HeaderMenuItem[] {
    return state.proposalFilters === undefined
        ? []
        : [{ id: "proposalFilters", label: state.proposalFilters, mask: icon("list") }];
}

/**
 * The header's menu on a read-only chat (a preview, or a suspended user's): a group's or channel's
 * Copy link, as the design's preview mode keeps it (`convMenuItems`), a proposals chat's filters
 * and a platform moderator's items. Nothing that needs the user to be in the chat.
 */
export function readonlyMenuItems(state: HeaderMenuState): HeaderMenuItem[] {
    return [
        ...proposalFiltersItem(state),
        ...(state.kind === "user"
            ? []
            : [{ id: "copyUrl", label: K + "copyUrl", mask: icon("link") }]),
        ...moderationMenuItems(state),
    ];
}

const MODERATION_ICONS: Record<ModeratorChatAction, string> = {
    freeze: "lock",
    unfreeze: "lock-open",
    suspend: "user-minus",
    unsuspend: "user",
};

/**
 * A platform moderator's items, the old desktop menu's (freeze or unfreeze a group, suspend or
 * unsuspend the person in a DM), a preview's too (`readonlyMenuItems`; the old preview footer's
 * Freeze button; a channel's community is frozen from the community's header menu instead). TODO(design): the design has no moderator
 * items; they go at the end of the menu, freezing and suspending as danger items.
 */
export function moderationMenuItems(state: HeaderMenuState): HeaderMenuItem[] {
    return state.moderation.map(({ action, label }) => ({
        id: action,
        label,
        mask: icon(MODERATION_ICONS[action]),
        variant: action === "freeze" || action === "suspend" ? "danger" : "regular",
    }));
}

/** The quick panel's menu: the header's without what the panel shows as buttons (favourite,
 *  mute, @everyone, Invite) or its own cog (Manage), as the design's `_panelMenu`. */
export function panelMenuItems(state: HeaderMenuState): HeaderMenuItem[] {
    const shown = new Set([
        "manage",
        "invite",
        "favourite",
        "unfavourite",
        "mute",
        "unmute",
        "muteEveryone",
        "unmuteEveryone",
    ]);
    return headerMenuItems(state).filter((item) => !shown.has(item.id));
}

function actionItem(action: ChatMenuAction, state: HeaderMenuState): HeaderMenuItem {
    switch (action) {
        case "leave":
            return {
                id: "leave",
                label: K + (state.kind === "channel" ? "leaveChannel" : "leaveGroup"),
                mask: icon("exit"),
                variant: "danger",
            };
        case "delete":
            return {
                id: "delete",
                label: K + "deleteChat",
                mask: icon("trash"),
                variant: "danger",
            };
        case "block":
            return { id: "block", label: K + "blockUser", mask: icon("ban"), variant: "danger" };
        case "unblock":
            return { id: "unblock", label: state.unblockLabel, mask: icon("ban") };
        case "bot_permissions":
            return { id: action, label: state.botLabels.permissions, mask: icon("shield") };
        case "remove_bot":
            return {
                id: action,
                label: state.botLabels.remove,
                mask: icon("trash"),
                variant: "danger",
            };
    }
}

/** One of a message's actions as MessageActions lists it; `label` is the app's resource key. */
export type MessageMenuItem =
    | { action: OfferedAction; label: string; mask: string; variant: "regular" | "danger" }
    | { action: "separator"; label: ""; variant: "separator" };

type MessageMenuEntry = { action: OfferedAction; label: string; icon: string };

// what a message's menu lists, in order: what's done with the message, then (after a separator)
// what acts on its sender or removes it
const MESSAGE_MENU: MessageMenuEntry[] = [
    { action: "reply", label: "quoteReply", icon: "reply" },
    { action: "start_thread", label: "thread.menu", icon: "threads" },
    { action: "follow_thread", label: "followThread", icon: "bell" },
    { action: "unfollow_thread", label: "unfollowThread", icon: "bell-off" },
    { action: "edit", label: "editMessage", icon: "edit" },
    { action: "forward", label: "forward", icon: "forward" },
    { action: "reply_privately", label: "replyPrivately", icon: "dm" },
    { action: "copy", label: "copy", icon: "copy" },
    { action: "copy_url", label: "copyMessageUrl", icon: "link" },
    { action: "share", label: "share", icon: "share" },
    { action: "translate", label: "translateMessage", icon: "lang" },
    { action: "untranslate", label: "untranslateMessage", icon: "lang" },
    { action: "pin", label: "pinMessage", icon: "pin" },
    { action: "unpin", label: "unpinMessage", icon: "pin" },
    { action: "remind", label: "reminders.menu", icon: "clock" },
    { action: "cancel_reminder", label: "reminders.cancel", icon: "clock" },
    { action: "retry", label: "retryMessage", icon: "refresh" },
    { action: "reveal", label: "revealDeletedMessage", icon: "eye" },
    { action: "undelete", label: "undeleteMessage", icon: "rotate-back" },
    // a proposal folded to one line (its type's filter or the reader's own), as the old menus
    { action: "collapse_proposal", label: "proposal.collapse", icon: "chevron-up" },
    // a revealed deleted message back behind its placeholder (`hideRevealedMessage`)
    { action: "hide", label: "hideRevealedMessage", icon: "eye-off" },
    // last before the danger items, as in the old desktop menu
    { action: "tip", label: "tip.menu", icon: "coin" },
];

const MESSAGE_MENU_DANGER: MessageMenuEntry[] = [
    { action: "block_user", label: "blockUser", icon: "ban" },
    { action: "report", label: "report.menu", icon: "flag" },
    { action: "delete", label: "deleteMessage", icon: "trash" },
    { action: "delete_for_me", label: "deleteMessageForMe", icon: "trash" },
];

/**
 * A message's menu (MessageActions' items) for what it offers (`messageMenu`). Only the actions
 * this screen carries out are listed (a proposal's and the rest wait for theirs).
 */
export function messageMenuItems(actions: ReadonlySet<OfferedAction>): MessageMenuItem[] {
    const item =
        (variant: "regular" | "danger") =>
        (entry: MessageMenuEntry): MessageMenuItem => ({
            action: entry.action,
            label: entry.label,
            mask: `var(--icon-${entry.icon})`,
            variant,
        });
    const regular = MESSAGE_MENU.filter((e) => actions.has(e.action)).map(item("regular"));
    const danger = MESSAGE_MENU_DANGER.filter((e) => actions.has(e.action)).map(item("danger"));
    const separator: MessageMenuItem[] =
        regular.length > 0 && danger.length > 0
            ? [{ action: "separator", label: "", variant: "separator" }]
            : [];
    return [...regular, ...separator, ...danger];
}

// ── the header's search in the chat ──

/**
 * How the header's search stands, from the chat's search (logic/conversation/chatSearch):
 * searching, the match shown of how many (0 the newest), none found, or nothing to say (nothing
 * typed yet, a term too short to search, a failed search).
 */
export function headerSearchStatus(search: {
    searching: boolean;
    total: number;
    current: number;
    noMatches: boolean;
}): HeaderSearchStatus {
    if (search.searching) return { kind: "searching" };
    if (search.total > 0) return { kind: "matches", current: search.current, total: search.total };
    return search.noMatches ? { kind: "none" } : { kind: "idle" };
}
