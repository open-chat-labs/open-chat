// Pins (#10550 phase 3): pinned messages in a group or channel (the backend has none in a DM), as
// the old trees offer them, and where the new trees show them. Pinning a chat in the list is in
// groups.mjs (group-pin). Legacy refs are under frontend/app/src.

const PIN = "a pinned message is in the other person's pinned messages, until it's unpinned";
const PIN_LINK =
    "a tap on a link in a pinned message goes to the message, and doesn't follow the link";

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    {
        id: "pin-message",
        capability: "Pin a message, shown pinned to everyone in the chat",
        legacy: [
            "components/home/ChatMessageMenu.svelte:438",
            "components_mobile/home/ChatMessageOptions.svelte:677",
        ],
        ...both(PIN),
    },
    {
        id: "pin-unpin",
        capability: "Unpin a message from its menu",
        legacy: [
            "components/home/ChatMessageMenu.svelte:427",
            "components_mobile/home/ChatMessageOptions.svelte:675",
        ],
        ...both(PIN),
    },
    {
        id: "pin-list",
        capability: "Open the chat's pinned messages",
        legacy: [
            "components/home/CurrentChatMenu.svelte:331",
            "components/home/RightPanel.svelte:299",
            "components_mobile/home/CurrentChatMenu.svelte:168",
            "components_mobile/home/SlidingModals.svelte:867",
        ],
        desktop: PIN,
        mobile: PIN,
    },
    {
        id: "pin-jump",
        capability: "Go to a pinned message in the chat from the list",
        legacy: [
            "components/home/pinned/PinnedMessage.svelte:115",
            "components_mobile/home/pinned/PinnedMessage.svelte:92",
        ],
        desktop: { untested: "not yet" },
        mobile: PIN_LINK,
    },
    {
        id: "pin-list-unpin",
        capability: "Unpin a message from the pinned list",
        legacy: [
            "components/home/pinned/PinnedMessage.svelte:172",
            "components_mobile/home/pinned/PinnedMessage.svelte:147",
        ],
        ...both({ untested: "not yet" }),
    },
    {
        id: "pin-unread",
        capability: "New pins marked on the header's pin icon until they're seen",
        legacy: ["components/home/CurrentChatMenu.svelte:334"],
        desktop: {
            untested:
                "built: web/features/conversation/ConversationScreen.svelte (unreadPinned dot)",
        },
        mobile: { missing: "#11013" },
    },
    {
        id: "pin-permission",
        capability: "Pin is offered only to roles with the pin-messages permission",
        legacy: [
            "components/home/CurrentChat.svelte:365",
            "components_mobile/home/CurrentChat.svelte:311",
        ],
        ...both(
            "tips, calls, pinning, @everyone and polls kept for admins aren't offered to a member, and are once they're one",
        ),
    },
    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "pin-mark",
        capability: "A pinned message carries a pin mark in the chat",
        legacy: [
            "components/home/CurrentChatMessages.svelte:312",
            "components/home/TimeAndTicks.svelte:91",
            "components_mobile/home/ChatMessage.svelte:112",
            "components_mobile/home/message/MessageMetadata.svelte:133",
        ],
        desktop: {
            difference: "a pinned message has no mark in the chat",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference:
                "pinned messages show in the strip under the header, with no mark on the bubble",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "pin-list-media",
        capability:
            "The pinned list shows each message as the chat does: its photo, video, file, poll or transfer, and its reply quote",
        legacy: [
            "components/home/pinned/PinnedMessage.svelte:143",
            "components_mobile/home/pinned/PinnedMessage.svelte:121",
        ],
        desktop: {
            difference: "each pin is a line of text that jumps to the message",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            untested:
                "built: native/features/conversation/PinnedMessagesScreen.svelte (logic/conversation/messageRow)",
        },
    },
    {
        id: "pin-list-newest",
        capability: "The pinned list opens at the newest pin",
        legacy: [
            "components/home/pinned/PinnedMessages.svelte:55",
            "components_mobile/home/pinned/PinnedMessages.svelte:46",
        ],
        desktop: "the pinned messages open at the newest one",
        mobile: {
            untested:
                "built: native/features/conversation/PinnedMessagesScreen.svelte (the list starts at the bottom)",
        },
    },
    {
        id: "pin-list-sender-profile",
        capability: "Open a pinned message's sender's profile from the pinned list",
        legacy: [
            "components/home/pinned/PinnedMessage.svelte:77",
            "components_mobile/home/pinned/PinnedMessage.svelte:54",
        ],
        desktop: {
            difference: "the sender's name and picture do nothing",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "a tap anywhere on a pinned message goes to it in the chat",
            decided: "Julian 2026-12-22",
        },
    },
];
