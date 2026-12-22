// Getting about (#11170): what the old trees do with the browser's own controls, and what the chat
// list and a chat's header show and offer. Legacy refs are under frontend/app/src.

export const rows = [
    {
        id: "navigation-browser-back",
        capability: "The browser's back closes the page open over the one its URL names",
        legacy: ["components_mobile/home/SlidingModals.svelte:227"],
        desktop: {
            difference: "dialogs and panels with no URL aren't in the browser's history",
            decided: "Julian 2026-12-17",
        },
        mobile: "the browser's back closes a sheet, then the screen under it, then leaves the page",
    },

    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "navigation-mark-all-read",
        capability: "Mark every chat in Chats, or in Favourites, as read",
        legacy: [
            "components/home/communities/GroupChatsMenu.svelte:60",
            "components/home/communities/FavouriteChatsHeader.svelte:41",
        ],
        desktop:
            "Mark all as read clears what's unread in Chats, then in Favourites, and is offered only while something is",
        mobile: {
            untested: "built: native/features/chats/ChatsScreen.svelte (Mark all as read)",
        },
    },
    {
        id: "navigation-chats-tab-mention",
        capability: "The Chats tab lights for a mention in a muted chat",
        legacy: ["components_mobile/home/bottom_bar/BottomBar.svelte:62"],
        desktop: {
            untested: "built: web/features/rail/rail.adapter.ts (logic/chats/unreadMark.ts)",
        },
        mobile: {
            untested: "built: native/shell/tabBar.adapter.ts (logic/chats/unreadMark.ts)",
        },
    },
    {
        id: "navigation-favourite-community",
        capability:
            "A favourited channel names its community, on its row in Favourites and in the chat's header",
        legacy: [
            "components/home/ChatSummary.svelte:330",
            "components/home/CurrentChatHeader.svelte:141",
            "components_mobile/home/ChatSummary.svelte:430",
            "components_mobile/home/CurrentChatHeader.svelte:181",
        ],
        desktop: "a channel in Favourites names its community, on its row and in its header",
        mobile: "a channel in Favourites names its community, on its row and in its header",
    },
    {
        id: "navigation-favourite-heart",
        capability: "A favourited chat's row shows a heart outside Favourites",
        legacy: ["components/home/ChatSummary.svelte:367"],
        desktop: {
            difference: "the list has no heart, and favourites have their own section",
            decided: "Julian 2026-12-22",
        },
        mobile: { untested: "built: native/features/chats/chats.adapter.ts (fav)" },
    },
    {
        id: "navigation-blocked-list",
        capability: "A direct chat with someone you've blocked is marked in the chat list",
        legacy: ["components/home/ChatSummary.svelte:108"],
        desktop: {
            difference: "the list does not mark a blocked person, and the message box says so",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },
    {
        id: "navigation-blocked-header",
        capability: "A blocked person's chat header says Blocked under their name",
        legacy: [
            "components/home/CurrentChatHeader.svelte:210",
            "components_mobile/home/CurrentChatHeader.svelte:211",
        ],
        desktop: {
            difference: "the header does not say Blocked, and the message box does",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the header shows last online, and the banner below says blocked",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "navigation-header-username",
        capability: "A direct chat's header shows the person's @username",
        legacy: ["components/home/CurrentChatHeader.svelte:204"],
        desktop: {
            difference: "the header does not show the username",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },
    {
        id: "navigation-header-typing",
        capability: "Who's typing shows in the chat's header, in place of its subtitle",
        legacy: [
            "components_mobile/home/CurrentChatHeader.svelte:213",
            "components/home/CurrentChatHeader.svelte:214",
        ],
        desktop: { difference: "typing shows in the conversation", decided: "Julian 2026-12-22" },
        mobile: { difference: "typing shows in the conversation", decided: "Julian 2026-12-22" },
    },
    {
        id: "navigation-header-menu-read-only",
        capability: "A read-only chat's header, and a guest's, has no menu",
        legacy: [
            "components_mobile/home/CurrentChatHeader.svelte:151",
            "components/home/CurrentChatHeader.svelte:227",
        ],
        desktop: {
            difference: "there is a short menu with Copy link",
            decided: "Julian 2026-12-22",
        },
        mobile: { difference: "there is a short menu", decided: "Julian 2026-12-22" },
    },
    {
        // a group's or channel's is groups.mjs group-link-menu
        id: "navigation-direct-link",
        capability: "Copy a direct chat's link from its menu",
        legacy: [
            "components/home/CurrentChatMenu.svelte:427",
            "components_mobile/home/CurrentChatMenu.svelte:153",
        ],
        desktop: {
            difference: "only groups and channels have Copy link",
            decided: "Julian 2026-12-22",
        },
        mobile: { difference: "the chat menu has no Copy link", decided: "Julian 2026-12-22" },
    },
    {
        id: "navigation-search-group-description",
        capability: "A public group found by search shows its description under its name",
        legacy: [
            "components/home/ChatList.svelte:308",
            "components_mobile/home/NewMessage.svelte:121",
        ],
        desktop: {
            difference: "a found group shows its member count",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "a found group shows its member count",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "navigation-search-user-badges",
        capability: "People found by search show their Diamond, streak and CHIT badges",
        legacy: [
            "components/MatchingUser.svelte:50",
            "components/home/ChatList.svelte:272",
            "components_mobile/MatchingUser.svelte:71",
        ],
        desktop: { difference: "search results show no badges", decided: "Julian 2026-12-22" },
        mobile: { difference: "search results show no badges", decided: "Julian 2026-12-22" },
    },
    {
        id: "navigation-picker-badges",
        capability:
            "The forward and share chat pickers show people's badges and when they were last online",
        legacy: [
            "components/SelectChatModal.svelte:270",
            "components_mobile/SelectChatModal.svelte:272",
        ],
        desktop: { difference: "a picker row shows no badges", decided: "Julian 2026-12-22" },
        mobile: {
            difference: "a picker row shows the picture and name only",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "navigation-search-clears",
        capability: "The chat list's search empties once a result is picked",
        legacy: ["components/home/ChatList.svelte:120"],
        desktop: {
            difference: "the search text stays after a pick, and a change of scope empties it",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            untested: "built: native/features/chats/ChatsScreen.svelte (closeSearch on a pick)",
        },
    },
    {
        id: "navigation-chat-search-arrows",
        capability: "Arrow keys step through the results of a search in a chat",
        legacy: ["components/home/CurrentChatSearchHeader.svelte:118"],
        desktop: {
            difference: "Enter and Shift+Enter step through the results",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },
    {
        id: "navigation-row-kind-icon",
        capability:
            "A chat's row shows an icon for the kind of its last message: voice, GIF, image, transfer, swap, call and the rest",
        legacy: ["components_mobile/home/ChatSummary.svelte:150"],
        desktop: {
            difference: "the old desktop UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
        mobile: {
            difference: "only forwarded, sending and failed messages have an icon",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "navigation-row-mute-everyone",
        capability: "Mute @everyone from a chat's row menu in the list",
        legacy: [
            "components/home/ChatSummary.svelte:501",
            "components_mobile/home/ChatSummary.svelte:335",
        ],
        desktop: {
            difference: "Mute @everyone is in the chat header's menu",
            decided: "Julian 2026-12-22",
        },
        mobile: { difference: "the row menu has no Mute @everyone", decided: "Julian 2026-12-22" },
    },
    {
        id: "navigation-row-mark-read-disabled",
        capability:
            "A row's Mark as read shows disabled with nothing unread, and the whole row menu is off for a suspended user or a read-only chat",
        legacy: [
            "components_mobile/home/ChatSummary.svelte:391",
            "components/home/ChatSummary.svelte:533",
        ],
        desktop: {
            difference: "Mark as read shows only when something is unread",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "Mark as read shows only when something is unread",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "navigation-preview-row-menu",
        capability: "A previewed group's row has a menu, and a button that takes it off the list",
        legacy: ["components/home/ChatSummary.svelte:612"],
        desktop: {
            difference: "a previewed group's row has no menu, and Back takes it off the list",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },
    {
        id: "navigation-activity-formatted",
        capability: "Activity rows show their title and preview formatted",
        legacy: [
            "components/home/activity/ActivityEvent.svelte:119",
            "components_mobile/home/activity/ActivityEvent.svelte:101",
        ],
        desktop: { difference: "Activity rows are plain text", decided: "Julian 2026-12-22" },
        mobile: { difference: "Activity rows are plain text", decided: "Julian 2026-12-22" },
    },
    {
        id: "navigation-swipe-forward",
        capability: "Swipe left on someone else's message to forward it",
        legacy: ["components_mobile/home/ChatMessage.svelte:446"],
        desktop: {
            difference: "the old desktop UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
        mobile: {
            difference: "a swipe replies, or edits your own message",
            decided: "Julian 2026-12-22",
        },
    },
];
