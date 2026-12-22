import type { UnreadCounts } from "@client";
import type { NativeTab } from "@openchat/ui/src/native/types";
import { chatsUnreadMark, unreadLit } from "@src/logic/chats/unreadMark";
import { NATIVE_TABS, type NativeTabId } from "../router/locations";

// The tab bar's tabs (TabBar): icon-only, each with its accessible name; the unread count on Chats
// (a dot for a mention in a muted chat alone), a dot on Communities and on Activity, the user's
// photo on You when they have one (native design notes §1 Structure 1; Communities' dot is ours).

export type TabBarData = {
    /** Each tab's name, translated. */
    labels: Record<NativeTabId, string>;
    /** The DMs and groups with unread messages, and whether any mentions the user. */
    chatsUnread: UnreadCounts;
    /** The same for the channels of the communities the user can open. */
    communitiesUnread: UnreadCounts;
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

// Communities has a dot and no number: its switcher has each community's count
function unreadMark(id: NativeTabId, data: TabBarData): Pick<NativeTab, "dot" | "count"> {
    switch (id) {
        case "chats":
            return chatsUnreadMark(data.chatsUnread);
        case "communities":
            return { dot: unreadLit(data.communitiesUnread) };
        case "activity":
            return { dot: data.activityUnread };
        default:
            return {};
    }
}

export function tabBarTabs(data: TabBarData): TabBarTab[] {
    return NATIVE_TABS.filter((id) => id !== "wallet" || data.wallet).map((id) => ({
        id,
        label: data.labels[id],
        icon: ICONS[id],
        ...unreadMark(id, data),
        avatarUrl: id === "you" ? data.photoUrl : undefined,
    }));
}
