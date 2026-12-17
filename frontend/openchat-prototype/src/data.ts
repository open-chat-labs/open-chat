// Sample data for the prototype: the design prototype's (OpenChat App), as it stands on 2026-12-17. No backend.
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { DiamondStatus } from '@openchat/ui';

export const RAIL_ITEMS: any = [
  { key: "dms", icon: "messages", label: "DM & Group Chats", dot: true, count: 3 },
  { key: "activity", icon: "bell", label: "Notifications" },
  // favourites sits here once something is favourited
  { key: "wallet", icon: "wallet", label: "Wallet" },
];

export const COMMUNITIES: any = [
  { key: "oc", name: "OpenChat", pin: "sunset", color: "amber", cover: "plum", visibility: "Public", members: 62504, owner: "@oc_devs", dot: true,
    about: "The official OpenChat community. Product news, feature requests and support, straight from the team building it. OpenChat is a fully on-chain messaging app governed by its users through the OpenChat SNS, so this is also where proposals get discussed before they go to a vote. Start in #announcements for release notes, say hi in #general, and post ideas in #feature-requests. Please keep it friendly: no spam, no scams, and never share your seed phrase with anyone claiming to be support.",
    channels: [
      { title: "announcements", preview: "Matt: 2.4 is rolling out to everyone today", time: "10:12", unreadCount: 1, color: "amber", pinned: true, visibility: "Public", members: 62504, about: "Release notes and product news. Only the team posts here." },
      { title: "general", preview: "Ana: shipping notes at 4", time: "10:02", color: "teal", pinned: true, visibility: "Public", members: 48210, about: "Say hi, share what you're building, ask anything." },
      { title: "engineering", preview: "Hamish: canister upgrade went through", time: "09:40", unreadCount: 6, color: "blue", visibility: "Private", members: 345, about: "Protocol, canisters and the web client. Members join by invite." },
      { title: "design-crit", preview: "Otto: crit moved to Thursday", time: "Yesterday", unreadCount: 4, color: "violet", visibility: "Public", members: 1204, about: "Post work in progress and get honest feedback." },
      { title: "feature-requests", preview: "You: +1 on scheduled messages", time: "Yesterday", color: "plum", visibility: "Public", members: 9870, about: "Ask for what you need. The team reads every post." },
      { title: "docs", embedded: true, url: "https://docs.oc.app", preview: "Embedded app · docs.oc.app", time: "", color: "teal", visibility: "Public", members: 62504, about: "The OpenChat docs, embedded." },
      { title: "off-topic", preview: "Priya: anyone watching the match?", time: "Monday", color: "amber", visibility: "Public", members: 20133, about: "Anything that isn't OpenChat." },
    ] },
  { key: "pp", name: "Pixel Parlour", pin: "blue", color: "blue", cover: "teal", visibility: "Private", members: 1284, owner: "@pixel_pat",
    about: "A small, invite-only room for illustrators and pixel artists.",
    channels: [
      { title: "lounge", preview: "Pat: new palette challenge is up", time: "11:20", unreadCount: 2, color: "blue", pinned: true, visibility: "Private", members: 1284, about: "Hang out." },
      { title: "showcase", preview: "Mei: finished the tileset", time: "Yesterday", color: "violet", visibility: "Private", members: 1102, about: "Finished work only." },
      { title: "critique", preview: "Leo: the shading reads flat on the left", time: "Tuesday", color: "plum", visibility: "Private", members: 640, about: "Ask for feedback." },
    ] },
  { key: "icp", name: "ICP Builders", pin: "teal", color: "teal", cover: "teal", visibility: "Public", members: 8412, owner: "@dfinity_dev", dot: true,
    about: "Builders on the Internet Computer: canisters, tooling and grants.",
    channels: [
      { title: "help-desk", preview: "Rui: cycles ran out mid-upgrade?", time: "08:55", unreadCount: 9, color: "teal", pinned: true, visibility: "Public", members: 8412, about: "Ask anything about building on ICP." },
      { title: "grants", preview: "Jo: round 3 opens next week", time: "Yesterday", color: "amber", visibility: "Public", members: 3120, about: "Grant rounds and applications." },
      { title: "core-team", preview: "Sam: roadmap draft attached", time: "Monday", color: "blue", visibility: "Private", members: 18, about: "Maintainers only." },
    ] },
  { key: "no", name: "Night Owls", pin: "plum", color: "plum", cover: "plum", visibility: "Public", members: 312, owner: "@owl",
    about: "For people who do their best work after midnight.",
    channels: [
      { title: "late-shift", preview: "Kai: still going at 3am", time: "03:12", color: "plum", visibility: "Public", members: 312, about: "Check in, keep each other company." },
      { title: "playlists", preview: "Noor: added 12 tracks", time: "Sunday", color: "violet", visibility: "Public", members: 190, about: "What's on." },
    ] },
];

export const USER_BADGES: Record<string, { diamond?: DiamondStatus; streak?: number; chit?: number }> = {
  "Alice Anderson": { diamond: "lifetime", streak: 57, chit: 262000 },
  "Danielle Moreau": { diamond: "active", streak: 812, chit: 120000 },
  "Robert Kim": { streak: 9 },
  "Priya Raman": { streak: 1204, chit: 520000 },
  "Marcus Webb": { diamond: "active" },
  "Sofia Almeida": { streak: 400, chit: 12000 },
  "Jane Smith": { diamond: "lifetime", streak: 1900, chit: 1200000 },
  "Lucy Linden": { streak: 31 },
  "Christina Cameron": { chit: 52000 },
  "Brad Brown": { streak: 14, chit: 25000 },
  "Charlie Collins": { diamond: "active", streak: 120 },
  "Ana Ferreira": { streak: 400, chit: 52000 },
  "Tom Beckett": { diamond: "lifetime", streak: 18 },
  "Matt Grogan": { diamond: "active", streak: 1204 },
  "Hamish Clarke": { streak: 3, chit: 10000 },
};

export const CHAT_ROWS: any = [
  { title: "Alice Anderson", section: "Pinned", preview: "The illustration slot is in — take a look", time: "10:42", unreadCount: 3, color: "violet", online: true, selected: true },
  { title: "The Awesome Group", kind: "group", section: "Pinned", preview: "Priya: shipping notes at 4", time: "10:34", color: "teal", liveCall: "voice" },
  { title: "Robert Kim", preview: "Okay mate, that sounds good", time: "Yesterday", color: "amber", online: false },
  { title: "Danielle Moreau", preview: "🎉", time: "Yesterday", color: "blue", online: true },
  { title: "Design Guild", kind: "group", preview: "Marcus: the token audit is done", time: "Wednesday", unreadCount: 12, color: "violet" },
  { title: "Priya Raman", preview: "Voice message · 0:48", time: "Wednesday", color: "teal", online: true },
  { title: "Onboarding Squad", kind: "group", preview: "You: pushing the revised flow tonight", time: "Tuesday", color: "amber" },
  { title: "Marcus Webb", preview: "Sent you the audit spreadsheet", time: "Monday", color: "blue", online: false },
  { title: "Release Train", kind: "group", preview: "Ana: cutting 2.4 on Friday", time: "Monday", unreadCount: 2, color: "teal" },
  { title: "Sofia Almeida", preview: "Thanks! That clears it up", time: "Sunday", color: "violet", online: false },
];

export const DM_THREAD: any = [
  { divider: "12 March", tone: "neutral" },
  {
    side: "received", name: "Alice Anderson", color: "violet",
    messages: [
      { text: "Kicking off the onboarding rework today. Starting with the step counter.", time: "09:41" },
    ],
  },
  {
    side: "sent", name: "You", color: "plum",
    messages: [
      { text: "Good. That's the bit people drop out on.", time: "09:44", status: "delivered" },
    ],
  },
  { divider: "Wednesday", tone: "neutral" },
  {
    side: "received", name: "Alice Anderson", color: "violet",
    messages: [
      { text: "First pass is clickable. It's rough but the shape is there.", time: "14:12" },
      { text: "Screens three and four still share a layout — I'll split them tomorrow.", time: "14:12" },
    ],
  },
  {
    side: "sent", name: "You", color: "plum",
    messages: [
      { text: "No rush. I'd rather see them split than see them fast.", time: "15:02", status: "delivered", reactions: [{ emoji: "💯", count: 1 }] },
    ],
  },
  { divider: "Yesterday", tone: "neutral" },
  {
    side: "received", name: "Alice Anderson", color: "violet",
    messages: [
      { text: "Split done. Also swapped the illustration for a placeholder until we get the real one.", time: "11:20" },
      { kind: "voice", progress: 0.6, elapsed: "0:31", total: "0:48", time: "11:22" },
    ],
  },
  {
    side: "sent", name: "You", color: "plum",
    messages: [
      {
        text: "Placeholder is fine for now — I'll chase the illustrator this week.",
        time: "11:41", status: "delivered",
        quoteName: "Alice Anderson",
        quoteText: "swapped the illustration for a placeholder until we get the real one",
      },
    ],
  },
  { divider: "Today", tone: "neutral" },
  {
    side: "received", name: "Alice Anderson", color: "violet",
    messages: [
      { text: "Morning! I pushed the revised onboarding flow — the step counter finally survives a device switch.", time: "10:04" },
      { kind: "voice", progress: 0.25, elapsed: "0:12", total: "0:53", time: "10:05" },
    ],
  },
  {
    side: "sent", name: "You", color: "plum",
    messages: [
      { text: "Just watched it back. The transition between steps two and three is much calmer now.", time: "10:11", status: "delivered" },
      { text: "One thing — should the progress dots stay visible on the summary screen?", time: "10:11", status: "delivered" },
    ],
  },
  { divider: "Unread messages" },
  {
    side: "received", name: "Alice Anderson", color: "violet",
    messages: [
      {
        text: "Good catch. I'd drop them — the summary isn't a step, so the dots imply there's more to do.",
        time: "10:26",
        quoteName: "You", quoteText: "should the progress dots stay visible on the summary screen?",
      },
      {
        text: "Here's the audit Marcus ran on the old flow, worth a skim before the review.",
        time: "10:27", forwarded: true,
      },
      {
        text: "The illustration slot is in — take a look when you get a minute.",
        time: "10:31", edited: true,
        reactions: [
          { emoji: "🔥", count: 4 }, { emoji: "👏", count: 3 }, { emoji: "🎉", count: 2 },
          { emoji: "❤️", count: 2 }, { emoji: "🙌", count: 1 }, { emoji: "👀", count: 1 }, { emoji: "✅", count: 1 },
          { emoji: "🚀", count: 1 }, { emoji: "😂", count: 1 }, { emoji: "🤝", count: 1 }, { emoji: "💡", count: 1 },
        ],
      },
    ],
  },
  {
    side: "sent", name: "You", color: "plum",
    messages: [
      { text: "Sending the review deck over now", time: "10:38", status: "failed", failedText: "Not delivered" },
    ],
  },
  { call: true, state: "ended", media: "video", startedBy: "Them", duration: "14m", time: "09:12" },
  { call: true, state: "missed", media: "voice", startedBy: "Them", time: "09:40" },
  { call: true, state: "ended", media: "voice", startedBy: "You", duration: "4m", time: "09:52" },
  { side: "received", name: "Alice Anderson", color: "violet", messages: [
    { text: "Good call. Here's the whiteboard so we don't lose it", time: "09:28" },
    { kind: "image", items: [{ bg: "linear-gradient(160deg,#0f3443,#34e89e)", w: 4, h: 3 }], caption: "Whiteboard from the call", time: "09:28" },
  ] },
  { side: "sent", name: "You", color: "plum", messages: [
    { text: "Perfect. I'll turn it into tickets this afternoon", time: "09:29" },
  ] },
  { side: "received", name: "Alice Anderson", color: "violet", messages: [
    { kind: "transfer", amount: "250", symbol: "CHAT", mark: "C", gradient: "linear-gradient(140deg,#2EE6A8,#1FB6FF)", usd: "$2,783.38", caption: "", time: "09:30" },
    { text: "That's your share of the bounty, as promised", time: "09:30" },
  ] },
  { side: "sent", name: "You", color: "plum", messages: [
    { text: "Thank you! Any chance you'd swap some ICP for CHAT? Need it for fees", time: "09:33" },
    { kind: "swap", state: "open", give: { amount: "100", symbol: "CHAT", mark: "C", usd: "$1,113.35", gradient: "linear-gradient(140deg,#2EE6A8,#1FB6FF)" }, get: { amount: "20", symbol: "ICP", mark: "\u221E", usd: "$1,095.87", gradient: "linear-gradient(140deg,#ff5f9e,#6a2bff)" }, expiresIn: "6d 23h", time: "09:34" },
    { text: "No rush", time: "09:34" },
  ] },
  { side: "received", name: "Alice Anderson", color: "violet", messages: [
    { text: "Sure, I'll take it after lunch", time: "09:35" },
  ] },
  { side: "sent", name: "You", color: "plum", messages: [
    { kind: "video", items: [{ bg: "linear-gradient(140deg,#f7971e,#ffd200 50%,#ff5f6d)", w: 16, h: 9 }], duration: "0:42", caption: "Screen recording of the new flow", time: "09:35" },
  ] },
];

export const GROUP_THREAD: any = [
  { divider: "Wednesday", tone: "neutral" },
  {
    side: "received", name: "Ana Ferreira", color: "violet",
    messages: [
      { text: "Agenda for Thursday is in the doc. Shout if anything's missing.", time: "16:30" },
    ],
  },
  {
    side: "received", name: "Tom Beckett", color: "blue",
    messages: [
      { text: "Can we add ten minutes for the token migration? There's more in it than we thought.", time: "16:48" },
    ],
  },
  {
    side: "sent", name: "You", color: "plum",
    messages: [
      { text: "Added. Bumped the roadmap item to the end.", time: "17:02", status: "delivered" },
    ],
  },
  { divider: "Yesterday", tone: "neutral" },
  {
    side: "received", name: "Marcus Webb", color: "amber",
    messages: [
      { text: "Added the token audit as an appendix.", time: "10:05", reactions: [{ emoji: "🙏", count: 2 }] },
    ],
  },
  {
    side: "received", name: "Danielle Moreau", color: "rose",
    messages: [
      { text: "Skimmed it — the spacing scale is the messy one. Everything else lines up.", time: "10:40" },
      { kind: "voice", progress: 0.4, elapsed: "0:22", total: "0:55", time: "10:42" },
    ],
  },
  {
    side: "received", name: "Ana Ferreira", color: "violet",
    messages: [
      { text: "Agreed. Let's decide on the scale before anyone touches a component.", time: "11:15", reactions: [{ emoji: "💯", count: 4 }, { emoji: "👀", count: 1 }] },
    ],
  },
  { divider: "Today", tone: "neutral" },
  {
    side: "received", name: "Priya Raman", color: "teal",
    messages: [
      { text: "Review moved to 4pm — the room was double booked.", time: "09:02", edited: true },
    ],
  },
  {
    side: "received", name: "Marcus Webb", color: "amber",
    messages: [
      { text: "Works for me. I'll bring the token audit.", time: "09:06" },
      { text: "Anyone need the old flow for comparison?", time: "09:06" },
    ],
  },
  {
    side: "received", name: "Tom Beckett", color: "blue",
    messages: [
      { text: "Yes please — side by side would help.", time: "09:09" },
    ],
  },
  {
    side: "received", name: "Danielle Moreau", color: "rose",
    messages: [
      {
        text: "Dropping the old prototype link in the thread so it doesn't clutter here.",
        time: "09:12",
        quoteName: "Marcus Webb",
        quoteText: "Anyone need the old flow for comparison?",
      },
    ],
  },
  { divider: "Unread messages" },
  {
    side: "sent", name: "You", color: "plum",
    messages: [
      { text: "🎉", time: "09:18", status: "delivered" },
      { text: "See you at 4.", time: "09:18", status: "sent", reactions: [{ emoji: "👍", count: 3 }] },
    ],
  },
  { side: "received", name: "Ana Ferreira", color: "violet", messages: [
    { text: "Morning! Uploading the offsite photos now", time: "10:01" },
    { kind: "album", items: [{"bg":"linear-gradient(170deg,#2b1055,#7597de 55%,#ffb36b)"},{"bg":"linear-gradient(200deg,#ff7eb3,#7a2bff 60%,#1a0b3d)"},{"bg":"linear-gradient(160deg,#0f3443,#34e89e)"},{"bg":"linear-gradient(140deg,#f7971e,#ffd200 50%,#ff5f6d)"},{"bg":"linear-gradient(180deg,#3a1c71,#d76d77 55%,#ffaf7b)"}], caption: "Photos from the offsite", time: "10:02" },
    { text: "And the notes, with owners next to each item", time: "10:03" },
    { kind: "file", fileName: "Offsite notes — action items.pdf", size: "1.2 MB", time: "10:03" },
  ] },
  { side: "sent", name: "You", color: "plum", messages: [
    { text: "These are great, thanks Ana. The whiteboard one is gold", time: "10:06" },
  ] },
  { side: "received", name: "Tom Beckett", color: "blue", messages: [
    { text: "We still need a slot for the planning call. Quick vote?", time: "10:19" },
    { kind: "poll", question: "Which slot for the next planning call?", options: [{ label: "Tuesday 15:00", votes: 4 }, { label: "Wednesday 11:00", votes: 9 }, { label: "Thursday 16:00", votes: 2 }], publicVotes: true, endsIn: "2 days", time: "10:20" },
  ] },
  { side: "sent", name: "You", color: "plum", messages: [
    { text: "Voted. Also this is a good primer for the treasury item", time: "10:23" },
    { kind: "link", text: "Worth a read before Thursday oc.app/blog/sns-treasury-2026", url: "#", domain: "oc.app", title: "How SNS treasuries are changing in 2026", description: "Proposal flow, spending limits and what it means for community-owned apps.", imageBg: "linear-gradient(170deg,#2b1055,#7597de 55%,#ffb36b)", time: "10:24" },
  ] },
  { side: "received", name: "Tom Beckett", color: "blue", messages: [
    { text: "Nice, adding it to the agenda", time: "10:26" },
  ] },
  { side: "received", name: "Ana Ferreira", color: "violet", messages: [
    { text: "One more thing, a little thank you for everyone 🎉", time: "10:30" },
    { kind: "prize", token: { symbol: "CHAT", mark: "C", gradient: "linear-gradient(140deg,#2EE6A8,#1FB6FF)", edge: "#178a7a", edge2: "#106a5e" }, winners: 10, claimed: 3, endsIn: "45m", endingSoon: false, gates: [{ label: "Signed in", met: true }], wonAmount: "12 CHAT", note: "Thanks for all the work this sprint!", time: "10:31" },
  ] },
  { call: true, state: "live", media: "voice", startedBy: "Tom Beckett", time: "10:34" },
];

export const DM_DETAILS: any = [
  { label: "Member since", value: "1 Nov 2021" },
  { label: "Chit earned", value: "339,400", highlight: true },
  { label: "Status", value: "Online now", dot: true, wide: true },
  { label: "About", value: "Product designer at OpenChat. Building onboarding flows, mostly. Coffee first, replies second.", variant: "prose", wide: true },
];

export const GROUP_DETAILS: any = [
  { label: "Date created", value: "12 Mar 2023" },
  { label: "Members", value: "248" },
  { label: "About", value: "Where the product and design teams argue about spacing, then ship anyway.", variant: "prose", wide: true },
];

export const IDENTITY: any = {
  "Alice Anderson": { handle: "@alice_anderson", short: "Alice" },
  "Robert Kim": { handle: "@robert_kim", short: "Robert" },
  "Danielle Moreau": { handle: "@danielle_moreau", short: "Danielle" },
  "Priya Raman": { handle: "@priya_raman", short: "Priya" },
  "Marcus Webb": { handle: "@marcus_webb", short: "Marcus" },
  "Sofia Almeida": { handle: "@sofia_almeida", short: "Sofia" },
  "The Awesome Group": { members: 248, owner: "@priya_raman", typing: ["Danielle", "Priya"] },
  "Design Guild": { members: 112, owner: "@marcus_webb", typing: ["Marcus"] },
  "Onboarding Squad": { members: 18, owner: "@alice_anderson", typing: [] },
  "Release Train": { members: 64, owner: "@ana_ferreira", typing: ["Ana"] },
};

export const DEFAULT_PINS: any = [
  { author: "Matt", color: "amber", date: "Thursday 1st Aug 2024", time: "14:02", text: "Airdrop config for the main channel. Please don't change it without checking with me first.",
    code: "dfx canister --network ic call airdrop_bot set_airdrop '(record {\n    community_id = principal \"txydz-jyaaa-aaaaf-bifea-cai\";\n    start = 1723021200000:nat64;\n    main_chat_fund = 8_000_000_000_000:nat;\n    main_chit_band = 5_000:nat32;\n})'" },
  // matches a message in GROUP_THREAD, so "go to message" has something to land on
  { author: "Ana Ferreira", color: "violet", date: "Wednesday", time: "16:30", text: "Agenda for Thursday is in the doc. Shout if anything's missing." },
];

export const CHANNEL_PINS: any = {
  "announcements": [
    { author: "Matt", color: "amber", date: "Thursday 1st Aug 2024", time: "14:02", text: "Release notes for every version live in the Learn › Blog section. Subscribe there for updates." },
    { author: "Matt", color: "amber", date: "Today", time: "10:12", text: "2.4 is rolling out to everyone today. Shout in #general if anything looks off." },
  ],
};
