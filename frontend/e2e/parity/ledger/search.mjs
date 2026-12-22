// Search (#10550 phase 3): the chat list's search (your chats, and people and bots on OpenChat), a
// community's channels, a chat's own messages and Explore's communities, as the old trees offer
// them, and where the new trees show them. Finding a public group is in groups.mjs (group-find);
// searching members is the members area's. Legacy refs are under frontend/app/src.

const CHATS =
    "the chat list's search finds a group by its name, and leaves out the chats it doesn't match";
const IN_CHAT = "searching a chat finds its messages and steps between them @mobile-only";

const EXPLORE = "a community a Diamond member makes can be found in Explore and joined";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    {
        id: "search-chats",
        capability: "Search your chats by name from the chat list",
        legacy: ["components/home/ChatList.svelte:173"],
        ...both(CHATS),
    },
    {
        id: "search-archived",
        capability: "A search finds archived chats too",
        legacy: ["components/home/ChatList.svelte:232"],
        ...both({ untested: "not yet" }),
    },
    {
        id: "search-people",
        capability: "Find people and bots on OpenChat, and start a direct chat with one",
        legacy: [
            "components/home/ChatList.svelte:248",
            "components_mobile/home/NewMessage.svelte:141",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "search-channels",
        capability: "In a community, find channels you haven't joined",
        legacy: ["components/home/communities/details/BrowseChannels.svelte:50"],
        desktop: {
            untested:
                "built: web/features/chats/ChatsScreen.svelte (logic/communities/foundChannels.svelte.ts, otherChannels): the first 100, public or invited ones only",
        },
        mobile: { untested: "not yet (the community details' Search)" },
    },
    {
        id: "search-in-chat",
        capability: "Search a chat's messages and step through the matches",
        legacy: [
            "components/home/CurrentChatMenu.svelte:333",
            "components_mobile/home/CurrentChatMenu.svelte:151",
        ],
        desktop: {
            untested:
                "built: web/features/conversation/ConversationScreen.svelte (logic/conversation/chatSearch.svelte.ts)",
        },
        mobile: IN_CHAT,
    },
    {
        id: "search-in-chat-mention",
        capability: "Search a group's messages by @someone, picked from a list",
        legacy: [
            "components/home/CurrentChatSearchHeader.svelte:111",
            "components_mobile/home/CurrentChatSearchHeader.svelte:109",
        ],
        desktop: { missing: "#11004" },
        mobile: { missing: "#11210" },
    },
    {
        id: "search-explore",
        capability: "Search communities in Explore",
        legacy: [
            "components/home/communities/explore/Explore.svelte:136",
            "components_mobile/home/communities/explore/Explore.svelte:300",
        ],
        ...both(EXPLORE),
    },
    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "search-in-chat-wrap",
        capability: "Stepping past a chat's oldest match goes round to the newest, and back",
        legacy: [
            "components/home/CurrentChatSearchHeader.svelte:67",
            "components_mobile/home/CurrentChatSearchHeader.svelte:67",
        ],
        desktop: {
            untested:
                "built: web/features/conversation/ConversationScreen.svelte (search.older(true), newer(true))",
        },
        mobile: {
            difference: "the arrow is off at the oldest and the newest match",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "search-new-chat",
        capability:
            "New chat finds bots and public groups as well as people, and lists your group chats",
        legacy: [
            "components_mobile/home/NewMessage.svelte:140",
            "components_mobile/home/NewMessage.svelte:205",
        ],
        desktop: {
            untested:
                "built: web/features/chats/ChatsScreen.svelte (the chat list's search finds all three; no New chat screen, as old desktop)",
        },
        mobile: {
            difference: "New chat finds people only, and the Chats search finds bots and groups",
            decided: "Julian 2026-12-22",
        },
    },
];
