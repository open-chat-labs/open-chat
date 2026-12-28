// Threads (#10550 phase 3): what the old trees let a user do with a message's thread, and with the
// threads they follow, and where the new trees show it. Legacy refs are under frontend/app/src.

const THREAD = "a reply in a thread reaches the message's author, counted on its replies link";

const KEPT =
    "reacting, polls and thread replies kept for admins aren't offered to a member, and are once they're one";

const LIST_MENU = "a thread is marked read, then unfollowed, from its row in the list of threads";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    {
        id: "thread-start",
        capability: "Start a thread on a message (Reply in thread)",
        legacy: [
            "components/home/ChatMessageMenu.svelte:300",
            "components_mobile/home/ChatMessageOptions.svelte:628",
        ],
        ...both(THREAD),
    },
    {
        id: "thread-reply",
        capability: "Reply in a thread, reaching the chat's other members",
        legacy: [
            "components/home/thread/Thread.svelte:440",
            "components_mobile/home/thread/Thread.svelte:396",
        ],
        ...both(THREAD),
    },
    {
        id: "thread-open",
        capability: "Open a message's thread from its replies link (count, faces, last reply)",
        legacy: [
            "components/home/ChatMessage.svelte:847",
            "components_mobile/home/ChatMessage.svelte:792",
        ],
        ...both(THREAD),
    },
    {
        id: "thread-new-replies",
        capability: "New replies counted on a followed thread's replies link",
        legacy: ["components_mobile/home/message/ThreadSummary.svelte:39"],
        ...both({ untested: "not yet" }),
    },
    {
        id: "thread-follow",
        capability: "Follow and unfollow a thread from a message's menu",
        legacy: [
            "components/home/ChatMessageMenu.svelte:344",
            "components_mobile/home/ChatMessageOptions.svelte:653",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "thread-link",
        capability: "A link to a thread, or to a reply in one, opens the thread",
        legacy: ["components/Router.svelte:282", "components_mobile/Router.svelte:319"],
        ...both({ untested: "not yet" }),
    },
    {
        id: "thread-list",
        capability: "List the threads followed in a community's channels, and open one",
        legacy: [
            "components/home/ChatList.svelte:205",
            "components_mobile/home/ChatList.svelte:129",
        ],
        desktop: { untested: "not yet" },
        mobile: { untested: "not yet (the community page's Threads row)" },
    },
    {
        id: "thread-list-chats",
        capability: "List the threads followed in groups and direct chats, and open one",
        legacy: [
            "components/home/ChatList.svelte:205",
            "components_mobile/home/ChatList.svelte:129",
        ],
        desktop: { untested: "not yet" },
        mobile: { missing: "#11013" },
    },
    {
        id: "thread-unread",
        capability: "Unread thread replies counted on the threads entry, cleared once read",
        legacy: [
            "components/home/ChatList.svelte:204",
            "components_mobile/home/ThreadIndicator.svelte:33",
        ],
        desktop: { untested: "not yet" },
        // the muted count the row leaves out is communities' community-threads-unread-muted
        mobile: { untested: "not yet (a community's Threads row only)" },
    },
    {
        id: "thread-list-replies",
        capability: "The list shows each thread's latest replies, read on sight",
        legacy: [
            "components/home/thread/ThreadPreview.svelte:67",
            "components_mobile/home/thread/ThreadPreview.svelte:77",
        ],
        ...both({ missing: "#11013" }),
    },
    {
        id: "thread-list-unfollow",
        capability: "Unfollow a thread from its row in the list",
        legacy: [
            "components/home/thread/ThreadPreview.svelte:130",
            "components_mobile/home/thread/ThreadPreview.svelte:149",
        ],
        ...both(LIST_MENU),
    },
    {
        id: "thread-list-mark-read",
        capability: "Mark a thread read from its row in the list",
        legacy: ["components_mobile/home/thread/ThreadPreview.svelte:152"],
        ...both(LIST_MENU),
    },
    {
        id: "thread-typing",
        capability: "See who's typing in a thread",
        legacy: [
            "components/home/thread/ThreadHeader.svelte:58",
            "components_mobile/home/thread/ThreadHeader.svelte:48",
        ],
        ...both({ untested: "not yet (over the composer, not the header)" }),
    },
    {
        id: "thread-permission",
        capability: "Replying in threads follows the chat's thread permissions",
        legacy: [
            "components/home/CurrentChat.svelte:368",
            "components_mobile/home/CurrentChat.svelte:314",
        ],
        ...both(KEPT),
    },
    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "thread-unfollowed-unread",
        capability:
            "A thread you don't follow shows a muted dot on its replies link while it has replies you haven't read",
        legacy: ["components_mobile/home/message/ThreadSummary.svelte:39"],
        desktop: {
            difference: "the old desktop UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
        mobile: {
            difference: "only threads you follow show unread replies",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "thread-scroll-top",
        capability: "A thread has a button to scroll to its top",
        legacy: [
            "components/home/ChatEventList.svelte:111",
            "components/home/thread/Thread.svelte:373",
            "components_mobile/home/ChatEventList.svelte:111",
            "components_mobile/home/thread/Thread.svelte:329",
        ],
        desktop: {
            difference: "a thread has no such button; its first message stays pinned at the top",
            decided: "Julian 2026-12-22",
        },
        mobile: { difference: "a thread has no such button", decided: "Julian 2026-12-22" },
    },
    {
        id: "thread-root-message",
        capability:
            "A thread shows its root message in full (photo, video, file, poll or transfer), to react to and tip",
        legacy: [
            "components/home/thread/Thread.svelte:103",
            "components_mobile/home/thread/Thread.svelte:91",
        ],
        desktop: {
            difference:
                "the first message is a small card pinned at the top, which opens the message",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the first message is a compact card pinned above the replies",
            decided: "Julian 2026-12-22",
        },
    },
];
