import type { ChatListScope } from "@client";
import { listFilterMemory } from "./listFilter";

/**
 * The chat list's known parts for a scope, before (and while) its data loads (#10705): which
 * header it has, whether the header's data is still loading, its title and search placeholder
 * (app i18n keys; undefined: the library's own), and whether it has the filter tabs. The same
 * for the real list and for its skeleton while the list's code loads, so nothing moves.
 * - chats and favourites: "Chats" (or "Favourites") with its menu, the tabs;
 * - a community: its picture, name and meta line, which are data (`headerLoading` until the
 *   community is in), and "Search channels", no tabs.
 */
export type ChatListChrome = {
    headerKind: "dms" | "community";
    headerLoading: boolean;
    titleKey: string | undefined;
    searchPlaceholderKey: string | undefined;
    showTabs: boolean;
};

export function chatListChrome(scope: ChatListScope, communityLoaded: boolean): ChatListChrome {
    const community = scope.kind === "community";
    return {
        headerKind: community ? "community" : "dms",
        headerLoading: community && !communityLoaded,
        titleKey: scope.kind === "favourite" ? "communities.favourites" : undefined,
        searchPlaceholderKey: community ? "searchChannelsPlaceholder" : undefined,
        showTabs: listFilterMemory(scope.kind) !== undefined,
    };
}
