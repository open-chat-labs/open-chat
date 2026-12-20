# Routes in the new web UI

What every URL renders in `src/web`, checked against the existing routers
(`components/Router.svelte`, `components_mobile/Router.svelte`) and the route parsers
(`openchat-client/src/utils/routes.ts`). The architecture brief's route table (§4) marked its paths
as assumptions (†); this is the verified version. The data each screen needs is in `DATA.md`; what
needs design or a product decision is in issues labelled `needs-design` or `needs-decision`.

Rule from the brief: keep every existing path, never rename one to fit the UI, and map routes the
brief doesn't cover to the closest screen.

## Decisions

Agreed on 2026-10-16; the tables below follow them.

1. **Its own router.** `src/web/Router.svelte` registers every path itself, using the existing
   route parsers (`openchat-client/src/utils/routes.ts`) and `client.setRouteParams`, so the
   route stores (`routeStore`, `selectedChatIdStore`, `chatListScopeStore` …) behave as today.
   The old desktop router isn't touched: it goes when the old UI is deleted at cutover.
2. **Every current path stays; new paths only where the app has none.**
   - **Wallet:** its own route. In the new UI it's a workspace (`WalletPanel` + `WalletMain`, brief
     §8), not the modal it is on desktop today, so `/wallet` and its sub-paths (decision 3) are
     content routes like a chat. The path is mobile's existing `/wallet`.
   - **Activity** is only state on desktop. It takes mobile's existing `/notifications` (so no new
     `/activity`). Mobile's `/welcome` (shown when you have no communities) maps to Explore.
   - **Profile** is a dialog, so it opens over whatever page is showing, as `?profile` (decision 6),
     not as a page of its own. Mobile's `/profile_summary` stays registered for its links and
     redirects to the default chat list with `?profile`.
   - **Threads list, per scope:** `?threads` on a chat list's path (`/chats`, `/favourite`,
     `/community/:cid`, and a chat or channel open in one). It's a view in the left column, in
     place of the chat list, not a page: the middle keeps showing what the path says, so it
     doesn't replace the open conversation. It's opened from the list's "Thread replies" with its
     own history entry, so Back closes it (as `?profile`). The list belongs to the path's scope:
     `threadsByChatStore` is built from that scope's chats. **Opening a thread is unchanged**: it
     stays the chat's own `/…/:rootIndex?open=true` (and `/:rootIndex/:threadIndex`), which
     notifications and shared links already use, with `?threads` kept so the list stays.
     The paths it had before (`/chats/threads`, `/favourite/threads`, `/community/:cid/threads`)
     redirect to `?threads` on their list's path.
   - **Route kinds:** mobile's `wallet_route` (gaining `{ view, ledger? }`),
     `notifications_route` and `profile_summary_route`.
   - **Registration order:** these paths have to be registered ahead of the legacy
     `/:chatId/...` route, which takes any 1–3 segment path whose first segment is a principal as
     a group id (any other is not found). On the old desktop router, which takes any short path
     as a group id, `/wallet` opens the "group not found" modal.
   - **Only in the new UI.** The old desktop router doesn't get these paths. A v3 build serves the
     old mobile UI below 768px until N15, and the native tree (which routes them) after it. Where
     the old UI below 768px is the old desktop tree (`OC_MOBILE_LAYOUT=v1`), a new-UI link such as
     `/wallet` still falls into the legacy route there. The reload a resized window is offered
     (10b) keeps the URL. The old mobile tree has no `/wallet/:ledger`, `/wallet/send`,
     `/wallet/receive`, `/wallet/swap` or `/wallet/recipients`, nor the marketing and legal pages: they
     fall into its legacy `/:chatId/...` route. The old desktop tree has no `/wallet` paths,
     `/notifications`, `/welcome` or `/profile_summary`. The old trees ignore the query-param views
     (`?threads`, `?profile`, `?panel=activity`, the dialogs') and show the path's screen.
3. **Wallet URLs.**
   - Token pages are `/wallet/:ledger`, keyed by ledger canister id rather than symbol: it's
     stable, and symbols aren't unique.
   - Sub-views are `/wallet/send`, `/wallet/receive`, `/wallet/swap` and `/wallet/recipients`. An
     optional `?token=<ledger>` preselects a token, which the token page's "Send CHAT" button
     uses.
   - Ledger ids can't collide with the four view names.
   - `?wallet` (today's query param for the wallet modal) redirects to `/wallet`.
4. **Landing and Learn keep the existing marketing paths.**
   - `/`, `/home` and `/features` render `Landing`. `/features` scrolls to `#landing-features`.
   - The Learn sub-pages are host-routed on their existing paths: `/roadmap`, `/whitepaper`,
     `/architecture`, `/blog`, `/blog/:slug` and `/faq` (with `?q=` opening that question).
   - Landing's `learnPageHref` points at the same paths, so there's no `/learn`. `?section=`
     deep links into the whitepaper doc keep working; on `/architecture` it names the canister
     to open in the framed canister map (`CanisterMapFrame.svelte`).
5. **Pages with no new design** (`/terms`, `/privacy`, `/guidelines`, `/csea-reporting`,
   `/diamond`) **use Learn's page design.** Two library changes are needed, as their own PR before
   phase 9:
   - **Learn:** Learn's content can carry extra doc pages that use the doc layout (contents list
     plus numbered sections) without being tabs. The legal pages' existing text moves into that
     content, and `?section=` keeps scrolling to a section. The CSEA page is the
     moderators' NCA reporting checklist (`?report=`, `?urgent=`), which is interactive, so that
     page gets a slot for it below the doc.
   - **Diamond:** `DiamondDialog`'s body (Free vs Diamond, plans, payment) becomes a
     `DiamondContent` component, which both the dialog and the `/diamond` page render. Signed
     out, upgrading on the page opens `AuthDialog` first.
6. **Dialog URLs.**
   - The existing query params stay: `?diamond`, `?hof`, `?faq=`, `?everyone` and `?usergroup=`.
   - Dialogs people link to are query params over the current page, so the page stays behind them
     and Back closes them: `?profile` (new, opened from the rail) and `?chit` (new), in the style
     of `?diamond` and `?hof`.
   - A dialog opened from another takes its place over the same backdrop, in the same history
     entry, with a back arrow to it: the arrow is the only way back, a step at a time along a
     chain (A → B → C). ×, the backdrop, Escape and Back close the whole chain
     (`linkedDialogs.svelte.ts`).
   - Every other dialog stays local state.
7. **Switching the left column.**
   - **Notifications** (activity) change only the left column: the middle keeps whatever it
     shows, a chat (with its right column) or a wallet page (without one). The URL stays on that
     page and notes the panel in the query (`/chats/group/:id?panel=activity`,
     `/wallet/ICP?panel=activity`), so a reload or a shared link keeps both. `ActivityPanel`
     gets a back button beside its title, which drops `?panel=activity`, so the left column goes
     back to the middle's own panel (that chat's list, the wallet's tokens); it doesn't depend
     on history, so it works from a shared link too. With nothing in the middle,
     `/notifications` opens the panel over an empty middle, without the back button. Picking an
     item opens its chat in the middle.
   - **DMs and groups, favourites, a community**: switching to one selects the chat last opened
     there for the middle, else its first (the first favourite, the community's first channel),
     as the old UI does (decided 2026-10-21; this used to say "always the first").
   - **The wallet** takes the whole content area (its panel on the left, its page in the middle),
     without a right column.
   - Built with the chat list, conversation and activity feed (phase 3); the wallet's own pages
     come in phase 6 (6a).

## Regions

The nav rail is on every in-app route. The left column is the list or panel, the middle is the
conversation or workspace, and the right is details, docked from 1256px of the shell (a 1280px
window; the brief's was 1476px) and a modal below that (brief §3). Columns that are "—" are hidden. A right column marked _on demand_ is driven by the
existing `rightPanelHistory` store (members, pinned, profile, thread …), not by the URL, except
the thread, which comes from the URL.

The **narrow** column is what the shell's basic single column would show: one column at a time,
with Back going to the left column. It never shows. The app tree is chosen by viewport width at
page load (`selectLayout`): below 768px a v3 build serves the old mobile UI until N15 and the native
tree after it, as the web tree is for desktop widths only (10b; the narrow pass was dropped on
2026-11-14). The shell's minimum width (919px, from Fix Brief - App Shell Layout) keeps the single
column from showing: a window between 768px and 919px, or one narrowed after load, scrolls the shell
sideways instead, and below 768px it's offered a reload into the phone layout. The marketing pages
are the exception: in a browser that gets the native tree they're this tree's at any width, since
the native tree has no screen for them, and going between them and the app loads the page
(`loadsAnotherTree`, #10718).

## In-app routes

`:mi` = message index, `:tmi` = thread message index. Both are optional on every chat route.
`?open=true` opens the thread rooted at `:mi`.

| Path | Route kind (scope) | Left | Middle | Right | Narrow | Guest |
|---|---|---|---|---|---|---|
| `/` (signed in) | `home_route` | – | – | – | – | redirects to `/favourite` if the user has favourites, else `/chats`, once the chats are in. A new account goes on once its own chats are in (`currentUserChatsLoadedStore`: they load afresh after the sign-up, without the loader, the anonymous session's standing in meanwhile), and lands on the OpenChat Bot's DM; the default chat (decision 7) waits for them too |
| `/chats` | `chat_list_route` (chats) | `ChatListPanel` | selects the chat last opened in this list, else its first (decision 7); `EmptyState` without one (`NoChatScreen`, the old desktop's words: `noChatSelectedText`), blank while the list is empty (`middleWithoutChatText`) | – | list | yes |
| `/chats/user/:id/:mi?/:tmi?` · `/user/:id/…` | `global_chat_selected_route` direct (chats) | `ChatListPanel` | conversation (DM) | `DmPanel` docked, `UserDialog` "This chat" tab (`dmTabs`) below the docking width; thread → `ThreadPanel`. The OpenChat Bot's DM has none, and no panel toggle or pinned-messages button (`chatHasRightColumn`, TODO(design)) | conversation | sign in, then the DM |
| `/chats/group/:id/…` · `/group/:id/…` · legacy `/:id/…` (`:id` a principal, else not found) | `global_chat_selected_route` group (chats) | `ChatListPanel` | conversation (group) | `GroupPanel` on demand; thread → `ThreadPanel` | conversation | preview (read-only) |
| `/favourite` | `chat_list_route` (favourite) | `ChatListPanel` favourites | selects the favourite last opened, else the first (decision 7); `EmptyState` without one | – | list | sign in, then the page |
| `/favourite/user/:id/…` · `/favourite/group/:id/…` · `/favourite/community/:cid/channel/:chid/…` | as above, favourite scope | `ChatListPanel` favourites | conversation | as above | conversation | – (redirects to the non-favourite URL if not a favourite) |
| `/community/:cid` | `selected_community_route` | `ChatListPanel` community mode (channels) | selects the channel last opened there, else its first (decision 7) | `GroupPanel` (community) on demand | list | preview |
| `/community/:cid/channel/:chid/…` | `selected_channel_route` (community) | channel list | conversation (channel) | `GroupPanel` (channel) on demand; thread → `ThreadPanel` | conversation | preview |
| `/notifications` **(mobile's path, new on desktop)** | `notifications_route`; over a chat or wallet page, `?panel=activity` on its path (decision 7) | `ActivityPanel`, with Back to the middle's own panel | what it showed stays (a chat or wallet page), blank on `/notifications` itself (`NoChatScreen`); an item opens its message, its chat's name the chat | a chat's details, on demand | list | sign in |
| `/profile_summary` **(mobile's path, new on desktop)** | `profile_summary_route` | redirects to the default chat list with `?profile` | | | | sign in |
| `/welcome` **(mobile's path, new on desktop)** | `welcome_route` | – | `ExploreCommunities` (as `/communities`) | – | full | yes |
| `/communities` | `communities_route` | – (full width) | `ExploreCommunities` (search query in the URL, see below) | `JoinGateDialog` on join | full | yes |
| `/wallet` **(mobile's path, new on desktop)** | `wallet_route` {view: all} | `WalletPanel` (6a) | `WalletMain` All activity (6a: a note to pick a token) | – (`WalletSettingsDialog` is a dialog) | panel, then main | sign in |
| `/wallet/:ledger` **(new)** | `wallet_route` {view: token} | `WalletPanel`, token selected (6a) | `WalletMain` token page (6a) | – | main | sign in |
| `/wallet/send` · `/receive` · `/swap` (`?token=`) **(new)** | `wallet_route` {view} | `WalletPanel` | Send and Receive in place (6b); Swap in place (6c) | – | main | sign in |
| `/wallet/recipients` **(new)** | `wallet_route` {view: recipients} | `WalletPanel` | `WalletRecipients` (6d) | – | main | sign in |
| `/share?title&text&url` | `share_route` | as the default scope | as the default scope | `ChatPicker` on `?share` (redirect, then pick a chat) | picker | sign in |
| `/admin/:section?` | `admin_route` (`section`) | – | platform operator console, operators only (existing check): its sections in the list column (`AdminPanelScreen`), the open one in the main pane (`AdminScreen`; none, or one that isn't a section, is Pending proposals); the old refusal for anyone else | – | full | sign in, then the page (hiding it from guests, as not found, was considered and dropped: the code is public, and the backend enforces operator access) |
| `*` | `not_found_route` | – | `EmptyState` (not found) | – | full | yes |

**Guest** is someone signed out in the app (10a, `logic/auth/guestPass`). "Yes" and "preview" open
as they are, a group, community or channel read-only with "Sign in to join". "Sign in, then the
page": Explore takes the page's place in history, with the sign-in dialog over it, and the page
opens once they've signed in (or signed up, an emailed link included). Closing the dialog leaves
them on Explore. A chat on a `/favourite` URL isn't a guest's favourite, so it goes on to its own
URL as for anyone. The linked dialogs but `?hof` work the same way (Query params, below).

Not in the URL (brief §4): open menus, the hover toolbar, drafts, swipe state, the minimised call
position, and whether the right sidebar is open (persisted in localStorage).

**Explore query.** The brief puts the explore search in the URL. In the old trees it's local
(`communitySearchState`). The new UI adds `/communities?q=&lang=` (8a), which the existing tree
ignores: `q` is the search text, `lang` the language codes picked, comma-separated (without it,
the languages saved on this device; `lang=` with nothing is none). Explore writes it as the query
changes, replacing the history entry, and keeps the URL's other params; a URL changed from outside
(the rail's Explore) starts the search afresh.

## Marketing routes (outside the shell)

No nav rail, no columns (brief §11). `mode` comes from the saved theme, `accent` from the saved
accent (`theme/accent.ts`). Signed-in users on `/` go to the app as today.

| Path | Renders | Notes |
|---|---|---|
| `/` (signed out), `/home` | `Landing` | `?auth&m=…` (an emailed sign-in link) asks for the link's code (existing). `?ref=` is captured (existing). |
| `/features` | `Landing`, scrolled to `#landing-features` | The old `#hash` redirect (`?section=`) keeps working. |
| `/roadmap` · `/whitepaper` · `/architecture` · `/blog` · `/blog/:slug` · `/faq` | `Learn`, host-routed (`page`, `post`, `learnPageHref`) | `?q=` opens that FAQ question; `?section=` scrolls to that doc section, except on `/architecture`, which frames the canister map and where it names the canister to open. Content: what the conversion dropped is #10830. |
| `/terms` · `/privacy` · `/guidelines` · `/csea-reporting` | `Learn` doc pages, not tabs (`doc`, decision 5) | `?section=` scrolls to a section (`/guidelines?section=3` is the platform rules); `/csea-reporting` keeps `?report=` / `?urgent=`, its checklist under the doc (`belowDoc`) for platform moderators and operators only. |
| `/diamond` | `Learn` doc page with `DiamondContent` under it (decision 5) | Upgrade (Extend) opens the app's Diamond dialog (`<default chat list>?diamond`), where it's paid for; signed out, `AuthDialog` first. |

`AuthDialog` (via `PageAuthState`) is wired to the existing sign-in flow (`DATA.md` §Auth).

## Query params (kept as they are)

| Param | Effect in the new UI |
|---|---|
| `?open=true` | thread panel open for `:mi` |
| `?code=` | private group / community invite code |
| `?ref=` | referral; captured, then dropped from the URL |
| `?autojoin` | join after preview (the client's `joinGroup` event, a `join` outcome of `subscribeAppEvents`; AppScreen joins as the preview bar's Join does, 8b) |
| `?explore` | no auto-select of a default chat |
| `?threads` **(new)** | `ThreadList` (All / Unread) in the left column, in place of the chat list; the middle is unchanged (the list's default chat when nothing is selected, decision 7) |
| `?profile` **(new)** | `ProfileDialog`, over the current page |
| `?diamond` | `DiamondDialog` |
| `?chit` **(new)** | `ChitDialog`; `?chit=earn` (`AchievementsDialog`, `?chit=earn:<id>` with that achievement picked out) `?chit=insurance` (`StreakInsuranceDialog`) and `?chit=puzzle` (today's puzzle, `?chit=puzzle:<gameId>` for that game's, `?chit=howto[:<gameId>]` opened on how to play; its Share, `?chit=share:<gameId>`, the chat picker for today's result of that game, in the puzzle's place with a back arrow to it, #10236) `?chit=calendar` (`ClaimHistoryDialog`, also from the profile's CHIT section) and `?chit=years` (`StreakYearsDialog`, from the streak hero; an earned year's Replay closes the dialogs and plays its celebration over the app) in its place, over the same backdrop, with a back arrow to it (×, the backdrop and Back close both) |
| `?profile=chit` **(new)** | `ProfileDialog` on its CHIT section (the CHIT dialog's settings) |
| `?hof` | `LeaderboardDialog` |
| `?faq=<topic>` | navigates to `/faq?q=<topic>` |
| `?everyone` | members in the right column |
| `?usergroup=N` | that user group's members in the right column |
| `?wallet` | redirects to `/wallet` |
| `?auth=II&auth=EMAIL…` | limits the sign-in methods `AuthDialog` offers |

A guest (10a) who opens `?profile`, `?diamond`, `?chit` (any of its views) or `?share` gets the
sign-in dialog instead, over the page, with the param out of the URL; the dialog opens once they've
signed in. `?hof` opens for anyone. `?panel=activity` does nothing for a guest.

Not a URL, wired as today:
- the `profile-clicked` event from `<profile-link>` (→ `UserDialog`);
- pubsub events that navigate (`navigateTo`) or open UI (`wallet`, `upgrade`, `profile`, `chatWith` …);
- the iframe host's `change_route` / `override_settings` messages (`stores/xframe.ts`);
- service worker notification URLs, which already use the paths above.

## Things the existing router does that the new one keeps

- **Auto-select.** `/chats`, `/favourite` and `/community/:cid` redirect (replace) to the last
  selected or first chat in that scope. Both trees choose it with `@client`'s `defaultChat`
  (the old UI's `selectDefaultChat`, `src/web`'s `router/defaultChat.ts`).
- **`setSelectedChat` redirects:** a non-favourite on a `/favourite` URL, a group that has moved
  to a community, a migrated DM, and the not-found, no-access and restricted dialogs. Every tree
  handles those events through `app/src/logic/appEvents`; closing a dialog goes to the default
  scope.
- **Threads.** Closing a thread strips `/:tmi` and `?open` and keeps the rest of the query
  (`?threads`: `threadClosedPath`, which the old desktop panel and mobile's Back now use too; the
  old regex dropped the whole query with `/:tmi`); closing the modal right column while it shows a
  thread does the same. Opening one from the list, a message's "N replies" or its menu's Reply in
  thread goes to the root's `/…/:mi?open=true`, keeping `?threads` (`threadOpenPath`).
  `/:mi/:tmi` opens the thread on a cold load even without `?open`. With no followed threads left,
  `?threads` is dropped (the issue's open question; the old desktop list went back to the chats).
- **Previews.** Navigating away from a previewed community drops the preview. The preview bar's
  Back (8b) cancels it through `cancelPreview`: back to Explore (or `/welcome`) when the preview was
  opened from there (`setCommunityPreviewOrigin`), else the default scope; a group or channel goes
  back to the scope's list, a private group's invitation declined first.
- **Navigation.** It goes through `utils/navigation.ts` (`navigate(to, intent)`), which waits for
  the modal stack to close. The new shell has to handle `closeModalStack` the way `Home.svelte`
  does, or navigations sit pending.

## Built so far

**Router (phase 2).** `utils/routeTable.ts` (shared with the native tree) lists every path above
in this order; `router/Router.svelte` registers them and runs the existing route effects
(`core/RouteEffects.svelte`, shared with the native tree, and its own). `router/regions.ts` maps
each route onto the regions above, and the in-app regions are placeholders until their screens are
built.

**Landing, Learn and sign-in (brought forward from phase 9).** `features/marketing` renders
`Landing` on `/` (signed out), `/home` and `/features`, and `Learn` host-routed on its sub-pages'
paths. `features/auth` wires `AuthDialog` to the existing sign-in flows: on the pages through
their own dialog, and in the app (`AuthScreen`) whenever the client asks for a sign-in or a
signed-in identity has no account yet. `/home?auth&m=…` (the emailed sign-in link) asks for the
link's code over Landing. While a sign-in or sign-up started in Landing's own dialog is going,
`/` keeps showing Landing, so that dialog sees it through, and after a sign-up there fails, so it
says why (`pageSignIns`, `showsSignedOut`). Leaving the app mid sign-in gives the sign-in up.

**Learn content.** Learn shows the existing roadmap, whitepaper, blog posts and FAQs, converted to
its content shapes in `features/marketing/learn` and loaded the first time a Learn page shows. The
FAQs come from the translations, so they follow the app's language. `/faq?q=` opens that question
and `/whitepaper?section=` scrolls to that section; `/architecture` frames the canister map
(`CanisterMapFrame`), which keeps `?section=` itself. What the conversion couldn't keep is in
#10830.

**Legal pages and `/diamond` (9a).** `/terms`, `/privacy`, `/guidelines`, `/csea-reporting` and
`/diamond` are Learn doc pages outside its tabs (`doc`, decision 5), signed in or out, so the
native apps can open them on the website (`openOnWeb`). The terms, privacy notice and guidelines
are Learn content (`features/marketing/learn/legal`), the one copy of the text, which the old
trees' pages and sign-ups render too; `?section=` keeps scrolling to the old pages' sections, and
each heading copies its link. `/csea-reporting` tells everyone where to report material and gives
platform moderators and operators the NCA checklist under it. `/diamond` is `DiamondContent`;
paying is the app's (its Diamond dialog), so Upgrade goes there, signing in first if need be.

**Chat list (phase 3a).** The left column's chat list is real (`features/chats`): DMs and groups,
favourites or a community's channels, as the route's scope says, with the latest message, time,
unread count, pinned, muted and live call, and a row menu (favourite, pin, mute, mark read).
Picking a chat routes to it. A list with nothing selected goes to the chat last opened in it,
else its first (`defaultChatRoute`, as the old UI), except on a narrow screen.

**Conversation (phase 3b).** The middle column shows the selected chat (`features/conversation`):
`ConversationHeader` with the panel toggle, and the messages through the old UI's list
(`app/src/core/ChatEventList`), which loads older and newer messages as the reader scrolls,
goes to the route's message (`/:mi`, highlighted), keeps its place and marks what's been seen
read. Each message is a `MessageGroup`; dates are `UnreadDivider` pills, and an "Unread messages"
divider stays above the first message that was unread when the chat was opened. A private chat
that isn't joined shows no messages, as before.

**Composer (phase 3c).** Under the messages, `ComposerBar` sends text with its mentions and
markdown as the old composer did, keeps a draft per chat and says who's typing. Where the reader
can't send (frozen, blocked, lapsed, signed out, no permission) the old footer's reason shows
instead; a preview shows `CommunityPreviewBar` with Join and Back (8b).

**Activity (phase 3d).** Notifications shows the activity feed (`features/activity`). Over a
chat or a wallet page it opens as `?panel=activity` on that page's path, from the rail, leaving
the middle as it is, with Back to the middle's own panel (decision 7); with nothing in the
middle it's `/notifications`. Opening an item goes to its message with the feed still open.

**Guest pass (10a).** Signed out, the app is Explore and the public chats, read-only (the Guest
column above). A page that needs an account (`guestRouteAccess`) is Explore under the sign-in
dialog, in the page's place in history (the router's `onGuestSignIn`, through
`core/RouteEffects`, whose old `/favourite` → `/chats` stays the native tree's), and opens once
they've signed in: the client's post-login state carries the path (`continue_to`,
`postLoginPath`), which AppScreen goes to once, replacing Explore. The linked dialogs that need an
account do the same (DialogHost). Signing in anywhere else in the app leaves them where they were,
and closing the dialog (or the sign-in ending signed out, an II window closed) forgets where it
was to go.

Still to come:

- **Dialog params**: `?profile`, `?diamond`, `?chit` and `?hof` open their dialogs over the page
  (`features/app/dialogs.ts`, shown by `DialogHost`), each a placeholder until it's built (phase 8).
  `?profile` is `ProfileDialog` with the sections built so far (8c).
  So does `<profile-link>`'s `profile-clicked` (`UserDialog`, phase 4), and the `profile` and
  `upgrade` events open `?profile` and `?diamond`.
- **Share**: `/share` goes to the default scope with `?share={"title","text","url"}`, which opens
  `ChatPicker` (4d). Picking a chat opens it with the shared text in its draft.

## Known router issues (old trees only)

- The old desktop and mobile routers (`components/Router.svelte`, `components_mobile/Router.svelte`)
  still take any unregistered 1–3 segment path as a group id (`/hotgroups`, `/welcome` on desktop,
  `/faq` on mobile). Left as it is (decision 1). The
  new trees' table (`utils/routeTable.ts`, `legacyGroupRoute`) takes only a principal there, so a
  real old group link still opens its group and anything else is not found (L5).
