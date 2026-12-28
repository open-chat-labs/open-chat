// Activity (#10550 phase 3): the feed of what others did to the user's messages (mentions,
// reactions, quote replies, tips, crypto, poll votes, accepted swaps), its unread mark, and the
// in-chat and chat-list signs of unread mentions. Sending a mention is messaging's (msg-mention),
// tipping is tips', and a poll vote or swap themselves are polls' and swaps'. The new trees share
// the rows' words with the old (logic/activity), so a kind's row reads the same in all four. Legacy
// refs are under frontend/app/src.

const REACTION = "a reaction to someone's message reaches their feed, and opens the message";
const MENTION = "a mention in a group reaches the mentioned person's feed, under Mentions";
const UNREAD = "the feed's unread marker shows for a new event, and Mark all read clears it";

const OPEN_CHAT = "an event's chat name opens the chat, and closes the feed";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    {
        id: "activity-open",
        capability: "Open the activity feed from the nav, and leave it",
        legacy: [
            "components/home/nav/LeftNav.svelte:193",
            "components/home/activity/ActivityFeed.svelte:74",
            "components_mobile/home/bottom_bar/BottomBar.svelte:202",
        ],
        ...both(REACTION),
    },
    {
        id: "activity-badge",
        capability: "Unread activity shows on the feed's nav entry",
        legacy: [
            "components/home/nav/LeftNav.svelte:200",
            "components_mobile/home/bottom_bar/BottomBar.svelte:67",
        ],
        desktop: UNREAD,
        mobile: UNREAD,
    },
    {
        id: "activity-mark-read",
        capability: "The feed's unread mark clears once it's been read",
        legacy: [
            "components/home/activity/ActivityFeed.svelte:36",
            "components_mobile/home/activity/ActivityFeed.svelte:68",
        ],
        // the old feeds marked everything read on opening: activity-open-marks-read
        ...both(UNREAD),
    },
    {
        id: "activity-live",
        capability: "New activity reaches the feed while it's open",
        legacy: [
            "components/home/activity/ActivityFeed.svelte:58",
            "components_mobile/home/activity/ActivityFeed.svelte:96",
        ],
        ...both(REACTION),
    },
    {
        id: "activity-open-event",
        capability: "Open an event: its chat, at the message",
        legacy: [
            "components/home/activity/ActivityFeed.svelte:41",
            "components_mobile/home/activity/ActivityFeed.svelte:73",
        ],
        ...both(REACTION),
    },
    {
        id: "activity-open-chat",
        capability: "Open an event's chat from its name",
        legacy: ["components/home/activity/ActivityEvent.svelte:101"],
        desktop: OPEN_CHAT,
        mobile: { missing: "#11013" },
    },
    {
        id: "activity-row",
        capability:
            "An event shows where it happened, the message's sender and text, or that it's gone",
        legacy: [
            "components/home/activity/ActivityEvent.svelte:124",
            "components_mobile/home/activity/ActivityEvent.svelte:120",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "activity-kind-icon",
        capability: "An icon on the event's picture says what kind of event it is",
        legacy: ["components/home/activity/ActivityEvent.svelte:114"],
        desktop: {
            untested:
                "built: openchat-ui ActivityRow's `icon`, from logic/activity/activityItem.ts",
        },
        mobile: { missing: "#11013" },
    },
    {
        id: "activity-time",
        capability: "An event's day and time",
        legacy: [
            "components/home/activity/ActivityEvent.svelte:104",
            "components_mobile/home/activity/ActivityFeed.svelte:125",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "activity-empty",
        capability: "An empty feed says there's no activity yet",
        legacy: [
            "components/home/nav/LeftNav.svelte:193",
            "components_mobile/home/activity/ActivityFeed.svelte:121",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "activity-mention",
        capability: "Someone mentioned you in a group or channel",
        legacy: [
            "logic/activity/activitySummary.ts:32",
            "components/home/activity/ActivityEvent.svelte:119",
            "components_mobile/home/activity/ActivityEvent.svelte:101",
        ],
        ...both(MENTION),
    },
    {
        id: "activity-reaction",
        capability: "Someone (and how many others) reacted to your message, with its reactions",
        legacy: [
            "logic/activity/activitySummary.ts:30",
            "components/home/activity/ActivityEvent.svelte:129",
            "components_mobile/home/activity/ActivityEvent.svelte:127",
        ],
        ...both(REACTION),
    },
    {
        id: "activity-quote-reply",
        capability: "Someone quote-replied to your message in a group or channel",
        legacy: [
            "logic/activity/activitySummary.ts:34",
            "components/home/activity/ActivityEvent.svelte:119",
            "components_mobile/home/activity/ActivityEvent.svelte:101",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "activity-tip",
        capability: "Someone (and how many others) tipped your message, with its tips",
        legacy: [
            "logic/activity/activitySummary.ts:36",
            "components/home/activity/ActivityEvent.svelte:136",
            "components_mobile/home/activity/ActivityEvent.svelte:141",
        ],
        // the chips show each token's total, where the old ones counted the tippers
        ...both({ untested: "not yet (each token's total, not the tippers' count)" }),
    },
    {
        id: "activity-crypto",
        capability: "Someone sent you crypto in a message",
        legacy: [
            "logic/activity/activitySummary.ts:38",
            "components/home/activity/ActivityEvent.svelte:119",
            "components_mobile/home/activity/ActivityEvent.svelte:101",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "activity-poll-vote",
        capability: "Someone (and how many others) voted in your poll",
        legacy: [
            "logic/activity/activitySummary.ts:40",
            "components/home/activity/ActivityEvent.svelte:119",
            "components_mobile/home/activity/ActivityEvent.svelte:101",
        ],
        ...both({ untested: "not yet (under All only, decided 2026-11-24)" }),
    },
    {
        id: "activity-swap-accepted",
        capability: "Someone accepted your swap offer",
        legacy: [
            "logic/activity/activitySummary.ts:47",
            "components/home/activity/ActivityEvent.svelte:119",
            "components_mobile/home/activity/ActivityEvent.svelte:101",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "activity-mention-jump",
        capability: "Jump to your first unread mention in a chat (the @ button)",
        legacy: [
            "components/home/ChatEventList.svelte:129",
            "components_mobile/home/ChatEventList.svelte:128",
        ],
        desktop: { untested: "not yet" },
        mobile: {
            untested:
                "built: native/features/conversation/ConversationScreen.svelte (logic/conversation/firstUnreadMention.ts)",
        },
    },
    {
        id: "activity-chat-mentions",
        capability: "A chat with unread mentions of you shows an @ in the chat list",
        legacy: [
            "components/home/ChatSummary.svelte:375",
            "components_mobile/home/ChatSummary.svelte:487",
        ],
        desktop: { untested: "not yet" },
        mobile: {
            untested:
                "built: native/features/chats/ChatsScreen.svelte (logic/chats/chatRow.ts mentions, ChatRow's @)",
        },
    },
    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "activity-open-marks-read",
        capability: "Opening the feed marks everything in it read",
        legacy: [
            "components/home/activity/ActivityFeed.svelte:36",
            "components_mobile/home/activity/ActivityFeed.svelte:68",
        ],
        desktop: {
            difference: "items stay unread until opened or Mark all read",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "items stay unread until opened or Mark all read",
            decided: "Julian 2026-12-22",
        },
    },
];
