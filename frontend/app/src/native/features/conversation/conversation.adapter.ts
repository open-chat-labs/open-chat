import type { NativeMenuItem } from "@openchat/ui/src/native/types";
import type { DisappearingSetting } from "@src/logic/chats/chatDisappearing.svelte";
import type { ChatMenuAction } from "@src/logic/chats/chatMenu";
import { disappearingChoicesWith } from "@src/logic/chats/disappearingMessages";
import type { ModeratorChatAction } from "@src/logic/moderation/chatModeration";

// The native conversation's own props (native design notes §3.3): its header's menu. Its call
// items are logic/conversation/callItem's and its messages logic/conversation/messageRow's, as the
// web's are. The words come in from the screen (`label`), translated, as the kit shows its rows'
// labels as they are.

/** An item of the header's menu. */
export type HeaderMenuAction =
    | "search"
    | "details"
    | "mute"
    | "unmute"
    | "favourite"
    | "unfavourite"
    | "disappearing"
    | "proposal_filters"
    | "make_proposal"
    | ChatMenuAction
    | ModeratorChatAction;

export type HeaderMenuState = {
    kind: "user" | "group" | "channel";
    muted: boolean;
    favourite: boolean;
    /** A DM with a bot can't be muted. */
    isBot: boolean;
    /** A previewed or lapsed chat has no Search in chat: it always finds nothing. */
    previewing: boolean;
    /** Leave, delete, block and unblock, as logic/chats/chatMenu offers them. */
    actions: ChatMenuAction[];
    /**
     * A platform moderator's freeze or suspend, as logic/moderation/chatModeration offers them
     * (none for anyone else).
     */
    moderation: ModeratorChatAction[];
    /**
     * The chat's disappearing messages, for someone who may set them (`canSetDisappearing`): a
     * submenu of Off and the lengths. Without it, no item.
     */
    disappearing?: DisappearingSetting;
    /** A proposals group (`hasProposals`), whose proposals can be filtered by type. */
    proposals?: boolean;
    /** A proposal can be made from the chat (`makeProposalTo`). */
    makeProposal?: boolean;
};

/** The disappearing submenu's words: Off, and a length ("8 hours") in the app's language. */
export type DisappearingWords = { off: string; duration: (id: string) => string };

// the disappearing submenu's rows: "disappearing:off", "disappearing:8 hours" …
const DISAPPEARING_ITEM = "disappearing:";

const ICONS: Record<HeaderMenuAction, string> = {
    search: "search",
    details: "info",
    mute: "bell-off",
    unmute: "bell",
    favourite: "heart",
    unfavourite: "heart",
    disappearing: "clock",
    proposal_filters: "list",
    make_proposal: "edit",
    leave: "exit",
    delete: "trash",
    block: "ban",
    unblock: "ban",
    bot_permissions: "shield",
    remove_bot: "trash",
    freeze: "lock",
    unfreeze: "lock-open",
    suspend: "user-minus",
    unsuspend: "user",
};

const DANGER: ReadonlySet<HeaderMenuAction> = new Set<HeaderMenuAction>([
    "leave",
    "delete",
    "block",
    "remove_bot",
    "freeze",
    "suspend",
]);

/**
 * The header's kebab menu (native plan 04): Search in chat (not while previewing), the details, a
 * proposals group's Filter proposals (previewing too: the filters are this device's),
 * Mute (or Unmute), the favourite, Disappearing messages (a submenu of Off and the lengths the
 * details offer: one setting with the details' switch), Make proposal in a proposals chat that takes
 * them, then, after a divider, leave, block or unblock, and delete, as the app allows them; last, after a divider of their own, a platform
 * moderator's Freeze or Unfreeze group, or Suspend or Unsuspend user (#11014), previewing or not:
 * a moderator often looks at a group they're not in (TODO(design): no place for them in the
 * design).
 */
export function headerMenuItems(
    state: HeaderMenuState,
    label: (action: HeaderMenuAction) => string,
    words?: DisappearingWords,
): NativeMenuItem[] {
    const item = (id: HeaderMenuAction): NativeMenuItem => ({
        id,
        label: label(id),
        icon: ICONS[id],
        danger: DANGER.has(id) || undefined,
    });
    const items: NativeMenuItem[] = state.previewing
        ? [item("details")]
        : [item("search"), item("details")];
    if (state.proposals) items.push(item("proposal_filters"));
    if (!state.isBot) items.push(item(state.muted ? "unmute" : "mute"));
    items.push(item(state.favourite ? "unfavourite" : "favourite"));
    if (state.disappearing !== undefined && words !== undefined) {
        items.push({
            ...item("disappearing"),
            submenu: disappearingSubmenu(state.disappearing, label("disappearing"), words),
        });
    }
    // TODO(design): the design has no Make proposal
    if (state.makeProposal) items.push(item("make_proposal"));
    state.actions.forEach((action, i) => {
        items.push({ ...item(action), separator: i === 0 || undefined });
    });
    state.moderation.forEach((action, i) => {
        items.push({ ...item(action), separator: i === 0 || undefined });
    });
    return items;
}

/**
 * The disappearing submenu: Off, then the lengths (the usual ones, and the chat's own where it's
 * another), the current one ticked. `disappearingPick` reads its rows' ids back.
 */
export function disappearingSubmenu(
    setting: DisappearingSetting,
    title: string,
    words: DisappearingWords,
): { title: string; items: NativeMenuItem[] } {
    const lengths = disappearingChoicesWith(setting.on ? setting.after : "");
    return {
        title,
        items: [
            { id: `${DISAPPEARING_ITEM}off`, label: words.off, selected: !setting.on },
            ...lengths.map((id) => ({
                id: `${DISAPPEARING_ITEM}${id}`,
                label: words.duration(id),
                selected: setting.on && setting.after === id,
            })),
        ],
    };
}

/** Whether a menu item is one of the disappearing submenu's rows (Off or a length). */
export function isDisappearingItem(id: string): boolean {
    return id.startsWith(DISAPPEARING_ITEM);
}

/**
 * What a pick from the disappearing submenu sets: a length switches them on for it; Off switches
 * them off. None for another item, or for the setting they already have.
 */
export function disappearingPick(
    id: string,
    current: DisappearingSetting,
): DisappearingSetting | undefined {
    if (!isDisappearingItem(id)) return undefined;
    const picked = id.slice(DISAPPEARING_ITEM.length);
    const next: DisappearingSetting =
        picked === "off" ? { on: false, after: current.after } : { on: true, after: picked };
    const same = next.on === current.on && (!next.on || next.after === current.after);
    return same ? undefined : next;
}

/**
 * Whether the list shows its small spinner at the top (never one in the middle of the screen):
 * its first messages are on their way from the backend, none being in the cache. (A chat still
 * being selected, as a link opens a channel while its community loads, shows it in place of the
 * list.) A chat with nothing to load starts initialised, so its empty list shows none.
 */
export function listWaiting(list: { initialised: boolean; items: number }): boolean {
    return !list.initialised && list.items === 0;
}

/**
 * Whether a thread's list shows its small spinner: its replies are on their way, none being in
 * yet. A thread that doesn't exist yet (Reply in thread on a message without one) has nothing to
 * load, so it shows its root and the composer at once (N8a, from testing).
 */
export function threadWaiting(thread: {
    initialised: boolean;
    replies: number;
    /** The root has a thread (its summary): there are replies to load. */
    exists: boolean;
}): boolean {
    return thread.exists && !thread.initialised && thread.replies === 0;
}
