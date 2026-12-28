# The native tree (`src/native`)

The iOS and Android apps (Tauri) and phones' browsers, built to the native design (`docs/`) from
`@openchat/ui`'s shell kit (`@openchat/ui/src/native`) and its library. It replaces
`components_mobile` at cutover (N15). The work left is in `PLAN.md`.

`frontend/CLAUDE.md` applies here, and so do `src/web/README.md`'s rules (screens, adapters, the
library, styles, specs): this file only adds what's particular to the native tree.

## Running it

It's opt-in per build with `OC_NATIVE_LAYOUT=v4`, a build-time flag: a build without it leaves this
tree out of the bundle, and `components_mobile` stays the native UI.

- dev: `npm run dev:native` (from `frontend/`; it has the new web UI too, for wide windows)
- build: `OC_NATIVE_LAYOUT=v4 npm run build:prod_test`, or `export OC_NATIVE_LAYOUT=v4` in
  `build_android.sh` / `build_ios.sh` for the apps. Such a build takes no web build over the air
  until the cutover (#10383): the scripts set `OC_OTA_UPDATES=none` for it, because every
  over-the-air bundle is still built from `components_mobile`

`selectLayout` (`utils/layout.ts`) picks it once per load: always in the apps; in a browser, on a
touch-first device (a coarse pointer that can't hover) below 1024px, or on any viewport below 768px
that isn't a desktop pointer's. A narrow desktop window stays on the desktop site, as decided under
#10366; whether it should get this tree now that the web tree has no narrow layout (web PLAN 10b) is
an open question for the user. A stored "desktop site / mobile site" choice
(`configKeys.layoutOverride`) beats that. The website's own pages (Landing, Learn, the terms …) are
never this tree's in a browser: they're the desktop site's at any width, and going between them and
the app loads the page (`loadsAnotherTree`, #10718). Resizing never swaps trees; switching is a reload of the
same URL. Only a desktop pointer's window is offered that reload when it crosses 768px: turning a
phone or a tablet never is, so in a build with this tree nothing is
offered yet, and this tree doesn't show the banner (N15).

## Layout

```
native/
  App.svelte     root: styles, the i18n bridge, the client, the native root on <html>
                 (data-platform, data-os, data-mode, data-accent, --text-scale), haptics, and the
                 native apps' setup (listeners before svelteReady)
  browserBars.ts   a phone browser's bars in the colour of the screen showing (with browserBars.css)
  platform.ts    iOS or Android: the app's own, else the user agent's
  docs/          the design: Build Brief, Design Notes, Component Changes
  PLAN.md        the epic's workstreams
  router/
    Router.svelte    registers the shared route table with page.js, runs the shared route effects,
                     and opens what a cold start parked (a call, a deep link, a notification tap)
    locations.ts     where each URL is: its tab and the stack on it
    missing.svelte.ts  the communities and chats a URL named that the lookup found none of
  shell/
    Shell.svelte     the tabs' roots, the pushed screens and their motion, the tab bar, Back;
                     signed out, the start (features/start); a marketing page opens in the browser
                     from the apps, and loads in the tab in a browser (onWeb.ts)
    tabStacks.svelte.ts  each tab's stack, kept across tab switches
    overlays.svelte.ts   open sheets and menus, which back closes first
    back.ts          what Android's system back does
    systemBack.ts    where it comes from (Tauri's back button and MainActivity's)
    backEntries.ts   a browser's back: entries in its history for what's open with no URL of its own
    motion.ts        the push transitions, iOS's: a push slides in over the screen under it, which
                     moves 28% out (.34s); Back slides it off as that one comes back (.24s)
    tabBar.adapter.ts    the tab bar's tabs
    tabSwipe.ts      the swipe between tabs, and a tab switch's two-screen slide
    Toasts.svelte    the app's toast as the kit's
    toastFloors.svelte.ts  where toasts sit over a footer that grows: the top screen's say
    PinSheet.svelte  the client's PIN prompt (pinNumberResolverStore) as a sheet over any screen,
                     on the kit's PinPad; its chip ("Send 25 ICP to Julian") is what the screen
                     starting the transfer says (pinAction.svelte.ts, which also says when that
                     transfer is past its PIN)
    pushScreen.ts    pushes a screen with no URL over the one showing, from a component that isn't
                     handed the screen's context (a join's sheet)
  features/      one folder per screen/feature, as in src/web:
    app/screens.ts   which screen shows for each kind; a new screen sets its entry there
    app/screenModules.ts   the screens' chunks, loaded once and kept, preloaded once the chats are in
    app/ScreenHost.svelte  shows it, or a placeholder until it's built
    activity/        the Activity tab (N13): the feed, on the web feed's logic (logic/activity) and
                     the library's rules (lib/activityFeed); a row's message is pushed over the tab
                     (?panel=activity, router/locations)
    chats/           the Chats tab: the list, its search, New chat
    chit/            CHIT (N11), pushed from the Chats header and the You tab's card (ChitScreen: the
                     hero, the milestones, the latest achievements, the claim calendar), Streak
                     insurance (none in an app store build), the Achievements screen, and the daily
                     puzzle (PuzzleScreen around PuzzlePlay; Share to chat's sheet), pushed from
                     CHIT and a result card's Play
    conversation/    a conversation (N5b): the header and its menu, search in the chat, the
                     messages on core/ChatEventList, the swipes, typing, call items; its composer
                     (N5c: ConversationComposer) and the slot under it that the keyboard and the
                     emoji and attach panels share (keyboardSlot), a panel's surface and its drag
                     (KeyboardPanel, panelState, panelDrag); the emoji the emoji panel and the
                     reaction sheet both offer, the web pickers' (EmojiGrid, logic/composer's
                     EmojiPickerEmoji, EmojiSearchField); a
                     message's long-press menu and what it opens (N5d: MessageActions, the
                     reaction sheet (ReactionPicker), the forward and report sheets,
                     MessageInfoScreen, pushed locally); the rules sheet when sending needs the
                     chat's rules accepted (RulesSheet, on logic/composer/sendPrompts); the
                     pinned messages: the strip under the header (PinnedStrip), the Pinned
                     messages screen (PinnedMessagesScreen, pinned_messages, pushed locally; it
                     shows the conversation's loaded pins, and a pin tapped there sends the
                     conversation to it: jumpRequests), and a pin's or an
                     unpin's toast with Undo (pinToasts; an unpin waits out its Undo in the
                     shell's PendingRemovals)
    details/         a chat's details (N6), pushed from the conversation without a URL: a DM's
                     (DmDetails) or a group's or channel's (GroupDetails) on ChatDetailsScreen,
                     the Members screen with its tabs (MembersScreen, chat_members), Invite
                     people (InvitePeopleScreen, invite_people, on InvitePeople, which a
                     community's Invite and share uses too; openInvite decides whether
                     Invite pushes it or says who can) and a member's profile sheet;
                     the disappearing messages, the library's TimedToggle (DisappearingRow), one
                     setting with the conversation menu's submenu; the Search tile goes back to
                     the conversation and opens its search (conversation/searchRequests);
                     Manage's pages and Edit group are groupSettings'
    groupSettings/   a group's or channel's settings pages (N7), pushed from its details
                     (group_settings): Edit group (GeneralPage), Access gates (GatesPage and the
                     gate sheet, GateSheet), Rules and Permissions, each on its own draft
                     (GroupSettingsEditor: the shared UpdateGroupState, in SettingsEditorFrame:
                     a pinned Save, the questions a save can need, Discard changes); Bots and
                     webhooks and Stats are still placeholders; Create group (NewGroupScreen,
                     new_group: Members, the people to invite in PeoplePicker, then Details),
                     whose gates, rules and permissions are the same pages on its draft
                     (NewGroupSettingsScreen, new_group_settings, newGroupDraft)
    communities/     the Communities tab's root (N8a, N8b): a community's preview or, for a member,
                     its page (CommunityHome: the header and its menu, the Threads row, the
                     channels and those not joined) with the switcher, strip ↔ sheet
                     (CommunitySwitcher on switcher.ts' one factor); the community's details
                     (CommunityDetailsScreen, community_details, pushed locally: its tiles, Info,
                     Manage's values, the mute and Leave / Delete in communityDetails.adapter,
                     leaveCommunity) and its members (CommunityMembersScreen, community_members,
                     on details' Members)
    communitySettings/  a community's settings pages (N7), pushed from its details' Manage and
                     Edit and its page's menu (community_settings): Edit community
                     (CommunityGeneralPage), Access gates and Rules (groupSettings' pages) and
                     Permissions (CommunityPermissionsPage), each on its own draft
                     (CommunitySettingsEditor: the shared UpdateCommunityState, in
                     groupSettings' SettingsEditorFrame); Invite and share is details'
                     InvitePeople for the community; Channels (ChannelsPage: Edit channel is
                     group_settings, New channel is new_group with `channel`) and User groups
                     (UserGroupsPage, and a group's UserGroupScreen, user_group); Bots and
                     webhooks and Stats are still placeholders. Create community
                     (NewCommunityScreen, new_community, N8b: Details, Channels, Settings and
                     Invite people, or the upsell; newCommunity.adapter), whose gates, rules and
                     permissions are groupSettings' NewGroupSettingsScreen on its draft
                     (new_community_settings)
    moderation/      a platform moderator's tools (#11014): the moderation channel's report cards
                     (ModerationReportCard, ReportedMessageCard, in the conversation's customContent)
                     and the sheets the conversation opens from them (VaultMediaSheet,
                     VaultAccessLogSheet, NcaFilingSheet), all on logic/moderation; FreezeSheet,
                     from the conversation's and a community's menus; an unfreeze's or un-suspend's
                     pending toast (moderationToast). Suspending is details' SuspendSheet
    threads/         the followed threads of a scope (`?threads`, ThreadsScreen); a thread itself
                     is the conversation's screen for it (`thread`: ThreadPanel around its list
                     and composer)
    share/           Share to chat's sheet (ShareToChatSheet), for a puzzle's result and for what
                     another app shared for no chat in particular (AppShareSheet, from
                     pendingShareStore: the chat picked gets it in its draft)
    start/           the signed-out start (sign in and onboarding, N4): Welcome, Welcome back,
                     Link to your account, Pick a username (its photo's crop sheet, the referrer
                     sheet), on a stack of their own (startStack.svelte.ts), loaded when
                     someone's signed out
    wallet/          the Wallet tab (N10a): its root (WalletScreen: the total and its "today",
                     the tokens, Small balances, the Supported tokens sheet) and a token's page
                     (TokenScreen, /wallet/:ledger); Send, Receive and Swap (N10b:
                     WalletFlowScreen at /wallet/send|receive|swap, ?token= from a token's page:
                     SendFlow, ReceiveFlow, SwapFlow, the token sheet (SupportedTokensSheet with a
                     flow's tokens), the recipient sheet, Save address after a send, their rules in flows.adapter); none in an
                     app store build (screens.ts, locations.ts' `wallet`)
    you/             the You tab (N12): its root, Edit profile, Diamond, and the settings pages
                     (SettingsScreen and settings/: Appearance, Notifications, Chats, Communities,
                     Storage, Bots, Account, CHIT's) and Delete account's steps, pushed locally
                     but for Diamond (?diamond) and CHIT's (?profile=chit), the web's URLs;
                     Diamond opened from another tab (Access gates, a join, a translation) is
                     pushed locally over that screen (DIAMOND_SCREEN), so Back returns there
```

Shared with the web tree rather than copied: the route table (`utils/routeTable.ts`), the route
effects (`core/RouteEffects.svelte`), the library's i18n bridge (`i18n/openchatUi.ts`), the stored
accent (`theme/accent.ts`), the native apps' setup (`utils/native/nativeApp.ts`, shared with
`components_mobile`), sign-in and sign-up (`logic/auth`: the flow's decisions, the sign-up with
its referrer, the sign-up form and the referrer picker, shared with `src/web` and the old UIs), the
profile and its settings (`logic/profile`: the form, the username check, appearance, notifications,
community names, the photo and cover uploads; `logic/chit/dailyClaim`, shared with the web's
profile and CHIT dialog; CHIT's screens on `logic/chit` (the claim calendar's history, the
achievements, streak insurance, the hero's milestones and strip) and the daily puzzle on
`logic/dailyPuzzle` and `core/dailyPuzzle` (the card, the game, the reveal of a solve, sharing a
result), the web's CHIT dialogs' too), a conversation's messages (`logic/conversation`: the rows, what a message
offers and what each of its actions does (`messageAction`, which the web's menu runs too), its
controls, removing a link's preview, the unread divider and the route's message, search in a chat,
call items;
`core/ChatEventList`, `core/MediaViewer`, `core/observeRead`, shared with `src/web` and, for search
and calls, the old UIs; a chat's pinned messages loaded as `logic/pinned/pinnedMessages` loads them
for the web's group panel and the old UIs' pinned lists), the composer (`logic/composer`: where it is, what it offers, sending,
mentions, voice, the props it takes, GIFs, the prompts a send waits on (`sendPrompts`: the rules
to accept, the PIN); `logic/conversation/draftActions`: the reply or edit; shared with `src/web`,
and the GIFs' content with the old UIs; the emoji by category in
`utils/emojis`, the old pickers' data; the phone's recent photos in `utils/native/recentMedia`,
shared with the old native UI's strip; the photos and videos picked (the composer's media and the
attach panel's selection) and the recent emoji in `logic/composer`), a chat's details (the web
panel's: `logic/members`' MemberManagement, and the members' role sections, ⋯ and tabs in
`@client`'s `memberSections`, `memberMenu` and `memberTabs`, who may invite and how each person
joins in `logic/members/invitePeople`, `logic/groupOrCommunity/detailsPermissions`, `logic/profile`'s ProfileCardData, a
DM's settings in `logic/chats/dmSettings`, a group's disappearing messages in
`logic/chats/groupDisappearing`, the disappearing lengths in
`logic/chats/disappearingMessages` (on the library's `lib/durations`, TimedToggle's), and the one
setting the details' switch and the conversation menu's submenu both read and save in
`logic/chats/chatDisappearing`, with the length switching it on goes back to in the client's
`disappearingLengthsStore`), a group's settings (`logic/groupOrCommunity`'s
UpdateGroupState, the old pages' and the web's draft, with `chatManageAccess` for what the
viewer's role can change; the gates' values in `logic/access/gateValues`, the web's AccessGates'
too), the wallet (the library's `lib/wallet`: the holdings, the display currency, the token
page's buttons and the activity's days, which WalletPanel and WalletMain use too; the tokens and
their activity in `logic/wallet/walletTokens`, the catalogue, the session's histories and the
balances' first refresh beside it, all the web wallet's; the total's "today" in
`logic/wallet/totalSnapshots`; Send, Receive and Swap on the web wallet's: `logic/wallet/walletFlows`
(Receive's networks, Send's people and saved addresses), `walletSendFlow` (a send end to end and
the addresses it takes), `btcWithdrawalFees`, `swapQuote` and `SwapForm`, `ReceiveAccount`; the PIN
prompt's answer in `logic/composer/sendPrompts`' PinAnswer, the web's), threads (the thread panel's card and the threads list's rows in
`logic/threads/threadRows`, moved from the web's thread adapter; the previews' loading in `logic/threads/threadPreviews`;
a scope's followed threads in the client's `followedThreadsByChat`), a community's channels not
joined (`logic/communities/otherChannels`), and the theme the web and Welcome's menu keep
(`theme/themes.ts`). The
marketing pages (Landing, Learn, the terms and privacy policy) aren't the app's: the apps open them
on the website in the default browser (`shell/onWeb.ts`), as the old native app's About and a deep
link to one do, and a browser loads them in the tab, where the desktop site shows them.

## Rules

- **One route table.** The native tree reads the web tree's URLs and never makes up its own:
  `router/locations.ts` maps each onto a tab and a stack (`/chats/user/x` is the Chats tab with the
  list, then the conversation), so the same URL opens the same place in either tree. A screen that
  has no URL on the web (New chat, details, a settings page, a builder) is pushed without one, as
  the web opens a local dialog: `context.push` (a `LocalScreen`, `TabStacks.push`) puts it over the screen
  showing, at that screen's URL; Back takes it off, and the URL moving on replaces it.
- **A browser's back** closes what Android's does, one thing a press. The browser only goes back
  through its history, so each screen pushed without a URL, open sheet or menu, and step of the
  signed-out start has an entry there, at the URL of the page it's over. Nothing that opens or closes
  touches the history: the shell says how many are open and `BackEntries` makes the entries match,
  and `navigate()` waits until it has gone back over them. Don't call `history` yourself, nor change
  the URL any way but `navigate()`. The apps have none.
- **Navigate by URL.** Going deeper is `navigate(url)`; the stacks follow the URL (`TabStacks.arrive`):
  a screen already in the stack is popped back to, a deeper one is pushed, a sideways one replaces
  what's above the screen in common. Back is `navigate(stacks.backUrl(), "dismiss")`, which goes back
  through the history when the entry is there.
- **Screens.** A screen is plugged in by setting its entry in `features/app/screens.ts`; it gets
  `{ screen, context }`, `context.back` being a pushed screen's Back, `context.push` a local push,
  and `context.toast` the native toast (with Undo for a destructive action), which takes the
  place of the app's (`toastStore`); `context.toastFloor` is where toasts sit over a footer that
  grows (a conversation's composer), taken from the top screen only (`ToastFloors`);
  `context.onTop()` says whether the screen is its tab's top one (false once one is pushed over
  it, and as soon as it's popped). Only screens touch the client and the stores, as in
  `src/web`.
- **Signed out** there are no tabs: every URL but a marketing page is the signed-out start
  (`features/start`), with no guest mode, and the URL stays as it is for after sign-in. Its
  screens have no URLs (the web's are a dialog), so they're a stack of their own
  (`StartStack`), which Android's back goes through. Signing in and up are the client's
  (`signIn`, `signUp` through `logic/auth`), never steps a screen strings together.
- **No loaders in the middle of the screen.** A screen renders at once from the stores it already
  has and fills in what's still on its way where it goes: the parts that need it disabled, or a
  small spinner in the card or row that's waiting, never one in place of the screen. Whatever can
  be fetched before the screen opens is (the You tab fetches what its settings pages show, as
  `botConfig`). The screens' chunks are preloaded a few seconds after the chats are in (`screenModules`), and
  the shell goes to a screen whose chunk isn't in yet only once it is, so the screen before stays
  rather than a blank one; ScreenHost shows a small spinner only should a chunk take long.
- **The keyboard** comes up over a screen with fields rather than the screen shrinking above it, so
  a pinned button stays down: the screen's scroller takes `aboveKeyboard` (`aboveKeyboard.svelte.ts`,
  `keyboard.ts`), which keeps the viewport resize off, makes room for the keyboard and scrolls the
  focused field above it. A conversation is the other way round: its composer rides on the
  keyboard, in a slot under it that a keyboard-area panel (emoji, attach) takes at the keyboard's
  height when the keyboard goes down (`KeyboardSlot`; the design's 304px where the keyboard hasn't
  been seen); where the keyboard's height is reported (the Android app) the viewport resize is off
  and the slot takes it, elsewhere the platform lifts the page. A message's long-press menu takes
  the keyboard down, and the slot keeps its space while the menu shows (`holdForMenu`), so nothing
  moves under it; the composer is focused again as the menu closes, unless it led to another
  screen (`afterMenu`; `MessageActions`' `leave`). A sheet with a field over it takes
  `keyboard={softKeyboard.covering}` (the kit's `BottomSheet`), so it sits on the keyboard while
  its field has it.
- **A screen leaving keeps what it shows** until it's gone. Back changes the URL as the pop starts,
  and whatever the URL selected (a chat, a community) is cleared then, in the client's stores: a
  screen that shows a selection holds what it last showed of it while it slides out (the
  conversation: `HeldWhileLeaving`).
- **Sheets and menus** register while they're open (`useOverlay(context.overlays, …)`), so Android's
  system back, and a browser's, closes them before it pops the screen.
- **The tab bar** shows only on a tab's root; every pushed screen has the whole window (`showsTabBar`).
  A root can take the whole window for a while (the Chats tab's search) with
  `context.hideTabBar(true)`: the bar slides down, the root reaching the window's bottom
  (`TabBarHides`, `TAB_BAR_HIDE_MS`).
  A pushed screen slides in over the root and the tab bar, which stay put, and Back slides it off.
- **Between tabs**: on a tab's root, a sideways drag swipes to the neighbouring tab in the bar's
  order (touch and pen; `tabSwipe.ts`), through the same navigation as a tap. A tab switch slides
  only the old screen and the new one. A tab root with something that scrolls sideways leaves drags
  that start in it to it; anything else that wants horizontal drags marks itself
  `data-tab-swipe="off"`. The communities strip does so only while it has something to scroll
  (`stripFits`): with every community in view, a sideways drag on it is the swipe.
  Every up-and-down scroller in a tab's root needs `touch-action: pan-y pinch-zoom`: the root's
  own doesn't reach inside a scroller, and without it the browser takes the drag before the swipe
  starts. So does a sideways shelf while all of it fits (Explore's `sidewaysShelf`).
- **Platform differences** are only the Design Notes' §2 ones, through `data-os` on `<html>` (the
  kit's back arrow, kebab and touch targets read it). Don't add others.
- **Haptics** go through the kit's `haptic()` (`'light'`, a tap; `'medium'`, a message's
  long-press menu opening); the root installs the device's (`setHaptics`: the Tauri plugin's
  `haptic`, with the style), and mobile web has none. One gesture plays one: a host that plays its
  own turns the library's off (the chat's `MessageGroup` gets `pressVibration={false}`).
- Styles, tokens and specs as in `src/web` (`scss.spec.ts` checks the styles here too). No specs
  that mount a component.
