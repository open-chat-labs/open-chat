# The native tree: what's left, and in what order

The iOS and Android apps (Tauri) and narrow mobile web, built to the native design: a tree of their
own, `app/src/native` (beside `src/web`), on the shell kit in `@openchat/ui/src/native`. It's the
epic [#10363](https://github.com/open-chat-labs/open-chat/issues/10363); each workstream below is an
issue under it, linked from its id. It replaces `components_mobile` at cutover (N15).

- **The design:** `docs/` here: the Build Brief, the Design Notes (the spec: §1 rules, §2 iOS vs
  Android, §3 every screen) and the Component Changes (what the library changed for native), as the
  design export of 2026-11-03 has them, unedited (a later export replaces them whole). The
  clickable reference is the export's `src/native/NativeApp.svelte`: one generated file with sample
  data, checked against, never pasted from and never committed.
- **The rules:** `frontend/CLAUDE.md`, `src/web/README.md`'s rules and the web epic's (A1–A4) apply
  here too. Logic the native tree needs is never copied from a legacy component or from `src/web`:
  it's extracted to the shared layer (the client, `@client`, `app/src/logic`, `app/src/core`, a
  shared util) in the PR that needs it, and used by both. `README.md` says how the tree is put
  together.
- **Order:** the Build Brief's checkpoints. Each issue says what it needs; anything whose needs
  have landed can be taken by whoever is free. After each checkpoint: run on both platforms, compare
  with the prototype, and list what still uses sample data.
- **What's missing** (from the app, the library or the design) goes in an issue under #10793, or
  in `src/web/GAPS.md` when it needs a design or a product decision first.

## Where we are

- **Done:** N1 platform tokens, theme and safe areas
  ([#10364](https://github.com/open-chat-labs/open-chat/issues/10364)); N2 the shell kit in
  `@openchat/ui/src/native` ([#10365](https://github.com/open-chat-labs/open-chat/issues/10365));
  N3 the app tree, push stacks and entry
  ([#10366](https://github.com/open-chat-labs/open-chat/issues/10366)): `src/native` behind
  `OC_NATIVE_LAYOUT=v4`, with a placeholder for every screen (`features/app/screens.ts`). What it
  left is in #10831, #10832 and #10833.
- **Done:** N4 sign in and onboarding
  ([#10367](https://github.com/open-chat-labs/open-chat/issues/10367), #10429): the signed-out
  start (`features/start`), on the client's `signIn` (passkey, linking code) and `signUp`, and
  Android's back before sign-in. What it left (the Getting started card, for N5a's Chats root;
  an invite link's ref) is in #10835, #10832 and GAPS.md ("Photo crop on native"). The recovery
  phrase, which the backend doesn't have, waits below.
- **Built:** N5a the Chats tab, its search and New chat
  ([#10368](https://github.com/open-chat-labs/open-chat/issues/10368)), and local pushes for
  screens without a URL. What it left is in #10835 and GAPS.md ("Message search across chats",
  "Native Chats search: Public groups", "Native Chats: archived chats and Favourites").
- **Built:** N12 the You tab and its settings
  ([#10380](https://github.com/open-chat-labs/open-chat/issues/10380)): the You tab with its CHIT
  card and Sign out, Edit profile, Diamond (`?diamond`), and the settings pages (Appearance on the
  same stored theme and accent as Welcome's menu, Notifications, Chats, Communities, Storage, Bots,
  Account, CHIT's at `?profile=chit`), on `logic/profile` shared with the web's profile, and the
  kit's new `NativeAlert`. What it left (buying Diamond, the apps' notifications switch …) is
  in #10833, #10834 and GAPS.md ("Diamond purchase on native", "Photo crop on native", "Buying with
  CHIT"). The recovery phrase waits below.
- **Built:** N5b the conversation
  ([#10369](https://github.com/open-chat-labs/open-chat/issues/10369)): the header and its menu,
  search in the chat, the messages (the web's mapping, moved to `logic/conversation`), the swipes,
  typing, call items and the media viewer. What it left is in #10804, #10832, #10837, #10840,
  #10843 and GAPS.md ("Accepting a chat's rules", "Incoming call").
- **Built:** N5c the composer and its keyboard-area panels
  ([#10370](https://github.com/open-chat-labs/open-chat/issues/10370)), to the plan's 05, 06 and
  07: the library's composer as the design's pill, in the platform's order, on the web composer's
  operations (moved to `logic/composer` and `logic/conversation/draftActions`); the slot under it
  that the keyboard, the emoji and GIF panel (Recent, every emoji by category, the emoji search's
  strip on the keyboard, the GIF search grown, GIFs sent as tapped) and the attach panel (the
  phone's recent photos and videos picked straight into the composer, up to ten, the Recents grid,
  the actions) share, each a sheet (06 "Sheet behaviour": 90% grown, the backdrop, the handle's and
  the content's drags). What it left is in #10831, #10839, #10840 (the builders are N9's,
  #10376) and GAPS.md ("Several attachments in one message").
- **Built:** N5d a message's long-press menu
  ([#10371](https://github.com/open-chat-labs/open-chat/issues/10371)): the kit's
  `MessageLongPressMenu` (quick reactions and the emoji sheet, Reply, Forward, Copy, Info, Edit,
  Delete with Undo, Report …, on the shared `logic/conversation/messageAction`, which the web's
  menu now runs too), Message info (a pushed screen), the forward sheet (several chats at once,
  with a note: the client's `forwardMessageToChats`), the report sheet, and removing a link's
  preview after a native confirm. With the composer's keyboard up, its space is kept while the
  menu shows and the keyboard comes back as it closes, so nothing moves (the Android app). What
  it left is in #10836 and #10833.
- **Built:** N6 DM and group details, members and roles
  ([#10372](https://github.com/open-chat-labs/open-chat/issues/10372)), to the plan's 10: a DM's
  details (Call / Search / Mute, About, disappearing messages as a switch, Block) and a group's or
  channel's (a kebab with Edit group and Copy invite link, Mute / Search / Invite, About with when
  it was created, Members, This chat with the disappearing messages for owners to change, the
  rules, Manage for owners and admins, Leave and Delete with Undo), pushed from the conversation's
  header; the Members screen with role sections, the ⋯'s role changes, Remove and Block (each
  with an Undo that sends nothing) as your role allows, and a member's profile sheet with the
  web's user card's actions; the rules sheet when sending needs a chat's rules accepted. On the
  web panel's logic (`logic/members`, `logic/groupOrCommunity/detailsPermissions`,
  `logic/profile`'s profile card), the DM settings moved to `logic/chats`, and the send prompts
  moved to `logic/composer/sendPrompts`. Manage's pages and Edit group are N7's, pushed as
  placeholders. The disappearing messages'
  brief (the plan's 10 and 04 of 2026-11-10) is in: the library's TimedToggle in This chat (8
  lengths, 4 × 2, starting at a day), one setting with a Disappearing messages submenu in the
  conversation's menu (`logic/chats/chatDisappearing`). What it left is in #10819, #10832, #10842 and
  GAPS.md ("Pinned messages from a chat's details").
- **Built:** N6's Members tabs and Invite people (the plan's 10, changelog of 2026-11-10): the
  Members screen's Members | Lapsed | Blocked tabs for owners, admins and moderators (Lapsed only
  with access gates; `@client`'s `memberTabs`), Remove for the lapsed and Unblock for the blocked,
  each with Undo; Invite people (People | Invite link), from the Invite tile and the Members tab,
  on MemberManagement and the web's invite search (`logic/members/invitePeople` decides who gets
  which tab and how each person joins). What it left is in #10842.
- **Built:** N6's pinned messages (the plan's 04 of 2026-11-10, "Pinned messages"): the strip
  under the conversation's header (a bar segment per pin, "Pinned message · 1 of 3", the pin's
  author and first line; a tap goes to the pin, marks it and moves on to the next older one), the
  Pinned messages screen (`pinned_messages`, pushed from the strip's list button: the pins as the
  chat draws them, oldest first by day, the pin button and a long-press's Go to message and
  Unpin, Unpin all in ⋯ after a confirmation, the empty state), and Pin / Unpin in a message's
  long-press menu, each with Undo; on the shared `logic/pinned` loader (the web's and the old
  panels'). "Pinned by" under each pin, and the strip going by when they were pinned, came with
  #10838 (no name for a pin made before the backend recorded who pinned it). Not built: pinning
  in DMs (the backend has no pins in direct chats); see GAPS.md ("Pinned messages in DMs",
  "Pinned messages from a chat's details").
- **Built:** N7's group settings pages and Create group
  ([#10373](https://github.com/open-chat-labs/open-chat/issues/10373)), to the plan's 11: Edit
  group (the photo, name, description and the Settings card: Public, Message history,
  Disappearing messages as the TimedToggle) and Manage's Access gates (the Gates card, the
  two-step gate sheet, entries with Undo, Gate settings dimmed until they apply), Rules (the
  switch, templates, growing text) and Permissions (Members and Moderation roles in the accent
  where changed, per message type, threads, Reset to defaults), each a draft on the shared
  `UpdateGroupState` saved through the client's `updateGroup`; and Create group (Members, then
  Details with the Disappearing messages TimedToggle, the 8 lengths of the plan's 11 of
  2026-11-10, and links to the same gates, rules and permissions pages on its draft). Left: Bots
  and webhooks, Stats, and a community's settings, which come with the community details they're
  pushed from (N8a; Create community's Settings step is N8b's): the gates and rules pages work on
  a community's draft as they are (`UpdateGroupOrCommunityState`); Edit community and the
  community's permissions are to build. What it left is in #10373 and GAPS.md ("Gates of one kind",
  "Stats").
- **Built:** N7's community settings, first part
  ([#10373](https://github.com/open-chat-labs/open-chat/issues/10373)), to the plan's 12
  "Community details" on 11's pages: Edit community (from the details' cover: banner, photo,
  name, description, language, Public) and Manage's Invite and share (Invite people for the
  community), Access gates, Rules and Permissions (the community's seven), each a draft on the
  shared `UpdateCommunityState` saved through the client's `updateCommunity`, in the group
  pages' frame. Then Channels (the user's channels, each to its Edit channel, and New channel:
  Create group's Details for a channel) and User groups (the list, a group's page with its name
  and members picked from the community, Delete). Channels aren't reordered (the backend keeps no
  order). Left: Bots and webhooks and Stats (a group's too). What it left is in #10373.
- **Built:** N10a the Wallet tab's root and a token's page
  ([#10377](https://github.com/open-chat-labs/open-chat/issues/10377)), to the plan's 13: the
  total with the display currency and the eye, the "today" pill from snapshots kept on the device,
  the tokens, Small balances, Supported tokens and its sheet, the empty wallet, and a token's page
  with its kebab, share of the wallet and history by day; on the web wallet's figures (moved to
  the library's `lib/wallet` and `logic/wallet/walletTokens`). An app store build has no wallet:
  no tab, and its URLs open Chats. Send, Receive and Swap go to their flows' URLs, N10b's. What it
  left is in #10841, #10378 and GAPS.md ("Native wallet: All activity and wallet settings",
  "Native wallet: daily change").
- **Built:** N10b the wallet's flows and the PIN sheet
  ([#10378](https://github.com/open-chat-labs/open-chat/issues/10378)), to the plan's 13: Receive
  (the token, the QR card with the address's middle dimmed and the network chip, the warning, the
  @username card, Copy / Share), Send (the token, the recipient sheet with saved addresses and the
  people already DM'd, the amount and quick picks, a message to a person, the fee and total, the
  PIN, the receipt with View in chat and Done) and Swap (You pay / You get, the fixed slippage, the best
  quote of every exchange, named, the PIN, Deposit → Swap → Withdraw); from the wallet each asks
  for its token first, from a token's page it's filled, and Done lands on the token's page. The
  PIN sheet is the shell's, answering the client's prompt for any transfer (the kit's PinPad, the
  chip from `shell/pinAction`). On the web wallet's logic, moved to `logic/wallet` (`walletFlows`,
  `swapQuote`, `walletSendFlow`, `btcWithdrawalFees`). None in an app store build. What it left is
  in GAPS.md ("Native wallet: Recipients and Scan QR", "Native Swap's value warning",
  "Native PIN sheet: forgotten PIN, and setting one"); Send doesn't reach Solana or EVM chains
  yet (the web's Send does since #10825).
- **Built:** N13 the Activity tab
  ([#10381](https://github.com/open-chat-labs/open-chat/issues/10381)), to the plan's 16: the title
  with Mark all read (fading, never moving the layout), All / Mentions / Payments with badges only
  for unread, the day-grouped rows with the dot, and a row's message pushed over the tab
  (`?panel=activity`). On the web feed's logic, moved to `logic/activity` (the items, the chat's
  name, the context, the loading, marking read) and the library's `lib/activityFeed` (the tabs,
  badges, days and marks that roll back). What it left is in #10845.
- **Built:** N8a the Communities tab, its switcher, channels and threads
  ([#10374](https://github.com/open-chat-labs/open-chat/issues/10374)), to the plan's 12 and 10
  "Threads": a member's page (the header and its menu, the Threads row, the channels, those not
  joined to read), the switcher strip ↔ sheet on one factor (`switcher.ts`), reordered by drag,
  a community's long-press menu, its details (About, Channels, Rules and Access gates read only,
  Manage for owners and admins), a message's thread (the replies link turned on, Reply in thread
  and Follow in the long-press menu, the thread screen: ThreadPanel around the conversation's own
  list and composer) and the followed threads list. Manage's pages and a community's Invite
  people are N7's, pushed as placeholders (`community_settings`); Create community is N8b's
  (`new_community`). What it left is in #10838, #10843 and #10845.
- **Built:** N11 CHIT, the daily puzzle, streak insurance and claim history
  ([#10379](https://github.com/open-chat-labs/open-chat/issues/10379)), to the plan's 14: the CHIT
  screen (the hero with the streak ring, the 7-day strip and Claim, the milestones, the latest
  achievements, the claim calendar), Streak insurance (none in an app store build), the
  Achievements screen, the daily puzzle as its own screen (the "Challenge solved" banner, then the
  solved view, Share to chat), and Play on a result card. On the web's CHIT logic, moved to
  `logic/chit` and `logic/dailyPuzzle`. What it left: no Undo (the shared game has none), PuzzleDialog's
  screen layout not ported (#10379), buying with a PIN (#10378), and GAPS.md ("Achievement icons",
  "Native daily puzzle leaderboard", "Daily puzzle opt-in and reminder").
- **Built:** N9 the composer's "+" builders
  ([#10376](https://github.com/open-chat-labs/open-chat/issues/10376)), to the plan's 08, one PR
  each (#10922, #10932, #10935, #10938 and Meme fighter's): pushed screens whose pinned button says
  what's missing, then what it does. Poll publishes at once; Send crypto, Prize and Swap offer
  attach to the draft as the composer's chip (Edit reopens them with every value), Send makes them
  with the PIN, and the attach panel closes once a builder publishes or attaches (`builderHost`).
  Prize and Swap offer are the design's layout with the web's choices (its lengths, restrictions,
  split and exclusions; its price chips); Send crypto and Swap offer ask before attaching, as the
  web's do. Meme fighter is the web's maker in a frame and sends at once: the app has no templates.
  Only a Diamond member makes a swap offer. On the web's rules, moved to `logic/builders` (`poll`,
  `payment`, `transfer`, `prize`, `swap`) and the library's `lib/pollDraft`, `lib/prizeGates` and
  `lib/swapOffer`; the forms are `CryptoTransferForm`, `PrizeForm` and `SwapOfferForm`. What it
  left: a new attachment replaces a staged payment without asking (the web asks,
  `replaceNeedsConfirm`), and the chip's token face is a letter, not the token's logo (both trees).
- **Built:** N8b Explore, preview, join and create community
  ([#10375](https://github.com/open-chat-labs/open-chat/issues/10375)), to the plan's 12, one PR
  each: the join bar (#10535), the requirements sheet (#10536), the community preview (#10542),
  Explore (#10543) and Create community. Create community is the prototype's four steps on one
  screen (Details, Channels, Settings, Invite people) with desktop's rules: Edit community's page
  without Public for the Details, the channels the backend accepts (3 to 40 characters, none the
  same ignoring case, `newCommunity.adapter`), Public and Create group's gates, rules and
  permissions pages on its draft for the Settings, and Create group's people picker. Only a
  Diamond member gets the steps: anyone else gets the upsell, without Get Diamond in an app store
  build. The name isn't checked as it's typed (there's no API for it): a taken one fails the
  create. What it left: Create is only in the switcher, as the prototype draws it, and someone
  with no community has no switcher.
- **Next:** N7's Bots and webhooks and Stats, then the cutover (N15).

## Workstreams

Foundations:

| Id | What | Needs |
|---|---|---|
| [N1](https://github.com/open-chat-labs/open-chat/issues/10364) | Platform tokens, theme and safe areas | done |
| [N2](https://github.com/open-chat-labs/open-chat/issues/10365) | Shell kit in `@openchat/ui/src/native` | done |
| [N3](https://github.com/open-chat-labs/open-chat/issues/10366) | App tree, push stacks and entry | done |

Screens:

| Id | What | Needs |
|---|---|---|
| [N4](https://github.com/open-chat-labs/open-chat/issues/10367) | Sign in and onboarding | N3 |
| [N5a](https://github.com/open-chat-labs/open-chat/issues/10368) | Chats list, search and New chat | N3 |
| [N5b](https://github.com/open-chat-labs/open-chat/issues/10369) | Conversation | N5a |
| [N5c](https://github.com/open-chat-labs/open-chat/issues/10370) | Composer and keyboard-area panels | N5b |
| [N5d](https://github.com/open-chat-labs/open-chat/issues/10371) | Message long-press menu, message info and forward | N5b |
| [N6](https://github.com/open-chat-labs/open-chat/issues/10372) | DM and group details, members and roles; the disappearing messages as a TimedToggle there, one setting with the conversation menu's submenu | N5b |
| [N7](https://github.com/open-chat-labs/open-chat/issues/10373) | Group and community settings screens; Create group's Disappearing messages is a TimedToggle row (the same 8 lengths, plan 11 of 2026-11-10), not a dropdown row | N6 |
| [N8a](https://github.com/open-chat-labs/open-chat/issues/10374) | Communities tab: switcher, channels and threads; a message's thread: the replies link under messages (hidden until then, `threads: false`) and the thread screen (replies, composer, follow) | N6, N5c |
| [N8b](https://github.com/open-chat-labs/open-chat/issues/10375) | Explore, preview, join and create community | N8a, N7 |
| [N9](https://github.com/open-chat-labs/open-chat/issues/10376) | Builders: poll, prize, send crypto, swap offer, meme fighter, file | N5c, N10b |
| [N10a](https://github.com/open-chat-labs/open-chat/issues/10377) | Wallet root and token page | N3 |
| [N10b](https://github.com/open-chat-labs/open-chat/issues/10378) | Wallet flows: Send, Receive, Swap and the PIN sheet | N10a |
| [N11](https://github.com/open-chat-labs/open-chat/issues/10379) | CHIT, the daily puzzle, streak insurance and claim history | N3 |
| [N12](https://github.com/open-chat-labs/open-chat/issues/10380) | You tab and settings | N3 |
| [N13](https://github.com/open-chat-labs/open-chat/issues/10381) | Activity | N3 |
| [N14](https://github.com/open-chat-labs/open-chat/issues/10382) | Calls: full screen, picture-in-picture and call pill. **In progress:** PR 1 the call screen and minimised call (#10526), PR 2 around the call (#10527), both merged; PR 3 the device | N5b, web 7a |

Last:

| Id | What | Needs |
|---|---|---|
| [N15](https://github.com/open-chat-labs/open-chat/issues/10383) | Cutover: Tauri and mobile web switch to the native tree. Mobile web picks the native tree at load: `selectLayout`'s `OC_NATIVE_LAYOUT=v4` branch gives it phones (a viewport below 768px that isn't a desktop pointer's) and tablets in portrait. A narrow desktop window stays on the desktop site, as decided under #10366; whether it should get the native tree now that the web tree is for desktop widths only (its narrow pass dropped on 2026-11-14, web 10b) is the user's open question. Until then phones keep the old mobile UI. Only a desktop pointer's window is offered a reload across 768px (web 10b, `LayoutSwitchBanner` in `logic/layout`); turning a device never is. If narrow desktop windows move to the native tree, it needs the banner towards the desktop layout, in its own look. | all |

After everything else (decided 2026-11-07):

| What | Why it waits |
|---|---|
| The recovery phrase: Recover account (Welcome back's "Recover with phrase"), the Recovery phrase screen in You → Account, and the Getting started card's backup step | The backend has no recovery phrase yet (none is made at sign-up, nothing signs in with one). The native tree is finished and cut over without it; the design's screens wait for the backend |
| Clear history in a conversation's menu (the prototype has it) | The backend can't clear a chat's history; dropped from N5b's menu until it can (decided 2026-11-07) |

Waiting for design:

| What | Why it waits |
|---|---|
| [#10566](https://github.com/open-chat-labs/open-chat/issues/10566): a progress bar for over-the-air updates of the web bundle (downloading, ready to restart, failed) | Needs the update mechanism (how updates are delivered and applied, what progress events the shell sends) and a design round |

## Invariants

1. Logic the native tree needs is never copied from a legacy component or from `src/web`. It's
   extracted to the shared layer and used by both.
2. `@openchat/ui` never imports `@client` or the app.
3. Until cutover, a build without the native flag leaves the current native UI
   (`components_mobile`) as it was.
4. No hard-coded colours or sizes: tokens only (`tokens.css`, `icons.js`).
5. Every animation has a reduced-motion fallback.
