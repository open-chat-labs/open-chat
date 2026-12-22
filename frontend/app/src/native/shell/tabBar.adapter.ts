import type { UnreadCounts } from "@client";
import type { NativeTab } from "@openchat/ui/src/native/types";
import { chatsUnreadMark } from "@src/logic/chats/unreadMark";
import { NATIVE_TABS, type NativeTabId } from "../router/locations";

// The tab bar's tabs (TabBar): icon-only, each with its accessible name; the unread count on Chats
// (a dot for a mention in a muted chat alone), a dot on Activity, the user's photo on You when they have one (native design notes §1 Structure 1).

export type TabBarData = {
    /** Each tab's name, translated. */
    labels: Record<NativeTabId, string>;
    /** The DMs and groups with unread messages, and whether any mentions the user. */
    chatsUnread: UnreadCounts;
    /** Unread activity. */
    activityUnread: boolean;
    /** The user's photo, if they have one. */
    photoUrl: string | undefined;
    /** Whether this build has the wallet (an app store build doesn't). */
    wallet: boolean;
};

const ICONS: Record<NativeTabId, string> = {
    chats: "chat",
    communities: "community",
    wallet: "wallet",
    activity: "bell",
    you: "user",
};

/** A tab of the bar, with its id as the tab it is. */
export type TabBarTab = NativeTab & { id: NativeTabId };

export function tabBarTabs(data: TabBarData): TabBarTab[] {
    return NATIVE_TABS.filter((id) => id !== "wallet" || data.wallet).map((id) => ({
        id,
        label: data.labels[id],
        icon: ICONS[id],
        dot: id === "activity" ? data.activityUnread : undefined,
        ...(id === "chats" ? chatsUnreadMark(data.chatsUnread) : {}),
        avatarUrl: id === "you" ? data.photoUrl : undefined,
    }));
}
