// Messaging basics (#10550 phase 3): what the old trees let a user do with ordinary messages in an
// open chat, and where the new trees show it. Threads, pins, search, polls, money, calls and bots
// have ledgers of their own. Legacy refs are under frontend/app/src.

const SEND = "a direct message reaches the person it was sent to";
const EDIT = "an edited message reaches the other person, marked as edited";
const DELETE = "a deleted message is gone for the other person";
const DELETE_OTHERS = "a member can't delete someone else's message, and a moderator can";
const REPLY = "a reply reaches the other person quoting the message it replies to";
const REACT =
    "a reaction to a new DM's first message reaches the other person, and so does taking it back";
const MARKDOWN = "markdown in a message reaches the other person formatted";
const FORWARD = "a forwarded message reaches the chat it was forwarded to, marked as forwarded";
const MENTION = "someone mentioned in a group sees the mention by their name";
const PHOTO = "a photo reaches the other person with its caption";
const DISAPPEARING = "a chat whose messages disappear says after how long in its header";
const EXPIRY =
    "a disappearing message counts down, then leaves the open chat and closes its thread";

const UNDELETE =
    "a deleted message can be revealed and undeleted by its author, and a run of them expanded by others";
const REPLY_PRIVATELY =
    "Reply privately answers a group's message in a direct chat with its sender, quoting it";
const DOUBLE_CLICK = "a double-click edits your own message and replies to someone else's";
const PICKER = "any emoji can be picked to react with, past the menu's quick reactions";
const COPY =
    "a message's text and its link can be copied, and only a public group's message shared";
const TRANSLATE =
    "a Diamond member can translate someone's message and back, and anyone else is offered Diamond";
const RETRY = "a message that couldn't be sent says so, and Retry sends it once";
const SAYS_WHEN = "a line in the chat saying what changed says when";
const DRAFT =
    "formatting shows while it's written, and an unsent draft is kept while in another chat";
const GIF =
    "an emoji and a GIF picked in the composer reach the other person, the GIF with KLIPY's credit and a caption where it takes one";
const PASTE = "a photo pasted into the composer is sent as one";
const DROP = "a photo dropped on the conversation is sent as one";
const VOICE = "a voice message recorded in the composer reaches the other person, who can play it";
const PREVIEW = "a link's preview reaches the other person, until its sender removes it";
const BUILDER =
    "a swap offer made in the builder takes what's offered, with its fees, once it's sent";
const BLOCKED = "someone you've blocked can't reach you, and the setting hides them in groups too";
const INFO = "Message info says a message is sent, then read once the other person has seen it";
const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    {
        id: "msg-send",
        capability: "Send a text message",
        legacy: [
            "components/home/MessageEntry.svelte:279",
            "components_mobile/home/MessageEntry.svelte:509",
        ],
        ...both(SEND),
    },
    {
        id: "msg-edit",
        capability: "Edit your own message, marked as edited for everyone",
        legacy: [
            "components/home/ChatMessageMenu.svelte:522",
            "components_mobile/home/ChatMessageOptions.svelte:619",
        ],
        ...both(EDIT),
    },
    {
        id: "msg-delete",
        capability: "Delete your own message, gone for everyone",
        legacy: [
            "components/home/ChatMessageMenu.svelte:553",
            "components_mobile/home/ChatMessageOptions.svelte:708",
        ],
        ...both(DELETE),
    },
    {
        id: "msg-delete-others",
        capability: "Delete someone else's message with the delete-messages permission",
        legacy: [
            "components/home/ChatMessageMenu.svelte:553",
            "components_mobile/home/ChatMessageOptions.svelte:708",
        ],
        ...both(DELETE_OTHERS),
    },
    {
        id: "msg-reveal",
        capability: "Reveal a message you deleted",
        legacy: [
            "components/home/ChatMessageMenu.svelte:581",
            "components_mobile/home/ChatMessageOptions.svelte:720",
        ],
        ...both(UNDELETE),
    },
    {
        id: "msg-reveal-window",
        capability: "Your own deleted message can be revealed for 5 minutes",
        legacy: [
            "components/home/ChatMessageMenu.svelte:581",
            "components_mobile/home/ChatMessageOptions.svelte:720",
        ],
        ...both({ covered: "openchat-client/src/utils/messageMenu.spec.ts" }),
    },
    {
        id: "msg-reveal-blocked",
        capability: "Reveal a blocked person's message",
        legacy: [
            "components/home/ChatMessageMenu.svelte:581",
            "components_mobile/home/ChatMessageOptions.svelte:720",
        ],
        ...both(BLOCKED),
    },
    {
        id: "msg-undelete",
        capability: "Undelete a revealed deleted message",
        legacy: [
            "components/home/ChatMessageMenu.svelte:593",
            "components_mobile/home/ChatMessageOptions.svelte:725",
        ],
        ...both(UNDELETE),
    },
    {
        id: "msg-reply",
        capability: "Quote-reply to a message",
        legacy: [
            "components/home/ChatMessageMenu.svelte:449",
            "components_mobile/home/ChatMessageOptions.svelte:624",
        ],
        ...both(REPLY),
    },
    {
        id: "msg-reply-private",
        capability: "Reply privately to a group message, in a DM with its sender",
        legacy: [
            "components/home/ChatMessageMenu.svelte:485",
            "components_mobile/home/ChatMessageOptions.svelte:681",
        ],
        ...both(REPLY_PRIVATELY),
    },
    {
        id: "msg-dblclick",
        capability: "Double-click a message: edit your own, reply to someone else's",
        legacy: ["components/home/ChatMessage.svelte:293"],
        desktop: DOUBLE_CLICK,
        mobile: { missing: "#11013" },
    },
    {
        id: "msg-react",
        capability: "React to a message, and take the reaction back",
        legacy: [
            "components/home/ChatMessageMenu.svelte:284",
            "components_mobile/home/ChatMessageMenu.svelte:48",
        ],
        ...both(REACT),
    },
    {
        id: "msg-react-picker",
        capability: "Pick any emoji to react with",
        legacy: [
            "components/home/ChatMessage.svelte:512",
            "components_mobile/home/ChatMessage.svelte:554",
        ],
        ...both(PICKER),
    },
    {
        id: "msg-forward",
        capability: "Forward a message to another chat, marked as forwarded",
        legacy: [
            "components/home/ChatMessageMenu.svelte:475",
            "components_mobile/home/ChatMessageOptions.svelte:632",
        ],
        ...both(FORWARD),
    },
    {
        id: "msg-copy",
        capability: "Copy a message's text",
        legacy: [
            "components/home/ChatMessageMenu.svelte:390",
            "components_mobile/home/ChatMessageOptions.svelte:637",
        ],
        ...both(COPY),
    },
    {
        id: "msg-copy-link",
        capability: "Copy a message's link",
        legacy: [
            "components/home/ChatMessageMenu.svelte:378",
            "components_mobile/home/ChatMessageOptions.svelte:642",
        ],
        ...both(COPY),
    },
    {
        id: "msg-share",
        capability: "Share a public group's message through the device",
        legacy: [
            "components/home/ChatMessageMenu.svelte:368",
            "components_mobile/home/ChatMessageOptions.svelte:647",
        ],
        ...both(COPY),
    },
    {
        id: "msg-translate",
        capability: "Translate someone else's message (Diamond)",
        legacy: [
            "components/home/ChatMessageMenu.svelte:497",
            "components_mobile/home/ChatMessageOptions.svelte:686",
        ],
        ...both(TRANSLATE),
    },
    {
        id: "msg-auto-translate",
        capability: "Auto-translate banner for a chat in another language",
        legacy: ["components/home/CurrentChat.svelte:463"],
        ...both({ missing: "#11013" }),
    },
    {
        id: "msg-retry",
        capability: "Retry a message that failed to send",
        legacy: [
            "components/home/ChatMessageMenu.svelte:605",
            "components_mobile/home/ChatMessageOptions.svelte:703",
        ],
        ...both(RETRY),
    },
    {
        id: "msg-mention",
        capability: "Mention a member (@user), shown by name to everyone",
        legacy: [
            "components/home/MessageEntry.svelte:513",
            "components_mobile/home/MessageEntry.svelte:834",
        ],
        ...both(MENTION),
    },
    {
        id: "msg-mention-groups",
        capability: "Mention a user group",
        legacy: [
            "components/home/MessageEntry.svelte:513",
            "components_mobile/home/MessageEntry.svelte:834",
        ],
        ...both(
            "a community's user group can be made, mentioned in its channels, renamed and deleted",
        ),
    },
    {
        id: "msg-mention-everyone",
        capability: "Mention @everyone",
        legacy: [
            "components/home/MessageEntry.svelte:513",
            "components_mobile/home/MessageEntry.svelte:834",
        ],
        ...both(
            "tips, calls, pinning, @everyone and polls kept for admins aren't offered to a member, and are once they're one",
        ),
    },
    {
        id: "msg-markdown",
        capability: "Markdown in a message shows formatted",
        legacy: ["components/home/MessageEntry.svelte:215"],
        ...both(MARKDOWN),
    },
    {
        id: "msg-rich-composer",
        capability: "Formatting shown live while writing (rich-text composer)",
        legacy: ["core/richText/RichTextEditor.svelte"],
        ...both(DRAFT),
    },
    {
        id: "msg-emoji-insert",
        capability: "Insert an emoji from the composer's picker",
        legacy: [
            "components/home/MessageActions.svelte:190",
            "components_mobile/home/EmojiOrGif.svelte:81",
        ],
        ...both(GIF),
    },
    {
        id: "msg-emoji-autocomplete",
        capability: "Emoji autocomplete while typing (:smile)",
        legacy: [
            "components/home/MessageEntry.svelte:521",
            "components_mobile/home/MessageEntry.svelte:841",
        ],
        ...both("an emoji suggested for the name being typed goes in the message"),
    },
    {
        id: "msg-gif",
        capability: "Send a GIF",
        legacy: [
            "components/home/MessageActions.svelte:243",
            "components_mobile/home/EmojiOrGif.svelte:88",
        ],
        ...both(GIF),
    },
    {
        id: "msg-attach",
        capability: "Attach a photo, video or file through the picker",
        legacy: [
            "components/home/FileAttacher.svelte",
            "components_mobile/home/CustomMessageTrigger.svelte:178",
        ],
        ...both(PHOTO),
    },
    {
        id: "msg-attach-limits",
        capability: "Attachment size limits (larger with Diamond)",
        legacy: ["../../openchat-client/src/utils/media.ts:18"],
        ...both({ covered: "openchat-client/src/utils/media.spec.ts" }),
    },
    {
        id: "msg-attach-paste",
        capability: "Paste a file into the composer",
        legacy: ["components/home/Footer.svelte:140", "components_mobile/home/Footer.svelte:123"],
        ...both(PASTE),
    },
    {
        id: "msg-attach-drop",
        capability: "Drop a file on the conversation",
        legacy: ["components/home/DropTarget.svelte"],
        desktop: DROP,
        mobile: { missing: "#11013" },
    },
    {
        id: "msg-voice",
        capability: "Record and send a voice message",
        legacy: [
            "components/home/AudioAttacher.svelte",
            "components_mobile/home/MessageEntry.svelte:905",
        ],
        ...both(VOICE),
    },
    {
        id: "msg-link-preview",
        capability: "Link previews, which the sender can remove",
        legacy: [
            "components/home/TextContent.svelte:53",
            "components_mobile/home/TextContent.svelte:57",
        ],
        ...both(PREVIEW),
    },
    {
        id: "msg-draft",
        capability: "An unsent draft is kept per chat while moving between chats",
        legacy: ["components/home/MessageEntry.svelte:212"],
        ...both(DRAFT),
    },
    {
        id: "msg-receipts",
        capability: "Sent and read ticks on your messages",
        legacy: [
            "components/home/TimeAndTicks.svelte:78",
            "components_mobile/home/message/MessageMetadata.svelte:50",
        ],
        // what the ticks are drawn from: they have no name a test can find (#11500)
        desktop: { covered: "app/src/logic/conversation/messageRow.spec.ts" },
        // Message info says the same in words
        mobile: INFO,
    },
    {
        id: "msg-expand-deleted",
        capability: "Expand a run of deleted messages",
        legacy: ["components/home/AggregateCommonEvents.svelte"],
        ...both(UNDELETE),
    },
    {
        id: "msg-download",
        capability: "Download a message's media from its menu",
        legacy: ["components_mobile/home/ChatMessageOptions.svelte:660"],
        desktop: { missing: "#11013" },
        mobile: { missing: "#11013" },
    },
    {
        id: "msg-throttle",
        capability: "Sending is limited to 10 messages a minute (20 with Diamond)",
        legacy: [
            "components/home/MessageEntry.svelte:489",
            "components_mobile/home/MessageEntry.svelte:738",
        ],
        ...both({ covered: "openchat-client/src/stores/throttling.spec.ts" }),
    },
    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "msg-caption-format",
        capability:
            "A caption on a photo, video, GIF, file, voice message, transfer, prize or swap offer shows its markdown, links and mentions",
        legacy: [
            "components/home/ContentCaption.svelte:15",
            "components_mobile/home/ContentCaption.svelte:16",
            "components_mobile/home/MessageRenderer.svelte:57",
        ],
        ...both("a photo's caption shows its links, in the chat and full screen"),
    },
    {
        id: "msg-role-mark",
        capability: "An owner's, admin's or moderator's messages carry a role mark by their name",
        legacy: [
            "components/home/ChatMessage.svelte:644",
            "components/home/profile/RoleIcon.svelte",
            "components_mobile/home/profile/RoleIcon.svelte:15",
            "components_mobile/home/message/MessageBubble.svelte:263",
        ],
        desktop: {
            difference: "roles show on the user card, not beside a sender's name",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "roles show on the user card, not beside a sender's name",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "msg-link-message-open",
        capability: "A link to an OpenChat message shows as a preview that opens the message",
        legacy: [
            "components/home/MessagePreview.svelte:42",
            "components_mobile/home/MessagePreview.svelte:42",
        ],
        ...both("a linked OpenChat message goes to the message when it's pressed"),
    },
    {
        id: "msg-link-message-content",
        capability:
            "The preview of a linked OpenChat message shows its sender's picture and its photo or video",
        legacy: [
            "components/home/MessagePreview.svelte:42",
            "components_mobile/home/MessagePreview.svelte:56",
        ],
        desktop: {
            difference: "the preview shows the sender's name and a line of text, no pictures",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the preview shows the sender's name and a line of text, no pictures",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "msg-reply-quote-media",
        capability: "A reply's quote shows a picture of the quoted photo, video or GIF",
        legacy: [
            "components/home/RepliesTo.svelte:109",
            "components_mobile/home/RepliesTo.svelte:73",
            "components_mobile/home/ChatMessageReplyContent.svelte:95",
        ],
        desktop: {
            difference: "the quote shows the name and one line of text",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the quote shows the name and one line of text",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "msg-reply-unresolved",
        capability: "A reply whose original can't be loaded still shows that it's a reply",
        legacy: [
            "components/home/ChatMessage.svelte:683",
            "components/home/UnresolvedReply.svelte:9",
            "components_mobile/home/message/MessageBubble.svelte:294",
            "components_mobile/home/UnresolvedReply.svelte:18",
        ],
        ...both({ covered: "app/src/logic/conversation/messageRow.spec.ts" }),
    },
    {
        id: "msg-video-length",
        capability: "A video message shows how long it runs",
        legacy: ["components_mobile/home/VideoContent.svelte:170"],
        ...both({ covered: "app/src/logic/conversation/videoLength.svelte.spec.ts" }),
    },
    {
        id: "msg-photo-fallback",
        capability: "A photo carries its blurred thumbnail, to show if it fails to load",
        legacy: [
            "components/home/ImageContent.svelte:118",
            "components_mobile/home/ImageContent.svelte:90",
        ],
        ...both({ covered: "app/src/logic/conversation/messageRow.spec.ts" }),
    },
    {
        id: "msg-voice-next",
        capability: "When a voice message ends, the next one plays",
        legacy: ["components_mobile/home/AudioContent.svelte:8"],
        desktop: {
            difference: "the old desktop UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
        mobile: {
            difference: "playback stops at the end of each voice message",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "msg-moderated-rules-link",
        capability: "A message removed by platform moderators links to the rules",
        legacy: [
            "components/home/DeletedContent.svelte:39",
            "components_mobile/home/DeletedContent.svelte:46",
        ],
        ...both({ covered: "app/src/logic/conversation/messageRow.spec.ts" }),
    },
    {
        id: "msg-event-time",
        capability: "Timeline events (a group made, or renamed) show when they happened",
        legacy: [
            "components/home/NonMessageEvent.svelte:17",
            "components_mobile/home/NonMessageEvent.svelte:20",
        ],
        desktop: SAYS_WHEN,
        mobile: {
            difference: "timeline events show no time, only the day headings do",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "msg-cashtag",
        capability: "A cashtag ($CHAT) in a message opens the token's price card",
        legacy: [
            "components/home/Home.svelte:280",
            "components_mobile/home/Home.svelte:179",
            "components_mobile/home/TokenPriceCard.svelte:69",
        ],
        ...both("a cashtag opens the token's price card"),
    },
    {
        id: "msg-call-no-end",
        capability:
            "A call's message still shows as a call when it has no end time and isn't the chat's call in progress",
        legacy: [
            "components/home/VideoCallContent.svelte",
            "components_mobile/home/VideoCallContent.svelte:56",
        ],
        ...both({ covered: "app/src/logic/conversation/callItem.spec.ts" }),
    },
    {
        id: "msg-price-chart",
        capability: "A bot's price chart message shows its chart",
        legacy: [
            "components/home/PriceChartContent.svelte",
            "components_mobile/home/PriceChartContent.svelte",
        ],
        ...both("a bot's price chart message shows its chart and where its prices are from"),
    },
    {
        id: "msg-mini-app",
        capability: "A game message is drawn as its card",
        legacy: [
            "components/home/MiniAppContent.svelte",
            "components_mobile/home/MiniAppContent.svelte",
        ],
        ...both({ covered: "app/src/logic/conversation/messageRow.spec.ts" }),
    },
    {
        id: "msg-mini-app-card",
        capability: "A game's card says who's playing, whose turn it is and how it ended",
        legacy: [
            "components/home/MiniAppContent.svelte",
            "components_mobile/home/MiniAppContent.svelte",
        ],
        ...both({ covered: "openchat-client/src/utils/miniApp.spec.ts" }),
    },
    {
        id: "msg-mini-app-open",
        capability: "A game's card opens the game",
        legacy: [
            "components/home/MiniAppContent.svelte",
            "components_mobile/home/MiniAppFrame.svelte",
        ],
        ...both({ covered: "app/src/logic/miniApp/miniAppHost.svelte.spec.ts" }),
    },
    {
        id: "msg-gif-attribution",
        capability:
            "GIFs are marked Powered by KLIPY in messages, in the attached preview and in the picker",
        legacy: [
            "components/home/GiphyContent.svelte:102",
            "components_mobile/home/GiphyContent.svelte:80",
            "components_mobile/home/GiphyAttached.svelte:29",
            "components_mobile/home/GiphySelector.svelte:140",
        ],
        ...both(GIF),
    },
    {
        id: "msg-low-bandwidth-memes",
        capability: "Low bandwidth mode holds back Meme Fighter images until they're asked for",
        legacy: [
            "components/home/ImageContent.svelte:58",
            "components/home/ChatMessageContent.svelte:178",
            "components_mobile/home/ImageContent.svelte:70",
        ],
        ...both({ covered: "app/src/logic/conversation/messageRow.spec.ts" }),
    },
    {
        id: "msg-jump-latest-count",
        capability:
            "The jump-to-latest button shows whenever messages are unread, with how many (up to 999+)",
        legacy: [
            "components/home/ChatEventList.svelte:138",
            "components_mobile/home/ChatEventList.svelte:137",
        ],
        desktop: {
            difference: "the button shows when scrolled up, with no count",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the button shows when scrolled up, with no count",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "msg-chat-start",
        capability:
            "A group or channel starts with a welcome block: its name, verified badge, picture, description and member count",
        legacy: [
            "components/home/InitialChatMessage.svelte:48",
            "components/home/CurrentChatMessages.svelte:218",
            "components_mobile/home/InitialChatMessage.svelte:47",
        ],
        desktop: {
            difference:
                "a group begins with its first messages; the details panel shows the same facts",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "a group begins with its first messages; its details show the same facts",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "msg-proposal-countdown",
        capability: "A proposal's countdown reads dd:hh:mm:ss and ticks as you watch",
        legacy: [
            "components/home/proposals/ProposalVotingProgress.svelte:51",
            "components_mobile/home/proposals/ProposalVotingProgress.svelte:79",
        ],
        ...both({
            difference:
                "a proposal card says how long voting has left in its largest unit (3d, 5h, 12m) and doesn't tick",
            decided: "Julian 2026-12-22",
        }),
    },
    {
        id: "msg-max-streak-mark",
        capability:
            "Someone whose best streak reached 365 days has a lightning bolt on their picture: in the chat list, on messages and in member lists",
        legacy: [
            "components/Avatar.svelte:84",
            "components/home/ChatSummary.svelte:163",
            "components/home/ChatMessage.svelte:400",
            "components_mobile/home/ChatSummary.svelte:193",
        ],
        desktop: {
            difference: "badges beside the name show the current streak, not the best one",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "badges by the name show the current streak and streak years",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "msg-hover-bar",
        capability: "The message hover bar offers four quick reactions and a start-thread button",
        legacy: ["components/home/ChatMessageMenu.svelte:284"],
        desktop: {
            difference: "three recent reactions; a thread is started from the menu",
            decided: "Julian 2026-12-22",
        },
        mobile: PICKER,
    },
    {
        id: "msg-revealed-menu",
        capability:
            "A revealed deleted message keeps the rest of its menu (reply, forward, pin, thread, report)",
        legacy: [
            "components/home/ChatMessageMenu.svelte:581",
            "components_mobile/home/ChatMessageOptions.svelte:720",
        ],
        desktop: {
            difference: "a revealed deleted message has a short menu",
            decided: "Julian 2026-12-22",
        },
        mobile: { difference: "a revealed message has a short menu", decided: "Julian 2026-12-22" },
    },
    {
        id: "msg-disappearing-label",
        capability:
            "A chat whose messages disappear says so under its name in the header, and after how long",
        legacy: [
            "components/home/DisappearLabel.svelte:18",
            "components/home/ChatSubtext.svelte:41",
            "components_mobile/home/DisappearLabel.svelte:18",
            "components_mobile/home/ChatSubtext.svelte:35",
        ],
        ...both(DISAPPEARING),
    },
    {
        id: "msg-disappearing-countdown",
        capability: "A disappearing message shows how long it has left",
        legacy: [
            "components/home/DisappearsAt.svelte:36",
            "components/home/TimeAndTicks.svelte:87",
            "components_mobile/home/DisappearsAt.svelte:36",
            "components_mobile/home/message/MessageMetadata.svelte:129",
        ],
        ...both(EXPIRY),
    },
    {
        id: "msg-disappearing-expiry",
        capability:
            "A disappearing message leaves the open chat when its time is up, closing a thread rooted on it",
        legacy: [
            "components/home/ChatMessage.svelte:192",
            "components_mobile/home/ChatMessage.svelte:219",
        ],
        ...both(EXPIRY),
    },
    {
        id: "msg-disappearing-chat-list",
        capability: "A chat whose messages disappear has a timer on its picture in the chat list",
        legacy: [
            "components/home/ChatSummary.svelte:315",
            "components_mobile/home/ChatSummary.svelte:408",
        ],
        ...both({
            difference: "the chat list has no mark for it, the open chat's header says so",
            decided: "Julian 2026-12-22",
        }),
    },
    {
        id: "msg-disappearing-lengths",
        capability:
            "Messages can be set to disappear after any length of time (old desktop) or one of fifteen (old mobile)",
        legacy: [
            "components/home/DurationPicker.svelte:85",
            "components/home/VisibilityControl.svelte:174",
            "components/home/groupdetails/DirectChatDetails.svelte:233",
            "components_mobile/home/DisappearingDuration.svelte:26",
        ],
        ...both({
            difference: "eight lengths to choose from, and a chat set to another length shows it",
            decided: "Julian 2026-12-22",
        }),
    },
    {
        id: "msg-gif-caption",
        capability: "Send a GIF with a caption",
        legacy: [
            "components/home/GiphySelector.svelte:141",
            "components_mobile/home/EmojiOrGif.svelte:39",
            "components_mobile/home/GiphyAttached.svelte:17",
        ],
        desktop: GIF,
        mobile: { difference: "tapping a GIF sends it at once", decided: "Julian 2026-12-22" },
    },
    {
        id: "msg-voice-caption",
        capability: "Send a voice message with a caption",
        legacy: [
            "components/home/MessageEntry.svelte:556",
            "components_mobile/home/MessageEntry.svelte:908",
        ],
        desktop: { difference: "a voice message is sent on its own", decided: "Julian 2026-12-22" },
        mobile: { difference: "a voice message is sent on its own", decided: "Julian 2026-12-22" },
    },
    {
        id: "msg-emoji-skin-tone",
        capability: "Choose a skin tone for emoji, kept for the picker and the quick reactions",
        legacy: [
            "components/home/EmojiPicker.svelte:91",
            "components/home/ChatMessage.svelte:529",
            "components_mobile/home/EmojiPicker.svelte:26",
            "components_mobile/home/EmojiOrGif.svelte:84",
        ],
        desktop: {
            difference: "the emoji picker has no skin tone choice",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the emoji picker has no skin tone choice",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "msg-command-only-bot",
        capability: "Plain text sent to a command-only bot is refused, saying to use its commands",
        legacy: [
            "components/home/MessageEntry.svelte:239",
            "components_mobile/home/MessageEntry.svelte:454",
        ],
        ...both({ covered: "app/src/logic/composer/composer.spec.ts" }),
    },
    {
        id: "msg-snow",
        capability: "Typing snow, xmas, christmas or noel makes it snow",
        legacy: [
            "components/home/MessageEntry.svelte:271",
            "components/App.svelte:327",
            "components_mobile/home/MessageEntry.svelte:485",
            "components_mobile/App.svelte:251",
        ],
        desktop: {
            difference: "typing those words does nothing special",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "typing those words does nothing special",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "msg-camera-button",
        capability: "A camera button beside the text box",
        legacy: ["components_mobile/home/MessageEntry.svelte:879"],
        desktop: {
            difference: "the old desktop UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
        mobile: {
            difference: "the camera is the first tile of the attach panel",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "msg-attach-preview-play",
        capability:
            "Play an attached video or voice clip before sending, and see a daily puzzle result's card",
        legacy: [
            "components/home/DraftMediaMessage.svelte:17",
            "components/home/VideoContent.svelte:39",
            "components_mobile/home/DraftMediaMessage.svelte",
        ],
        desktop: {
            difference: "a video shows as a still, and a voice clip or puzzle result as a chip",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "a video shows as a still, and a voice clip or puzzle result as a chip",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "msg-reply-bridged-name",
        capability:
            "Replying to a bridged message names the person who wrote it above the composer",
        legacy: [
            "components/home/ReplyingTo.svelte:37",
            "components_mobile/home/ReplyingTo.svelte:36",
        ],
        ...both({ covered: "app/src/logic/composer/composerProps.spec.ts" }),
    },
    {
        id: "msg-links-note",
        capability: "A note that link previews are hidden for a message with more than 5 links",
        legacy: ["components/home/MessageEntry.svelte:341"],
        desktop: {
            difference: "the composer has no note about hidden previews",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },
    // Builder dialogs opened from the composer
    {
        id: "msg-builder-swap-shortcut",
        capability: "The swap offer builder sets the amount to 25, 50, 75 or 100% of the balance",
        legacy: [
            "components_mobile/home/P2PSwapContentBuilder.svelte:216",
            "components_mobile/home/TokenInput.svelte:105",
        ],
        desktop: BUILDER,
        mobile: {
            difference: "the swap offer builder has price shortcuts and no amount shortcuts",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "msg-builder-refresh",
        capability: "Refresh the balance from Send crypto, Prize and Swap offer",
        legacy: [
            "components/home/BalanceWithRefresh.svelte:94",
            "components/home/CryptoTransferBuilder.svelte:143",
            "components/home/PrizeContentBuilder.svelte:303",
            "components/home/P2PSwapContentBuilder.svelte:225",
            "components_mobile/home/CryptoSelector.svelte:89",
        ],
        desktop: "ICP that arrives while the app is open can be used in Send crypto",
        mobile: {
            difference:
                "Send crypto re-reads the chosen token itself, and no builder has a refresh button",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "msg-builder-transfer-message",
        capability:
            "Send crypto has its own field for the transfer's message, up to 200 characters",
        legacy: ["components/home/CryptoTransferBuilder.svelte:193"],
        desktop: {
            difference: "the message is typed in the message box after the dialog closes",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },
    {
        id: "msg-builder-prize-any-token",
        capability: "The prize builder lists every enabled token, held or not",
        legacy: [
            "components/home/PrizeContentBuilder.svelte:295",
            "components_mobile/home/PrizeContentBuilder.svelte:170",
        ],
        desktop: {
            difference: "the prize builder lists only the tokens you hold",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the prize builder lists only the tokens you hold",
            decided: "Julian 2026-12-22",
        },
    },
    {
        id: "msg-builder-poll-no-question",
        capability: "Make a poll with no question",
        legacy: ["components/home/PollBuilder.svelte:150"],
        desktop: { difference: "a poll needs a question", decided: "Julian 2026-12-22" },
        mobile: {
            difference: "the old mobile UI never had it",
            decided: "nothing to carry over (triage, 2026-12-21)",
        },
    },
    {
        id: "msg-builder-prize-exclude-members",
        capability:
            "The prize builder's search for users to exclude looks among the chat's members",
        legacy: [
            "components/home/PrizeContentBuilder.svelte:509",
            "components_mobile/home/PrizeContentBuilder.svelte:350",
        ],
        desktop: {
            difference: "the search looks among everyone on OpenChat",
            decided: "Julian 2026-12-22",
        },
        mobile: {
            difference: "the search looks among everyone on OpenChat",
            decided: "Julian 2026-12-22",
        },
    },
];
