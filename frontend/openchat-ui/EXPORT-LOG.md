# Export log

## 2026-10-07 — pass 1: library + docs
- Exported 53 library components, tokens, icon set (142), a11y + tooltip behaviours, docs page.
- Target: Svelte 5 + Vite + TypeScript, scoped CSS on token variables. Package `@openchat/ui`.
- Hand-edited after conversion: Spinner, MemberRow.
- Known gaps: hand-built app modals have no accessible name (app, pass 2); build/type check not yet run.

## 2026-10-13 — pass 2: library update + app components
- Library: 27 exported. Updated: CallEvent, ChatBubble, ChatRow, ComposerBar, MessageGroup, TransactionRow, VoiceMessage. New: AvatarStack, Confetti, Countdown, EmojiPicker, FileMessage, LinkPreview, MediaMessage, MessageActions, MessageComposer, PollMessage, PrizeMessage, ProposalMessage, RequirementChip, RoundIconButton, SnapFloat, SortableInputList, SwapOffer, ThresholdBar, TransferMessage, Waveform.
- Retired: Composer (replaced by MessageComposer).
- App (new, `src/app/components`): 56 — AccessGates, AccessGatesCards, AchievementToast, AchievementsDialog, ActivityPanel, AuthDialog, BalanceCard, BotDialog, CallPanel, ChatListHeader, ChatListPanel, ChitDialog, ConversationHeader, ConvertToCommunityDialog, CreateGroupDialog, DailyPuzzleCard, DeleteGroupDialog, DiamondDialog, DmChatSettings, DmPanel, ExploreCommunities, GroupPanel, GroupSettingsDialog, GroupStats, ImportToCommunityDialog, InfoPanel, InviteDialog, JoinGateDialog, LeaderboardDialog, LeaveGroupDialog, MemeFighterDialog, MiniCall, NavRail, NewChannelDialog, PollBuilderDialog, PrizeBuilderDialog, ProfileDialog, PuzzleDialog, SendCryptoDialog, StreakInsuranceDialog, SwapOfferDialog, ThreadList, ThreadPanel, TokenCoin, UpgradeBanner, UserDialog, UserGroupDialog, VideoTile, WalletMain, WalletPanel, WalletReceive, WalletRecipients, WalletSend, WalletSettingsDialog, WalletSwap, WebhookDialog.
- Hand-edited: CallEvent, MiniCall, TokenCoin (createElement / React hook → markup). Converter: prototype `export/tools/dc2svelte.js`.
- Docs: Library / App tabs; every *Dialog opens from a button. global.css +36 rules/keyframes.
- Not verified with build / svelte-check yet. App shell not exported.
- Re-exported ChitDialog (prototype fix), DailyPuzzleCard, MiniCall (props metadata now parsed).

## 2026-10-13 — hand conversion to plain Svelte 5
- All 129 components (73 library, 56 app) converted from `.logic.js` + `useLogic` to plain Svelte 5: typed `$props()`, runes, scoped CSS. `src/lib/dc/` removed.
- Demo fallbacks dropped (props that only had made-up demo values are now required); demo data lives in `src/docs/samples.ts`.
- Shared prop types in `src/lib/types.ts`. `meta.json` prop lists regenerated from each component's `Props` (with `required`, real default and doc).
- Verified against the export with a pixel diff of every docs demo (both themes) and scripted interaction comparisons; intended changes are listed in the git history.
- Do not re-export: port prototype changes by hand.

## 2026-10-15 — pass 3, ported by hand
- Library: ProgressTimeline (flat always-visible `steps`, `funds` line, "Step N of M" bar with `elapsed`; legacy `phases` still accepted; `collapseDone` removed), SideCard (`fill`).
- WalletSwap: Details → Swap, one column, ICPSwap only (`dexes` removed), manual quote with refresh/expiry, progress on the new timeline. Shows the app's real 3 swap steps (approve → swap → withdraw; `onStep(0..2)`), not the prototype's 5.
- WalletSend: Details → Send, one column with summary rows, PIN dialog, then a Sending → Sent receipt. `onSent` is still the transfer (made at PIN submit); new `onDone({ request, result, openChat })` fires from Done / Back / View in chat. `WalletToken.inputDp` caps typed decimals.
- WalletReceive: one column, address card with the QR; Copy QR as image is real (`copyImage` in `lib/clipboard.ts`, hidden where the browser can't copy images).
- WalletMain: token page summary card, 700px column; a token click opens its page from any idle flow (not while a send or swap is waiting on the host); a send lands on the token page from WalletSend's `onDone`.
- Kept from the hardened components: amount helpers (comma decimals, exact Max, unit comparisons), swap fee model, CopyButton/copyText, DialogFlow, host-driven data. Not ported: the prototype's demo data, fake clipboard/PIN, and old amount bugs.

## 2026-10-15 — pages, ported by hand
- New `src/pages`: Landing and Learn, from the prototype's pages export. Plain Svelte 5 (no `lib/dc` runtime or `.logic.js`), scoped CSS, colours from tokens only (no hex fallbacks), every UI string an `ui.landing.*` / `ui.learn.*` key.
- Host contract: route props (`homeHref`, `appHref`, `exploreHref`, `learnHref`, `learnPageHref`) and `auth` (AuthDialog's callbacks). A successful method or sign-up closes the dialog and calls `onEnterApp` (else goes to `appHref`); a result that arrives after the dialog closed does nothing. Nothing fakes a sign-in: the prototype's timed auto-enter is gone.
- Landing: featured `communities`, the Android build links and the proposals link are props (no link without them). The header's mode / accent controls override the props until the host passes new ones, and report through `onModeChange` / `onAccentChange`. The hero backdrop lives in `heroBackground.ts` (theme colours read from CSS, paused off-screen, one still frame under reduced motion). The product shot uses the library Avatar.
- Learn: content in `learnContent.ts` (`LearnContent`: docs, posts with slugs, roadmap items `{ title, status, … detail }`, FAQ groups of `{ q, a }`). The sub-page comes from `page` / `post` when the host routes its own paths (`onNavigate` takes the clicks), else from the hash (`#faq`, `#blog/<slug>`; back / forward follow it).
- Library: icons `moon`, `smartphone`, `sun` (icons.css regenerated). Not ported: the export's global `a` rule and its `data-lp-*` / `data-learn-*` global layout rules (scoped inside the pages instead).

## 2026-10-16 — rail width tokens, by hand
- `--rail-collapsed` / `--rail-expanded` were 76px / 282px while `NavRail` drew 60px / 283px with literals. The tokens now hold what the rail draws, and `NavRail` reads them, so a host that sizes the rail's slot (the app shell) can use the same token.
- NavRail: the active bar's measurement waits a tick, so a rail unmounted in between (the app leaving the shell for a full page) no longer throws on its missing root.

## 2026-10-16 — sign-in for the app, by hand
- AuthDialog: `methods` (the ways in on offer: the app narrows them with `?auth=` and for browsers without WebAuthn); `wallets`, a wallet step for Ethereum / Solana that passes the picked wallet's id to `onMethod`; "Check your inbox" shows the code `onRequestEmailLink` resolves with (`EmailLinkSent`); `kind: 'link'`, the page an emailed link opens, which takes that 3-digit code and reports `onLinkCode`'s `EmailLinkResult` (signed in here, signed in elsewhere, expired, invalid). New `ui.authDialog.*` copy for these.
- AuthDialog, from the old sign-in UI: a host call can reject with `AuthFailure` (`{ reason }`) to say why, shown in place of the generic line (a taken username …); `email` prefills the sign-in field, and sign-up's recovery email is now a field of its own; `referrer` prefills sign-up's referrer (removable); `methods` also orders the other methods; `onCancelEmailLink` when the person leaves "Check your inbox".
- Landing and Learn: `signedIn` puts Open app (to `appHref`, or `onEnterApp`) in place of Sign in / Create account, and of Landing's closing Create account. `PageAuth` passes `methods`, `wallets`, `email`, `referrer`, `onCancelEmailLink` and the wallet id through.
- None of this was designed: to go back to the design export.
- Review fixes: a new `kind` from the host starts that mode from its first step (a wallet list or "Check your inbox" no longer shows under Create account), and only a new value counts, so a host spreading its props doesn't undo the person's own switch to sign-up; switching mode from "Check your inbox" calls `onCancelEmailLink`; a `referrer` the host passes after the person picked or removed one leaves their choice alone. Landing and Learn's Open app click lives in `PageAuthState.openApp`.
- More review fixes: "Check your inbox" shows a failed resend (the link sent before still works); `onCancelEmailLink` also fires when the host unmounts the dialog or changes its `kind` while it's on "Check your inbox". `PageAuth.onClose` hears the person closing the pages' dialog (not the close that follows a sign-in), so the host can stop what it had going.
- Fourth review: `passkeySignup` (default true) turns off "Create an account" from sign-in when the host has no passkey on offer (no WebAuthn, or `?auth=` without it), and `PageAuth` passes it, opening Landing / Learn's Create account as sign-in then; `wallets` can be a function that loads a method's list when it's picked (the app's Ethereum wallets, wagmi's configured and announced connectors); closing on "Check your inbox" leaves that step, so unmounting doesn't stop the link a second time.
- Fifth review: `PageAuth.onOpen`, heard as the pages' dialog opens (before it shows), so the host reads what it shows then (the last method used, the prefilled email, the referrer) rather than on every visit.

## 2026-10-19 — Learn content, by hand
- Learn's content text may use a small markdown subset (`inlineMarkdown.ts`): links, `**bold**` and `` `code` `` in paragraphs, list items, roadmap details and FAQ answers, and a blog paragraph that is only `![alt](src)` shows as an image. They render as elements, never HTML; a link that isn't web, mail or the host's own path is its text. FAQ search matches the text without the markup.
- FAQ answers split into paragraphs on blank lines and keep line breaks; an untitled FAQ group has no heading; FAQ items can carry an `id`.
- New props: `section` (scroll to a doc section), `question` (open and scroll to an FAQ item), `architecture` (a snippet the Architecture tab shows in place of a doc, filling the screen between the header and the footer, inset only for its rounded corners). `learnPagesOf` takes the doc pages the host gives itself.
- A doc's sections can be nested (`depth` on `LearnDocSection`; `docOutline` numbers them 01, 2.1, 3.4.1). The contents list shows the top level, with a toggle on a section that has sub-sections: the ones on the way to the section being read open by themselves and close as the reader moves on, one opened by hand stays open until closed, and one closed while being read stays closed until the reader moves on (`TocOpen`). The list scrolls on its own, and sub-sections grow open and shrink closed on the duration and easing tokens; sub-section headings are `h3`.
- None of this was designed: to go back to the design export.

## 2026-10-19 — Landing's section links glide, by hand
- Landing's header links to its sections (`#landing-features` …) and the hero's native app link scroll smoothly to their section (`scroll-behavior: smooth` on the document while Landing shows), unless motion is reduced. A host's own scroll that should stay instant asks for `behavior: 'instant'` (`'auto'` follows the page's smooth scrolling).
- Landing's header stays at the top while the page scrolls: the page clips its horizontal overflow (`overflow-x: clip`) rather than hiding it, which made the page its own scroll container and left the sticky header nothing to stick to.
- Landing's "Browse all communities" sits at the far end of the Communities heading row (`margin-inline-start: auto`), where the heading's `max-width` had left it beside the heading.

## 2026-10-19 — Learn review fixes, by hand
- A link in Learn's content to the page exactly as it shows (the same `?section=` or `?q=` again, after reading on) follows its deep link again (`sameLocation`): the host's props don't change, so nothing else would scroll.
- The contents list opens sections by itself only beside the doc; below 860px, where it sits above the doc, only the reader opens it, and it has no scroll box of its own. A section the reader closed opens again when they come to it (`TocOpen`), and an unchanged reading path updates nothing.
- FAQ answers take an image paragraph (`![alt](src)`) as posts do. FAQ search leaves image paragraphs out (`searchText`).
- Deep links scroll with `behavior: 'instant'`.

## 2026-10-20 — the floating rail's width, by hand
- Tokens: `--rail-floating: 320px`, the expanded nav rail's width while it floats over the app's island (below 1876px, Fix Brief - App Shell Layout). Pushing the layout, it is `--rail-expanded` (283px) as before. The app's shell sets `--rail-expanded` to it while the rail floats, as NavRail reads `--rail-expanded`.
- Not in the design export: to go back to it.

## 2026-10-20 — messages for the app's conversation, by hand
- `GroupMessage` takes an optional `id`: `MessageGroup` keys its rows by it (a message keeps its row when messages are added before it) and writes it to the row's `data-msg`. The callbacks are still by index.
- `ChatBubble` takes a `body` snippet, shown in place of `text`: the host renders the text itself (the app's markdown, mentions, links, custom emoji). `text` still sizes emoji-only messages. The body's root, and a paragraph that closes it, flow inline so the time stamp stays on the last line (a body ending in a list keeps the stamp's measured room at the end of its last item instead; one ending in a code block still puts it on a line of its own, as the block's text ends in a line break).
- `MessageGroup` takes `avatarSpace` (with `showAvatar` off, keeps the avatar's space) and `endsRun` (off: the last message isn't the end of the sender's run, so it doesn't get the last-in-group shape), for a host that renders a sender's run as several groups (the app's list renders one message per row).
- Not in the design export: to go back to it.

## 2026-10-20 — the rail's local pick, by hand
- `NavRail` drops the item a click picked when the host's `items` change, not only when `activeIndex` does: a host that shows a different set of items (the app hides Favourites without favourites) moves their indexes, and the old pick could point past the end, leaving no item active.

## 2026-10-20 — ActivityPanel's back button, by hand
- `ActivityPanel` takes `onBack`: a back button beside its title, for a host that opens the panel over another page (the app's `?panel=activity`, ROUTES.md decision 7). Hidden without it.
- `ActivityPanel`'s tab badges count the tab's new (unread) activity, and show none at zero; they counted every item, so read activity kept a badge. Its empty state no longer shows under the loading skeleton.
- `ActivityPanel`'s All tab, empty, said "No payments" (the Payments tab's words). It has its own now: `ui.activityPanel.noActivity` / `noActivityBody`.
- Not in the design export: to go back to it.

## 2026-10-20 — the composer's draft, by hand
- `MessageComposer` takes `text`, the draft to start from (read when it mounts; a host keys it to start another), and `onInput`, the draft as it changes while it's being written (typed, an emoji picked, cleared on send; not while editing). `ComposerBar` passes both through.
- `MessageComposer` takes `enterSends` (default on): off, Enter adds a line and Ctrl/⌘+Enter sends, for a host with an Enter-to-send setting. `ComposerBar` passes it through. A draft the composer starts from (`text`) takes its height on mount, as typed text does.
- `MessageComposer` shows "+" only with `onAttach`, and the GIF tab only with `onGif` (as the mic only shows with `onVoice`), so a host that doesn't take them has no dead controls. The docs' demo states still show them.
- Not in the design export: to go back to it.

## 2026-10-21 — the rail tells the host it was toggled, by hand
- `NavRail` takes `onExpandedChange`, called when the user expands or collapses it with its toggle (not when a floating rail closes itself on a pick or a click elsewhere), so a host can remember the choice. The app keeps it across visits where the rail pushes the layout.
- `NavRail` takes `floating`, the host saying whether the expanded rail floats. Without it the rail measures its slot, which reads as floating for the moment a pushing rail is still widening, so a click then closed it (and a remembered "expanded" no longer matched). Its collapse toggle now works with Enter and Space too.
- Not in the design export: to go back to it.

## 2026-10-21 — the app's virtual lists move in, by hand
- `VirtualList` and `VirtualChatList` (with `virtualListUtils` and the `vclDebug` scroll diagnostics) moved here from the app's `components_shared`, unchanged apart from what tied them to the app. They live in `src/lib/virtual`, not `components`: they have no look and no docs demo.
- `VirtualChatList` requires `iOS` (the host's platform check, which turns on touch tracking and its own momentum handling) and `onRowError` (a row threw while rendering). The app passed neither before; it read them from its own modules.
- `VirtualList` uses `$effect` where the app used its development-only `trackedEffect` loop warning.
- Not in the design export.

## 2026-10-21 — token fallbacks removed, by hand
- Every `var(--token, #…)` fallback for a token `tokens.css` defines on `:root` is gone (3,813 of them). They never rendered: both hosts load `tokens.css`, and the light theme only overrides tokens. They were the export's copies of the values, already drifting. A docs pixel diff in dark/pink, light/pink and dark/blue showed no change.
- Fallbacks on names `tokens.css` doesn't define (`--overlay-3`, `--surface-3`, `--status-error`, `--ink-5`, `--oc-veil`, …) stay: they are what renders.
- `src/lib/styles/tokens.spec.ts` fails if a fallback for a defined token comes back.

## 2026-10-21 — one dialog veil and layer, by hand
- The 18 hand-built dialogs that each copied the same veil (blur, `oc-veil-in`, `oc-veil-out` while closing) use `.oc-veil` from `global.css`; 17 of them use `.oc-dialog-layer` for the fixed, centred layer that stops catching clicks while closing, and keep only their `z-index`. Pixel-identical in the docs, dark and light. `GroupSettingsDialog`, `InviteDialog` and `DialogShell` have veils of their own and are unchanged.

## 2026-10-21 — sign-up asks for the terms to be agreed to, by hand
- `AuthDialog`'s sign-up has an "I agree to the terms and conditions" checkbox (`ui.authDialog.termsAgree`, the link as before), in place of "By creating an account you agree to…". Continue stays disabled until it's ticked, and `SignupDetails.termsAccepted` says it was. Every OpenChat tree now requires it, as the mobile app did.
- Not in the design export: to go back to it.
- Replaced on 2026-11-11 by the export's notice again (below): the new web UI has no checkbox; the old desktop and mobile trees keep theirs.

## 2026-10-22 — DialogShell opens animated, by hand
- `DialogShell` fades its veil in (`oc-veil-in`) and lifts its card in (`oc-dlg-in`), with the hand-built dialogs' durations and easing. It had no animation, so dialogs built on it (`ChatPicker`, the app's) popped in while the hand-built ones rose. It still has no closing animation: it unmounts as soon as its host closes it.
- Not in the design export: to go back to it.

## 2026-10-22 — the composer can take focus as it mounts, by hand
- `MessageComposer` takes `autofocus` (default off): its text box takes focus when it mounts, without scrolling, unless a dialog (`aria-modal`) is open, which keeps it. `ComposerBar` passes it through. The app keys the composer per chat and turns it on where the old UI focuses its entry on opening a chat (992px and up, not on touch-only devices).
- Not in the design export: to go back to it.

## 2026-10-22 — ProfileDialog: the sections a host offers, edit buttons with their callbacks, by hand
- `ProfileDialog` takes `sections`, the sections its nav offers (default: all), so a host can open it with only the ones it has built. A section it doesn't offer is never shown: the nav leaves it out (and a group left with none), and the links to it (the CHIT tag) do nothing.
- The cover and photo edit buttons show only with `onCoverEdit` / `onPhotoEdit`, as the header says of every action ("Actions whose callback is absent are hidden").
- `engagement` counts may be numbers, shown in the host's locale like the other figures.
- `memberSince` is optional: without it, the profile shows the date of `joined` in the host's locale.
- A chats & calls toggle shows its new value until `onChatSettings` settles (it may return a promise); then the host's `chatSettings` show. The overrides used to stay for the dialog's life, so a setting the host didn't take (a notification permission refused or dismissed, a restricted-content flag that didn't save) kept showing the user's choice. `onChatSettings` gets the host's settings with the one change, not other toggles still waiting.
- Not in the design export: to go back to it.

## 2026-10-22 — scrollbars styled everywhere, by hand
- `global.css` styles every scrollbar as the design's docs do (`Docs.svelte`): thin, a grey thumb (`rgba(128,128,140,.35)`) on no track. Before, only the docs chrome had it, so a host's dialogs and panels (`ProfileDialog`'s chats & calls, say) showed the browser's default.
- Components that hide their scrollbar (`scrollbar-width: none`) or set it thin keep doing so. The two that hide it (`MemeFighterDialog`'s narrow vibes, Learn's narrow tabs) also hide it with `::-webkit-scrollbar { display: none }`, which is all Safari before 18.2 reads.
- Not in the design export: to go back to it.

## 2026-10-23 — ProfileDialog's edit buttons keep their surface on hover, by hand
- The cover and photo edit buttons' hover was `--btn-hover` alone, a see-through tint, so on hover the button lost its surface and the avatar or cover showed through it. The tint now goes over the button's own surface (`--card-2`).
- A small visual fix the app needed, not in the design export: to go back to it.

## 2026-10-23 — ProfileDialog: a host-drawn QR code, the report row with its callback, the About pages a host has, by hand
- `qrCode` (a snippet given the invite link) draws the invite's QR code. Without it the dialog still draws one with a global `qrcode` library, which a host has to load itself; the app has its own QR component.
- The storage section's "report a problem" row shows only with `onReportIssue`, as the header says of every action (it was always there, and did nothing without it).
- The storage meter shows only with an allowance (`storageLimitMB` above 0): a user without one (no Diamond) gets the upsell, not a meter divided by 0.
- With no communities, the communities section says so (`ui.profileDialog.communities.none`), rather than "No communities match “”".
- `onSectionChange` reports the section shown, as the dialog opens and as the user moves, for a host that loads a section's data only when it's seen (the bot configuration).
- `aboutPages` lists the About pages the host has, so the dialog doesn't link to one it hasn't (default: all). A group left with none isn't shown.
- Not in the design export: to go back to it.

## 2026-10-23 — UserDialog: a moderator action, by hand
- `UserDialog` takes `moderatorAction` (`{ label, onAction }`), shown in its footer beside Block for anyone but yourself. It closes the dialog (with its exit animation) and then calls `onAction`. The app uses it for a platform moderator's suspend and unsuspend, which the design has no place for.
- Not in the design export: to go back to it.

## 2026-10-23 — MessageGroup: the sender's avatar and name can be clicked, by hand
- `MessageGroup` takes `onSenderClick`, called with the element when the sender's avatar or name is clicked, or focused and pressed with Enter or Space. Only those two elements: a click on a message doesn't call it. Without it both stay as they were. The app opens the sender's profile card, as the old UI does.
- Not in the design export: to go back to it.

## 2026-10-23 — UserDialog's About can be the host's formatted text, by hand
- `DetailSection` takes `children` for its prose variant, shown in place of `value`; `value` still decides whether the text is long enough to clamp. `UserDialog` takes `aboutContent`, passed through to its About section. The app renders a user's bio as Markdown there, as the old profile cards do.
- Not in the design export: to go back to it.

## 2026-10-23 — AccessGates offers only the gate types a host names, by hand
- `AccessGates` takes `types`, the gate types its "add a gate" list offers (default: all). A rule of another type already in `value` still shows. The locked explainer's example gates follow it too. The app leaves out the unique-person gate (that concept is suspended) and the credential gate (there's no way to pick a credential yet).
- Not in the design export: to go back to it.

## 2026-10-23 — GroupPanel: the host says what can be done to each member, by hand
- A `Person` in `members` can carry `actions` (`{ roles, remove, block }`): the roles the viewer may give that member, and whether they may remove or block them. When a row has them, they replace the panel's own role ladder for that row (which went by `viewerRole`, `canModerate` and `canChangeRoles`, and couldn't know a group's own permission settings). `GroupPanel` also takes `onBlockMember`, offered as "Block member" (`ui.groupPanel.block`) where a row's `actions` allow it. The app fills `actions` from the chat's or community's permissions.
- `MemberRow`'s icon test no longer narrows through a `$derived` flag, which TypeScript couldn't follow (a type error only; nothing shown changes).
- Not in the design export: to go back to it.

## 2026-10-23 — GroupPanel's cover close calls onClose, and can be Back, by hand
- The cover's × had no handler unless the host passed `coverHandlers.close`, so it did nothing for a host that only gave `onClose`. It now calls `onClose` (a host's `coverHandlers` still win).
- `GroupPanel` takes `back`: the cover shows a back arrow (`PanelCover`'s new `back` action, `--icon-back`, "Back") instead of × when closing returns to an earlier panel, as the old panels did. The app sets it when the right column has a panel to go back to.
- Not in the design export: to go back to it.

## 2026-10-23 — ProfileDialog: "Just linked" only for a method linked here, by hand
- A sign-in method without a `used` line said "Just linked", so every method a host listed without one (the app has no last-used date for them) looked new. "Just linked" is now only for a method linked in this dialog; another without `used` shows no line.
- Not in the design export: to go back to it.

## 2026-10-23 — ProfileDialog: no empty "last used" line, and a delete step for a user without CHIT, by hand
- The signed-in method's id, when it's a principal (whatever the method), is shortened to its first two and last two groups (`bhnj4-strvt-…-s3iwt-pae`, as the design's samples are), on one line, the whole id on hover; anything else (an email address) shows as it is. A real principal ran onto a second line.
- A sign-in group's last row has no rule under it (the rule separates a row from the "add" row, when there is one), and a group with no method linked shows its note in a row as tall as a method's, centred.
- A sign-in method shows its "last used" line only when there's something to say (`used`, or "Just linked"). An empty line (and its gap) pushed the method's name off centre.
- The delete flow's third step ("Think of your CHIT!") tells a user who has never earned any CHIT (`balance` and `chitEarned` both 0) that they haven't discovered it yet, instead of "you'll lose 0 CHIT and your 0-day streak", and leaves out the zeroed streak and balance (new keys `ui.profileDialog.delete.step3NoChit*`).
- Not in the design export: to go back to it.

## 2026-10-23 — DmPanel and DmChatSettings: CHIT optional, a formatted bio, read receipts only with a handler, by hand
- `DmPanel`'s `chit` is optional: without it the CHIT card is left out, for a viewer who has turned CHIT off. It also takes `aboutContent`, as `UserDialog` does, so the host can render the bio as Markdown.
- `DmChatSettings` shows its read receipts row only with `onReadReceiptsChange`. It always showed it, and OpenChat has no read receipts setting, so the toggle saved nothing.
- Not in the design export: to go back to it.

## 2026-10-23 — ProfileDialog: a sign-in step the host turns down can say why, by hand
- A host step in the sign-in "add" form (`onLinkMethod`, `onRequestEmailCode`, `onVerifyEmailCode`) that rejects with `{ reason }` (a resource key or literal text, as `AuthDialog`'s `AuthFailure`) shows that reason in place of the step's generic failure line. One that rejects with `{ cancelled: true }` (the user gave the step up) goes back to the form with nothing said. The app says why linking failed, e.g. the sign-in provider limit.
- Not in the design export: to go back to it.

## 2026-10-23 — ProfileDialog hands off to Diamond and CHIT without an exit, by hand
- `DialogFlow` has `handOff(then)`: a step that opens another dialog in this one's place runs `then` at once, with no exit (still ignored while a call is pending). `ProfileDialog`'s Diamond (nav item and upsell) and CHIT claim use it, where they played the dialog's exit first: the backdrop faded out, then the next dialog's faded back in. Now the host can keep the backdrop and only the next dialog animates in. The CHIT claim day is inert (no click, default cursor) without `onChit`, where it was a button that did nothing.

## 2026-10-23 — DeleteGroupDialog: a DM's delete, without typing a name, by hand
- `noun` takes `'chat'` (new `chat` branches in the `ui.deleteGroupDialog.*` strings: "Delete a chat", "Delete your chat with {name}"), and `typeToConfirm` (default true) can turn off the type-the-name step, so Delete arms at once. The app confirms deleting a DM with it; the library had no confirm for a DM.
- Not in the design export: to go back to it.

## 2026-10-23 — ChatRow: picking a menu item doesn't also open the chat, by hand
- The row's `ContextMenu` sits inside the row, so a click on an item bubbled to the row's `onclick` and opened that chat as well. Opening it closed any dialog the item had just opened, and opening an archived chat un-archives it, so Delete, Leave and Archive did nothing. The menu is now wrapped in a `display: contents` element that stops clicks and pointer events reaching the row.
- Not in the design export: to go back to it.

## 2026-10-23 — GroupSettingsDialog: parts the viewer's role can't change, by hand
- `readOnlySections` (`'gates' | 'rules' | 'permissions' | 'disappearing' | 'history' | 'visibility'`, exported as `ReadOnlySection`) makes those parts read-only while the rest stays editable. The Gates, Rules and Permissions pages show plain On/Off status as `readOnly` does for the whole dialog, and `'disappearing'`, `'history'` and `'visibility'` lock those switches on the Group page (no Diamond banner). The app makes permissions, disappearing messages and Public read-only to a non-owner, and locks history, which can't change after a group is made. `readOnly` could only make the whole dialog read-only.
- A read-only Permissions page (either way) keeps its General / Messages / Threads tabs usable, and shows the roles as plain pills with no chevron and no "Reset to defaults". The whole page used to be `inert`, so only General could be seen.
- Not in the design export: to go back to it.

## 2026-10-23 — GroupPanel: settings for everyone, as About without edit rights, by hand
- The menu's settings item was only offered with `canEdit`. It's now offered to everyone, labelled "About the group / channel / community" (`ui.groupPanel.menu.about`) without `canEdit`, and still calls `onDialog('settings', …)`. The host opens the About page for it.
- Not in the design export: to go back to it.

## 2026-10-23 — ProfileDialog's CHIT section: the puzzle setting optional, "Ways to earn more" only with onEarn, by hand
- `ProfileDialog` takes `puzzleSetting` (default true): false leaves the daily puzzle block out, for a host that has no such setting (`meta.json` updated). "Ways to earn more" shows only with `onEarn`: without it, a click closed the dialog and opened nothing.
- Not in the design export: to go back to it.

## 2026-10-23 — ProfileDialog's calendar: claiming in place, and nothing missed before joining, by hand
- `ProfileDialog` takes `onClaim` (as `ChitDialog`'s): the calendar's Claim claims there, and the day says "Claiming…" (`ui.profileDialog.calendar.claiming`) until it settles, where it otherwise opens the CHIT dialog (`onChit`). `meta.json` updated.
- A day before `joined` is shown as a future day is (no claim, no "not claimed"), where it counted as missed.
- Not in the design export: to go back to it.

## 2026-10-24 — ChitDialog: the default tiers keep their spacing, and a claim made here clears for the next day, by hand
- Passing `milestones` always spaced the bar's notches evenly, so a host passing the default tiers (3, 7, 14, 30, 100, 365) lost the hand-spaced positions (3 at 8%, 100 at 67% …). The default tiers now keep them, whoever passes them; other tiers are still spaced evenly.
- A claim made in the dialog kept it in the claimed view for as long as it stayed open, so once the next claim opened it said "Come back in" with no countdown and no Claim button. It now clears when `claimable` comes back on.
- Not in the design export: to go back to it.

## 2026-10-24 — ChitDialog: a claim with nothing to claim plays no claim, by hand
- `onClaim` may resolve with `false` when there was nothing to claim (today's already claimed, on another device or before the dialog knew): the claim animation doesn't play, and the dialog follows `claimable`. It played as if CHIT had been added.
- Not in the design export: to go back to it.

## 2026-10-24 — StreakInsuranceDialog: "Your cover is full", and a week of cells at a time, by hand
- With no room left, the summary said "Covered for a full week" (`fullWeek`), but cover is capped by the length of `prices`, which for OpenChat is 30 days. It now says "Your cover is full" (`ui.streakInsuranceDialog.coverFull`).
- The ladder drew one cell per position of `prices`, all in a row, so 30 of them crushed the prices into each other. It now shows a week of cells at a time, sliding so the last covered day, the days being added and the next to add stay in view.
- Not in the design export: to go back to it.

## 2026-10-24 — StreakInsuranceDialog: Back hands off to the CHIT dialog, by hand
- Back played the dialog's exit (its backdrop fading out) before calling `onBack`, so the CHIT dialog it went back to faded its own backdrop in. With `onBack` it now hands off with no exit (`DialogFlow.handOff`), as `AchievementsDialog`'s Back already did, so the host keeps the backdrop and only the dialog changes. Without `onBack`, Back still closes with the exit.
- Not in the design export: to go back to it.

## 2026-10-24 — StreakInsuranceDialog: a host's cap, and a purchase backed out of, by hand
- `cap` (default: the length of `prices`) is what the foot's "cover caps at {max} days" says. OpenChat's `prices` count what can still be held after missed days, so the label read a cap that dropped with each miss; it now shows the 30 days that can be bought. `meta.json` updated.
- `onBuy` resolving `false` is nothing bought by choice (the user backed out of the PIN prompt): the dialog stays open with no error, where it closed as if bought.
- Not in the design export: to go back to it.


## 2026-10-24 — GroupSettingsDialog: community mode shows only what a community has, by hand
- With `noun: 'community'` the dialog showed group-only settings, which a community doesn't have, so editing them saved nothing:
  - the message-related general permissions (delete, pin, react, @everyone, calls);
  - the Messages and Threads permission tabs;
  - the history and disappearing-messages switches, and their About facts;
  - the moderator and nobody roles.
- Those are now left out for a community. The `GENERAL` rows carry `only: 'group'` the way the channel rows carry `only: 'community'`. The role picker offers member, admin and owner, and the "changed" count counts only general permissions.
- A community's permissions all default to admin (`communityDef` on the shared rows), as the backend's `CommunityPermissions::default()` has them. "Reset to defaults" set Remove members to moderator, a role a community can't hold, and let every member invite and create private channels. A fresh community also showed four permissions "changed from the defaults".
- Save waits for a name check that's still running (400ms after typing) instead of ignoring the click. Saving straight after renaming did nothing until a second click.

## 2026-10-24 — DailyPuzzleCard: a host's title and menu, and ChitDialog passing them on, by hand
- `title` (resource key or literal text) is the new / progress title, which was always "Today's puzzle · Bridges" (`ui.dailyPuzzleCard.title`, still the default), for a host whose puzzle is another game.
- `menu` lists the "⋯" menu's items by their action (`puzzleRemindOn` stands for the reminder either way); left out, all three show, as before. With none, there's no "⋯".
- `state: 'unavailable'`: no puzzle today. The card says so (`title`, default `ui.dailyPuzzleCard.titleToday`; `sub`, default `ui.dailyPuzzleCard.unavailable`) with no button and no "⋯", so there's nothing to press.
- `ChitDialog` passes them on as `puzzleTitle` and `puzzleMenu`, and takes the new state as `puzzleState`. Its `puzzleCountdown` is the solved card's "Next puzzle in" (it was `countdown`, the next claim, which is empty while a claim is due); left out, still `countdown`. `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-24 — ChitDialog: a claim bursts confetti, by hand
- A claim made in the dialog (`onClaim` resolving with anything but `false`) bursts the library's `Confetti` from the claim area as the ring pops, as `AchievementToast` and `PrizeMessage` do theirs. The old CHIT modal rained coins on a claim; the design had nothing.
- Not in the design export: to go back to it.

## 2026-10-24 — A back arrow only for a dialog opened from another, and one for DialogShell and ProfileDialog, by hand
- The app's rule for a dialog opened from another: it has a back arrow, the only way back to the one it was opened from; ×, the backdrop and Escape close them all.
- `AchievementsDialog`, `LeaderboardDialog` and `StreakInsuranceDialog` drew their back arrow always, falling back to `onClose` (the insurance dialog to its exit). It now shows only with `onBack`; `LeaderboardDialog` keeps its place empty, so the title doesn't move.
- `DialogShell` takes `onBack`: a back arrow before the title. `ProfileDialog` takes `onBack`: one before the section's title, which hands off with no exit (`DialogFlow.handOff`), so the backdrop stays.
- `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-24 — InviteDialog: the host searches, by hand
- `onSearch?: (query, tab: 'add' | 'invite') => Promise<InvitePerson[]>`. As the Add or Invite query changes, the host searches (250ms debounce, latest query wins), and its results stand in for filtering `communityMembers` / `people`; a failed search falls back to that filter. A picked person found by a search stays shown in the chips. The dialog could only filter the lists it was given, so it couldn't find anyone the app hadn't loaded.
- The footer (Send / Add) is shown on the Add tab with `canAdd` and on the others with `canInvite`; it followed `canInvite` alone, so someone who could add but not invite couldn't send. "Frequently contacted" isn't shown over an empty list.
- Not in the design export: to go back to it.

## 2026-10-24 — The claim calendar in a dialog of its own (the design's changes of 2026-10-22), by hand
- Built from the design's brief (no export of the changes yet): the claim calendar moves out of Profile → CHIT into `ClaimHistoryDialog`, opened from the CHIT dialog.
- `ClaimCalendar` (new): the calendar `ProfileDialog` drew, taken out of it. Always six weeks (42 cells), so its height doesn't change between months; the months either side show dimmed (40%), inert, with no claims. Cells 58px, `--radius-md`, the day 13.5px semibold, the amount mono 11px, weekday initials 11.5px; a claimed day is accent-tinted, today ringed. A claimed or insured day's popover shows on hover, and on a tap (touch has no hover; the pointer is told by its `pointerdown`). A claim's local time is that day's (`ClaimDay.at`), not today's offset, so daylight saving doesn't move past claims; a host's `utcOffsetMinutes` still overrides it. A day with something to do (today's Claim, a claimed or insured day's popover) is a real `<button>`, so Enter / Space work and it takes the shared focus ring, and its popover closes as focus leaves; missed and future days are plain cells, out of the tab order. The month steps and the Local / UTC options are buttons too. Props: `claimHistory`, `today`, `joined`, `claimable`, `utc`, `utcOffsetMinutes`, `onClaim`, `onUtcChange` (the brief's `streak` / `claimMinute` are its demo data). `ClaimDay` moves here from `ProfileDialog`.
- `ClaimHistoryDialog` (new): max width 600px, padding 20px, 28px between blocks; title bar with a back arrow (`onBack`, `backLabel`), the calendar icon, "Claim history" and the streak, close; `ClaimCalendar`; a streak insurance row (`insured` / `used`, `onInsurance`). Back and the insurance hand off with no exit. A claim from the calendar runs through the dialog (`DialogFlow.run`): back, the insurance and close wait on it, and a failure shows under the calendar (`ui.claimHistoryDialog.claimFailed`).
- `ChitDialog`: under the Claim button and its note, "View claim calendar" (after claiming, "Claimed · view calendar") with a CHIT-coloured calendar icon → `onAction('calendar')`. A real `<button>` sized to its content: 32px tall, 0 × 10px, 7px gap, `--radius-sm`, semibold `--text-sm` in `--ink-2`, `--overlay-1` and `--ink` on hover; the shared focus ring and Enter / Space come with the button, and on touch its hit area is padded to 44px.
- `ProfileDialog`: the CHIT section's calendar is gone, and with it `claimHistory`, `today`, `claimable`, `chitUtc`, `utcOffsetMinutes`, `onChit` and `onClaim`; a "Claim history" row (`onChitHistory`) takes its place.
- Icons: `calendar` (icons.js, icons.css, the manifest's count). The brief's `minus` is left out until something uses it.
- `meta.json`, the docs' samples and the Rewards section updated.
- Not in the design export: to go back to it when the export has these.

## 2026-10-24 — MemberRow: its buttons don't also click the row, by hand
- The ⋮ menu, the action button and the trailing icon sit inside the row, so a click on one bubbled to the row's `onClick` as well. In GroupPanel the user group row's ⋮ opened the group instead of its Edit / Delete menu, a member's ⋮ also opened their profile, and the trailing icon ran `onClick` twice. Each now stops the click reaching the row.

## 2026-10-25 — LeaderboardDialog: the joystick plays the host's game, by hand
- `game` (a snippet): the joystick, until now a "coming soon" placeholder, becomes a button ("Play Invaders") that shows the host's game in the boards' place, and a trophy in its place ("Back to the high scores") brings the boards back, as the old hall of fame's 🕹️ / 🏆 did. Focus moves to the game as it opens (its keys are the game's, and a focused button would wear its ring the whole game) and back to the joystick after. Without `game`, the joystick is the placeholder it was. `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-25 — DiamondDialog: its body as DiamondContent, prices per token, the approval fee, by hand
- `DiamondContent` (new): everything `DiamondDialog` drew inside its card (compare, plans, confirm, the member view, header and footer) and all its logic, for a page to render too (the `/diamond` page). It takes an optional `flow` (`DialogFlow`), the dialog's, which its paying and closing go through. `DiamondDialog` is now the dialog layer, veil and card around it, taking `DiamondContent`'s props; its types (`PlanKey`, `DiamondPurchase`, `DiamondLimits`) come from there and are re-exported.
- `tokenPrices`: each plan's price per token, the backend's own. Only those tokens are offered, at those prices, with no USD conversion (the backend checks the price and rejects any other). `prices` / `chatUsd` stay for a host without it.
- `approvalFees`: the approval a wallet payment makes on top of the price, per token. It counts towards what a token can afford ("Need … more", insufficient funds) and shows on confirm ("Approval fee", and in the balance after payment).
- `depositAddresses`: the top-up address per token, as each token has its own.
- `shortfall`: how much each token is short of each plan (0 when it can pay), as the host works it out exactly in the ledger's units. Whether a plan can be paid and its "Need … more" both come from it, and "You need at least …" shows the cheapest plan's price and fee as exactly, in place of a floating point sum of price and fee against the balance here (0.1 + 0.0002 isn't 0.1002, and a plan the exact check refuses could read "Need 0 … more"). Prices, the approval fee, the shortfall, the least a plan costs and the balance after payment are shown exactly, to the 8 places CHAT's and ICP's ledgers keep ("15.001 CHAT", not the "15.00 CHAT" two places gave).
- `pricing` (`'loading' | 'failed'`) and `onRetryPricing`: while the prices load, the plans step says so; if they failed, it says that and offers to try again. Upgrade is offered meanwhile.
- `defaultToken`: the token chosen at first.
- `onUpgrade` may resolve `false`: nothing bought and nothing to say (the user backed out, or the host said why); it stays on confirm with no error.
- The first step's Back (`onBack`) hands off with no exit (`DialogFlow.handOff`), so the dialog it goes back to keeps the backdrop.
- `meta.json` updated (`DiamondDialog`'s props are `DiamondContent`'s, so its own list is empty; the docs sample gives its defaults).
- Not in the design export: to go back to it.

## 2026-10-26 — ManageDialog: new, by hand
- Manage for a group, channel or community, built from the App prototype's Manage dialog (`_manageVals` and its template in `OpenChat App.dc.html`, 2026-10-21); the design export has no component for it. A 1040×760 card: a 250px nav (the chat's avatar, name and subtitle, an optional back arrow, groups of items with the design's icons, one danger action in the footer: Delete for the owner, Leave otherwise) and the host's page beside it as `children` (GroupSettingsDialog / InviteDialog / GroupPanel, each `embedded`, with their own title bar and close). `confirming` shows the design's "Discard changes?" over it (Keep editing / Discard); the host decides when. The veil and Esc call `onClose`; Esc keeps editing while confirming. Below 768px it fills the screen with a 200px nav (not designed).
- `meta.json`, the docs' samples and the group dialogs section updated; strings under `ui.manageDialog`.
- Not in the design export: to go back to it when the export has one.

## 2026-10-26 — ConversationHeader menu strings, by hand
- `ui.conversationHeader.menu` gains `manageGroup`, `manageChannel`, `groupDetails`, `channelDetails`, `markAsRead` and `chatSettings`, for the design's chat menu (the App prototype's `_chatMenu`) with the Manage item the app adds.

## 2026-10-26 — ManageChannels: new, by hand
- Manage's Channels page for a community, from the App prototype's Manage dialog (its Channels section, `isManageChannels`); the design export has no component for it. A title bar (Channels, New channel with `onNew`, close) over channel cards: a round `#` avatar, the name with a "You're here" chip on the open one, its description, members and visibility, and a chevron. Strings under `ui.manageChannels`; `meta.json` and the docs updated.
- Not in the design export: to go back to it when the export has one.

## 2026-10-26 — CreateGroupDialog: channel names as typed, by hand
- A channel's name (and a new community's channel list) was slugged as you typed: lowercased, spaces to hyphens, anything else dropped. Nothing requires that, so names are now kept as typed (trimmed; the channel list still caps each at its length and rejects duplicates), and the channel name's and the channel list's hints no longer say "Lowercase, no spaces"; a new community's first channel is "General". The people list's heading is hidden over an empty list (as InviteDialog's).
- Not in the design export: to go back to it.

## 2026-10-26 — CreateGroupDialog: a community's permissions, by hand
- A community's permissions default to admin (`communityDef`, and private channels and user groups), as the backend's and GroupSettingsDialog's do; the dialog offered invite and private channels to every member and roles and user groups to the owner only. A community shows no message permissions (delete, pin, react, @everyone, calls) and no Messages / Threads tabs, which a community doesn't have. `communityDefaults` lets the host pass its own community defaults (the app passes its own), so a re-export that loses the built-in ones can't change who runs a new community.
- Not in the design export: to go back to it.

## 2026-10-26 — CreateGroupDialog: locked while creating, by hand
- While the host's create is in flight the tabs and the form are `inert` and dimmed, so nothing can be changed or switched until it resolves or fails; Cancel and close were already held. The form used to stay editable while creating.

## 2026-10-26 — ChatPicker in sections with the host's search; InviteDialog's share to a chat; Avatar's gradients, by hand
- `ChatPicker`: a long item line (an invite link) no longer widens the picker past its card (the dialog body's grid column grew to it); it's cut with an ellipsis, as meant. Section labels are uppercased, as the design's "RECENT CHATS" is, so a host's names (Group chats, a community's) read the same.
- `ChatPicker`: a chat's `sub` (literal text under its name, in place of `kind`: a DM's last seen, a group's description) and `group` (the section it's listed under, literal text shown as given: a community's name isn't run through the translator). When the chats have sections, a header starts each, in place of "Recent chats" / "Results"; the host gives them in order. `filter`: the host's search (a name, a @username, a community's name), in place of matching `chats` by name and kind. `emptyLabel` (default `ui.chatPicker.noChats`, "No chats available"): what an empty list says with nothing searched for.
- `InviteDialog`: `filterChats`, passed to its picker as `filter`; its chats take `sub` and `group` too. `onShareToChat` may resolve `false`: nothing sent and nothing to say (the user backed out), so the picker stays open with no toast.
- `Avatar`: its gradients exported as `AVATAR_GRADIENTS` (a module script), for a host drawing a face the same colour elsewhere (the picker's tiles).
- `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-26 — WebhookDialog: delete, by hand
- `onDelete` adds "Delete webhook" to edit mode (beside Cancel). It swaps the body for a confirm step (the name, the URL struck through, "anything posting to its URL will stop working"), as Regenerate's does, and closes once the host's promise resolves; a rejection keeps it open with "Couldn't delete the webhook". The design has no way to remove a webhook; the old pages did. Strings under `ui.webhookDialog.delete*`, `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-26 — BotDialog: the host's permissions, by hand
- `permissions` (`BotPermissionInfo[]`: key, label, group, risky) replaces the built-in eleven-permission vocabulary: the bot's `perms`, its commands' `needs` and `granted` use the host's keys, the toggles are listed under the host's headings in its order, and the summary sentence lists the host's labels (risky ones highlighted). The app's bots ask for some thirty permissions, for commands and for acting on their own apart, which the built-in set can't express without granting by guesswork. Without `permissions` the dialog behaves as before. `BotDefinition.perms` / `needs` / `granted` and `BotInstall.granted` are keyed by string; `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-26 — VoiceMessage: the recording's waveform, by hand
- `levels` (0–1 per bar) draws the recording's own waveform; without it the placeholder bars show as before. The design's bars are made up. `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-26 — LinkCard and ChatBubble previews, by hand
- `LinkCard` is `LinkPreview`'s card, taken out unchanged (large or compact, links only to http(s)) so `LinkPreview` and `ChatBubble` share it; `LinkPreview` renders one.
- `ChatBubble` takes `previews`, a `LinkCard` each under the text. With any, the bubble takes `LinkPreview`'s shell: 320px wide, a 4px inset the cards sit flush to, the text, quote and forwarded tag padded as `LinkPreview`'s text, and the time and tick in a footer under the cards rather than at the end of the text. A message with link previews keeps its markdown, edit, quote, thread and reactions; `LinkPreview` as a message kind of its own has none of them. `onRemovePreview` puts an X on each card (shown on hover or focus, always on touch), for the sender to remove it, as the old trees allow. `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-27 — TransferMessage: direction and recipient, by hand
- `direction` (`in` / `out` / `other`) replaces the side as what sets the sign: a transfer between two other people in a group has no sign and no green, where the side alone would show it as received by the reader. `recipient` adds "to Bob" after the USD value. Without either it behaves as before. String `ui.transferMessage.to`; `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-27 — PollMessage: readonly and showResults, by hand
- `readonly` locks the poll for a reader who may not vote at all (a DM, a read-only chat); the design locks it only once closed or voted without "change vote". `showResults` lets the host say when the counts show: the poll's sender sees them before voting, and a poll that hides its votes until the end doesn't show them after a vote. Without either it behaves as before. The footer counts votes whenever the results show, and "View votes" shows only with `onViewVotes`. `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-27 — PrizeMessage: the claim's click and canClaim, by hand
- `onClaim` gets the click: the app claims only from a trusted one. `canClaim` (default true) leaves Claim out where the host doesn't offer it (the sender's own prize, a DM, all taken); the design offered it to everyone. Without `wonAmount` a win says "You won" (`ui.prizeMessage.youWonIt`): a prize message carries no amount. `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-27 — SwapOffer: pending and cancelled, by hand
- `state` gains `pending` (taken, not yet settled: `doneText` says how, in a quiet segment with no check) and `cancelled` (dimmed like `expired`, headed "Cancelled"); the design had only open, done and expired, so a cancelled offer would have read "Expired" and one being settled had nothing to show. Strings `ui.swapOffer.cancelled` and `ui.swapOffer.inProgress`. `caption` shows the offer's message under the card, as `TransferMessage` does; the design had none. `canAct` (default true) leaves the action out for a reader who can't take it (previewing the chat). `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-12-23 — AchievementToast: a reward of 0, by hand (#10654)
- `AchievementToast`: `showZeroReward` (optional, off by default) plays a reward of 0 as any other: the chip with "+0", its count's timing, pulse and confetti, and "plus 0 CHIT" in the announcement. Without it 0 hides the chip, as before. `meta.json`.
- Used by the app: the daily puzzle's "Challenge solved" banner, web and native. The achievements' own toasts don't ask for it.
- Not in the design export: to take back to it.

## 2026-10-27 — pass 5, ported by hand
- From the pass 5 export (13 components and the icon set); its `.logic.js` and demo data not taken. `WalletPanel`'s rows are ported with the wallet (6a).
- Icons: `backspace`, `keyboard` and `minus` added; `screen-share` and `phone-off` redrawn; `calendar`, `video-off`, `maximize` and `minimize` take the export's path order. Ours keeps `moon`, `sun`, `smartphone`, `pause-filled` and `play-filled`, which the export doesn't have (154 icons).
- `Button`: labels never wrap (ellipsis; the full text is the tooltip only when it's cut off); `size` (`md` 40px, `lg` 52px with a 14px radius); `icon` before the label, an icon-only button (empty label) is square with the icon centred; `ariaLabel` (an icon-only button's accessible name and tooltip). A disabled button is `role="button"` with `aria-disabled`.
- `ChatRow`: the pin is accent; `locked` puts a lock before the title (private channels and groups). `ChatListPanel` passes a row's `locked` through.
- `ActivityRow`: an unread row has no tint; its dot alone marks it.
- `ChatBubble`: `mirror` puts the grouped / tail corners on the inline-end side (right-aligned layouts), a deleted message's too. Web unchanged.
- `Confetti`: `within`, a CSS selector of an ancestor to clip the burst to (the clip and the pieces follow it if it moves during the burst; an invalid selector clips to nothing).
- `AchievementToast`: `speed` (every duration, delay and timer) and `outroSpeed` (the collapse and fade only), both 1 by default.
- `PuzzleDialog`: the solved screen's trophy is 80px; `holdSolved` + `solvedReady` keep a solve on the (locked, no hints) board after `onSolved` until the host is ready; it's revealed from the board only, so How to play opened meanwhile isn't cut short, and stays revealed whatever `solvedReady` does next; the clock stops while a solve is checked or held.
- Already in place from the hand ports of 2026-10-24: `ClaimCalendar`, `ClaimHistoryDialog`, `ChitDialog`'s calendar link and cog, `ProfileDialog`'s Claim history row (ours keep the real claim data in place of the export's demo props).
- Not ported, as nothing on the web uses them (native layouts): `MessageComposer`'s sizing variables, `emojiPlacement` / `plusPlacement`, host-owned panels (`onPlus` / `plusActive`, `onEmoji` / `emojiActive`, `onInputFocus`, `insert`) and its markup fix around the + button (ours is a separate hand conversion without that nesting); `PuzzleDialog`'s `layout="screen"`, `topInset`, `backIcon` and `backFlip`.
- `meta.json` and the strings (`ui.chatRow.private`) updated. `features/index.ts` exports `ClaimDay` from `ClaimCalendar`.

## 2026-10-27 — The wallet's tokens keyed by id, their actions and logos, the token page's history, by hand
- `WalletToken`: `id` (the token's identity in callbacks, requests, the selection, the hidden list and activity; defaults to the symbol, as several ledgers can share one), `actions` (what its menu and its page's buttons offer: `send`, `receive`, `swap`, `refresh`, `hide`; all of them without it, Hide in a manual wallet only) and `logo` (an image URL, shown in place of the mark; `grad` stays its colour in the bars).
- `WalletPanel`: rows, menus, `onToken`, `onRefresh`, `onRemoveToken`, `onAction` (`send:<id>` …), `hidden` and `selectedToken` use the id. `rates`: USD per display currency (BTC, ETH, ICP) from the host, in place of the price of a token with that symbol.
- `WalletMain`: the token page and activity match on the id; Send, Receive and Swap are given the token's symbol, as they still pick by it. `history` (`loading`, `failed` with `onRetryHistory`, `loaded` with `more` / `loadingMore` and `onMoreHistory`, `unavailable` for a token whose transactions can't be listed), `onActivity` (a token page row clicked) and `allActivityNote` (shown in place of All activity's list). `WalletActivity`: `token` (the id), `party` (the other side: the title is worded from it and the kind when there's no `title`) and kind `own` (between your own wallets: listed under All only, unsigned). Strings `ui.walletMain.betweenYourWallets`, `historyFailedTitle` / `Body`, `noHistoryTitle` / `Body`, `loadOlder`, `loadingOlder`, `allActivityUnavailableTitle` / `Body`.
- `TokenAvatar`: `logo`, on no backdrop. `PageHeader`: `avatarLogo`.
- `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-27 — pass 4 (wallet empty state, split token list, token page hero), ported by hand
- From the 2026-10-27 export of `BalanceCard`, `WalletPanel`, `WalletMain` and `PageHeader` and its brief; the export's `.logic.js` and demo data not taken.
- `PageHeader`: `titleTag`, a pill right after the title (the title still truncates first).
- `BalanceCard`: `empty`: a plain 8px track in place of the allocation bar; Receive is primary and first, Send and Swap disabled ("Add funds first", `aria-disabled`).
- `WalletPanel`: `tokens` is the catalogue, held or not. Empty wallet: the card `empty`, no All activity row or sort controls, "SUPPORTED TOKENS" with "View all · N" (`onAction('browse')`) and the first five supported tokens (avatar, symbol, name, price; `onToken`). Funded: your tokens as before (manual `settings.tokens` are ids), owned tokens under the minimum value folded into one "N small balances" row that expands in place, and a folded "Supported tokens · N tokens you can receive" row last (`onAction('browse')`). The token kebab ends with a separator and Copy ledger ID (`onAction('ledger:<id>')`, only for a token with a ledger). New `supportedCount`. By hand: the total is what's listed (your tokens and small balances).
- `WalletMain`: `tokens` is the catalogue; a token you don't hold has its page at zero (the design specs for a whole-balance send and a token-less flow updated to match). Empty wallet: All activity is "Wallet" with the welcome (144px wallet tile, "Your wallet is ready", the "Receive tokens" card opening the Receive picker and "Get paid in chats" copying `handle`). Token page: the price as the header's `titleTag` and a kebab (its flows, Receive only at zero, then Copy ledger ID when it has a ledger); the facts grid and the "today" pill gone; the amount with an eye (`onBalanceHiddenChange`, the shared veil) and "≈" its value; share of wallet in the hero, only when held; at zero Receive leads and Send / Swap are disabled ("Add funds first"). Requests `browse` (the token picker titled "Supported tokens": yours, then the rest of the catalogue, then the receivable extras, no symbol twice; a catalogue token opens its page, anything else Receive) and `ledger` (copies that token's ledger ID with a toast, the view unchanged; one place copies for both kebabs). By hand: `flows`, the flows the host offers: requests, picks and menu items for the others are left out, and their buttons (the token page's, the welcome's Receive card) show as designed and do nothing.
- `meta.json` and the strings updated (`ui.balanceCard.addFundsFirst`, `ui.walletPanel.*` and `ui.walletMain.*` for the above).

## 2026-10-27 — pass 5: WalletPanel's small balances and supported tokens rows, ported by hand
- From the pass 5 export's `WalletPanel` (the rest of pass 5 is ported separately). Small balances and Supported tokens are token-shaped rows with no background (the token rows' padding and hover) and a 40px `--overlay-1` circle with the `coins` / `search` icon. Small balances: "Under $X each", the total on the right, and a down chevron; it expands in place into a compact list indented to the text column (24px avatars, 40px rows: symbol, amount, value), each opening its token. One 1px `--line-1` divider between the two rows. Supported tokens: "N you can receive" and a right chevron. Both chevrons sit in the token kebabs' 24px column.

## 2026-10-27 — wallet review fixes, by hand
- `WalletMain`: a token page asked for by an id that isn't in `tokens` says "Token not found" (`ui.walletMain.tokenNotFoundTitle` / `Body`) instead of showing another token's page. The token picker's rows carry each token's id, so two tokens sharing a symbol both show and each opens its own page. An `own` activity row has its own kind (not swap).
- `TokenPicker`: `TokenOption.id`, reported by `onSelect` (else the symbol). `TransactionRow` and `TokenAvatar`'s badge: kind `own` (the refresh glyph).
- `TokenAvatar`: a logo that fails to load falls back to the mark on its gradient.
- `lib/wallet.ts`, spec'd: `returnPlace` (where an open flow goes back to), `flowReturn` (where a newly opened one goes back to: where it was opened; one of the wallet's tokens over an open flow, its page) and `pickedFlow` (WalletMain's state after a token is picked for Send or Receive: the token shown or an extra, the way back, no earlier address). A host request naming one of the wallet's tokens goes back to its page, as the design has it; an extra token's uses `flowReturn`.
- `PageHeader`: the `titleTag` pill is larger (24px, `--text-md`), a small visual fix against the design (22px, `--text-xs`).
- `types.ts`: `WalletToken`'s description back on `WalletToken`.

## 2026-10-28 — WalletReceive: the host's networks, by hand
- `networks` (`ReceiveNetwork[]`: `id`, `label`, `short`, `time`, `address`, `failed`, `note`), the host's networks for the shown token in place of the token's `nets` and `addresses`, with `network` (the chosen id) and `onNetwork` (a pick). The address card says "Generating your address…" while the chosen network's address is coming and that it couldn't be generated when it failed; `note` (what depositing costs or needs) shows under the warning. Any token works with them, `nets` or not. Without them, Receive is as it was. `onShare`'s `network` is a string. The header shows the token's logo.
- `WalletMain`: `receiveNetworks`, `receiveNetwork` and `onReceiveNetwork`, passed to Receive.
- Strings `ui.walletReceive.generating`, `addressFailed`; `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-28 — WalletReceive review fixes, by hand
- `WalletReceive`: `token` is an id (or a symbol), so with two tokens sharing a symbol the header matches the host's networks; `ReceiveNetwork.token`, the token arriving on a network when the network names it (BTC or ckBTC; the token's symbol without it), is what the warning names. `WalletMain` gives Receive the token's id.
- `meta.json` updated.

## 2026-10-28 — WalletSend: the host's PIN, exact amounts and the token's id, by hand
- `hostPin`: the host asks for the PIN itself (or none is set), so Send has no PIN step: Send makes the transfer straight away and a failure shows under the form (`ui.walletSend.sendFailed`); `onSent` resolving `false` means nothing was sent and there's nothing to say, and the form stays as it was. The hint under Send reads `ui.walletSend.confirmHintHostPin`.
- `checkAddress(address, symbol)`: the host's say on an address (e.g. not the user's own, on a network the send can reach), on top of the detected network and the token's `nets`.
- `WalletSendRequest`: `token` (the token's id), `amountText` (the amount as a plain decimal, for exact ledger units: the digits typed, when typed in the token) and `max` (Max was picked); `to` is trimmed. Send picks its token by id (`token` is an id or a symbol), so two tokens sharing a symbol stay apart; a user-mode send's fee is `WalletToken.userFee` when given.
- `btcRoutes`: the routes the host can send BTC to a Bitcoin address over (both without it); the route picker lists only those.
- `WalletMain`: `sendHostPin`, `checkAddress` and `btcRoutes`, passed to Send; Send is given the token's id, and the pending row and the way back use the request's `token`.
- `lib/networks.ts`: an ICRC-1 account with a subaccount (`<principal>-<checksum>.<hex>`) is an ICP address. `lib/amount.ts` exports `plain`. `types.ts`: `WalletToken.userFee`.
- `lib/behaviours/dialog.spec.ts`: the one-run-at-a-time test is named after the app's 6b invariant 4 (one send per confirm), which it covers.
- `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-29 — ProfileDialog: "Just linked" over the host's last used line, by hand
- A sign-in method linked in the dialog says "Just linked" even once the host lists it with a `used` line, which would say the day it was linked.
- Not in the design export: to go back to it.

## 2026-10-31 — ProfileDialog: the host can ask before the user id is copied, by hand
- `CopyButton` takes `onPress`: called on a click in place of copying, with the copy to run, so the owner can ask first.
- `ProfileDialog` takes `onCopyUserId`, the user id's `CopyButton`'s `onPress`: tokens sent to a user id are lost, so the app says it isn't a wallet address first. `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-29 — WalletRecipients and WalletSettingsDialog for the app's address book and settings, by hand
- `WalletRecipients`: `checkAddress(address, id)` (the host's say: the network's name, or why it can't be saved; rows show the network it names), `checkName(name, id)` (why a name can't be saved), `editAddress` (false: an edit only renames, the address read-only), `tokenLocks` and `lastSent` (false hides the token lock and "last sent"), `maxNameLength`. A recipient the host's new list already holds isn't added a second time after a save (it was, as a duplicate key).
- `Recipient`: `networkName` (the host's name for the address's network, shown on the row in place of checking each row) and `sendToken` (the token Send opens on for it). The default name is cut to `maxNameLength`.
- `WalletMain`: `recipientOptions`, passed to Recipients; a recipient's Send opens on its `sendToken` first.
- `WalletSettingsDialog`: hand-picked tokens are ids (`id`, else the symbol), so two tokens sharing a symbol stay apart.
- `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-29 — WalletSend: the saved-address picker knows the token, by hand
- `onPickSaved(token)`: Send passes the id of the token being sent, so the host's picker can offer only the saved addresses that token can reach. `WalletMain`'s `onPickSaved` takes it too.
- `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-29 — WalletMain: All activity's loading and empty state, by hand
- `allActivityLoading`: a skeleton on All activity while the host is still loading `activity` and nothing is listed yet.
- `tokensLoading` holds All activity too, not only a token's page: while the host is loading the tokens and their balances, both show a skeleton rather than the welcome, an empty list or a balance of 0.
- All activity with nothing in it (the All tab) shows the empty state ("No activity yet", `ui.walletMain.emptyAllBody`) in place of the one-line "No transactions of this type yet", which the other tabs keep.
- `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-10-29 — Loading states: a delayed skeleton, and the total balance's spinner, by hand
- `Skeleton`: `delay` (ms): invisible that long, then a short fade in, so a load that finishes sooner never shows it. WalletMain's skeletons use 500 ms.
- `BalanceCard`: `loading`, a small spinner by the label while the balances load. `WalletPanel`: `balancesLoading`, passed to it; while it's on, the panel doesn't take the empty wallet's layout. `ratesLoading` shows the same spinner without holding the layout.
- `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-11-02 — WalletSwap for the app's swaps, by hand
- Tokens by id (`token` is an id or a symbol; `SwapRequest.from` / `to` are ids), so two tokens sharing a symbol stay apart. `SwapRequest.amountText`: the digits typed, for exact ledger units.
- `payable` (the tokens that can be paid with), `targets` (what the token paid with can be bought with; null while the host finds out, and the Get card says so) and `onPay` (the token paid with, as it's chosen): the host's lists in place of "any token with a price".
- `onQuote(request, progress)`: each DEX's answer (`DexQuoteRow`) shows as it comes in and stays under the quote, the best marked. `SwapQuote.quotes`, `SwapQuote.warning` (to confirm with a toggle before Swap; `onSwap` gets `warningConfirmed`).
- `SwapQuote.expiresAt`, `dexFee`, `impactPct` and `networkFeeUsd` are optional: no countdown without an expiry, and no fees or price impact row without them.
- `onSwap` resolving `false`: nothing was sent (the host's PIN prompt was dismissed), back to the quote.
- `restricted`: a notice, and no quote.
- A rejected `onQuote` / `onSwap` shows a `SwapFailed`'s message (text) in the error line; any other rejection, Swap's own. `onPay` is called with only the token paid with tracked. After a dismissed PIN, an expiring quote's countdown carries on. A fallback target is one Swap can list.
- `WalletMain`: `swapOptions` (payable, targets, onPay, restricted) passed to Swap, which is given the token's id.
- Strings `ui.walletSwap.restricted`, `findingTargets`, `noTargets`, `dexQuotesLabel`, `dexQuoting`, `dexNoQuote`, `dexFailed`, `best`, `confirmWarning`; `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-11-03 — pass 6 (with the native export), ported by hand
- From the 2026-11-03 export (`openchat-ui-with-native`: pass 6's changed components, plus `src/native/NativeApp.svelte` and `docs/native/`); its `.logic.js` and demo data not taken. The native app itself isn't taken: it's the reference for the native screens, built separately (`src/native`, the native epic).
- Tokens: `--surface-3` and `--overlay-3` (dark and light). The 23 places that read them with a literal fallback (a dark value, as the tokens weren't defined) now read the tokens: light mode gets light values, and dark mode's overlays are .16 where the fallbacks said .12–.14. The export's rail widths (76 / 282px) are older than ours (60 / 283 / 320px, 2026-10-16 and 2026-10-20); ours stay.
- Icons: `chart`, `headphones`, `phone-ear`, `volume`, `zoom-in`, `zoom-out` (160). `zoom-in` / `zoom-out` were missing from the export's `icons.css`, so their masks are generated from `icons.js`.
- `global.css`: `oc-menu-pop` and its `[data-oc-menu]` reduced-motion rule; the `[data-oc-dot]` reduced-motion rule for the typing dots.
- Menus open with `oc-menu-pop` (`Menu`, and the hand-built menus in `DailyPuzzleCard`, `WalletRecipients`, and the permission menus of `CreateGroupDialog` and `GroupSettingsDialog`).
- `TimedToggle`: the expanded choices sit 12px under the row and 16px under the dashed divider.
- `ChatRow`: `previewIcon`, a 13px glyph before the preview (`forward`: "Forwarded" to screen readers, `ui.chatRow.forwarded`). `ChatListPanel` passes it on; its default section is "Chats" (`ui.chatListPanel.chats`; `ui.chatListPanel.recent` is gone), and the first section has 10px above it.
- `NavRail`: a pin's `menu`, opened by right-click at the pointer or Shift+F10 / the Menu key under the pin (the export has right-click only), `aria-haspopup="menu"`.
- `ComposerBar`: who is typing is a 24px strip resting on the bar (over its top padding, rising into the messages), so the bar never changes height; it fades and slides 8px, keeping the last names as it goes. `ui.typingIndicator.typing` has the two-name case ("A and B are typing"), which `TypingIndicator` uses too. ComposerBar passes the composer's native props on.
- `MessageComposer`: the ring is drawn outside the field (`--line-3` focused or with a menu open, never accent while editing), rows 6px apart, the media tray padded `6px 6px 0`, the tray's and the reply / edit card's radii concentric with the bar, the quoted original clamped to 2 lines. Native: `--composer-radius`, `--composer-min-h`, `--composer-pad`, `--composer-btn`, `--composer-btn-radius`; `plusPlacement` / `emojiPlacement`; `onPlus` + `plusActive` and `onEmoji` + `emojiActive` (the host's panels; the emoji button then offers "Show keyboard", `ui.messageComposer.showKeyboard`); `onInputFocus` (on `focusin`, as the export's `focus` on the root never fires); `insert` (`"\b"` deletes the whole character before the caret, by grapheme: an emoji with its skin tone, a flag, a family; `lib/textEdit.ts`, spec'd, which the picker's insert uses too). The + and emoji buttons are snippets placed before or after the text.
- `CreateGroupDialog` and `ExploreCommunities`: a flag by each language (the trigger's 19px, the options' 17px in a 22px cell), from `lib/languages.ts` (`languageFlag`: by code, the language's own name or the English key; the white flag otherwise; spec'd). The export keys them by name; ours by code, and a host's `languages` can bring its own `flag`. Explore shows them in both of its language menus (the export in one).
- `AccessGates`: all / any moves out of the header into a MEMBERSHIP section above the re-check toggle: "Members must meet" with its help line and a 230px All gates / Any one gate switch, always there and dimmed (`aria-disabled`) below two gates. Credential gates are retired (not offered; one already in `value` still shows) and NFT gates are gone, in `AccessGatesCards` too. Strings `ui.accessGates.membership`, `membersMustMeet`, `allGates`, `anyGate`, `joinerAllHelp`, `joinerAnyHelp`, `joinerNeedsTwo`; `all`, `any` and the NFT strings removed.
- `AuthDialog`: the referrer from the invite link is labelled "Invited by", with "Picked up from the invite link you opened." under it, until it's removed. With `resolveReferrer(code)`, sign-up offers "Got an invite link? Paste it": a pasted link's `ref` (`lib/referral.ts`, `referralCode`, spec'd) is looked up at once when pasted, or once typed text stops changing (as the search is), and becomes the referrer; Continue waits while a link is being looked up ("Checking the link…" by the field, `ui.authDialog.checkingLink`; at most 10 s, then it counts as naming no one), so a referral isn't left out; a referrer set any way (picked, found from a link, or the host's arriving late) empties the field and drops the lookup, so removing that referrer never brings back a link that wasn't looked up (`lib/referralLookup.svelte.ts`, `ReferralLookup`, spec'd); a link without one says so, as does one naming no one. The export matches a handle in a demo list; real links carry the referrer's user id.
- `WalletSwap`: only the best quote shows, with a "Best rate" row ("ICPSwap · of 3 checked", `SwapQuote.checked`); `DexQuoteRow`, `SwapQuote.quotes` and `onQuote`'s `progress` are gone (the 2026-11-02 hand edit). Swap's hover is `--accent-hover`. Strings `ui.walletSwap.row.bestRate`, `bestRateValue`; the per-DEX strings removed.
- Not taken (left out on purpose): `ConversationHeader`'s `typingNames` (not used); `Menu`'s `color: 'danger'` alias; `ChatRow`'s `fav` (always off in the export).
- Still to port: `ChatPicker`'s `multi` (forward to several chats), `ChatListPanel`'s grouped search (people, messages, search tabs; built by hand from web plan 04 on 2026-11-11 without messages, see that entry: this export stays the reference for its exact look), `MediaViewer` (new), `MessageGroup`'s `onMediaOpen`, `PuzzleDialog`'s `layout="screen"` (`topInset`, `backIcon`, `backFlip`).
- `meta.json`, the docs' samples and the strings updated; `export-manifest.json` and EXPORT.md carry the source hashes of everything now ported (passes 4–6).

## 2026-11-04 — component styles in SCSS, by hand
- Every component's `<style>` is `<style lang="scss">` (149 in the library, and `src/web`'s 32), checked by `scss.spec.ts` in each (one check, `styleBlocks.ts`'s `hasPlainStyle`, which takes any quoting of `lang` and ignores a `<style>` inside a string or comment). Plain CSS is valid SCSS: the compiled CSS is the same, apart from Sass's own equivalent rewrites (double quotes, unquoted attribute values, a `calc()` inside `min()` / `max()` unwrapped).
- `src/lib/styles/_mixins.scss`: `truncate`, `line-clamp($lines)`, `flex-center`, `icon($name, $size, $colour)`, `reduced-motion`; mixins only (the spec compiles it to empty CSS). A component that uses them imports them itself, relatively (`@use '../styles/mixins' as *;`), so the library compiles anywhere with no host configuration. `src/web` imports them as `@openchat/ui/src/lib/styles/mixins` (the app's Sass importer mirrors the TypeScript alias).
- The app's `svelte.config.js` gives the legacy trees (and component-lib) their own `src/styles/mixins.scss` prelude and nothing else gets one, so the library and new trees (`src/web`, a future `src/native`) never see the legacy mixins. Rollup's production build now uses that config too.
- `sass` is a dev dependency of the library itself.
- `ChatRow`'s preview text uses `truncate`. Using nesting and the mixins across the components is a follow-up.

## 2026-11-04 — nesting and mixins in the library primitives' styles, by hand
- The style blocks of 63 components (62 in `src/lib/components`, and `VirtualChatList` in `src/lib/virtual`) use nesting: states (`&:hover`, `&:focus-visible`), modifiers (`&.sent`, `&.last`), children that were already descendants or compounds of their parent, and the context a rule depends on written from the element (`.sent & {}` for `.sent .bubble`). Selectors that stood alone stay top-level; `:global(...)` rules and grouped selector lists stay as they were. `src/features`, `src/pages` and `src/docs` are a later batch.
- Mixins across them: `truncate`, `line-clamp`, `flex-center`, `icon`, `reduced-motion`, and new in `_mixins.scss`:
  - `focus-ring`: the keyboard ring as a shadow, in place of the outline.
  - `message-shell($bg)`: a message card's bubble (poll, prize, proposal, transfer, swap offer, file, media, link preview), with the `.last` tail corner.
  - `flex-center($display)`: takes `inline-flex`.
  - `icon(…, $flex)`: `$flex: null` leaves `flex` unset, for the icons that had no `flex: none`.
- A pure refactor. Each changed file's compiled CSS was compared with origin/master's, rule by rule in order. The only differences are declarations reordered within a rule where none overrides another (`truncate`'s order; `flex-center`'s `display` and `icon`'s `flex` first), and a few nested modifiers and `reduced-motion` blocks moving ahead of neighbouring rules that set none of the same properties. The docs build's CSS has the same 5712 rules, with those differences and no others.
- Left as they were: components with nothing to nest and no repeated pattern (Banner, Confetti, ContextMenu, Countdown, Icon, Logo, Menu, Pill, RequirementChip, ShareBar, SideCard, SnapFloat, StatCard, Tooltip, VirtualList), and hand-written clamps without the `line-clamp` property, which the mixin would add.

## 2026-11-04 — native platform tokens (native N1, #10364), by hand
- From the native design notes (§1 Surfaces and theme, §3.5 calls) and Component Changes ("tokens.css / icons"); the values the notes don't give are read from `NativeApp.svelte` / `NativeApp.logic.js`. The web resolves to the same tokens as before (`platform.spec.ts` runs tokens.css's cascade, var() substituted, for every mode × accent with and without the native attributes; checked once against the previous tokens.css for every root and nested combination). The one difference: a root with `data-accent` but no `data-mode` now takes that accent (it took pink); nothing sets one without the other.
- `[data-platform="native"][data-mode="light"]`: `--surface-0` / `--surface-1` #FFFFFF, `--surface-2` / `--field` #F4F3EF (the notes).
- `--hero-base` (dark #14141a, light #FFFFFF), `--tint-row` (dark rgba(0,0,0,.22)), `--tint-pill` (dark rgba(0,0,0,.28)), for the accent hero cards (the prototype blends 22–26% accent into `--hero-base`, inline). The dark values are the prototype's fallbacks; it defines none of the three, so its light theme painted them dark. Light `--tint-row` / `--tint-pill` (black at 5% / 8%) are ours, to be checked against the design. Not accent-dependent.
- Safe areas, on `:root` (0 where there are none, so a component can use them anywhere): `--safe-top`, `--safe-right`, `--safe-bottom`, `--safe-left` (`env(safe-area-inset-*, 0px)`), in place of the prototype's fixed `topPad` (iOS 54px / Android 4px) and `botPad` (34px / 12px); `--scroll-end` (`--safe-bottom` + 48px, the prototype's `scrollEnd`, the notes' end padding of a pushed screen).
- Text scale: `--text-scale` (1 on `:root`), and each `--text-*` size is declared once as its designed size times it, on `:root` and the native root (so a scale set on a native subtree reaches it). The app sets `--text-scale` on `<html>`, only while the native tree is mounted (it removes it on teardown, so the web tree never inherits a scale), so a portal to `<body>` (the call screen) follows it too (`textScaleOf`, the app's `logic/profile/appearance.ts`: the font size setting's factor times the platform's font scale, within 0.75–2).
- Accents: each `[data-accent]` element declares its dark family as `--dark-*` (`--dark-accent`, `--dark-on-accent`, `--dark-bubble-send-bg` …), and a dark root reads `--accent` … from it; the values are unchanged, only declared once.
- `[data-always-dark]`: an element gets the dark tokens (the dark colour, accent and shadow selectors list it) with the accent of its nearest `[data-accent]` root, or its own `data-accent` (outside any themed element, `<html>`'s), the dark hero tints, and the call colours, which exist only there: `--call-bg` #050507, `--call-ink` #FFFFFF, `--call-ink-2` rgba(255,255,255,.65), `--call-chip` rgba(255,255,255,.08), `--call-control` rgba(255,255,255,.12), `--call-control-on` #FFFFFF, `--call-control-on-ink` #0b0b10, `--call-tile` #0b0b10 and `--call-tile-mix` #101016 (the video tile's gradient), `--call-pill` #15151b (minimised voice pill), `--call-badge` #2a2a33 (muted badge), `--call-label` rgba(0,0,0,.45) (labels over video). The prototype marks its minimised call `data-mode="dark"`, which keeps the light accent family; `data-always-dark` doesn't.
- `tokens.spec.ts`: the fallback check still covers the tokens defined on `:root`, the safe areas and `--text-scale` now among them. The scoped ones (`--hero-base`, `--tint-*`, `--call-*`) exist only in their scope, so a component that can render outside it may give them a fallback.
- `global.css`: the standalone body backgrounds (`body:has([data-mode=…])`) are gone. The docs put their theme on `<html>` as the app does, so the body's `var(--surface-0)` follows it; in the app `<html>` carried the theme already, and the colours were the same.
- Docs: Foundations › Native platform (new section `native`): native light and dark previews (a hero card with its tints, a field, a call pill in `data-always-dark`) with their tokens read live, the safe-area and text sizes in px (read through a probe element, as a token holding calc() or env() reads back as written) at the app's four font sizes, and the call colours; Scales' type sizes read through a probe too, now that they hold a calc(). `Foundations` takes the docs' `accent`.
- Left for N2 / N3 / N14: putting the attributes on the native root and `--text-scale` on `<html>`, the platform font scale (#10831), `viewport-fit=cover`, status-bar glyphs on calls.

## 2026-11-04 — ExploreCommunities for the app's Explore (8a), by hand
- `ExploreCommunity.avatarUrl` / `coverUrl`: the community's avatar and banner images, over the colour swatches (through `cssUrl`, as `NavRail`'s pins), which still show without them.
- `languageOptions` takes `ExploreLanguage`s (`{ code, label, flag? }`, the shape of `CreateGroupDialog`'s `languages`): the filter shows the label and the flag (the code's without one) and picks by code, which is what `ExploreQuery.languages` then carries. Without it the options are the loaded communities' languages, as before. `ExploreLanguage` is exported from `features/index.ts`.
- `initialQuery`, `initialLanguages`: the search text and languages it opens with (the host's URL, `?q=&lang=`, or its saved filter). An initial text counts as asked, so the `communities` passed show as its results, not "Searching…"; neither sends a query on opening.
- `initialScroll` and `onScroll`: the list's scroll position, so the host can bring a later visit back to where the last one left off.
- `failed`: the host couldn't load the page last asked for. A first page shows "Couldn't load communities" with a Retry (asking for it again as things stand) in place of the page before it, which would otherwise pass as its answer: under the search box in search mode (the result count says so too), in the table at home (no Popular, no rows, and the hero's count says so too); the search box, sort and languages stay as they were. A later page keeps the list, and Load more becomes Retry with "Couldn't load more". Strings `ui.exploreCommunities.loadFailed`, `loadFailedBody`, `loadMoreFailed`.
- What was last asked of the host records the languages and sort as well as the text (`lib/exploreAsk.ts`, `askedFor`, spec'd), and the search it opens with counts as asked. A page counts as the answer only for the search as it stands: after a language or sort change the search shows "Searching…" and home shows Loading (the hero's count too) until the host answers, and a failure shows only for the search that failed, so changing the languages takes its error down at once. The export compared the text alone.
- `lib/languages.ts`: `languageFlag` reads the older codes a host may still use (`cn`, `jp`, `iw`: the app's own), spec'd.
- `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-11-04 — ExploreCommunities: the list refreshes in place, and the search stays open while focused, by hand
- A sort or a language picked is asked of the host at once, and so is the home list when the search is left (Back, Esc); typing waits for a pause (an emptied text too, as it may be typed over), and the search already asked for isn't asked again (`askTiming`). A sort no longer empties the home view: until the host answers, a small spinner shows by the table's title, the rows stay (dimmed) for a new sort or languages, and the hero's count and Popular stay for a new sort. For other languages the hero's count waits ("Loading…") and Popular stays, dimmed and titled with the page's languages, until the answer: it's never mounted again, so its intro animation doesn't replay when filters are applied or cleared. A page left from a search is still never shown as "All communities": its rows wait too (`homeRefresh`, `HomeList`, `sameLanguages`; `lib/exploreAsk.ts`, spec'd).
- A click, a key or any other text in the hero's search (AltGr or Option characters, a paste, a drop, autofill; an IME's word once it's composed: while composing, the view and the host see no text yet, and a composition ended by clicking elsewhere or cancelled leaves nothing) opens the search view and moves the focus to its input in the same event, the caret after the text (a phone keeps its keyboard); focus alone (Tab) doesn't, so the keyboard reaches Popular and the list. Leaving blurs the input first, so its focus style doesn't outlive it. Opened by the user (or by focusing the search's input), it stays open, even emptied (a prompt, `ui.exploreCommunities.typeToSearch`, in place of results) or when something else on the screen is clicked, until Back or Esc (which clears it; with the language menu open, Esc only closes the menu). Text alone (the host's, from a URL) shows it only while there is text (`searchViewShown`). The clear button keeps the input focused. The hero's own clear button is gone (unreachable).
- Not in the design export: to go back to it.
- `showSort` (default true): the home list's sorts. The app hides them until the backend can sort Explore (#10405).

## 2026-11-04 — CommunityPreviewBar (ported by hand), JoinGateDialog and ComposerBar for the app's join gate (8b), by hand
- **CommunityPreviewBar**, ported by hand from the design's 2026-11-04 export (`lib/CommunityPreviewBar.dc.html`, source hash `61a2b9f0`) into `src/features/components`: plain Svelte 5 (typed `Props`, runes, scoped SCSS on tokens, the mixins' `icon` and `focus-ring`), real `<button>`s for Back and Join, `role="region"` named "Previewing {name}". Copy under `ui.communityPreviewBar.*` (the gated hint's count is an ICU plural). The export's demo fallbacks are dropped: `community` is required, and without `grad` the avatar is the accent's gradient (tokens), not the prototype's purple. Back shows when there's an `onBack` or while `showBack` isn't false, as the export had it. By hand on top: `avatarUrl` (the community's avatar over `grad`, as `ExploreCommunities`), `busy` (a join on its way: a spinner in Join, which takes no clicks; the design has no in-progress state) and `joinDisabled` (e.g. a locked community: Join greyed). Exported from `features/index.ts`; in `export-manifest.json`, EXPORT.md and `meta.json`; a docs demo under Explore & sign-in (preview, gated, guest, joining).
- **JoinGateDialog**: a gate's `id`, handed back with its payment in `onJoin`'s `paid` (only when the gate has one), so the host approves the gate's own amount and knows which branch of an "any" gate was paid; `lifetime: false` on a diamond gate for any Diamond membership ("Diamond member", met for any member, "Get Diamond"); kind `other` (`label`, `detail`, `met`, `icon`), a requirement the host checked itself, shown met or to do with its own icon. `Gate` moved to the module script so a host can import it. New copy: `ui.joinGateDialog.diamondMember`, `diamondMemberPitch`, `getDiamondMember`, `isDiamond`. The export's own spec is unchanged.
- **ComposerBar**: `onBannerAction`, passed to `Banner`'s `actionHandler` (it took `bannerAction` as a label only).
- `meta.json` updated. Apart from CommunityPreviewBar itself, none of this is in the design export: to go back to it.

## 2026-11-05 — MessageGroup for the app's message actions (5b), by hand
- `GroupMessage.menu`: whether the message has a menu and hover bar (with the group's `onMessageMenu`); by default every message but a deleted one, as before. The host can give a deleted message one (to reveal or undelete it) or take it from one it can't act on.
- The hover bar offers the quick reactions only with `onReact`, the 🙂 only with `onReactPicker` (the divider only with either), and Reply / Edit only with `onReply` / `onEdit`: in a chat where the reader can't react or reply it showed buttons that did nothing.
- `GroupMessage.swipeLeft` (`'edit' | 'reply' | 'forward'`): the host's say on a left swipe, which then calls `onSwipeLeft` (with the hint's icon for what it does), and a right swipe replies. The app's rule then (`messageSwipeAction`, the mobile app's): right replies to any message, left edits the user's own (or replies where it can't be edited) and forwards anyone else's. Unset, the group's own mapping is unchanged (own text: right edits, left replies). Since L2 (2026-11-10) the web app leaves it unset and keeps the group's mapping, which the web plan's 05 asks for (others': right replies, left forwards; own text: right edits, left replies), handing `onSwipeLeft` only a forward, where the message can be forwarded (`webMessageSwipeLeft`); the native app still sets it (its own text swipes left to edit).
- No props changed (`meta.json` lists the group's own); `GroupMessage` gained the two fields. Not in the design export: to go back to it.

## 2026-11-05 — MessageComposer mounted mid-edit (5b review), by hand
- Mounted already in edit mode (`context.mode === 'edit'`), the composer takes `text` as what was being written before the edit, and puts it back in the box when the edit ends, as it does for an edit started while it's mounted. It started from an empty box, and reported that to `onInput`, wiping the draft the host had put back. `meta.json`'s `text` doc says so. Not in the design export: to go back to it.

## 2026-11-05 — SegmentedTabs compact size (native N2, #10365), by hand
- `size` (`'md' | 'sm'`, default `'md'`): `sm` is the compact bar, 40px (`--control-lg`) with a 3px inset and gap, in place of the native prototype's per-screen override (`--control-xl: 40px; --space-4: 3px` on a wrapper, `NativeApp.svelte`: the Chats filter and the settings screens' segmented rows), as the native design notes' §5 Open asks. `md` is unchanged.
- Docs: General › Inputs & controls shows the compact bar. `meta.json` updated.

## 2026-11-05 — native shell kit: tokens, TabBar, NativePageHeader (native N2, #10365), by hand
- New folder `src/native` (entry `src/native/index.ts`): the native shell kit, built by hand from the patterns the native prototype builds inline (`src/native/NativeApp.svelte` + `.logic.js`, source hash `db4b562b`, the 2026-11-03 export) to the native design notes (§1 Structure, Sheets / menus / toasts, Spacing; §2). Plain Svelte 5, no `.logic.js`; app-agnostic like `src/lib` (the lint rule that keeps app imports out of `src/lib` covers `src/native` too). Recorded in EXPORT.md's "Native shell kit" table and `export-manifest.json`'s `native`.
- tokens.css, the native layer: `--touch-target` (44px; 48px under `[data-os="android"]`, the notes' 44pt / 48dp), `--bar-end` (the safe area at the bottom, at least 12px: the prototype pads 34px on iOS, the home indicator's inset, and 12px on Android), `--tab-bar-h` (10px + the touch target + `--bar-end`), `--veil-sheet` (black 55%), `--veil-lift` (black 42%), `--shadow-sheet`, `--shadow-menu`, `--shadow-lift` (the prototype's, the same in both themes). The root carries `data-os="ios" | "android"` for the platform (N3 sets it). `platform.spec.ts` lists them with the native tokens and checks both platforms.
- `_mixins.scss`: the function `text-size($px)`, a type size with no `--text-*` token (the prototype's 15px, 14.5px …) times `--text-scale`, so the kit's text follows the native interface size as the tokens do.
- `haptics.ts`: `haptic('light')`, the host's haptics once installed with `setHaptics` (N3: the Tauri plugin), else a 10ms vibration where the browser has one; spec'd.
- **TabBar**: five (any number of) icon-only tabs, 20px icons in touch-target cells, `10px 6px var(--bar-end)` padding on `--surface-0` under a hairline; the selected tab in `--accent`, the rest `--ink-4`; an unread count pill (18px, `--accent`, ringed in `--surface-0`) and a 9px dot, at the prototype's offsets (inline-start, so they mirror in RTL); the user's photo (26px, `--line-2` ring, a 2px gap and a 2px accent ring when selected) in place of the icon when there is one. A tap bounces the icon (0.78 → 1.16 → 0.96 → 1 over 600ms, `cubic-bezier(.3,.7,.4,1)`, Web Animations as in the prototype; not with reduced motion) and gives a light haptic (the notes'). `onSelect` fires on every tap, the selected tab's included (the prototype pops that tab's stack to its root). A `tablist` of `button`s with arrow keys, named by the tab's label with its unread count or "new" (the prototype's had no name for either).
- **NativePageHeader**: back, title, trailing icon buttons and the kebab, in touch-target cells, padded at the top by `--safe-top` (the prototype's fixed 54px iOS / 4px Android status bar). Back is the chevron (22px) on iOS and the arrow on Android, the kebab (20px) `more` on iOS and `kebab` on Android (`data-os`), both mirrored in RTL. A pushed page's title is 17px bold (`--text-xl`), padding `safe-top 8px 6px 4px`; `size="lg"` is a tab root's title row (21px extra-bold, `safe-top + 8px` / 20px start padding); with an `avatar` it's the conversation's header (gap 2px, name 15.5px bold, sub line 12px `--ink-4`, the title a button for the details, `divider` for its hairline). Actions' icons are 22px (the prototype draws the phone at 21px). Titles truncate.
- Docs: a new group, **Native** (`groups/Native.svelte`, sections `native-*`, `docs/i18n/native.json`): an iOS / Android switch and each demo in a phone-sized native root (`NativeFrame.svelte`: `data-platform="native"`, `data-os`, the docs' mode and accent, and a transform so the kit's fixed layers stay inside it). Search lists the group. `meta.json` has the components (group `native`), and `meta.spec.ts` checks `src/native` too.

## 2026-11-05 — native shell kit: BottomSheet (native N2, #10365), by hand
- **BottomSheet** (`src/native`), from the prototype's sheets (`grabSheet`, `closeSheet`, the pick, poll-settings and referrer sheets) and the notes' §1 Sheets: a 48 × 4px handle (2px radius, `--overlay-3`, 8px from the top), `--surface-1`, 22px top radius, `--shadow-sheet`, over `--veil-sheet` (fades in over 260ms). It slides up in 320ms and down in 280ms (`--ease-out`, the prototype's `cubic-bezier(.2,.8,.2,1)`); the export's `oc-sheet-in` keyframe is the dialogs' fade-and-rise, as the prototype's own was dropped with its helmet, so the slide is the notes'. The handle and header drag it (`sheetDrag.ts`, spec'd): down it follows the finger, up it rubber-bands at a quarter of the pull, 24px at most; on release, past 30% of its height or a flick down (over 0.5px/ms in the last 100ms, past 12px) closes it, otherwise it springs back over 280ms; the veil lightens as it goes down (to 35% at most). Buttons and fields in the header keep their taps. Optional title row (52px, 14px semibold `--ink-3`) with an action (Done, 15.5px semibold `--accent`) and a `header` snippet; `height` fixes one height across content states (else it fits its content, up to 82%, the pick sheet's). It pads the bottom by the safe area; a fixed layer at `--z-modal`. Esc and the veil close it (`use:modal`, so the library's focus trap and dialog stack apply); focus moves into it and back to where it was. Reduced motion: no slide, fade or spring.
- `presence.svelte.ts`: an overlay that stays mounted while it leaves (`Presence`, spec'd), for the sheet and the long-press menu.
- Docs: Native › Bottom sheet, a settings sheet that fits its content and a picker whose search and confirm steps keep one 72% height.
- Left for N3: Android's system back closing an open sheet first.

## 2026-11-05 — native shell kit: AnchoredMenu, LongPressMenu, NativeMenu (native N2, #10365), by hand
- **NativeMenu** (`src/native`), the menus' card, from the prototype's `menuItems` and the notes' §1: `--surface-2`, 16px radius, 6px padding, `--shadow-menu` and a `--line-1` ring; 48px rows (11px radius, 12px padding and gap) of a 19px icon and a 15px semibold label; danger rows in `--status-danger`; a divider (1px `--line-1`, 5px 6px margin) above the rows that ask for one; the current value ticked (16px `--accent` check) with its label in `--accent-bright` (the prototype's value menu); a submenu row shows a 13px chevron and replaces the rows in place under a back row (the submenu's title, bold, `--ink-3`, a back chevron). The value menu's rows were 46px in the prototype; they're 48px here, as the notes say. A `role="menu"` of buttons (`menuitemradio` with `aria-checked` for values), arrow keys between rows. It takes focus itself (not its first row, whose focus ring would show after a touch).
- **AnchoredMenu**, from the kebab and value menus (`openXMenu`, `openAM`): 4px under the anchor with its end edge 4px inside the anchor's, or, when it doesn't fit below and there's more room above, 4px over it (the prototype opened above only within 300px of the bottom, estimating 46px a row); it scrolls past the room it has, 12px from the edges, inside the safe areas (`menuPlacement.ts`, spec'd; inline offsets, so RTL mirrors). It scales in from the anchor's corner over 160ms (`--ease-out`; the prototype's `oc-menu-in` keyframe wasn't exported, so it's ours: from 92% and transparent). Min width 230px (the prototype's kebab menus; its value menus were 200px, its Chats menu 220px). A transparent layer closes it on a tap outside, Esc too (`use:modal`); focus goes back to the anchor. `onSelect` comes after `onClose`.
- **LongPressMenu**, from the row long-press menu (`lpH`, `openRowMenu`): over `--veil-lift` with a 6px blur (fading in over 200ms), the pressed row's copy lifts in place (16px radius, `--surface-1`, `--shadow-lift`, the row itself hidden meanwhile), and the 240px menu opens 8px under it, 8px in from its start, when there's 24px to spare below, else 8px over it, at least 12px from the frame's edges; a target narrower than 200px (a strip avatar) lifts as a 240px card, 66px tall, kept on screen (`liftPlacement`, spec'd). The copy is the host's `row` snippet, or a clone of the row. The menu scales in from its corner over 200ms after 40ms; the copy doesn't fade in but lifts (its shadow grows: the export has no keyframe for it, and fading it while the row hides would blink). A tap outside or Esc closes it, the veil, copy and menu fading together over 180ms, unmounted after 170ms (`Presence`). `open` / `target` as the sheet's `open`.
- `longPress.ts` (`LongPressGesture`, spec'd, and `use:longPress`): held 450ms without moving more than 10px (|dx| + |dy|), or a context menu (a right click; Android's own long-press, which doesn't open it twice), calls back with the row after a light haptic; the click that ends that press is swallowed, only that one. The row gets no text selection or iOS callout.
- Reduced motion: no scale or fade.
- Docs: Native › Anchored menu (a header's kebab with a Mute submenu and destructive rows; two value rows, the lower one opening above) and › Long-press menu (chat rows lifting as themselves; strip avatars lifting as a card).

## 2026-11-05 — native shell kit: the settings row kit (native N2, #10365), by hand
- From the prototype's settings screens (`settingsVals`: `sec`, `T`, `P`, `N`, `C`, `A`, segmented, swatch and meter rows) and the You tab's lists, to the notes' §1 Spacing and §3.11. One component per kind, each row carrying its own 16px padding; text in `text-size()`, so it follows the interface size.
- **SettingsGroup**: an optional `ListSectionLabel` 4px in, 8px above the card (`--overlay-1`, 16px radius), full-width 1px `--line-1` dividers between rows (every row's root carries `.settings-row`), and an optional note (12.5px, `--ink-4`) under it.
- **SettingsSwitch**: label and help with the library `Toggle`, at least 72px, 12px 16px padding; a tap anywhere on the row flips it. The prototype's settings screens passed the label and help to `Toggle` itself (12.5px / 11.5px, the web's sizes); here they're the row's (15px medium / 13px `--ink-3`, the prototype's poll-settings sheet), as the other rows' labels are 15px.
- **SettingsLink**: an optional 19px `--ink-3` icon (the You lists), the 15px label with optional help (12.5px `--ink-4`), the value at the end (13px `--ink-2`, at most 45%), a 14px chevron (right, mirrored in RTL; or down); at least 60px, 10px 16px padding (the You lists' rows were 52px). **SettingsValue** is a SettingsLink with the chevron down that opens an `AnchoredMenu` of its options from the row, the current one ticked (the prototype's `openAM`).
- **SettingsCopy**: a 10px mono label (`.09em`) over the value in 13px mono (wrapping anywhere, or `nowrap`), and a touch-target copy button (18px icon, `--ink-3`) that copies through `clipboard.ts` and turns into a `--status-online` tick for 1.6s; `onCopy` for the host's toast. At least 64px, `10px 4px 10px 16px` padding.
- **SettingsSegmented**: the 15px label over the compact `SegmentedTabs` (`size="sm"`), 10px apart, 14px 16px padding.
- **SettingsSwatches**: the label, then 30px swatches 10px apart; the picked one ringed `0 0 0 3px var(--surface-1), 0 0 0 5px` its colour; a radio group with arrow keys. The colours are the host's (`colour`, any CSS colour), the library has no hard-coded ones.
- **SettingsMeter**: the label and the amount (13px semibold mono, `--ink-2`), a 6px `--overlay-2` bar filled in `--accent` (easing over 300ms, not with reduced motion), optional help; `role="meter"`.
- **SettingsAction**: a 19px icon and a 15px semibold label in `--accent-bright`, or `--status-danger`; at least 52px. Undo for a destructive one is the host's toast.
- Docs: Native › Settings rows, an Appearance screen (segmented, swatches, switches, values) and a Settings one (links, copy, meters, actions). The platform switch is now a floating pill at the bottom right, so it no longer covers the sections' headings.

## 2026-11-05 — native shell kit: CodeTiles and Toasts (native N2, #10365), by hand
- **CodeTiles** (`src/native`), from Link to your account's code (`v.au.codeBoxes`, `onCode`, notes §3.1): `length` (6) tiles in a grid 8px apart, 68px tall, 14px radius, `--overlay-1`, 28px bold mono, over one invisible input (16px, so iOS doesn't zoom; `autocomplete="one-time-code"`, `autocapitalize="characters"`), so autofill, paste and typing go through one field. Text is normalised to capitals and digits, at most `length` (`codeTiles.ts`, spec'd), and `onComplete` fires when it's full. Rings (`codeTiles`, spec'd): the next tile 1.5px `--accent` with a 2px × 28px accent caret blinking each second (steady with reduced motion; the export has no `oc-blink` keyframe, so ours: hidden for the second half), filled tiles 1px `--line-2`, every tile 1.5px `--status-warning` on a refused code (`error`). The hint and Paste under it stay the host's.
- **Toasts**, from the prototype's toast (`toast`, `v.toastBottom`) and the notes' §1: the library's `UndoToast`, 12px from the sides, above the tab bar (`--tab-bar-h` + 14px: the prototype's 102px on iOS; on Android 84px where it had 80px, its tab bar height having taken a 44px target), a footer (`--bar-end` + 64px: a conversation's composer, a pinned button) or the safe area (`--bar-end` + 4px), over the FAB and the sheets. Undo (with the trash icon) on a destructive action's; others have no icon (the prototype asked for `info`, which UndoToast doesn't draw). The × dismisses. A replacement plays in again; it plays out when `toast` turns null. Reduced motion: no slide or fade.
- `toastQueue.svelte.ts` (`ToastQueue`, spec'd): the prototype's timing for a host without its own: one toast at a time, the new taking the old one's place, gone after 2.6s, or 5s with Undo; Undo runs the undo once, and a replaced toast's undo is dropped.
- Docs: Native › Code tiles (K7Q2XM links, any other full code is refused) and › Toasts (above the tab bar, a footer or the safe area; Undo on Archive).

## 2026-11-05 — native shell kit: review fixes (native N2, #10365, PR #10415), by hand
- **CodeTiles**: no `maxlength` on its input: a pasted or autofilled code with spaces or a dash (" K7Q-2XM ") was cut to 6 characters before `normaliseCode` dropped them; `normaliseCode` cuts to `length` itself.
- **BottomSheet**: no transform at rest (only while dragged, springing back or leaving). A transform made the sheet the containing block of the fixed layers inside it, so a `SettingsValue`'s menu in a sheet was confined to the sheet, and a tap above the sheet closed the sheet rather than the menu. The docs' settings sheet now has a value row.
- **LongPressMenu** placement (`liftPlacement`, spec'd): when the menu fits neither below nor above the row, it takes the roomier side and scrolls past a `maxHeight` (applied to the menu), never covering the lifted row; before, it went above from the top edge regardless and could cover the row or run off the bottom.
- **LongPressMenu** focus: back to the row after the menu is gone and the row is visible again (it went to `<body>` while the row was still hidden). Tab closes it, as Tab closes **AnchoredMenu** (focus back to the anchor), rather than moving focus behind the open menu; the lifted copy is `inert`, so a cloned row's buttons can't take focus.
- `longPress.ts`: only a pointer press swallows the click that ends it, so a keyboard context menu (the Menu key, Shift+F10) no longer eats the next Enter on the row; and every context menu outside a press opens the menu (a second right click, or the Menu key again, did nothing before the next pointer press). Spec'd.

## 2026-11-05 — Landing: a featured card's onOpen, the Android card's copy (9b, #10133, PR #10419), by hand
- **Landing**: `LandingCommunity` takes `onOpen`, called as a card's link is followed (a card with an `href` is an `<a>`, one without a `<div>`, the body shared as a snippet), so the host can remember where the community was opened from (the app sets the preview's origin, as Explore does). `meta.json`'s `communities` doc says so.
- **Landing**'s Android card no longer says the app is in beta: `ui.landing.apps.sub` reads "The Android app is out now, in two builds. …" and the pill is `ui.landing.apps.available` ("Available", was `betaOpen`, "Beta open"), as the Play listing is public.

## 2026-11-05 — MessageComposer's + menu and media tray for the app's attachments (5c), by hand
- `attachKinds` (`ComposerAttachKind[]`, now in `types.ts`): what the + menu offers, in its own order; all of them by default, as before, and no + button with none. The app offers photo / video and file until its builders for the others land, and only those the chat permits. `ComposerBar` passes it through.
- The media tray's add tile shows only with `onAddMedia` (still under 10 items): a host that sends one photo or video a message gives none, and the tile did nothing. The docs' Preview demo passes one.
- `meta.json` updated. Not in the design export: to go back to it.

## 2026-11-05 — MessageComposer's voice format and size limit for the app's voice messages (5c), by hand
- `voiceMimeType`: what the recorder records in, where the browser supports it (`MediaRecorder.isTypeSupported`), else the browser's own as before. The app asks for mp4, which every device plays.
- `voiceMaxBytes`: with it the recorder hands its audio over in 200ms slices, counts it, and stops the take for review once it holds that much, saying so under the bar (`ui.messageComposer.voiceCapped`, "Recording stopped at the size limit."). Without it, nothing changes.
- `ComposerBar` passes both through. `meta.json` updated. Not in the design export: to go back to it.

## 2026-11-05 — MessageComposer's mention list for the app's @mention picker (5c), by hand
- `onMentionQuery(query)`: the "@word" that ends at the caret ("@" at the start or after a space, then no space or "@"), without its "@", as it changes, and undefined once there's none (`lib/mentionQuery.ts`, `mentionAt`, spec'd). The caret is followed on input, key up, click and focus.
- `mentions` (`ComposerMention[]`, `types.ts`: `key`, `handle`, `name`, `avatar`, `group`): the host's candidates for it, listed over the text box (where the + menu opens, up to 264px then scrolling) while the text box has focus and neither the + menu, the picker nor a recording is open. A listbox the text box drives (`aria-autocomplete`, `aria-controls`, `aria-activedescendant`): ↑ ↓ move (the highlighted row stays in view), Enter or Tab pick, Esc closes it for that word (until the word is gone), a click picks without taking focus from the text box. A pick puts "@handle " in place of the word (`insertMention`, a space after it not doubled). A row: a 28px avatar (the image, else the user or group icon), the name, and "@handle" when it differs. New copy: `ui.messageComposer.mentions`.
- The design has no mention list: drawn as the composer's other popups (`--surface-2`, `--shadow-panel`, `--radius-lg`), rows 40px on `--overlay-1` when highlighted. `meta.json` updated. To go back to the design export.

## 2026-11-05 — MessageComposer: the voice take's state for the host (5c review, PR #10420), by hand
- `onVoiceActive(active)`: true when a take starts (recording, then its review), false once it's over (sent, deleted, or the composer unmounted mid-take). The app holds back attachments meanwhile, since sending the take posts the draft. `ComposerBar` passes it through. `meta.json` updated. Not in the design export: to go back to it.

## 2026-11-06 — VoiceMessage's sent look and MessageGroup's hover bar, by hand
- `VoiceMessage`: `side="sent"` was the received bubble with mirrored corners. It's now the sent bubble's colours (`--bubble-send-bg`, `--bubble-text` / `--bubble-text-soft` for the clock, the play button, the speed chip and the waveform's played bars) with the same shape as a received one, as ChatBubble's: every bubble is left-aligned. `mirror` (new) flips the corners for a right-aligned layout (mobile, native). The design export has no sent variant for it. `meta.json` updated.
- `MessageGroup`: the group showing a message's hover bar comes forward (`.raised`, z-index 1). The bar sits over the message before it, which a chat list laid out newest first (`VirtualChatList`, column-reverse) puts later in the document, in its own group's stacking context, so it painted over the bar.
- `VoiceMessage`: while it plays, a halo spreads from the play/pause button and fades (gone by two thirds of the way), every 1.44s (`::after`, `--voice-halo`: the accent, the bubble's text colour on a sent one); none with reduced motion. Not in the design.
- `ReactionChips` (new): ChatBubble's reaction chips as their own component (the same markup, fitting to `maxRows` with "+N", and styles), which ChatBubble now renders. `MessageGroup` puts it under every other kind of message (voice, media, file, link, transfer, swap, poll, prize), whose components take no reactions, so reacting to them now shows. In `lib/index.ts` and `meta.json`.

## 2026-11-05 — native: the push shadow (native N3, #10366), by hand
- tokens.css, the native layer: `--shadow-push`, the shadow a pushed screen casts on the screen it slides over (the prototype's stack screens: `-12px 0 32px rgba(0,0,0,.35)`, the same in both themes), on its start side: `[data-platform="native"][dir="rtl"]` mirrors it, as the native root (`<html>`) carries `dir` too. `platform.spec.ts` lists it with the shell's tokens and checks the mirroring.

## 2026-11-06 — the composer's "+" builders for the app (5d, #10119), by hand
- `SendCryptoDialog`: `to`, the member picked to start with (by id) for a new transfer, e.g. the one being replied to in a group; an `initial` transfer's own recipient still wins. `meta.json` updated. Not in the design export: to go back to it.
- `PrizeBuilderDialog`: `pricing(token, amount, winners)` → `{ fees, min }`, the host's fees on top of the amount and its minimum (the export priced `fee × (winners + 1)` and `minPer × winners`, which stay the default); the amount's hint then reads `ui.prizeBuilderDialog.feesAdded` ("Fees of {fee} {symbol} are added on top", new). `defaults` (a `Partial<PrizeDraft>` a new prize starts from; `initial` still wins) and `restrictions` (the `PrizeGateKind`s offered, all by default). `meta.json` updated. Not in the design export.
- `SwapOfferDialog`: `depositFees(token)`, what an offer costs on top of its amount (the export priced two of the token's fees, still the default); `ui.swapOfferDialog.hint` and `locks` say "incl. fees" where they said "incl. 2 fees", since the host's may be more (the app's include the approval's). `meta.json` updated. Not in the design export.

## 2026-11-06 — the "+" builders' dialogs animate in and out (5d testing), by hand
- `PollBuilderDialog`, `PrizeBuilderDialog`, `SendCryptoDialog`, `SwapOfferDialog`: the library's shared dialog motion (global.css), which the export's builders lacked: the veil fades in (`oc-veil-in`) and the card rises in (`oc-dlg-in`); closing (×, Cancel, the backdrop, Esc, Discard) goes through a `DialogFlow` (`flow.dismiss(onClose)`, which Poll already had for publishing), so both play the exit (`oc-veil-out`, `oc-dlg-out`) before the host unmounts them. No prop changes.

## 2026-11-06 — sortable rows settle from the drop; the poll builder's settings grow and shrink (5d testing), by hand
- `SortableInputList`: letting go of a dragged row no longer snaps it back to its old slot and animates every row from there. On drop the rows take their new order with no transition, the dropped row starting where it was let go, and only it glides the rest of the way into its slot.
- `PollBuilderDialog`: the settings list grows open and shrinks closed (grid rows 0fr ↔ 1fr, as Learn's contents do) instead of appearing and vanishing; hidden once closed, so its toggles leave the tab order.

## 2026-11-06 — a poll answer doesn't rewrap when you vote (5d testing), by hand
- `PollMessage`: the percentage only appeared once the results showed, so voting narrowed every label and a long answer broke onto a second line. The percentage is now always laid out, as wide as "100%" (hidden until the results show), so the labels keep their width.

## 2026-11-06 — the prize builder's option rows grow and shrink (5d testing), by hand
- `PrizeBuilderDialog`: Winners, Ends after and Who can claim open in place by growing and close by shrinking (grid rows 0fr ↔ 1fr, as the poll builder's settings do), so moving from one row to another closes one while the other opens; the CHIT / streak picker under Who can claim does the same, keeping its chips while it shrinks. Closed panels are hidden, so they leave the tab order.

## 2026-11-06 — the prize card's sent look and its sending state (5d testing), by hand
- `PrizeMessage`: takes `side` (MessageGroup passes it, as for the other cards); a sent prize takes the sent bubble's colours through `--msg-*` variables, as `PollMessage` does, rather than always the received one. `sending` shows the card with "Sending prize…" and a spinner where Claim would go (`ui.prizeMessage.sending`). Both in meta.json.

## 2026-11-06 — swiping a run's first message takes its avatar and name along (5d testing), by hand
- `MessageGroup`: the avatar and name (`data-group-head`) follow the first message's swipe and spring back with it, rather than staying put while it slides away; that row's reply hint sits past the avatar (`past-avatar`), where before it came out over it.

## 2026-11-06 — the swap offer card's sending state (5d testing), by hand
- `SwapOffer`: `sending` shows the card with "Sending offer…" and a spinner where Cancel offer / Accept swap would go (`ui.swapOffer.sending`), as `PrizeMessage` does. In meta.json.

## 2026-11-06 — native: accent swatch tokens (native N4, #10367), by hand
- tokens.css: `--swatch-pink`, `--swatch-orange`, `--swatch-blue`, `--swatch-green` on `:root`: each accent as itself whatever the root's accent is, for an accent picker's swatches (`SettingsSwatches`' `colour`). An element's `--accent` is the root's, so an app couldn't name the other accents without hard-coding them. The values are the accents' dark ones (each family's `--dark-accent`). The native start's Appearance sheet uses them, and so does the docs' native settings demo (`nativeAccents`, which had the hex values).
- `BottomSheet`: the title's line height is 1.25 (was 1), as its one line is cut with overflow hidden, which clipped the descenders ("Language", "Appearance").

## 2026-11-06 — native: the swatches in each mode's shade, and a menu's pop (native N4, #10367), by hand
- tokens.css: the light mode's `--swatch-blue` and `--swatch-green` are the light accents (#3D8BFF, #16B583), so a swatch is the colour picking it gives; dark areas (`[data-always-dark]`) keep the dark ones. Pink and orange are the same in both.
- global.css: `oc-menu-pop` (from opacity 0, 4px down, 98%), a menu opening from its anchor: the native start's Appearance menu.

## 2026-11-06 — native Chats tab: ChatRow's favourite, the FAB's shadow, LongPressMenu's opening press (native N5a, #10368), by hand
- `ChatRow`: `fav`, an 11px accent heart (`heart-filled`) after the pin, before the muted bell, as the design's Component Changes have it ("`fav`, `muted`: row status icons"; the export's `ChatRow` has it, always off there). "Favourite" to screen readers (`ui.chatRow.favourite`). Off by default, so the web's rows don't change. `meta.json` updated.
- tokens.css, the native layer: `--shadow-fab`, the Chats tab's FAB's shadow (the prototype's `0 8px 24px rgba(0,0,0,.45), 0 2px 6px rgba(0,0,0,.3)`, the same in both themes); `platform.spec.ts` lists it with the shell's.
- `LongPressMenu`: a tap outside (Esc as before) closes it only when the press started on the veil. The press that opened the menu started on the row, under where the veil now is, and its release could end in a click on the veil (Chrome's touch emulation sends one after a long hold), which closed the menu as it opened. A press on the veil that ends in no click (a drag, a `pointercancel`) is forgotten when the press is cancelled and whenever the menu opens again, so it can't close the next opening.
- `ToastQueue.show` returns the toast's own dismiss: it takes that toast down early (its Undo can't work any more: the Chats screen sent the leave or delete as it went) and leaves a toast that has taken its place alone. Spec'd.
- Not in the design export: to go back to it.

## 2026-11-07 — your own deleted message's corners on the web, by hand
- `ChatBubble`: the deleted placeholder took the right-aligned corners for your own message (`sent`) whatever the layout, so on the web, where every bubble sits on the inline-start side, yours looked mirrored. It now has the bubble's shape (the small corner at the start) whoever sent it, and the mirrored one only with `mirror` (your own on the inline-end side: mobile, native), as the bubble does. The corners are logical, so RTL follows.

## 2026-11-07 — native: NativeAlert, the design's small confirmation (native N12, #10380), by hand
- `NativeAlert` (src/native, exported from `native/index.ts`): the Design Notes' "Confirmations stay small alerts" (§1 Structure 4), which the prototype doesn't draw (it toasts instead). A card in the middle of the screen over the sheets' veil (`--veil-sheet`), `surface-1`, 20px radius, the menu's shadow: a title, an optional message, and Cancel and the action side by side (at least the touch target tall), the action in the accent or, with `danger`, in the library Button's danger look. The veil, Esc and Cancel dismiss it (`modal`; focus starts on Cancel and goes back after); `busy` holds both buttons while the action runs. It scales from 94% and fades in (220ms), and out in 180ms (`Presence`); it only fades with reduced motion. `meta.json` and the docs' Native group (Alert) have it.
- Not in the design export: to go back to it.

## 2026-11-07 — native: NativeAlert as a notice (native N12 testing), by hand
- `NativeAlert`: `confirmLabel` and `onConfirm` are optional. Without an action it's a notice with the dismiss button alone (labelled `cancelLabel`), as the You tab's Diamond button uses while buying Diamond waits for the wallet's PIN sheet. `meta.json` updated. Not in the design export: to go back to it.

## 2026-11-07 — native conversation: right-aligned sent messages, the inset swipe (native N5b, #10369), by hand
- `MessageGroup`: `mirror`, a sent run at the inline end (every kind: `.mirrored .message` justifies its items to the end) with `mirror` passed to `ChatBubble` and `VoiceMessage` (design notes §3.3, "sent bubbles right with mirrored corners"; the prototype lays sent messages out itself). `avatarSize` (34 by default; native groups 28, as the prototype's). `swipeStyle`: `gutter` (as before) or `inset`, the native swipe (notes §3.3, the Build Brief's late additions): the hint is a 32px circle with a 16px icon in the space the message frees, 4px in from the group's edge (past the avatar's column), fading and growing in (scale .6 → 1) as it's pulled; at 60px it's armed (accent, the icon `--on-accent`, a haptic, two bounces: none with reduced motion), and the pull stops at 90px. The prototype's `oc-swipe-arm` keyframes aren't in the export, so the bounces are ours. Hosts can set `--group-gap` (the avatar's gap; 10px by default, the prototype's 8px in native groups), `--group-ring` (the avatar's ring, `--surface-1` by default; the prototype's have none) and a marked row's tint: `--message-mark` (its colour: in-chat search's current match is accent-tinted in the prototype), `--message-mark-start` / `--message-mark-end` (how far it reaches past the message: -64px / -24px by default, the web's band) and `--message-mark-radius` (0; the prototype's is a rounded box 6px outside the row). `meta.json` updated.
- `ChatBubble`: with `mirror`, the bubble (and its reactions, its Retry line) sits at the inline end, as its doc said it was for; nothing set it before. `VoiceMessage` the same. `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-11-07 — native: a toast for an action on its way (native N5b testing, #10369), by hand
- `ToastQueue.showPending(message)`: a toast for an action still on its way (a block, whose Undo only works once it's in). It shows at once, in place of the one showing, with a small loader in place of its buttons, and stays until the action settles: `done(undo?)` gives the loader way to Undo (with `undo`) and the close, and starts the usual time (5s with Undo, 2.6s without); `failed()` takes it down. Settling does nothing to a toast that has taken its place, and Undo does nothing while it's pending. `NativeToast` has `pending`. Spec'd.
- `Toasts` (native): a pending toast shows the trash icon, as one with Undo does, and `UndoToast`'s loader.
- `UndoToast`: `busy`, a 16px `Spinner` in place of the action and the dismiss. `meta.json` updated (and Toasts' description).
- Not in the design export: to go back to it (#11006 lists it).

## 2026-11-07 — a reply's quote goes to its message (native N5b testing, #10369), by hand
- `ChatBubble`: `onQuote`, the reply quote tapped (or Enter / Space on it): the quote is a button then, and the host goes to the quoted message. Without it the quote is only shown, as before. `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-11-07 — native: a toast tracks its operation to the end (native N5b testing, #10369), by hand
- `ToastQueue`: a toast waiting on an operation never times out; once the operation is done it shows its result with a fresh timer (5s with Undo, 2.6s without). `PendingToast.done({ message, undo })` changes the toast in place (the same `id`, so it doesn't play in again) to its result's words. Undo can run an operation of its own (`AsyncUndo`: `pending` words and `run`, resolving to the result's words, or nothing when it failed): the toast stays, waiting with the loader, then says how it went, or goes. A plain function Undo dismisses at once, as before. Spec'd (the timing rules).
- Not in the design export: to go back to it (#11006 lists it).

## 2026-11-07 — pass 7: inverted toasts, ported by hand
- From the 2026-11-07 export (`pass-7-2026-11-07`: `UndoToast` from source hash `38a11686`, tokens from `a7be4345`); its `UndoToast.logic.js` and manifest not taken.
- Tokens (merged into ours, which have local additions): `--toast-bg`, `--toast-ink`, `--toast-ink-2`, `--toast-hover`, `--toast-shadow`, `--toast-success`, `--toast-success-soft` in each mode (dark's on `:where(:root)`, `[data-mode="dark"]` and `[data-always-dark]`); `--toast-action`, `--toast-action-soft`, `--toast-action-hover` for each accent, the other mode's bright accent: light mode's in the `[data-mode="light"][data-accent]` rules, dark mode's as `--dark-toast-action*` on each `[data-accent]` and mapped in the dark rule, so an always-dark area has the dark toast in its root's accent. Values as the export's. `platform.spec.ts` checks them (both modes, every accent, native or not, always-dark).
- `UndoToast`: an inverted snackbar, light in dark mode and dark in light mode, so it never reads as a received bubble: background, text, icons, dismiss and shadow from `--toast-*`, no `--surface-2` and no hairline. The success tone keeps the inverted base with the green only in the icon circle (`--toast-success` on `--toast-success-soft`; no green tint or border). The action in `--toast-action`: transparent at `md` (hover `--toast-action-soft`), on `--toast-action-soft` at `lg` (hover `--toast-action-hover`). `md` is at least 48px, with a 32px action and a 28px dismiss, `lg` 60px (36 / 32px); 14px radius and a 13px semibold message in both; the end padding 8px with something at the end, 14px without. New `detail`, a 12px line under the message in `--toast-ink-2`. Kept: the props and callbacks, `role="status"`, `aria-live="polite"`, the focus ring on the action and the dismiss (in `--toast-action`, which reads on the inverted background), and `busy` (its loader is the toast's ink, on a `--toast-hover` track). Padding is logical, so RTL mirrors it.
- Placement (the export's rule: a toast floats above sheets, dialogs and their veils, never inside them): `lib/toasts.svelte.ts` (new): `setToastHost` / `getToastHost`, and `ToastLayer` (one toast at a time, each gone after its own `duration`; the action and the × take it down, then run its callback; spec'd). `WalletMain` (a send's confirmation, a copied ledger ID or username), `WalletReceive` (a share's), `InviteDialog` (sent, added, reset, failed), `WalletPanel` (the hidden token's Undo, for as long as the undo window is open) and `ProfileDialog` (a sign-in method linked or unlinked, as `UndoToast` now, in place of its own toast) hand their toasts to the host when one provides a layer, and show them as before when none does (the docs).
- Docs: `meta.json` (UndoToast's `detail`, its description), `samples.ts` and General › UndoToast: the success / `lg` demo ("Sent 12.5 ICP to @lucy", "Confirmed in 2s", View).
- The native `Toasts` take it as it is: no accent edge (tried while testing native N5b, never merged), as the inverted toast is the design's answer to toasts reading as received bubbles.

## 2026-11-07 — the prize card while a claim is on its way, and its confetti on the win, by hand
- `PrizeMessage`: `claiming` shows "Claiming…" with a spinner where Claim would go (`ui.prizeMessage.claiming`), and a click then does nothing; the design had no state between the click and the win, and a claim takes seconds (a human check, then the payout). The confetti bursts when the card turns won while it shows, rather than on the click, which fired it for a claim that could still fail; a card that's already won when it mounts stays still. Without `onClaim` the click still marks it won, so the docs' demo bursts as before. `meta.json` updated.

## 2026-11-07 — threads: the panel takes the host's list and composer; every message kind's "N replies" (4c), by hand
- `ThreadPanel`: `list` and `composer` snippets, the host's own list of the replies and its own composer, in place of the panel's `MessageGroup`s and `MessageComposer`. The app lists a thread's replies with the same list as the conversation (paging, deep links, read marking, the message menu) and sends from the same composer, which the panel's own couldn't take. With a `list` the panel doesn't scroll it (the list scrolls itself) and `replyCount` gives "N people · N replies" its count. Without them the panel is as it was. `meta.json` updated.
- `ThreadLink` (new): `ChatBubble`'s "N replies · Last reply …" line as its own component, now also opened with Enter or Space. `ChatBubble` renders it, and `MessageGroup` renders it under every other kind of message (media, voice, file, transfer, poll, prize, swap), from the message's `threadCount`, `threadLastAt` and `onOpenThread` (moved to every `GroupMessage`), above its reaction chips (`afterThread`), as a text bubble has it. Only text bubbles had a thread link. `meta.json` updated.
- `behaviours/modal.ts`: `dialogOpen()`, whether a dialog is on the stack `DialogShell` and `use:modal` share, so a page's own Esc (the app's docked thread panel closing) leaves an Esc to the dialog over it.
- Not in the design export: to go back to it.

## 2026-11-07 — threads: "N replies" as a card with faces and a selected state; Follow waits (4c), by hand
- `ThreadLink`: a card as wide as what it says (it stretched across a message's grid cell under the non-text kinds), aligned with the message's start, with the hairline border (`--line-2`) and pill corners. `faces` (CSS backgrounds) shows those in the thread as an `AvatarStack` (20px, "+N" past four) before "N replies" and "Last reply …"; without faces it keeps the reply icon. `selected` (its thread is the one open beside the conversation) outlines it in the accent over a 12% accent tint; `aria-current`. `ChatBubble` takes `threadFaces` / `threadSelected` for it and `MessageGroup` passes a message's `threadFaces` / `threadSelected` (both on `GroupMessage`). `meta.json` updated; the docs' Messages section shows one of each.
- `ThreadPanel`: Follow / Following shows a spinner in place of the bell and takes no click while `onFollowChange` is in flight, then the new state; a rejection leaves it as it was. It flipped at once (`Optimistic`); now `behaviours/waited.svelte.ts` (`Waited`, spec'd), which also keeps a host that updates its own value as the call starts from showing through early. The panel's follow spec follows the new behaviour.
- Not in the design export: to go back to it.

## 2026-11-07 — a message's reactions come before its replies link (4c), by hand
- `ChatBubble` and `MessageGroup` (every other kind): a message's reaction chips come first, overlapping the bottom edge of the message as without a thread, and `ThreadLink` after them, 6px below (its own `margin-top`). The link was above the chips, which then sat under it with a gap. `ReactionChips`' `afterThread` (that gap) is gone, as nothing is under a thread link now. `meta.json` updated (ReactionChips' props, ThreadLink's description).
- Not in the design export: to go back to it.

## 2026-11-07 — pass 8: the thread link under the reactions, ported by hand
- From the 2026-11-07 export (`pass-8-2026-11-07`: `ChatBubble` from source hash `c29c4968`, `MessageGroup` from `55d8a945`); its `.svelte` / `.logic.js` files not copied (both components are hand-converted with local edits: the SCSS port, deleted corners, `mirror` / `onQuote` / `avatarSize` / `swipeStyle` / marks, `ReactionChips`, the message actions, the thread link). `export-manifest.json`: those two hashes merged (and `pass: 8`). Our manifest had MessageGroup at `39508894` where the designer's prompt expected `3d539604`, and ChatBubble at `98c2e988` as expected; ported from the export's files as they are. The other hashes that differ from the export's manifest (pages, native, older components) aren't part of this pass and stay as they were.
- `ChatBubble`: the thread link as pass 8's bordered pill: 34px high, `--radius-md`, a 1px `--line-2` border, transparent (hover `--overlay-1`, an open thread's link too, which keeps its accent border, as the export's hover rule); up to three overlapping 22px faces (`threadFaces`, ringed in `--surface-1`, no "+N"), or the reply arrow without them; "N replies" in `--accent-bright`, `--text-md` semibold; "· N new" (`threadNew`, new) in `--ink-2`; "Last reply …" in `--ink-4`; while its thread is open (`threadActive`, renamed from our `threadSelected`) the `--accent` border on `--accent-soft`. Aria-label "Open thread, N replies[, N new]" (`ui.chatBubble.openThread` / `openThreadNew`), title "Open thread", `role="button"`, focusable, Enter / Space. Under the reactions, which overlap the bubble's edge (as already ours). With `mirror` (native sent bubbles) the reactions and the link both sit at the inline end (the reactions sat at the start before): `ReactionChips` takes `mirror`.
- `MessageGroup`: a message's `threadNew` and `threadActive` (with `threadCount`, `threadLastAt`, `threadFaces`, `onOpenThread`, which it already took) reach its link.
- Not as the export: pass 8 draws the link inside `ChatBubble` only. Ours stays one component, `ThreadLink` (restyled to pass 8: `newCount`, `active`, `mirror`; `selected` gone), which `ChatBubble` draws and `MessageGroup` draws under every other kind of message (media, voice, file, transfer, poll, prize, swap), so every kind keeps its link and none shows two.
- Docs: `meta.json` (ChatBubble's `threadNew`, `threadActive`, its hashes; ThreadLink's and ReactionChips' props; MessageGroup's messages), `samples.ts` (`threadBubbleReceived`: faces, `threadNew: 2` and reactions; `threadBubbleSent`: `threadActive` and reactions) in Features › ChatBubble, with a link with no faces (the reply arrow).

## 2026-11-07 — a group's sender name is only as wide as itself, by hand
- `MessageGroup`: the name above a run (`.name`, and `.name.sender`, which opens the profile) sat in the column as a stretched flex item, so it spanned the chat's width and a click anywhere along that line opened the profile. It's at the inline start now (`align-self: flex-start`, so RTL follows; a mirrored run's stays at the end), as wide as the name, up to the column (`max-width: 100%`), truncated with an ellipsis past it. Web and native alike. `ThreadPanel`'s root author sits in its own line and isn't a target: unchanged.
- Not in the design export: to go back to it.

## 2026-11-08 — Learn: doc pages outside the tabs, numbered clauses, copy links (9a, #10132), by hand
- `Learn`: `doc`, a doc page outside the tabs on the host's own path (the app's `/terms`, `/privacy`, `/guidelines`, `/csea-reporting`, `/diamond`): the doc layout (contents list, numbered sections, `section` deep links) with no tab current, the tabs linking through `learnPageHref` as when the host sets `page`. A doc without sections is its head alone, one column without the contents list. `belowDoc`: the host's own content after a doc page's sections (the moderators' checklist, the Diamond plans). `onCopySection`: a copy-link button beside every doc heading (shown while the heading is hovered or the button has focus, and always where nothing hovers), which hands the host the section's id. The footer has Terms and Privacy (`termsHref`, `privacyHref`, as Landing's, with its strings).
- `learnContent.ts`: a section's body can be `blocks` (`LearnBlock`): paragraphs, bullets, terms and their meanings (`definitions`, side by side, stacked on a phone), and numbered clauses (`LearnClause`: the number as the doc writes it, an optional title, a body of blocks, so clauses nest). A doc's `lede` and `foot` are optional, a section's `paras` too, and `intro` is paragraphs before the sections in body text (a preamble). `LearnBlock` and `LearnClause` are exported from `pages/index.ts`.
- Strings: `ui.learn.copyLink`, `ui.learn.copySectionLink`.
- Docs: `meta.json` (Learn's `doc`, `belowDoc`, `termsHref`, `privacyHref`, `onCopySection`, its description), `samples.ts` (`learnDocPage`, a short terms-like doc) and Features › Page · Learn, a second frame with the doc page.
- Not in the design export: to go back to it.

## 2026-11-08 — DiamondContent on a page (9a, #10132), by hand
- `DiamondContent`: without `onClose` there's no ×, Maybe later or Done (a page has nothing to close). `onStartUpgrade`: Upgrade, and a timed member's Extend, hand over to the host instead of going on to the plans, and show without `onUpgrade`. The app's `/diamond` page can't take the payment itself (no PIN prompt outside the app), so it sends the person to sign in, or to the app's Diamond dialog. `meta.json` updated; Features › Wallet dialogs has a frame with it on a page.
- Not in the design export: to go back to it (#11006 lists it).

## 2026-11-09 — Learn: the contents list as a bar on a phone, and the chosen section for the host's address (9a, #10132), by hand
- `Learn`: where a doc is one column (860px and below) its contents list is no longer above the doc but a bar under the header, as wide as the page, naming the section being read (its number and title; "On this page" before the first one). Tapping it opens the whole list over the doc, with a scrim; choosing a section, the scrim, the bar again or Escape closes it. The sections are read from (and jumped to) below the header and the bar. The list's sub-sections now open as the reader comes to them at every width.
- `onSection`: a section chosen in the contents list is handed to the host by its `id`, for its address (the app sets `?section=` in place), so the address bar links to it.
- `navigation`: a value the host changes with each of its navigations (the app's router count); a new one follows `section` (and `question`) again though they're unchanged, so a link to the section the page opened on goes there after the reader chose another (the host's `section` still names the one it navigated to).
- Docs: `meta.json` (Learn's `onSection`, `navigation`).

## 2026-11-09 — Explore's guest banner stays at the foot of the pane, by hand
- `ExploreCommunities`: the guest banner (`guest`) was `position: sticky; bottom: 0` in the flow after the content, so it only sat at the foot of the pane while the content was taller than it. With less (search with no text, "Searching…", a few results, none) it sat straight under the content, near the top. The scroller (`.explore`) is a flex column now (its children keep their height, `flex-shrink: 0`) and the banner's wrapper takes the space left over (`margin-block-start: auto`), so it sits at the foot of the pane in every view, browse and search alike, and stays sticky over content taller than the pane, which still scrolls clear of it at the end.
- The language menu (`langPicker`, in the hero and in the search bar) went under the banner: it's trapped in its owner's stacking context (hero `z-index: 4`, sticky search bar `5`, banner `6`) and had no height limit, so with the banner always at the foot its last options ran under it (a press there hit Sign in), and in search, under the sticky bar, past the pane's foot with no way to scroll to them. With the menu open its owner goes over the banner (`.menu-open`, `z-index: 7`; the menu's scrim then covers the banner too), and the menu is capped to the room from its top to the pane's foot (`fitToPane`, measured on opening and again as the pane scrolls or resizes, so a language that shrinks the list under it, clamping the pane's scroll, doesn't leave it running past the foot; opened with under 120px of room, the pane first scrolls it up to have that, as far as its content alone can scroll (not counting the menu, absolute in the pane, which would otherwise hold the overflow open and have each cap clamp the pane back a step at a time; on every re-fit too, the pane's scroll is first brought within the content's own in one step), since the scrim keeps the pane from scrolling while it's open) and scrolls in it (`overflow-y: auto`, `overscroll-behavior: contain`). It's the only popover in the component (the sorts are tabs).
- Not in the design export: to go back to it.

## 2026-11-08 — the native composer's keyboard-area panels (native N5c, #10370), by hand
- `MessageComposer`: `focus()`, exported, puts the focus in the text box (without scrolling): the native host's keyboard glyph (the emoji button while its panel shows) brings the keyboard back in the panel's place. While the host's panel shows (`emojiActive`, or `plusActive` with `onPlus`), a send no longer puts the focus back in the text box, which raised the keyboard over the panel; with no panel, as before.
- `MessageComposer`, native only (`[data-platform="native"]`): "Editing message" in `--accent-bright` (the Build Brief's late additions: "'Editing' is in accent"); the web keeps `--ink-2`.
- **Toasts** (`src/native`): above a footer, at `--toasts-footer` + 12px when an ancestor sets it (the conversation puts its composer's height there, so a toast stays above it over the keyboard or a panel), else where it was (`--bar-end` + 64px).
- `meta.json`: MessageComposer's `onEmoji` and Toasts' `above` docs say so. Not in the design export: to go back to it.

## 2026-11-08 — the native attach panel's colours and what sits over media (native N5c, plan 06/07), by hand
- `tokens.css`, the native platform layer: `--attach-media`, `--attach-file`, `--attach-poll`, `--attach-crypto`, `--attach-swap`, `--attach-meme` (the attach panel's actions, each its glyph's colour and, at 16%, its circle's: the prototype's values as the native plan's 06 gives them, the same in both themes; Prize takes `--accent`), and `--on-media-chip`, `--on-media-badge`, `--on-media-ink` (a video's length over its thumbnail, the GIF badge over a GIF: a dark backing and white ink in both themes). The web doesn't get them. `platform.spec.ts` lists them with the native layer's tokens.
- Not in the design export: to go back to it.

## 2026-11-08 — every kind of message mirrors its corners; GIFs at three quarters (native N5c), by hand
- `MediaMessage`, `FileMessage`, `LinkPreview`, `TransferMessage`, `SwapOffer`, `PollMessage`, `PrizeMessage`: `mirror`, as `ChatBubble`'s and `VoiceMessage`'s: your own message at the inline end (native) has its grouped corners on the inline-end side (the bubble's tight corner top-end, the tail on the last of a run at the end-end corner), its inner top piece (a photo, a file's row, a transfer's card, a poll's head, a prize's hero) concentric with it, and the message aligned at the inline end. In the shared `message-shell` mixin (`&.mirror`) and each kind's inner piece. `MessageGroup` passes `mirror` to every kind (it passed it only to text and voice, so a sent photo in the native layout kept the received side's corners). Without `mirror` (the web) nothing changes. `meta.json`: each kind's `mirror` prop.
- `MediaMessage`: a GIF is capped at 180 × 315 (was 240 × 420: three quarters, the aspect ratio kept as before). One size for every host (the library has no per-platform size for it); photos and videos are unchanged.
- Not in the design export: to go back to it.

## 2026-11-09 — the composer's caption placeholder and a count on Send (native N5c), by hand
- `MessageComposer`: `attachedPlaceholder`, the text box's placeholder while something's attached (`ui.messageComposer.addCaption`, "Add a caption", by default, as before); the native composer passes "Add a caption…" with photos and videos picked (the native plan's 06). `sendCount`: a count on Send's corner (how many photos and videos go), shown from 1; 0 by default, so nothing shows. The web passes neither and is unchanged. `meta.json`: both props.
- Not in the design export: to go back to it.

## 2026-11-09 — the attach panel's action colours as tokens per mode (native N5c, plan 06 (c)), by hand
- `tokens.css`: the attach panel's action colours are `--action-media`, `--action-file`, `--action-poll`, `--action-crypto`, `--action-swap`, `--action-meme` (they were `--attach-*`, one value for both themes): the dark values on `[data-platform="native"],[data-always-dark]`, the light ones (deepened for white, the native plan's 06 table) on `[data-platform="native"][data-mode="light"]`. `--on-media-*` unchanged. `platform.spec.ts` checks both modes' values.
- Not in the design export: to go back to it.

## 2026-11-09 — the native light conversation, the composer's media header, the sheets' edge (native plan 00, 04, 05, 06, 07), by hand
- `tokens.css`: `--bubble-ring` (`inset 0 0 0 1px var(--line-1)`) and `--bubble-shadow` (`0 0 transparent`) on every themed element: a received bubble's ring and every bubble's shadow, today's look. `--chat-bg` (#F2F1ED) on native light. `[data-platform="native"][data-mode="light"] [data-chat-surface]`: `--surface-0` → `--chat-bg`, `--field` and `--bubble-recv-bg` #FFFFFF, `--bubble-ring` none (transparent), `--bubble-shadow` `0 2px 2px rgba(36,31,42,.08),0 3px 5px rgba(36,31,42,.07)` (the app's conversation screen carries the attribute). `--sheet-edge` (a keyboard-area sheet's top line): `--line-1` on native (and always-dark), `--line-2` on native light. `platform.spec.ts` checks them.
- Every message kind draws its edge with them: `ChatBubble`, `VoiceMessage` and the `message-shell` mixin (`MediaMessage`, `FileMessage`, `LinkPreview`, `TransferMessage`, `SwapOffer`, `PollMessage`, `PrizeMessage`, `ProposalMessage`): received `box-shadow: var(--bubble-ring), var(--bubble-shadow)`, sent `var(--bubble-shadow)` (was `none`). Web and dark: unchanged.
- `MessageComposer`: `mediaLabel`, `onClearMedia` and `clearMediaLabel` (`ui.messageComposer.clearMedia`, "Clear"): with media attached and a label, a 24px row over the thumbnails, the label (mono 12px, `--ink-3`, announced politely) and Clear (13.5px, `--accent-bright`, a 44px tap area). The web passes none. `meta.json`: the three props.
- Not in the design export: to go back to it.

## 2026-11-09 — the native light conversation's sent bubbles (native plan 00 (b), 04 (c)), by hand
- `tokens.css`, the light conversation scope (`[data-platform="native"][data-mode="light"] [data-chat-surface]`): `--chat-bg` #F8F7F4 (was #F2F1ED); the received shadow `0 0 1px rgba(36,31,42,.15),0 1px 4px rgba(36,31,42,.15)`; sent bubbles solid accent with white text: `--bubble-send-bg` / `--bubble-reply` pink #D83862 / #B01E3E (the default), orange #EB7C0A / #963F06, blue #2B71D8 / #1855B5, green #00875A / #076447 (per `[data-accent]`), `--bubble-text` #FFFFFF, `--bubble-text-soft` rgba(255,255,255,.82), `--bubble-tick` rgba(255,255,255,.9). Inside a sent bubble (`[data-bubble-sent]`): the dark theme's content tokens (`--ink` … `--ink-4`, `--overlay-1/2/3`, `--line-1/2/3`), `--bubble-wave-off` rgba(255,255,255,.35), no shadow, `--accent-bright` (and `--bubble-link`) #FFD0D9 / #FFD9BF / #D4E5FF / #C8F5E3 per accent, and for orange `--bubble-text-shadow` `0 1px 1px rgba(110,38,0,.45)`. Global tokens unchanged; web and dark unchanged. `platform.spec.ts` checks every accent.
- Every sent message kind marks its bubble `data-bubble-sent` (`ChatBubble`, `VoiceMessage`, `MediaMessage`, `FileMessage`, `LinkPreview`, `TransferMessage`, `SwapOffer`, `PollMessage`, `PrizeMessage`), so the scope reaches inside it and not its reactions or thread link.

## 2026-11-08 — native: a message's long-press menu (native N5d, #10371), by hand
- `MessageLongPressMenu` (new, `src/native`): a message's long-press menu (design notes §3.3; the Component Changes' "message long-press menu", built inline in the prototype). The message stays where it is and a copy of it sits over it above the dimmed, blurred chat (the message hides meanwhile). The copy is the message's row inside shells of its ancestors that keep their classes and custom properties but none of their layout, so it looks as the message does (a sent bubble's mirrored corners, the host's markdown rules); the ids and the `data-msg` / `data-index` / `data-id` the host finds its messages by are left off it. The quick reactions bar (a pill of 44px / 48px emoji, then +; the reader's own marked) and the action card (`NativeMenu`) line up with the bubble's start edge (received) or end edge (sent), 12px inside the screen. A tap outside, Esc, Tab or a pick closes it, everything fading together in 170ms; reduced motion: no scale or fade. `meta.json`, and the docs' Native › Message long-press menu.
- `messageMenuPlacement` (`menuPlacement.ts`, spec'd): where they go, in the notes' order: reactions above and the card below, else the card above and the reactions below, else both above (the reactions on top), else both below (the reactions first). Ours, past the notes: when none fits (a tall message, a long card) the card scrolls on the roomier side, with the reactions across the message if they fit there; with too little room even for that (under three rows), the reactions sit at the top of the screen and the card at its bottom, over the message.
- `MessageGroup`: `hoverBar` (true by default); off, a pointer that hovers gets no hover bar (notes §3.3: "No hover bar on native"), and a long-press or a right click opens the message's menu. `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-11-09 — one medium haptic as a message's long-press menu opens (native N5d), by hand
- `haptics.ts`: `HapticStyle` is `'light' | 'medium'`; the browser fallback vibrates 10ms for light (as before), 20ms for medium. The host's haptics get the style (the app's: the Tauri plugin's light tap, or Android's long-press feedback / iOS's medium impact). Spec'd.
- `MessageGroup`: `pressVibration` (true by default: the web's 8ms vibration on a touch long-press, as before); off, a long-press opens the menu without it, so the native host's own haptic as the menu opens is the only one. `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-11-09 — the long-press menus' lifted copy stays until the veil has faded (native), by hand
- `MessageLongPressMenu` and `LongPressMenu`: on closing, the copy of the pressed message (or row) no longer fades with the veil, the reactions and the card. It stays as it is over the hidden original until the layer is gone (170ms), and only then is the original shown again: fading the copy let the dimmed screen show through where the message is, and the message then blinked back in. `LongPressMenu`'s copy loses its lift shadow as it settles; a small target's card (bigger than the target, and moved) still fades with the rest.
- Not in the design export: to go back to it.

## 2026-11-09 — NativeAlert's checkbox, for "Don't ask again" (native N5d), by hand
- `NativeAlert`: `checkLabel` puts a checkbox above the buttons (its label, `checked` and `onCheck`, controlled by the host, which reads it on confirm): the message long-press menu's delete confirm uses it for the web dialog's "Don't show me this again".
- Docs: `meta.json` (NativeAlert's `checkLabel`, `checked`, `onCheck`).
- Not in the design export: to go back to it.

## 2026-11-09 — the long-press menu's copy of a message can't be selected (native N5d), by hand
- `MessageLongPressMenu`: the copy of the pressed message has `user-select: none` and no iOS callout (`-webkit-touch-callout: none`): it's a stand-in for the message, whose text the native conversation doesn't let be selected either (a long-press is the menu, which has Copy). No props changed.
- Not in the design export: to go back to it.

## 2026-11-09 — the message long-press menu's placement, the native menus' scrollbar, a sheet on the keyboard (native N5d), by hand
- `messageMenuPlacement` (spec'd): an optional `edges` (`MenuEdges`: what's kept from the frame's top and bottom, 12px by default). Past the notes' four placements, the whole card now goes over the message at the screen's bottom (the reactions above the message where they fit clear of it, else at the screen's top) before it would scroll; it scrolls only when it can't be whole anywhere (`order` `'over'` then covers both, `'scroll'` only the latter).
- `MessageLongPressMenu`: the card is rendered hidden and measured as it lays out (its computed height, rounded up, so its max-height never cuts it short, even measured again while it scales in) rather than worked out from its rows; the edges it passes are 12px less the safe areas (the frame's insets), so what's under the veil (the composer) is room; the message's box is its bubble's (`data-oc-bubble`, else the first element down that draws a box of its own), not its text's, when a wrapped bubble is as wide as its row. No props changed.
- `NativeMenu`: `::-webkit-scrollbar { display: none }` beside `scrollbar-width: none`, which Android's WebView doesn't support: a card that does scroll shows no scrollbar (the anchored and row long-press menus too).
- `BottomSheet`: `keyboard` (px the soft keyboard covers, where the window doesn't shrink for it): while a field in the sheet has the focus, the sheet sits on the keyboard, as tall as it can be under the screen's top. `meta.json` updated.
- Not in the design export: to go back to it.

## 2026-11-09 — no scrollbars in the native tree (native N5d), by hand
- `global.css`: under `[data-platform="native"]` (the native root on `<html>`), no element shows a scrollbar: `scrollbar-width: none` and `::-webkit-scrollbar { display: none }`. Android's WebView reads only the `::-webkit-scrollbar` rules, so the global 8px scrollbar showed on the native tree's scrollers (the conversation, the chat list, settings…) whatever their own `scrollbar-width: none` said. Scrolling is unchanged.
- Not in the design export: to go back to it.

## 2026-11-10 — a change the host gives up rolls back without an error (web 10a), by hand
- `Optimistic` (`lib/behaviours/optimistic.svelte.ts`): a call that rejects with `{ cancelled: true }` rolls the value back as any rejection does, but doesn't set `failed`: the host gave the change up (the app asks a guest to sign in instead), so nothing went wrong and there's nothing to say. Any other rejection is as before. `optimistic.spec.ts` checks it. The components on it follow: `GroupPanel`'s mute and @everyone pills then say nothing (they said "That didn't go through. Try again."), and so do `GroupSettingsDialog`'s About page Mute and Favourite. `GroupPanel`'s `onMuteChange` docs and `meta.json` (`onMuteChange`, `onMuteEveryoneChange`) say so.
- Not in the design export: to go back to it.

## 2026-11-10 — Safari's scrollbars are the design's thin grey ones (web 10a), by hand
- `global.css`: `scrollbar-width: thin` and `scrollbar-color` go only to a browser that supports `scrollbar-color` (`@supports`). Safari (18.2 on) supports `scrollbar-width` but not `scrollbar-color`, and a scroller with `scrollbar-width` set drops the `::-webkit-scrollbar` rules for Safari's own bar: so Safari showed its system scrollbar (an overlay while scrolling, or a bar with a track where scrollbars always show), not the design's thin grey thumb on no track. It now reads the `::-webkit-scrollbar` rules (8px, the grey thumb, a transparent track), as the comment always meant; Chrome and Firefox are unchanged. The native tree's `scrollbar-width: none` stays outside it, so its scrollers still show none.
- `MessageComposer` (its text box) and `Learn` (the contents list): no `scrollbar-width: thin` of their own, which `global.css` already gives every element where it applies (and which kept Safari's system bar). No props changed.
- Not in the design export: to go back to it.

## 2026-11-10 — one CANCELLED for a change or step the host gives up (web 10a), by hand
- `lib/behaviours/optimistic.svelte.ts` exports `CANCELLED` (`{ cancelled: true }`, frozen) and `isCancelled`, so the shape the host rejects with to give something up has one owner: the app throws `CANCELLED` (its `signInFirstOrCancel`, ProfileDialogScreen's sign-in steps) rather than writing the object again, and the library checks it with `isCancelled`. `Optimistic` uses it in place of its own check (no change in what it does); `ProfileDialog`'s sign-in "add" steps too (`siStep`, the same: back to the form with nothing said).
- `Waited` (`lib/behaviours/waited.svelte.ts`) now treats a `CANCELLED` rejection as `Optimistic` does: the value from before stays and `failed` isn't set. `ThreadPanel`, its one user, doesn't show `failed`, so nothing on screen changes; the app's guest Follow rejects with it. No props changed. `optimistic.spec.ts` and `waited.spec.ts` check it.
- Not in the design export: to go back to it.

## 2026-11-10 — the composer keeps a draft quietly when the user backs out of a send (native N6), by hand
- `MessageComposer`: `onSend` (and `onVoice`) resolving `false` keeps the draft (or the voice take in review) without the "Couldn't send" error a rejection shows: the user backed out of the send, as when they cancel the prompt to accept a chat's rules. Anything else it resolves to clears the draft as before. `meta.json` (both props' docs).
- Not in the design export: to go back to it.

## 2026-11-10 — one home for the disappearing-message lengths; the composer's send docs (native N6 review), by hand
- New `lib/durations.ts` (spec'd): `DISAPPEARING_DURATIONS` (the lengths, 1 hour … 30 days) and `durationMs` (a duration id in milliseconds, 0 for one that isn't). `TimedToggle`'s default list is `DISAPPEARING_DURATIONS`, where it was its own copy; `DmChatSettings` and `InfoPanel` use `durationMs` (`DmChatSettings` no longer exports one), and `GroupSettingsDialog`'s and `CreateGroupDialog`'s `durationMs` (null for one that isn't) wrap it rather than parsing again. The app's native details read both from here, so they offer what the web's picker does. Nothing on screen changes; no props changed.
- `MessageComposer`: `onSend`'s and `onVoice`'s docs are one block each (the N6 entry above had left the old line before the new one, which didn't reach the prop). `meta.json` (both props' docs).

## 2026-11-10 — real avatars, unread mentions and who's typing in a chat row (web L1), by hand
- `Avatar`: `url`, an image (an uploaded avatar) over the gradient, covering the face in its shape (`object-fit: cover`); the gradient shows while it loads and stays if it fails to load (a new `url` is tried again). The online dot stays on top. L3 uses it too.
- `ChatRow`: `avatarUrl` (passed to its `Avatar`); `mentions`, unread mentions of the user, an "@" in the unread count's pill before it (as both old rows had it; its label `ui.chatRow.mentions`, "N unread mention(s)"); `typing` may be a string, who's typing ("Lucy is typing", "3 members are typing"), shown after the dots in the accent and cut off with an ellipsis, as the composer's typing strip has its words (`true` is the dots alone, as before).
- `ChatListPanel`: passes a row's `avatarUrl` and `mentions` on to its `ChatRow`.
- `meta.json` updated (`Avatar.url`, `ChatRow.avatarUrl`, `ChatRow.mentions`, `ChatRow.typing`).
- Not in the design export: to go back to it.

## 2026-11-10 — TimedToggle's 8 lengths and its columns (web 08, native 10), by hand
- `lib/durations.ts`: `DISAPPEARING_DURATIONS` (TimedToggle's own list without `options`) is now the plan's 8: 5 minutes, 15 minutes, 1 hour, 8 hours, 12 hours, 1 day, 1 week, 30 days. New `durationColumns(count, columns?)`: the host's `columns` when it's a positive whole number, else 4 when the count divides by 4, else 3. `durations.spec.ts` checks both.
- `TimedToggle`: the choices' grid takes its columns from `durationColumns` (4 × 2 for the 8 lengths; the access gates' 6 intervals stay 3 × 2); new `columns` overrides it. New `valueLabel`: how a value reads (the choices, the subtitle, the read-only status) in the host's own words, in place of `durationText`'s, so the native details show the lengths translated. The grid keeps its indent under the label in 4-column mode: "12 hours" fits the docked DM panel at its narrowest (375px: 44.4px of text in a 54px chip) and a 360px phone (50px), so the plan's fallback (drop the indent) isn't needed.
- `TimedToggle`: the row's and the choices' hover backgrounds only where a pointer hovers (`@media (hover: hover)`): a touch screen kept `:hover` on the row after a tap, so the native details' row stayed tinted once switched on.
- `TimedToggle`: its choices grow open and shrink closed under the row (grid rows 0fr → 1fr with a fade, `--duration-base`, `--ease-out`; none under reduced motion) instead of appearing and vanishing at once. They stay in the DOM, `inert` and hidden while closed, so the close can play.
- `ui.duration.minutes` reads "5 min" (was "5 minutes"), the plan's chip, where a disappearing length is shown (TimedToggle, InfoPanel's hint, the group settings' fact).
- Docs: `meta.json` (TimedToggle's `columns`, `valueLabel`, `options`' doc); General's TimedToggle demo shows the default lengths.
- The lengths and the column rule are the design's change of 2026-11-10 (the plan's web 08 changelog), ported by hand; `valueLabel` and "5 min" are ours, to go back to the design export.

## 2026-11-10 — TimedToggle's subtitle, by hand (the review of #10458)
- `TimedToggle`: new `subtitle`, the host's own words for the whole subtitle while on, in place of `prefix` and the value: "After {value}" around a length in its own case doesn't work where the preposition sets the case ("Nach 30 Tagen", "Po 1 dniu"), so the native details give each unit its phrase. Without it, nothing changes.
- `TimedToggle`: the choices' grid lost its `four` class, which no rule styled (the columns come from `--cols`).
- Docs: `meta.json` (TimedToggle's `subtitle`).
- `subtitle` is ours, to go back to the design export.

## 2026-11-10 — a person's photo on UserChip (native N6, Invite people), by hand
- `UserChip`: `photoUrl`, their photo, shown over the swatch (cropped to the avatar's circle, at each size). Without it, the swatch as before. The native Invite people screen's picks use it (the plan's "chips with avatar, first name, ×"). `meta.json` (the prop).
- Not in the design export: to go back to it.

## 2026-11-10 — a search field password managers leave alone; a settings action with a line under it (native N6, Invite people), by hand
- New `lib/searchInput.ts`: `SEARCH_INPUT_ATTRIBUTES`, what a search box's input carries so that it reads as a search, not a sign-in field (`type`, `inputmode` and `enterkeyhint` search, `autocomplete` off, and 1Password's, LastPass's, Bitwarden's and Dashlane's opt-outs). Android's autofill took the native Invite people search ("Search name or @username") for a login and popped a password manager's menu on focus.
- `Field`: its live input carries `SEARCH_INPUT_ATTRIBUTES` (the browser's own clear button for a search input is hidden: the field draws its own) and is named by its placeholder (`aria-label`); its clear × no longer takes the focus from the input (so a phone's keyboard stays up), puts the focus back once it has cleared, and clears from the keyboard too (Enter or Space). No props changed. The native Invite people and Members screens use it for their search (the forward sheet already did); the app's other native search inputs spread `SEARCH_INPUT_ATTRIBUTES` themselves.
- `SettingsAction`: `help`, a line under the label saying what it does (in the settings rows' help style; the icon centred on the label and the line). The native Invite link tab's Reset link uses it for "The current link stops working…", which was the card's note under it. `meta.json` (the prop, the description).
- Not in the design export: to go back to it.

## 2026-11-10 — own pictures over the swatches in the rail, the conversation and the members (web L1), by hand
- `NavRail`: `profileColor`, the user's swatch (an `Avatar` gradient key, violet by default), under `profileAvatarUrl` while it loads and in its place without one (the profile button had one fixed gradient).
- `ConversationHeader`: `avatarUrl`, the chat's picture over its colour (its `Avatar`'s `url`).
- `MessageGroup`: `avatarUrl`, the sender's picture over their colour (its `Avatar`'s `url`).
- `GroupPanel`: a member's `image`, their picture over their colour, passed to `MemberRow` (which had `image` for bots and webhooks only) in the members list, the main view's members and the quick panel's online list.
- `meta.json` updated (`NavRail.profileColor`, `ConversationHeader.avatarUrl`, `MessageGroup.avatarUrl`, `GroupPanel.members`' doc).
- Not in the design export: to go back to it. The app shows a person's or group's own picture over its swatch everywhere, and the swatch alone without one (the user's decision, 2026-11-10).

## 2026-11-10 — the chat list's search folds the filters away; a DM's typing bubble (web L1), by hand
- `ChatListPanel`: as a search starts, the All / Direct / Groups / Unread row folds away (grid rows 1fr → 0fr with a fade, `--duration-base`, `--ease-out`, the panel's gap above it folding too; kept in the DOM, `inert` and hidden while folded, as `TimedToggle`'s choices) as the results (or "no results") fade in; clearing the search plays it back, the pick kept. None of it moves under reduced motion. While folded, the filter doesn't narrow the results. `query` follows the host: the user's typing sticks until the host passes a different text, so the host clears a search by passing `''` (it was the initial text only, and the app started the panel again to clear it, which put the row back at once). `meta.json` (`query`'s doc). A stop-gap, replaced on 2026-11-11 by the search tabs (below).
- `TypingIndicator`: `variant` (`'faces'`, the default, as before; `'bubble'`): a DM's typing bubble, the native plan's (04, "Typing"): the three dots in a received-style bubble (`--bubble-recv-bg`, its ring and shadow), no avatar (the web's has one since, with `showAvatar`: see the entry below), 34px tall, the small corner at the top's start (mirrored in RTL), fading and rising 4px in; the label is its accessible name (`role="status"`), not shown. Its dots don't move under reduced motion. The app's native conversation drew this bubble itself; it and the web's DMs now use this one. `meta.json` (`variant`); the docs' Messages frame shows it.
- Not in the design export: to go back to it.

## 2026-11-10 — a DM's typing bubble with the typer's avatar, at the end of the list (web L1, web plan 05), by hand
- `TypingIndicator`: `showAvatar` (bubble only, off by default), with `avatarUrl` and `avatarColor`: the typer's 34px `Avatar` (their picture over their colour, the colour alone without one) before the bubble, laid out as a received `MessageGroup` run is (its `--group-gap` and `--group-ring`), the two arriving together (the bubble's fade and 4px rise, now on the run; none under reduced motion). The web plan's 05 "Typing" has a DM's bubble as "avatar + three dots"; native's (native plan 04) has none, so it stays off there and the native conversation is unchanged. `meta.json` (the three props); the docs' Messages frame shows it.
- `VirtualChatList`: `footer`, a snippet after the newest item, at the visual bottom (the first child, below the bottom spacer), scrolling with the items but not one of them (not virtualised, not in their heights). As its height changes the reading position holds, as for a row resized below the reading point: at the bottom the view stays there, so the footer comes into view; scrolled up, `scrollTop` takes the change, so nothing visible moves and the footer stays out of view below. The app's `ChatEventList` passes it on; the web's DMs put the typing bubble there (it was under the list, outside it, and took its height from the list's viewport). Without `footer`, nothing changes.
- Not in the design export: to go back to it.

## 2026-11-10 — the Thread replies row hides while searching (web L1, web plan 04), by hand
- `ChatListPanel`: the Thread replies row isn't shown while a search is on (web plan 04's Search: "The Thread replies row hides"); it comes back as the search is cleared. No props changed; `meta.json` (`showThreads`' doc).
- Not in the design export: to go back to it.

## 2026-11-11 — the chat list's search tabs (web L1, web plan 04), by hand
- `ChatListPanel`: while there's a query the filter tabs push out and the search tabs push in: a window one row tall over a track of the two rows, which moves up a row (the filters up and away, the search tabs up after them) over 400ms (`--ease-standard`), and back as the search is cleared, the filter's pick kept; the row out of view is `inert` and hidden once the push is over. None of it moves under reduced motion. The 2026-11-10 fold-away is gone. The search tabs are All results / Chats / People (`SegmentedTabs`, the filters' style; "All results", not "All", so the swap from the filters' All shows), each with its result count (`counts`); All's is every result, Chats' and People's added up. All shows a Chats section (its first 5) and a People section (its first 3), each headed with its label and total and ending in "+N more chats" / "+N more people" (an accent text button) that switches to that tab; Chats and People list every result of their kind, unheaded; the results fade in as a search starts and as the tab changes. A new search after the field is cleared starts on All. New prop `people` (`Row[]`: the people and bots a search found; filtered by title like `rows` without `onSearch`). Without `showTabs` the search tabs show alone while searching. Strings `ui.chatListPanel.searchTabs.{all,chats,people}`, `moreChats`, `morePeople`.
- `lib/searchTabs.ts` (new, spec'd): `SEARCH_TABS`, `ALL_TAB_CAPS` (5 chats, 3 people), `searchTabCounts` / `searchTabBadges`, `searchSections` (each tab's sections, capped for All, with what's left for "+N more").
- `SegmentedTabs`: the selected tab's plate slides to the picked tab, everywhere the bar is used (`--duration-slow`, `--ease-out`, width as well as place; none under reduced motion); the picked tab's hover stays off it. The plate follows the picked tab's measured box (a `ResizeObserver` on the tabs), so the tabs keep their widths and a long label still widens its tab; until it's measured, or while the bar is hidden, the picked tab draws its own plate as before. The export's plate doesn't move.
- Messages, web plan 04's fourth tab, isn't built (no search across chats; #10979 has what a search of the messages on the device would take).
- `meta.json` (`ChatListPanel.people`, `query`'s doc); the docs' chat list pattern has sample people (`patternPeople`).
- Not in the design export: built from web plan 04, to go back to it. The 2026-11-03 export's grouped search ("Still to port") is the reference for the exact look if it comes back. TODO(design): the badges' style, the push's easing, the plate's slide and the look of "+N more …".

## 2026-11-11 — one gradient per swatch name, Avatar's (web L1), by hand
- Every component that paints a person's, chat's, group's or community's face from a swatch name takes the five names `Avatar` has (violet, blue, teal, amber, plum) from its `AVATAR_GRADIENTS`, so a name is the same gradient everywhere: `DmPanel`, `UserDialog`, `ProfileDialog` (its communities), `GroupPanel`, `InfoPanel`, `ThreadPanel` (the faces), `BotDialog`, `InviteDialog`, `CreateGroupDialog`, `ManageDialog`, `ManageChannels`, `UserGroupDialog`, `ExploreCommunities` (the cards' avatars, not the covers), `NavRail` (the pins), `MemberRow`, `UserChip`, `TypingIndicator`. Each had its own copy, and they differed: the panels' blue, teal, amber and plum were other shades than `Avatar`'s (the chat list, the messages, the conversation header), `TypingIndicator`'s violet ran the other way, and `ManageDialog`, `ManageChannels`, `UserGroupDialog` and `ExploreCommunities` had a third set. The names only they have (rose, slate, sunset) keep their gradients.
- The props that took four of the names take all five (plum added): `ConversationHeader.color`, `ChatListHeader.color`, `MessageGroup.color` (and `MessageGroupItem.color` in `lib/types.ts`), `TypingIndicator.avatarColor`; `GroupPanel`'s `color` and `InfoPanel`'s follow their maps. `meta.json` (those props' types and options, `TypingIndicator.colors`' doc, and the options of `MemberRow`, `UserChip`, `DmPanel`, `UserDialog`, `ActivityRow` and `InfoPanel`'s `color`).
- The app picks every swatch with one function (`app/src/logic/swatch.ts`, over these five names), so an id gets the same one on every screen.
- Not in the design export: to go back to it.

## 2026-11-12 — a suspended user in the chat list (web L6), by hand
- `Avatar`: `suspended`, the face dimmed (0.45) with a small red ban mark (`--icon-ban` in `--status-danger` on a `--card` disc) where the online dot sits, outside the face so it isn't dimmed; no online dot while it's set. The mark grows with the dot on a big avatar.
- `ChatRow`: `suspended` (users only), the avatar's suspended look and a "Suspended" tag after the name (`Pill`, danger tone, sm), so no online dot either. `ChatListPanel` passes its rows' `suspended` on, for the list's DMs and for the search's people.
- `UserDialog` and `DmPanel`: `suspended`, the same tag after the name (`UserDialog`) or under it (`DmPanel`), and no online dot. Their avatars aren't dimmed.
- String `ui.chatRow.suspended` ("Suspended"), used by all three. `meta.json` (`Avatar`, `ChatRow`, `UserDialog`, `DmPanel`: `suspended`).
- Not in the design export: the user's decision (2026-11-12), to go back to it. TODO(design): the dimming, the mark and the tag.

## 2026-11-11 — the composer's popups say they're open (web toasts), by hand
- `MessageComposer`: its popups (the + menu, the mention list, the emoji and GIF picker) carry `data-composer-popup`, so a host can keep its own layers clear of them: the app's toasts and achievement toast, which sit just above the composer, move up above an open one rather than cover it. No prop or look changes.
- Not in the design export: to go back to it.

## 2026-11-12 — a busy Button (web L6, the moderation dialogs), by hand
- `Button`: `busy` (off by default): a call the button started is under way. A spinner in the label's colour (`currentColor`, the icon's size, `oc-spin`) takes the icon's place before the label, the variant's look stays (a disabled busy button keeps the disabled look, with the spinner), and it can't be pressed (`aria-disabled`, `aria-busy`, `cursor: progress`). The app's Suspend user and Freeze confirm dialogs use it on their action while it runs. `meta.json` (`busy`).
- Not in the design export: to go back to it. TODO(design): the export's dialogs swap the label ("Sending…") instead; the design has no busy button.

## 2026-11-12 — a pending toast in the host's toast layer (web L6), by hand
- `lib/toasts.svelte.ts`: `ToastLayer.showPending(toast)` shows a toast for an operation still on its way (`ShownToast.busy`: `UndoToast`'s loader in place of the action and the ×, no time limit; the layer's `action()` and `close()` do nothing while it waits) and returns a `PendingToast`, whose `settle(toast)` puts how it went in its place: the same `id`, so the host's toast changes in place rather than playing in again, with the new toast's own `duration` from then. Settling a pending toast another has replaced does nothing. A host hands it to the components below with `setPendingToastHost` / `getPendingToastHost` (the `PendingToastHost` type), beside `setToastHost`; nothing about `show` changed. Spec'd (`toasts.spec.ts`). The app's platform moderators' unfreeze and un-suspend use it ("Unfreezing Book Club…", then "Book Club unfrozen"). Native's `ToastQueue.showPending` is the same idea for the native toasts. `meta.json` (`UndoToast.busy`'s doc).
- Not in the design export: to go back to it. TODO(design): the design has no pending toast on the web.

## 2026-11-12 — UserDialog tells the host it has gone, and hands off to a moderator's dialog (web L6), by hand
- `UserDialog`: its moderator action and Message played the exit and then called only `moderatorAction.onAction` / `onMessage`, never `onCancel`, so a host whose action didn't close the dialog itself kept it mounted, invisible (`.closing`, `pointer-events: none`) over the page: after Suspend user from the app's user card the card's layer stayed until the next navigation, and a card opened again sat beside it. Both now call `onCancel` after the action, once the exit has played (the 2026-10-23 entry's "closes the dialog" now holds).
- `moderatorAction` takes `handOff` (optional): an action that opens another dialog in this one's place calls `onAction` at once, with no exit (`DialogFlow.handOff`), so the backdrop stays and the host replaces the dialog. The app's Suspend user uses it: the suspend dialog takes the card's place over the same backdrop, with a back arrow to the card. `meta.json` (`moderatorAction`'s type and doc, `onMessage`'s doc).
- Not in the design export: to go back to it.

## 2026-11-12 — the chat list search's Groups tab (web, the user's decision), by hand
- `ChatListPanel`: a fourth search tab, Groups (All results / Chats / People / Groups), with its badge (All's now counts the groups too), and All's Groups section after People: its first 3, headed with its label and total, ending in "+N more groups" that switches to the tab; Groups lists every group found, unheaded. New prop `groups` (`Row[]`: the public groups a search found, rows like `people`'s; filtered by title without `onSearch`). Strings `ui.chatListPanel.searchTabs.groups`, `moreGroups`, and `groupMembers` ("{count} members", for the host's rows' preview line).
- `lib/searchTabs.ts`: `SEARCH_TABS` has `'groups'`, `ALL_TAB_CAPS.groups` is 3, `SearchFound` has `groups`, and `SearchKind` names a tab of one kind of result (spec'd).
- `SegmentedTabs`: a label stays on one line (`white-space: nowrap`): a label too long for an equal share widens its tab, the others giving way, instead of breaking onto a second line inside the plate. With four search tabs "All results" took two lines in the chat list at a 349px panel. Tabs whose labels fit keep their equal widths, as before.
- `meta.json` (`ChatListPanel.groups`); the docs' chat list pattern has sample groups (`patternGroups`).
- Not in the design export, nor in web plan 04 (its search has chats, people and messages): the user asked for public groups back, as the old UI's search had them. TODO(design): the Groups tab, its section and its rows.
- Review of #10477 (2026-11-12, by hand): `SegmentedTabs` never spills out of its bar. One-line labels could add up to more than the bar (four search tabs with two-digit counts below ~330px, a long translated label in a native `sm` bar), and `min-width: auto` kept every tab at its full label. Now a bar too narrow for every label at its full width is `tight` (measured from the labels' full widths, the counts and the dots: `lib/tabsFit.ts`, spec'd), and its tabs shrink with their content (`flex: 1 1 auto; min-width: 0`), a label ending in an ellipsis (`padding-block` keeps its descenders under the clip); counts and dots don't shrink. A bar whose labels fit draws as before: equal tabs, a long label widening its own. `ChatListPanel`: the list's sections derived is `listSections` (it was `groups`, which the new prop's name now has to itself) and the search's is `resultSections`; no prop changes.

## 2026-11-11 — sign-up's terms as a notice again, not a checkbox, by hand, at the user's request
- `AuthDialog`: the sign-up form's "I agree to the terms and conditions" checkbox (2026-10-21, above) is gone; under the fields it says "By creating an account you agree to the terms and conditions." (the link as before), and Continue no longer waits for a tick. Sending the form is the agreement: `SignupDetails.termsAccepted` is typed `true` and always sent, and the app passes it on to the sign-up as the old trees pass their ticked box. String `ui.authDialog.termsAgree` becomes `termsNotice`. The export's own specs no longer tick the box, and `Landing.spec` checks that sign-up sends `termsAccepted: true`. No `meta.json` change (`onSignup`'s type is unchanged).
- Back to the design export, which had this line before 2026-10-21.

## 2026-11-11 — Banner's action takes the keyboard, and Banner can be dismissed (web 10b), by hand
- `Banner`: its action (a `role="button"` span) did nothing on Enter or Space; now both press it, as on a button (`RoundIconButton`'s way). No look changes.
- `Banner`: `onDismiss` (optional): a ghost `IconButton` × ("Dismiss", `ui.common.dismiss`) at the end of the bar, which calls it; pulled into the bar's padding, so the bar keeps its height. Without it the bar is as before. The app's layout switch banner (web 10b, `shell/LayoutSwitchBanner`) uses both, where it drew its own × beside the bar on a second card. `meta.json` (`onDismiss`).
- Not in the design export: to go back to it. TODO(design): the export's Banner has no dismiss.

## 2026-11-16 — a call with no length (web 5a), by hand
- `CallEvent`: an ended call's line under its title was its `duration`, " · ", then its `time`, so a call with no length read " · 10:00". The parts that are there are joined, so it reads "10:00". No props changed. The app's call events (web 5a) show a call that never said it ended, but isn't in progress any more, with no length.
- Not in the design export: to go back to it.

## 2026-11-16 — IconButton can be pressed from the keyboard, by hand
- `IconButton`: a `role="button"` div that only listened for clicks, so Tab reached it but Enter and Space did nothing. It now presses on Enter and Space, as `RoundIconButton` and `Banner`'s action do. That reaches every icon button, the `Banner`'s × among them. No props changed.

## 2026-11-16 — a settings value in the accent where it's changed (native N7), by hand
- `SettingsLink` and `SettingsValue`: `accent` (off by default): the value at the end in `--accent-bright`, for a setting changed from its default (native plan 11, Permissions: "role on the right (accent when changed)"). The app's group Permissions page uses it on each role. No other look changes. `meta.json` (`accent` on both).
- Not in the design export: the native prototype draws it inline. TODO(design): the accent's shade.

## 2026-11-16 — a message's tips (web 5a), by hand
- `ReactionChips`: `tips` (`Tip[]`: `amount`, `symbol`, `logo` as a CSS background, `mine`, `label`), a chip per token before the reactions, in the reactions' chip look with the token's logo (14px) before the amount; the viewer's own marked as their own reactions are (`mine`), who tipped as its tooltip (`label`). Not a button, never folded into "+N". The row shows with tips alone.
- `ChatBubble`: `tips`, passed to its chips; `MessageGroup` passes a message's `tips` (`GroupMessage.tips`, `lib/types.ts`) to the chips under the kinds that don't draw their own, and shows them with tips alone. `meta.json` (`ReactionChips.tips`, `ChatBubble.tips`).
- Not in the design export: the app shows the tips a message got (web 5a), as the old trees' tip thumbnails do. To go back to it. TODO(design): the tip chip.

## 2026-11-16 — a link's video player (web 5a), by hand
- New `PlayerCard`: a link's video player (a Twitch stream, video or clip) as the old trees' `TwitchPlayer` showed it: a 16:9 poster (the link's image, a play button, the title over a shade, the site's `logo`) that loads the player (`src`, an iframe with `allow="autoplay; fullscreen"`) only when clicked, as the player starts as it loads, and goes back to the poster whenever it can't show; where it can't play (no `src`, or narrower than `minWidth`, 400 for Twitch) a row linking to the site (`href`, http(s) only) with `watchLabel`. Measures its width with a 534px sizer that gives way to a narrower bubble. Strings `ui.playerCard.play`, `ui.playerCard.watch`. Nothing lies over the player.
- `ChatBubble`: `players` (`PlayerCard`'s props without `side`), before the link cards, which makes the bubble carded and 542px wide (the player's 534px plus the inset). `meta.json` (`PlayerCard`, `ChatBubble.players`).
- Not in the design export: the app plays a Twitch link in its message (web 5a), as the old trees did. To go back to it. TODO(design): the player's poster and link row.

## 2026-11-16 — proposals in MessageGroup (web 5a), by hand
- `lib/types.ts`: `GroupMessage` takes `{ kind: 'proposal' }` with `ProposalMessage`'s props, and `MessageGroup` renders it (with its reactions and thread under it, as the other kinds).
- `ProposalMessage`: its type prop is `topic` (it was `kind`, which a message's kind takes in the union); `state` can also be `adopted` (decided, not yet executed: "Adopted", good) or `failed` (adopted, but its execution failed: "Failed", bad; new string `ui.proposalMessage.failed`); a host that passes `myVote` (null for none) owns the vote, and the card remembers a vote cast here only when it's left out (it remembered one whatever `myVote` was, so a vote that failed still read "You voted to adopt"); Adopt, Reject and Proposal details press on Enter and Space. `meta.json` (`topic`, `state`, `myVote`'s doc), the docs' sample (`topic`).
- Not in the design export: to go back to it.

## 2026-11-17 — ConversationHeader's call buttons follow what the chat offers, by hand
- `ConversationHeader`: the voice call button shows only with `onVoiceCall`, so a chat that offers one call (a broadcast, or joining the call going on) shows one button. A channel shows the call buttons too, where it hid them, since channels have calls; the host's `showCall` decides. New `callIcon` (`'video' | 'phone'`, default `'video'`): a phone for joining a voice call. `meta.json` (`callIcon`, `onVoiceCall`'s doc). Used by the app's conversation header (web 7b, #10125).
- Not in the design export: to go back to it.

## 2026-11-17 — CallPanel picks the microphone, speaker and camera, by hand
- `CallPanel`: `devices` (`CallDevices`: `mics`, `speakers`, `cameras`, and the `mic`, `speaker` and `camera` in use) and `onSelectDevice(kind, id)`. A small chevron on Mute opens a menu of microphones and speakers above the control bar, and one on Camera a menu of cameras, each only where there's more than one; the one in use is ticked. Esc or a click outside closes it. Strings `ui.callPanel.microphone`, `speaker`, `camera`, `cameras`, `audioDevices`. `meta.json` (`devices`, `onSelectDevice`). Used by the app's call view (web 7b, #10125), which had lost the device choice the old prebuilt call gave.
- Not in the design export: TODO(design), after the native design's Audio output menu (`plan/native/09-calls.md`).

## 2026-11-17 — CallPanel's broadcast controls, by hand
- `CallPanel`: `speak` (`'ask' | 'asked'`) and `onAskToSpeak`: a broadcast's viewer, who can't send their microphone or camera, gets Ask to speak in place of Mute, Camera and Share (pressed once asked). `requests` (`CallSpeakRequest[]`: `id`, `name`, `initial`, `grad`), `onApprove(id)` and `onReject(id)`: the host's requests to speak as cards under the top bar, each with Not now and Let them speak. Strings `ui.callPanel.askToSpeak`, `askedToSpeak`, `requests`, `wantsToSpeak`, `approve`, `reject`. `meta.json` (the five props). Used by the app's call view (web 7b, #10125), for the broadcasts the old prebuilt call handled.
- Not in the design export: TODO(design), the minimal controls agreed for broadcasts until there's a design.

## 2026-11-17 — RoundIconButton's accept variant, by hand
- `RoundIconButton`: `variant="accept"`, white on `--status-online`, for answering a call: the accent `on` read as a second red button beside Decline. `meta.json` (`variant`'s options). Used by the app's incoming call card (web 7b, #10125).
- Not in the design export: TODO(design), no design has an incoming call.

## 2026-11-17 — CallPanel's voice calls have no floating camera tile, by hand
- `CallPanel`: with `media="voice"` your own floating tile (the picture-in-picture camera of 1:1 and 3-person video calls) is gone; you're an avatar tile in the grid beside the others, as a 4+ call lays out. A voice call never has a camera to show there. No props changed. Used by the app's call view (web 7b, #10125).
- Not in the design export: the native design's voice call is centred avatars (`plan/native/09-calls.md`); the web design draws voice and video alike.

## 2026-11-17 — call avatars show the person's picture, by hand
- `VideoTile`: `avatarUrl` (optional): the person's picture in the avatar circle, the letter without it or if it fails to load. `CallPanel`: `avatarUrl` on `CallPerson`, `self` and `CallSpeakRequest`, passed to its tiles and drawn the same way in the share strip, your floating tile and the request cards. `meta.json` (`VideoTile.avatarUrl`; `people`, `self`, `requests` docs). Used by the app's call view (web 7b, #10125), which had shown everyone's letter even where they have a picture.
- Not in the design export: the export's call tiles draw letters only.

## 2026-11-18 — MiniCall's camera, Ask to speak and requests to speak; SpeakRequests, by hand
- `MiniCall`: `camera` + `onToggleCamera` (the Camera button, hidden without it, as for a voice call); `speak` + `onAskToSpeak` (a broadcast viewer's Ask to speak in place of mute, as `CallPanel`); `requests` + `onApprove` / `onReject` (the host's requests to speak, under the controls); `joining` (says so in place of the timer, no media controls yet); `selfStream` and `people[].stream` / `avatarUrl` (the lead's live feed or picture, the user's camera in its corner, where the export drew grey placeholders). The avatar stack shows people's pictures. `meta.json` (`MiniCall` props). Used by the app's minimised call (web 7c, #10126).
- `SpeakRequests` (new): `CallPanel`'s request cards moved out so `MiniCall` shows the same ones. `CallPanel` keeps their place under the top bar. `meta.json` (new entry).
- `lib/behaviours/stream`: the `srcObject` action `VideoTile` had, shared with `MiniCall`.
- Not in the design export: the design's minimised call has mute, Back to call and Leave only.

## 2026-11-18 — SnapFloat's six spots, by hand
- `SnapFloat`: `sides` (optional): six spots, the corners and the sides' midpoints, with no top or bottom centre; a drop in the middle third goes to the nearer side. `meta.json` (`sides`). Used by the native call screen's floating camera and the minimised call (N14, #10382), which the native design snaps to six spots.

## 2026-11-18 — NativePageHeader's live call button, by hand
- `NativePageHeader`: an action can be `live` (`NativeHeaderAction.live`): green on a green tint, pulsing three times, for the header's call button that joins a call going on in the chat (native plan 09, 2026-11-10, which replaced the strip under the header). Used by the native conversation (N14, #10382).

## 2026-11-16 — a video reply's thumbnail has a play glyph (web 5c), by hand
- `ComposerContext.thumbVideo` (optional): the reply strip's `thumb` is a video's first frame, so a small play glyph sits over it, as on the media tray's video tiles and the old trees' reply strips. Without it the thumbnail is as before. The app now passes a reply's picture as `thumb` (a photo, a video's first frame, a GIF, a meme). No component props changed (`ComposerContext` is a type), so no `meta.json` change.
- Not in the design export: to go back to it. TODO(design): the export's thumbnail has no video glyph.

## 2026-11-16 — MessageComposer's GIF tab shows the host's results (web 5c), by hand
- `MessageComposer` (and `ComposerBar`, passed through): `gifs` (`ComposerGifs`: `items`, `ComposerGif`s with a key, image, size and title; `status` `idle` / `loading` / `failed`; `notFound` with the query and related terms), `onGifSearch(query)` (as the tab opens or the picker opens on it, a category picked, typing paused for 500ms from 3 characters, emptied, or a related term picked: "" for Trending, else the words or the category's: "reactions", "celebrate", "crypto", "thank you"), `onMoreGifs()` (the grid scrolled near its end, not while a page is loading) and `onPickGif(gif)` (the picker closes). With `onPickGif` the picker has its GIF tab. The tiles are buttons shaped as each GIF is, in the same two-column masonry; a spinner shows while a page loads, "No GIFs found" / "GIFs couldn't load. Check your connection." when there's nothing to show, and "No GIFs for “…”" with the related terms as chips for a search that found none. New strings `ui.messageComposer.gifsNone`, `gifsFailed`, `gifsNoMatch`. Without `gifs` the placeholder tiles and `onGif` are as before (the docs). `meta.json` (the four props on both, `onGif`'s doc).
- Not in the design export: to go back to it. TODO(design): what each category searches for, and the loading, empty, failed and nothing-found states.

## 2026-11-16 — MessageComposer lists bot commands for a "/" (web 5c), by hand
- `MessageComposer` (and `ComposerBar`, passed through): `onCommandQuery(query)` hears the draft's first line while it starts with "/" (a bot command being typed, with any arguments after it), and undefined once it doesn't; `commands` (`ComposerCommand`: key, name, description, bot name, avatar, parameters with `required`; literal text) are listed over the text box in place of the mention list, drawn as it is (↑ ↓, Enter or Tab to pick, Esc to close until the draft changes), each with its parameters as small tags (the required ones filled) and its bot; `onPickCommand(command)` resolves true when the command went (the draft is emptied) or false (the draft stays, the list closed until it changes). While a pick waits (the host asking for arguments), the list stays closed. New string `ui.messageComposer.commands`. `meta.json` (the three props on both).
- Not in the design export: to go back to it. TODO(design): the design has no bot command list.

## 2026-11-19 — web GIFs as big as photos; the picker is emoji only without GIFs (web 5c), by hand
- `MediaMessage`: a GIF is capped as a photo is (360 × 420), where since 2026-11-08 every host had native's three quarters (180 × 315). `compactGif` keeps native's, by choice; `MessageGroup`'s `compactGifs` passes it to every media message, and the native tree's groups set it (the conversation, message info, pinned messages). `meta.json` (both).
- `MessageComposer`: without a GIF handler (`onGif` / `onPickGif`, none while editing, say) the picker shows its emoji, whatever tab was picked last: it had kept the GIF tab with the docs' placeholder tiles and no tabs to leave it. The tab picked is kept for when GIFs are on offer again. No props changed.
- Not in the design export: to go back to it.

## 2026-11-19 — MessageComposer's GIF tab: a failed load retried, keyboard categories (web 5c review), by hand
- `MessageComposer`: a search whose load failed is asked for again (`onGifSearch`) when it's asked for once more (the picker reopened on the GIF tab, the tab picked, the same category picked). It had been asked once per change, so a failed Trending or category stayed failed until something else was typed. The rule is `asksForGifs` (`lib/gifAsk`). A typed search still waiting for typing to pause is dropped when the picker closes or the Emoji tab is picked. The category chips are buttons (Enter and Space pick them, with a focus ring), where they were spans that took only a click. No props changed.
- Not in the design export: the export's chips are spans.

## 2026-11-19 — MessageComposer: a GIF picked focuses the text box (web 5c), by hand
- `MessageComposer`: picking a GIF (`onPickGif`) closes the picker and focuses the text box (not while a host's panel is in the keyboard's place), so a caption can be typed: the web app now attaches a picked GIF to the draft, sent with Send, rather than sending it at once (the user's decision of 2026-11-19, against web spec 06). `meta.json` (`onPickGif`'s doc). No props changed.

## 2026-11-19 — MessageComposer: the reply / edit card above the attached media (web 5c), by hand
- `MessageComposer`: with a reply or edit card (`context`) and media attached, the card comes first, then the media header and thumbnails, then the text, as the file and builder chips already did; the media had sat above the card. Under the card the thumbnails lose their 6px top inset (the bar's row gap is the space). Alone, either looks as before. Every host (web and native) gets it; native plan 05 places both "above the input" without ordering them. No props changed.
- Not in the design export: the export's markup put the media above the card.

## 2026-11-19 — DurationChips picks by position (web 5c), by hand
- `DurationChips`: `onChange(value, index)` also hears the option's position, and `selectedIndex` (optional) marks the selected option by position in place of `value`, so options with the same text (a bot command's choices can share a name) pick and show the right one. Without `selectedIndex` it's as before. `meta.json` (`selectedIndex`, `onChange`). Used by the bot command dialog's choices.
- Not in the design export: to go back to it.

## 2026-11-19 — links in sent bubbles take the bubble's text colour, underlined, by hand
- The user's rule: a link in a sent bubble, any theme, is the bubble's text colour (`--bubble-text`), underlined, so the underline is what marks it; in a received bubble it stays `--accent-bright`. Until now ChatBubble set no link colour, so the host's markdown links took the page's `a{color:var(--accent)}` (hover `--accent-bright`): accent on the accent bubble when sent.
- One rule: the `message-link` mixin (`styles/_mixins.scss`): semibold (`--weight-semibold`, 600; at first 700, too heavy), underlined (2px offset), `color: var(--msg-link)`, kept on hover, focus and visited. Each message sets `--msg-link` per side (received `--accent-bright`, sent `--bubble-text`), as LinkPreview and PollMessage already did. `LinkPreview`'s inline links use the mixin (its scoped rule already beat the page's `a:hover`, so the one visible change is the weight, 700 to 600); `ChatBubble` sets `--msg-link` on its column and applies the mixin to every `<a>` in the host's `body` (`.bubble .text.body :global(a)`), received ones included (now semibold and underlined, as LinkPreview's). The other message kinds take plain-text captions (no links); PollMessage's own link colour already follows the rule. @user mentions (`<profile-link>`: bold, underlined, the text's colour) and cashtags (a `currentColor` chip) already follow the text: unchanged. Group mentions (`@everyone`, a user group) are `<a>`s in the markdown (`href` `?everyone` / `?usergroup=…`): they now look like @user mentions, the text's colour (the mixin's `$colour`, `inherit`), semibold and underlined, on either side; they had been the page's `--accent`, not underlined. A link inside a spoiler sits in its shadow root, which page CSS can't reach: the app's `spoiler-span` styles its links with `--msg-link` and `--msg-link-weight` (ChatBubble sets `--weight-semibold`), which inherit into it, else the browser's link colour as before. No props changed.
- Native light (`tokens.css`, the light chat's `[data-bubble-sent]`): `--bubble-link` is gone, and the native conversation and pinned screens no longer colour sent links with it; links there are now white and underlined like every other theme, not native plan 04's pale tints (its light-colours table, "Links inside" column: pink #FFD0D9, orange #FFD9BF, blue #D4E5FF, green #C8F5E3). Chosen for consistency; the tints stay as that scope's `--accent-bright`, so going back is one line (`--msg-link:var(--accent-bright)` in that rule). `platform.spec.ts` checks `--bubble-link` is unset.
- Not in the design export.

## 2026-11-19 — ChatRow's preview text as the host renders it, by hand
- `ChatRow`: `previewText` (optional `Snippet<[string]>`): the preview's text as the host renders it, in place of the plain text, as `ChatBubble`'s `body` does for a message. `ChatListPanel`: `previewText`, passed to the chats' rows only: the people and groups a search found keep their plain line (a username, a bot's description, a member count). `meta.json` (both). A link in it is plain text in the row's colour, and a spoiler stays hidden: clicking either opens the chat (`pointer-events: none`). The app passes its `Markdown` (one line), so a latest message's markdown shows as it does in the old trees' rows, not as raw `**` and `_` (web and native chat lists).
- Not in the design export: the export's preview is plain text.
- The host's rendering has no margins of its own in `.preview-text` (`> :global(*) { margin: 0 }`): the app's `Markdown` is a `<p>`, whose browser margins (1em each side) had made the preview line 41.9px and the row 86px, where plain text gives 16.9px and 70px.

## 2026-11-19 — ChitDialog's streak ring fills from milestone to milestone, by hand
- `ChitDialog`: the ring's filled arc is exactly its progress: none at 0 (it drew a fixed 0.15 turn even with no streak, and never more than 0.85), the whole ring at 1. By default the progress runs from the last milestone reached (or 0) to the next: 1 and 2 days are a third and two thirds, 3 is full on the day it's claimed, and once the next claim opens the ring starts on the next segment, empty (3 with the claim open is empty, 4 a quarter of the way to 7), so a claim never empties it. Full from the last milestone on. It had been empty on a milestone and past the last one. New `progress` (optional, 0 to 1; not a finite number falls back to the default, where a NaN had dropped the whole ring) sets it; the app passes `streakRingProgress` from `@client`, which the library's default (`lib/streakRing`) copies. `meta.json` (`progress`). Used by the app's CHIT dialog (web 8d).
- Review: while the ring is full on a milestone day, the heading names it ("3-day milestone reached!", new string `ui.chitDialog.milestoneReached`) in place of "4 days to the 7-day milestone"; once the next claim opens, ring and heading both count towards 7.
- Review: new `claimedToday` (optional, defaults to `!claimable`): whether today's claim has been made, which the ring's default rule and the heading use. With CHIT off nothing is claimable, so `!claimable` had called a milestone reached days ago "reached today", with the ring full; the app passes the claim's own state (`dailyClaim`'s new `claimedToday`). The rule is `claimMadeToday` (`lib/streakRing`). `meta.json` (`claimedToday`).
- Not in the design export: the export's ring drew a minimum arc and emptied on each milestone.

## 2026-11-19 — the details panels name a channel or community, not "group", by hand
- `GroupSettingsDialog`: `noun` takes `'channel'` too (`'group' | 'channel' | 'community'`; a channel behaves as a group, only its words differ). Strings that said "group" now name what it is, by `noun`: `howItWorks` and `factPublic` (the About page's "How this channel works" and "Public: anyone can find and join this channel", which said "group" for a channel), `publicGroup`, `publicHintOn`, `publicHintOff`, `diamondOnly`, `groupName`, `groupPhoto`, `descriptionPlaceholder`, `nameError`, `enableRules` (and its switch's aria-label), `perm.edit`, and the modal's `title`, `thisGroup` and `tabGroup`. `meta.json` (`noun`). The app passes a channel's `noun` (Manage's settings and About pages, web 4b), at the user's request.
- `GroupPanel`: `memberNotes.lapsed`, `memberNotes.blocked`, `perms.edit`, `rulesNote` and `webhooksNote` take `scope`, as its other strings do, where they said "group" for a channel or a community. No props changed.
- Not in the design export: the export says "group" in these places for every kind; to go back to it.

## 2026-11-19 — a reply quote on every kind of message; ReplyQuote, by hand
- `ReplyQuote` (new): `ChatBubble`'s reply quote moved out (`name`, `text`, `sent`, `onOpen`), looking and behaving as before (a button that goes to the quoted message with `onOpen`, Enter / Space too). `tile` shapes it as the first tile of a card in a 4px-inset shell (the shell's top corners above, mirrored with `mirror`, 6px below, 4px over the next tile). `ChatBubble` draws it in place of its own markup; no `ChatBubble` props changed. `meta.json` (new entry).
- `MediaMessage`, `VoiceMessage`, `FileMessage`, `TransferMessage`, `SwapOffer`, `PollMessage`, `PrizeMessage`, `LinkPreview`: `quoteName`, `quoteText` and `onQuote`, as `ChatBubble`'s: the quote at the top of the message, inside its shell (a tile over the media or card; in the voice bubble's padding as in a text bubble's). The tile under it takes 6px top corners. `MessageGroup` passes them through with the rest of the message. `meta.json` (the three props on each).
- Used by the app's conversation (web and native): a reply sent as a photo, video, GIF, voice message, file, transfer, poll, prize or swap showed no quote.
- Not in the design export: the design quotes only in text bubbles. TODO(design): a quote over media and cards.

## 2026-11-20 — @user mentions semibold, as a message's links, by hand
- The app's `<profile-link>` takes its weight from its inline style, now `var(--msg-link-weight, 700)` (one template for both builds: `PROFILE_LINK_TEMPLATE` in the app's `rollup.extras.mjs`, which vite puts in `index.html` and rollup in the production page).
- `global.css`: `body` sets `--msg-link-weight` to semibold, so a mention is semibold wherever the new UIs show message text (bubbles, the chat list's previews, pinned lines, dialogs), as a bubble's links and group mentions are; a spoiler's link (shadow root) reads it too. A bold run (`strong`, `b`, `h1`–`h6`) resets it (`initial`), so a mention there falls back to bold and a spoiler's link to the run's weight: never lighter than the text around it. The old UIs don't load `global.css` and keep bold.
- `ChatBubble`: a link in a bold run keeps the run's weight (`font-weight: inherit`) rather than the message-link mixin's semibold; a group mention (a link in the host's own `strong`) stays semibold. Its `--msg-link-weight` stays, for the component used without `global.css`. No props changed. At the user's request.
- Not in the design export: to go back, drop `--msg-link-weight` from the template's weight (bold everywhere) and the two `global.css` rules.

## 2026-11-19 — a deleted message's popover: who deleted it and when (web and native), by hand
- `ChatBubble`: `deletedBy` (who, as named: "you", "a moderator", a name; the whole line from 2026-11-20, below) and `deletedAt` ("Today at 14:32"). With either, the deleted placeholder is a `<button>` (its send time still inline, its look unchanged) with a popover, `Tooltip`'s inverted label, "Deleted by {name}" over the time, 8px above the placeholder at its start edge (its end edge when `mirror`), linked by `aria-describedby` (kept in the page while hidden). It opens on hover after 400ms (a pointer that hovers), on keyboard focus, and on a tap or click; it closes as the pointer leaves, on blur, Esc, a second tap (or Enter) or a press elsewhere. A mouse click keeps it open (the hover has opened it, or is about to); a long-press (500ms, the host's message menu) changes nothing. Where it wouldn't fit above inside the nearest scroller, it goes under the placeholder. The rules are `lib/deletedPopover` (specced). Without either prop, the placeholder is the plain one as before. New string `ui.chatBubble.deletedBy`. `meta.json` (both props).
- `GroupMessage` (a text message's fields are `ChatBubble`'s) carries them, and `MessageGroup` passes them through as it spreads a message's fields; no change to either.
- `Tooltip`: `detail`, a second line under the label (500 weight, a little faded), and `id`, on the label, for a target's `aria-describedby`. Without them it's as before. `meta.json` (both).
- Not in the design export: from a Claude Design spec of 2026-11-19, to go back to it.

## 2026-11-20 — the deleted message's popover: the host's words, pen taps, closed when it goes (#10553 review), by hand
- `ChatBubble`: `deletedBy` is now the popover's whole first line as the host words it ("Deleted by Alice"), where it had been the name the library put in its own English "Deleted by {name}": a host in another language filled the name in its own words ("dir", "вами"), so the line mixed languages. `ui.chatBubble.deletedBy` is gone. `meta.json` (`deletedBy`).
- `ChatBubble`: only a pointer that hovers in opens the popover on its rest and closes it as it leaves: a mouse, or a pen above the screen (no buttons as it enters). A pen that can't hover enters and leaves with its tap, which had opened the popover with its click and closed it at once with its leave; it's now a tap, as a touch is. The rule is `hoversIn` (`lib/deletedPopover`, specced).
- `ChatBubble`: the popover closes when its placeholder goes (the message revealed or undeleted, its info gone), so it doesn't come back open, and its document listeners go with it. No props changed for either.
- Not in the design export.

## 2026-11-20 — a deleted message's popover over its neighbours; its hover bar beside it, by hand
- `MessageGroup` / `ChatBubble`: an open deleted-message popover painted under the message before it. Each group is its own stacking context (`.group`: `position: relative; z-index: 0`), and a chat list laid out newest first (VirtualChatList, column-reverse) puts the earlier message later in the document, so it painted over the popover reaching into it. `ChatBubble` marks its placeholder `data-oc-popover-open` while the popover is open, and the group holding it comes forward (`.group:has([data-oc-popover-open])`, `z-index: 3`), past a raised group's hover bar (1) and the hosts' sticky date pills (1 on the web, 2 native), under dialogs and toasts. No props changed.
- `MessageGroup`: a deleted message's hover bar sits beside its placeholder, 8px past its end (its start when mirrored), centred on it, where it had sat over the short bubble's start, above its top edge: in the bubble's middle and under its popover. Inside the bubble's height and past its edge, it meets neither the bubble nor the popover (8px above or below it). The pointer keeps the bar showing across the gap to it. Scoped to deleted placeholders: every other message keeps web 05's placement (over the bubble, at its end where it's wide enough, else its start). It's flat, with no drop shadow (the user's request): `.bar.beside` keeps only the 1px `--line-2` ring every bar has, which with its `--surface-3` background stands it off the page in light and dark. Every other bar keeps its shadow. The rules are `lib/hoverBar` (`barPlacement`, `overBubble`, specced). No props changed.
- Not in the design export.

## 2026-11-20 — a revealed deleted message: a bin with who deleted it and when; read-only reactions; DeletedPopover, by hand
- `DeletedPopover` (new): the deleted message's "who deleted it and when" moved out of `ChatBubble` (same rules, same layering hook, `data-oc-popover-open`), wrapping what it marks. `placeholder` is the deleted placeholder as before (its look moved with it; without who or when it's the plain placeholder); `mark` is a revealed message's bin, `label` its accessible name, its popover placed on the page (`position: fixed`, its end edge at the bin's, above it or under it where it wouldn't fit), so a media message's clipped corners don't clip it, and closed as the page scrolls. `meta.json` (new entry).
- `ChatBubble`: `revealed` (a deleted message's content shown): a bin in the ticks' place on either side, the old desktop's, opening `deletedBy` / `deletedAt` in its popover. The spacer's copy of the stamp keeps a plain bin for its room. New string `ui.chatBubble.deletedMark` ("Deleted message"). `meta.json` (`revealed`).
- `MediaMessage`: `revealed`, `deletedBy`, `deletedAt`, as `ChatBubble`'s (the bin white on the media's own chip). `meta.json` (the three). Other kinds (voice, file, transfer, swap, poll, prize, proposal, link) take no `revealed` yet: #10803.
- `MessageGroup` / `GroupMessage`: `revealed` (a deleted message revealed) puts its hover bar beside its bubble, as a deleted placeholder's (flat, 8px past its end, centred, clear of the bubble and the bin's popover; `barBeside` in `lib/hoverBar`, specced), and `barNote` (resource key or literal text) is a short note in the bar before its ⋯, plain muted text in the toolbar, not a button: the app passes "Deleted" for a revealed message (the user's request). Every other message's bar is as it was. No component props changed (`GroupMessage` fields).
- `ReactionChips`: without `onToggle` the chips are shown read only (not buttons, a default cursor), where they had been buttons that did nothing. `MessageGroup` passes `onToggle` (and `ChatBubble`'s `onToggleReaction`) only with its `onReact`, so a message offering no reactions (a revealed one, a read-only chat's, a pinned or info screen's) shows its own read only. No props changed.
- Not in the design export.

## 2026-11-20 — OfflineStrip: the app's offline notice across the top (#10564), by hand
- `OfflineStrip` (new): a slim full-width notice for the app being offline, the offline `Banner`'s tone and icon (`--status-chit` / `--status-chit-soft` over `--surface-1`, `--icon-offline`), its text centred and wrapping to a second line rather than losing its end (at least 28px, `--text-sm` medium). Its height is the host's `--offline-strip` (0 closed), which the host sets on the root from the bindable `height` (the strip's height open) and keeps its frame clear of. The component registers `--offline-strip` as a `<length>` (`@property`) and transitions it on `<html>` over 0.2s (`--ease-out`; none with reduced motion), so the strip and the host's frame open and close together. The host positions it. Its `role="status"` text is always in the page, set only while `shown`, so screen readers announce it. Used by the native shell (under the status bar, its screens' `--safe-top` moved down) and the web app (above the whole app, its frame moved down). `meta.json` (new entry).
- Not in the design export: no design has an offline indicator (#11006, TODO(design)).

## 2026-11-21 — one-line labels no longer clip descenders and accents, by hand
- Cause: a label cut with an ellipsis (`truncate`: `overflow: hidden`) clips at its padding box, which is its line box; at `line-height: 1` (1.1) that is shorter than Plus Jakarta Sans' glyphs (about 1.3), so the bottom of g / p / y (about 1px at 13.5px) and the top of accents (ą, ế, Ś: up to 2px) were cut off. Seen on every `Button` (the ghost "Sign out").
- New mixin `glyph-room($room: 0.25em)` (`styles/_mixins.scss`): `padding-block: $room` grows the clip box, `margin-block: -$room` takes it back, so the element's size in the layout, its text's position and the button's height don't change (checked: every docs element's content and margin box the same before and after, light mode pixel diff only at the uncovered glyph tails).
- Applied to the one-line clipped text set at line-height 1–1.1: `Button` `.label`, `AmountCard` `.shown`, `CallEvent` `.title` / `.sub`, `ChatPicker` `.chat-name`, `DialogShell` `.title` (every dialog's title), `Field` `.placeholder`, `ListSectionLabel` `.label`, `MessageComposer` `.chip-meta`, `MessageGroup` (sender name), `PageHeader` `.title`, `ThreadLink` `.thread-meta`, `TransactionRow` `.sub-text`; features `CallPanel` `.top-title`, `DiamondContent` `.address`, `JoinGateDialog` `.address-text`, `LeaderboardDialog` `.name`, `MiniCall` `.title`, `NavRail` `.label` / `.heading-label` / `.profile-name` / `.profile-handle`, `ProfileDialog` `.kv-id` / `.current-id` / `.kv-value.mono`, `ThreadList` `.scope` / `.group-name`, `ThreadPanel` `.chat`, `VideoTile` `.label`. Native kit buttons are the library `Button`. No props changed.
- The room must not be clipped again by a parent: `NavRail`'s `.profile-text` no longer has `overflow: hidden` (each line truncates itself; with it, a name's accent and a handle's g/j/q stayed cut). `MessageGroup`'s sender name truncates in a new inner `.name-text` (`pointer-events: none`) that carries the room, so the name's own box, its hit target (a button with `onSenderClick`), focus ring and the rect a profile popover anchors to stay one line tall (11.5px) and clicks just above or below it don't land on it.
- Left: labels at line-height 1.2 keep descenders but can lose up to 1px off an accented capital or a Vietnamese stacked accent.

## 2026-11-21 — a name still loading: Skeleton's shimmer (#10563), by hand
- `SkeletonText` (new): a piece of text still loading (a user's name): Skeleton's shimmer as a short bar on the text's line (Skeleton's first line: 11px high, 6px corners; `width`, default 132px, shrinking with its line down to 48px; the line's height kept, so nothing moves as the text comes in). The bar is `aria-hidden`; it reads `label` in the text's place, visually hidden (default `ui.common.loading`, "Loading…"). Exported from `lib/index.ts`; `meta.json` (new entry); a demo under Skeleton in the docs.
- `Avatar`: `loading` (optional, default false): whose face it is isn't known yet. Skeleton's shimmer in place of the swatch, with no image, online dot or suspended mark. `meta.json` (`loading`).
- `ChatRow`: `titleLoading` (optional, default false): the title (a DM's user's name) is still being fetched: `SkeletonText` in its place, `Avatar`'s `loading`, and no Suspended tag. `ChatListPanel` passes it through on its rows. `meta.json` (`titleLoading`).
- `ConversationHeader`: `titleLoading`, as `ChatRow`'s, for the name and the avatar. `NativePageHeader`: `titleLoading`, `SkeletonText` in the title's place (the host passes `Avatar`'s `loading` in its avatar snippet). `meta.json` (both).
- All of it is Skeleton's shimmer (`--skeleton-base` / `--skeleton-sheen`, keyframes `oc-shimmer`, stopped under reduced motion by `tokens.css`).
- Used by the app (web and native): the first chat list can now show before every user it names has loaded. A DM whose user was still on the way showed "Unknown User" with its swatch until they arrived, in the chat list and the open chat's header.
- Not in the design export: the export has no loading name.

## 2026-11-21 — Spinner: `delay`, by hand
- `Spinner`: `delay` (optional, default 0, ms): it stays hidden that long, then fades in (220ms, `ease-out`), as `Skeleton`'s `delay` (CSS `animation-delay`, no timer, its space kept so nothing moves). The keyframes also take `visibility` from hidden to visible, so during the delay it is out of the accessibility tree and its `role="status"` isn't announced; after it, it is as before. Under reduced motion it just appears after the delay. `meta.json` (`delay`).
- Used by the app (web and native) at start-up (the gate before the identity and chats are ready) and while a screen's chunk loads, with `delay={1000}`: a normal start shows only the app's background, and a spinner only if it takes longer than a second. The failed (Retry) state still shows at once.
- Not in the design export: the export's spinner has no delay.

## 2026-11-22 — ChatRow: an unsent latest message's status, by hand
- `ChatRow`: `previewIcon` takes `clock` (the user's latest message, still on its way or waiting for the connection: the bubble's sending clock) and `failed` (theirs, not delivered: the `failed` icon in `--status-danger`, as ChatBubble's "Not delivered"). Both are read out (`ui.chatRow.sending`, `ui.chatRow.notDelivered`), as `forward` is. No prop change (`previewIcon` was a free icon name), so `meta.json` is as it was.
- Used by the app (web and native): a chat list row shows the user's unsent latest message, "You: …" with its status, when it's newer than the chat's latest (#10591).
- Not in the design export: the export has no unsent preview. TODO(design): review the failed look (a red mark before the preview, no "Not delivered" text in the row).

## 2026-11-23 — the web's text scale (L4, #10139), by hand
- `tokens.css`: comment only. The `--text-*` sizes already follow `--text-scale` (2026-11-04, for the native tree); the web tree now sets it too, on `<html>` while it's mounted, from the app's font size setting (Profile's), and removes it when it unmounts. No token changed.
- `ChatRow`: the preview and typing lines' `12.5px` and `'Plus Jakarta Sans', sans-serif` are now `var(--text-md)` (12.5px) and `var(--font-sans)`, so the chat list's previews follow the scale with the rest of the row. Same size and face at the default scale.
- `ProfileDialog`: with a host (`onAppearance`), the Interface size sample bubbles are `var(--text-base)` (13.5px) rather than a fixed `13.5px`, so they show the size the host's scale gives. Without a host (the docs) they scale by the design's own factors, as before.
- Left (#10794): the components whose text is a px size rather than a token don't follow the scale (28 in `lib/components`, 26 in `features/components`); each can move onto a token or `text-size($px)`.
- Docs: the Foundations page's `--text-scale` note and `text-size()`'s comment say both trees set the scale, on `<html>`.
- Not in the design export: the export doesn't scale text.

## 2026-11-23 — DailyResultMessage: a daily puzzle result in a chat; ChatPicker `onBack` (#10236), by hand
- `DailyResultMessage` (new): a daily puzzle result shared into a chat, on `TransferMessage`'s card and shell (the same corners, mirroring, reply quote, caption and stamp): its title ("The Daily #12") and subtitle (the game and tier, small caps), the puzzle's grid in a 132px square (`preview`, a snippet the host draws: the app's game pictograms), beside it its stats (`stats`: value over label, `mono` for tabular figures) and whether they were checked (`verification`: nothing while `pending`, "Verified" with `circle-check` in `--status-online` on a received bubble, "Unverified" with `info`, the stats at half opacity). `note` in place of Play ("needs a newer app"); `playLabel` with `onPlay` a row button under the card, as Transfer's "View transaction". Its words are the host's (resource keys or literal text); new strings `ui.dailyResultMessage.verified` / `.unverified` for its defaults. Exported from `lib/index.ts`; `meta.json` (new entry).
- `GroupMessage` / `MessageGroup`: the `daily_result` kind renders it, with the group's `side`, `lastInGroup` and `mirror`, as the other cards.
- `ChatPicker`: `onBack` (optional), passed to `DialogShell`: a back arrow in the header to the dialog it took the place of (the app's puzzle dialog, sharing its result). Without it, as before. `meta.json` (`onBack`).
- Used by the app: web's conversation (with Play) and native's (no Play; its pinned messages and message info without the grid), and web's share from the puzzle dialog.
- Not in the design export: the design has no result card (the old trees' `DailyResultContent`). TODO(design): ask for one (#10654).

## 2026-11-23 — tipping again from a tip chip (web 5b, #10117), by hand
- `ReactionChips`: a `Tip` takes an `id` (the host's id for its token), and `onTip(id)`: with both, the tip chip is a button (Enter and Space press it; a pointer and a hover, as the reaction chips have) that tips again in that token. Without either it's shown only, as before.
- `ChatBubble`: `onTip`, passed to its chips. `MessageGroup`: `onTip(index, id)`, for the bubbles and for the chips under the kinds that don't draw their own. `meta.json` (`ReactionChips.onTip`, `ChatBubble.onTip`, `MessageGroup.onTip`).
- Used by the app: the reader tips again in a chip's token, as the old trees' tip thumbnails did, wherever the message offers Tip (never on their own message, nor in an app store build).
- Not in the design export: the export has no tips (2026-11-16). TODO(design): the tip chip, and the app's tip dialog (on `DialogShell`).

## 2026-11-23 — the wallet's figures in `lib/wallet`, for the native wallet (N10a #10377), by hand
- `lib/wallet` (specced): what `WalletPanel` and `WalletMain` worked out inline, moved out so the native Wallet tab (the app's `src/native`) shows the same figures: the holdings (`walletHoldings`: owned, listed, small balances, their total, the minimum), the display currency (`currencyRates`, `displayCurrencies`, `nextCurrency`), the formats (`formatMoney`, `formatPrice`, `formatUnitPrice`, `formatHolding`, `formatSmallHolding`, `formatTokenAmount`, `formatShare`, `shareOf`, `VEILED`), the token page's buttons and menu (`tokenPageActions`, `tokenMenuFlows`), and the activity's days, buckets, filter tabs and signs (`activityDay`, `activityTime`, `groupByDay`, `ACTIVITY_KIND_INDEX`, `inActivityFilter`, `activityAmount`). Both components call them; their output is unchanged (their specs pass as they were). New only: `formatUnitPrice` (a price in the display currency) and `nextCurrency`.
- `lib/types`: `WalletPanelSettings` (was `WalletPanel`'s) and `WalletActivity` (was `WalletMain`'s) moved here; both components still export them under the same names.
- `lib/avatarGradients` (new): `AVATAR_GRADIENTS` moved out of `Avatar`'s module script, so a plain module can read it (the app's shared wallet logic colours a token by its ledger's swatch); `Avatar` still exports it.
- `NativePageHeader`: `titleTag` (optional), a pill right after the title (a token page's price), as `PageHeader`'s, in the native header's sizes (22px, mono 12px, `--overlay-2`, `--ink-3`). Without it, the title is as before. `meta.json` (`titleTag`).
- `NativePageHeader` (2026-11-24, from testing on Android): `size="lg"`'s title row is at least a touch target tall (`--touch-target`, 44/48px), with or without buttons beside it, as every row in the prototype carries its icons. A tab root without header buttons (the Wallet tab) had a 24px row, its title 12px higher than Chats' and crowding what's under it; now every root's title sits at the same height. Roots with buttons are unchanged. No props changed.
- Not in the design export.

## 2026-11-23 — the activity feed's rules out of ActivityPanel, for the native Activity tab (native N13), by hand
- `lib/activityFeed.svelte.ts` (new, specced): what `ActivityPanel` decided inline, unchanged: the `ActivityItem` type (moved here; `ActivityPanel` re-exports it, so `features/index.ts` and its importers are as they were), the All / Mentions / Payments tabs (`ACTIVITY_TABS`, `ACTIVITY_TAB_LABELS`, `activityTabItems`), each tab's unread badge (`activityTabCounts`, null where there's none), a day heading's place (`startsDay`), and `ActivityReadMarks`, the marks that show at once and roll back with `failed` when the host rejects (`open` and `markAll` now return a promise that settles with the mark). In `lib/` so the app's `logic/` may import the item's type.
- `ActivityPanel`: uses it; its look and behaviour are as they were. No props changed, so `meta.json` is as it was.
- Used by the app: the web feed (through `ActivityPanel`) and the native Activity tab, which lays the same rules out in the native design (plan 16: Mark all read fades rather than going, the compact tabs, the mono caps day headings) with `ActivityRow`, `SegmentedTabs` and `NativePageHeader`.
- Not in the design export: the export builds the feed inline in `ActivityPanel` and in `NativeApp.svelte`.

## 2026-11-23 — ThreadList: `header`, by hand
- `ThreadList`: `header` (optional, default true): the list's own header (back, title, scope). False leaves it out, for a host with a header of its own. `meta.json` (`header`).
- Used by the native app (N8a): the threads list is a pushed screen under the native page header (its back is the platform's, the title "Threads" over the community's name), with the list's filter and groups as they are.
- Not in the design export: the prototype's native threads list is drawn inline, not with ThreadList.
- 2026-11-24, from testing on Android: `channelHeads` (optional, default false): the groups are a community's channels, each headed "#name" as channel names are written elsewhere (not upper-cased), without the group's mark or its count of threads. The native list of a community's threads sets it; the web's list doesn't (its groups keep their marks). `meta.json` (`channelHeads`).

## 2026-11-23 — the activity feed: the person's picture, a tip's tips (web L3), by hand
- `lib/activityFeed.svelte.ts`: `ActivityItem` takes `avatarUrl` (the person's picture over `color`), `tips` (`ActivityTip`, `ReactionChips`' `Tip`: a chip per token). `foldTips` keeps a row's first four tips and counts the rest. Specced.
- `ActivityPanel`: each row's `avatarUrl` and `tips` passed on. No props changed, so its `meta.json` entry is as it was.
- `ActivityRow`: `avatarUrl` (to `Avatar`'s `url`, the swatch under it) and `tips`: before the reactions, a chip per token as `ReactionChips`' tip chip (the token's logo and the total, who tipped as its tooltip; not a button), the first four then "+N", wrapping rather than widening the row; its text is `--text-sm`, so it follows the font size setting (L4), and the chip grows with it (`min-height`). `meta.json` (both).
- Used by the app: the web feed and the native Activity tab (which passes `avatarUrl` and `tips` to its `ActivityRow`s).
- 2026-11-24, the user's decision: no Polls tab. A Polls tab after Payments (`ACTIVITY_PANEL_TABS`, the type `poll`, `ui.activityPanel.tabPolls` / `noPolls` / `noPollsBody`) was in this change's first version and is gone before it merged: the tabs are All / Mentions / Payments on the web and native alike (`ACTIVITY_TABS`, as before), and a poll vote, with no type, is under All only. Why: poll votes are low-signal and rare, four tabs are tight on a phone, and the web and native should have the same feed; the issue's "poll votes' tab" came from its text, not a design decision.
- Not in the design export: its feed has no poll votes, pictures or tips.

## 2026-11-25 — MessageGroup: the host's own message kinds (`customContent`), by hand
- `lib/types`: `GroupMessage` takes a new kind, `CustomGroupMessage` (`kind: 'custom'`): `customKind` (which of the host's snippets draws it), `fallback` (plain text shown in a text bubble where the host has none) and the reply quote fields the other kinds have. Everything else a message carries (id, time, reactions, tips, its thread, `menu`, `swipeLeft` …) is `GroupMessageBase`'s, as for any kind.
- `MessageGroup`: `customContent` (optional, `Record<string, Snippet<[index: number]>>`, keyed by `customKind`): a custom message is drawn by its snippet, given the message's index, full width in the column up to 560px, under its reply quote if it has one; its reactions, tips and thread link under it, its hover bar and menu, as for the other kinds that aren't text. With no snippet for its kind it's a text bubble with `fallback`. The library knows nothing of what the kinds are. `meta.json` (`customContent`).
- Used by the app (web L6c): the moderation channel's report cards (`moderation_report_content`, `reported_message_content`), which the app draws itself; the native conversation passes none, so it shows their words as before.
- Not in the design export: the export has no way to hand MessageGroup a kind of the host's.
## 2026-11-24 — ChatListHeader: the community's picture, by hand
- `ChatListHeader`: `avatarUrl` (optional), the community's picture over its `color` swatch, as the header's comment says it shows ("the community's avatar"); it drew the swatch only, so the web's chat list never showed a community's picture. `ChatListPanel`: `headerAvatarUrl`, passed to it. Without them, as before. `meta.json` (both).
- Used by the app: the web's chat list passes the community's `avatar.blobUrl` (none: the swatch, as everywhere on the web).
- Not in the design export: its header draws a swatch for its sample community.
## 2026-11-24 — Toggle: a white thumb when off, by hand
- `Toggle`: the off thumb is white (with a small shadow) as the on one is, on a stronger track (`--overlay-3`, was `--overlay-2`). Its grey (`--ink-4`) off thumb read as a disabled switch on the device (native N7, Access gates, from testing on Android). Disabled is unchanged (the whole switch at 0.4). No props changed, so `meta.json` is as it was.
- Used everywhere the library's switch is: the web and the native settings rows (`SettingsSwitch`).
- Not in the design export: the export draws the off thumb grey. TODO(design): confirm the off state.

## 2026-11-25 — SettingsLink: a quiet value, by hand
- `SettingsLink`: `quiet` (optional, default false), the value in `--ink-4` rather than `--ink-2`, for a row that holds nothing set (None, Off, Default). `meta.json` (`quiet`).
- Used by the app: the native community details' Manage rows (the user's design prompt: "`--ink-2` when set, `--ink-4` for None/Off/Default").
- Not in the design export.

## 2026-11-25 — settings rows for the native Access gates page, by hand
- `SettingsSwitch`: `icon` (optional), an icons.js name before the label, 19px, `--ink-3`, in `--accent` while the switch is on.
- `SettingsLink`: `iconAccent` (optional, default false), the icon in `--accent`; `helpSummary` (optional, default false), the help as a one-line summary in `--ink-2`, clipped, rather than a description; `disabled` (optional, default false), the row at 0.45 and not pressable.
- `SettingsValue`: `icon` and `disabled`, handed to its `SettingsLink`.
- `meta.json` updated for all three.
- Used by the app: the native Access gates page (groups, channels and communities), to match the design's gate rows (an icon in the accent while the gate is on, what the gate is under its name, or for a gate with setup that's on, a summary of its entries, with On / Off) and its Gate settings rows (an icon, a help line that follows the state, the value, and a menu; dimmed until they apply).
- In the design export (the native prototype's Access gates page).

## 2026-11-26 — SettingsLink and SettingsValue: a read-only row, by hand
- `SettingsLink`: `readOnly` (optional, default false), the same row as a plain element (a div, not a button): the same layout and type (label medium 15px `--ink`, value medium 13px `--ink-2`, `--accent-bright` when `accent`, at least 60px, 10px 16px), with no chevron, no menu, no pressed state, not focusable.
- `SettingsValue`: `readOnly`, handed to its `SettingsLink`; no AnchoredMenu while it's set.
- `meta.json` updated for both.
- Used by the app: the native Permissions pages (groups, channels and communities) for someone who can't change them, in place of the details' `FactRow`, so the read-only rows look like the editable ones (the user's design prompt, 2026-11-26).
- Not in the design export.

## 2026-11-26 — MessageComposer: a host's own editor in the text box (#10576), by hand
- `MessageComposer`: `editor` (optional), a snippet the host fills with its own editor (the app's rich-text one) in the textarea's place. It's given `ComposerEditorArgs`: the placeholder (its label too), the text box's least and greatest height (22px, 160px), the aria the composer's lists need, and the composer's callbacks: the text as the user changes it (`onText`), every key first (`onKeydown`: the bot command and mention lists, Enter or Ctrl/⌘+Enter to send, as the textarea's), focus and blur, the "@word" at the editor's caret (`onMention`, in place of the textarea's own reading of it), and `register`. The editor registers a `ComposerEditor` once it's made: `focus` (synchronous, for a phone's keyboard), `setText` (a draft, an edit's text, emptied after a send; caret at the end, no focus), `insertText` (the emoji picker's, focused; a native host's `insert`, not), `deleteBackward` (the host's "\b") and `insertMention` (the one picked from the list). The draft is still the composer's: the text the editor gives, sent, saved and checked for being empty as before. Without `editor`, or until the host gives it (its code still loading), the textarea, as before; a draft typed there goes into the editor when it comes, with the focus if the textarea had it. `onInputFocus` is called for an editable element too. `ComposerBar`: `editor`, passed on. New types `ComposerEditor`, `ComposerEditorArgs`, `ComposerEditorMention`. `meta.json` (both).
- Used by the app: the web's and the native tree's composers put the old trees' rich-text editor here (app `core/richText`, the user's decision of 2026-11-26: a seam, the library stays editor-free).
- Not in the design export: the design's composer is a plain text box.

## 2026-11-27 — NavRail: the host's destinations at the rail's foot, by hand
- `NavRail`: `footItems` (optional, default none), `RailFootItem[]` (`{ id, icon, label, active? }`, the label a resource key or literal text), rows after the rail's spacer and above CHIT, drawn as the rail's destinations (20px icon in `--ink-3`, the label folding away when collapsed, where it's the tooltip and accessible name). `active` gives a row the rail's highlight and accent bar (`aria-current="page"`); the host leaves `activeIndex` at -1 meanwhile. A click reports the id (`onSelectFoot`) and closes a floating rail, as a destination's does. None for a guest.
- The accent bar slides between the rail's destinations as before, but a move into or out of the foot (far down the rail, where the slide read as a shot) grows a new bar in place instead (`scaleY` 0 → 1, 0.2s; neither under reduced motion), the user's call of 2026-11-27.
- `meta.json` updated. `RailFootItem` exported with the features' other types.
- Used by the app: the web tree's Admin for platform operators, to the operator console (the user's decision, 2026-11-27, in place of a row in the profile dialog's rail).
- Not in the design export.

## 2026-11-26 — form and table parts for the operator console, by hand
- New `TextInput`: a single-line field at `--control-xl` (44px) on `--field`, the placeholder saying what goes in (a visible `label`, with `aside`, only where it can't); `mono`, `unit` ("e8s"), `type` text or password, `inputmode`, `valid` (a tick), `paste` and `copy` buttons, `help` and a mono `note` under it, or an `error` (outlined, `aria-invalid`, `role="alert"`). Strings `ui.textInput.paste`, `ui.common.copy` / `copied`.
- New `SelectInput`: the browser's select in TextInput's look (44px, the field surface, a chevron); an option's label can say what it is ("Game: as scheduled") where there's no label.
- New `SettingsCard`: one settings form as a card, an icon tile, title and help, a `tag` pill, the fields in one or two columns (`cols`, stacking under 520px of card), and a footer with the last outcome (busy with a spinner, success, proposed, failed) beside the form's buttons. A single-switch form puts the switch on the title line (`aside`) and has no button. Tones `danger` and `destructive`; `dual` heads the fields Current / Proposed (not under 520px of card, where each CompareRow captions its own). Strings `ui.settingsCard.current` / `proposed`.
- New `CompareRow`: a value now (mono, `empty` when blank: `ui.compareRow.notSet`) beside the field for the proposed one; stacked with a "Current" caption under 520px.
- New `DataTable` (generic over the row): a card with a heading and count, sticky mono caps column headings, rows drawn by a `cell` snippet, a row tone (danger, warning, busy), its loading (shimmering rows), empty and error states (with Retry) in place of the rows, scrolling sideways under `minWidth` and down past `maxHeight`, and a `footer` for "Load more". Strings `ui.dataTable.emptyTitle` / `errorTitle`.
- New `ConfirmDialog`: a 460px `DialogShell` asking before an action that can't be undone: what will happen, the facts it acts on, optionally a word to type first (`ui.confirmDialog.typeToConfirm`), Cancel and the danger action (busy while it runs).
- New `SectionNav`: a list panel of sections for a workspace whose list column holds pages rather than chats: a title with a tag pill, groups under mono caps headings, rows of a 34px icon tile, label, a toned status line and a count; the open row marked (`aria-current`), a `danger` row red. WalletPanel's header, rows and headings.
- `meta.json` entries and `index.ts` exports for all seven.
- Used by the app: the operator console (`/admin/:section`), laid out from the Claude Design canvas "Admin Console" (2026-11-26).
- Not in the design export (the canvas is the app's, not the export's): to take back to it.

## 2026-11-24 — AchievementsDialog: its groups exported, for native CHIT (N11 #10379), by hand
- `AchievementsDialog`: the groups' metadata (key, label, icon, colour), which the dialog kept inline, moved to its module script as `ACHIEVEMENT_GROUPS` and exported, so the native Achievements screen lists the achievements under the same groups in the same order. The dialog reads it as before: its look and behaviour are as they were. No props changed, so `meta.json` is as it was.
- Used by the app: the native Achievements screen (CHIT's View all). `ClaimCalendar`, `AchievementToast` (`speed` 1.25, `outroSpeed` 1.8, the "Challenge solved" kicker) and `Confetti` (`within`) are used as they are.
- Not ported: `PuzzleDialog`'s `layout="screen"` (`topInset`, `backIcon`, `backFlip`). The dialog plays Bridges only, so the app's puzzle (every game) is drawn by the app on both trees.
- Not in the design export: the export keeps the groups inside the dialog.

## 2026-11-26 — ClaimCalendar: `layout="card"`, for the native CHIT screen (N11 #10379), by hand
- `ClaimCalendar`: `layout` (optional, `'bar'` by default: as before) and `label`. `"card"` is the native prototype's: the heading (`label`, a `ListSectionLabel`) with the month and its previous / next (36px, chevrons) above a card (`--overlay-1`, 16px corners); the days square tiles (10px corners): claimed on `--status-chit-soft` with the amount, insured on the online tint with a tick, today's Claim ringed in `--status-chit`, days to come at .4, the months either side at .35. A tap picks a day (a 1.5px `--ink-2` ring; today at first, a past month's last day) and a line under the grid (`--tint-row`) says what happened on it, in place of the popover: "Thu 22 Oct · 09:12 · +500 CHIT · day 21", "· missed, covered by streak insurance" (online), "· not claimed", or today's "· today's CHIT is ready to claim" (chit). A tap on today's Claim claims it. The foot is the month's CHIT, claims and insured days and the Local / UTC toggle on `--tint-pill`. New strings `ui.claimCalendar.claimedCount`, `.claimedShort`, `.insuredInfo`, `.notClaimedInfo`, `.readyToClaim`, `.streakDay`. `meta.json` (`layout`, `label`).
- Used by the app: the native CHIT screen's claim history. The web's `ClaimHistoryDialog` keeps the bar.
- Not in the design export: the export's calendar is the bar's; the card is the native prototype's, drawn inline there.

## 2026-11-27 — EmptyState: strings for an app-wide error, by hand
- `ui.emptyState.crashTitle` ("Something went wrong") and `ui.emptyState.crashBody`, for the apps' top-level error boundary (web and native `App.svelte`), which showed the `error` preset's "Couldn't load messages" for any crash anywhere (the user's report, 2026-11-27, from the puzzle screen). The preset itself is unchanged.
- Not in the design export.

## 2026-11-27 — NavRail: the communities scroll on their own (#10641), by hand
- `NavRail`: the pins (communities) fill the rail's height down to Create community and Explore communities, and past that only they scroll (`.pin-list`), so Create, Explore and the foot (the host's foot items, CHIT, profile, collapse) stay in view. With few communities the rail is as before. The list has no scrollbar (it would push the collapsed rail's pins off centre); a cut-off pin shows there's more. Its padding keeps a selected pin's ring and unread dot clear of its edges.
- The accent bar follows an active pin as the list scrolls (at once, no slide) and is clipped to the list's edges. Once the pin is wholly out of view the bar is hidden, parked inside the list at the edge the pin went past, so it never reaches past the rail and makes the shell's rail scroller scroll. From a bar the edges cut off (in part or wholly) it jumps to the next active row, fading in there if it was hidden, rather than sliding in from outside the list. The placement is `railBar.ts`'s, with its spec. A pin made active from outside (the host's `activePin`) scrolls into view, to the nearer edge. The foot's grow-in-place is unchanged.
- No prop changes, so `meta.json` is unchanged.
- Used by the app: the web tree's rail with many communities (#10641).
- Not in the design export, which shows a few communities.

## 2026-11-27 — ChatListPanel: a community's panel and a remembered filter, by hand
- `ChatListPanel`: `onFilter` (optional) reports a filter tab picked, its index in `filterLabels`, so the host can remember it and pass it back as `selectedFilter`.
- With `showTabs` off the rows aren't filtered, whatever `selectedFilter` says (a filter picked where the tabs show no longer narrows a list without them).
- `scrollThreads` (default false): the Thread replies row is the list's first item, scrolling away with the chats, instead of staying above them; only the header and the search stay put. Hidden while a search is on, as before.
- `meta.json` updated.
- Used by the app: the web tree's community panel (no filter, Thread replies scrolling with the channels; the polish list #10637) and the remembered filter in Direct and groups and in Favourites.

## 2026-11-27 — ExploreCommunities: the page size, by hand
- `ExploreCommunities`: `pageSize` (default 6, the size it had as a constant): the rows a page of the table shows, the `limit` asked of the host in onQuery mode, and Load more's count.
- `meta.json` updated.
- Used by the app: the web tree's Explore loads 20 communities at a time (the polish list #10637, #10652).
- Not in the design export.

## 2026-11-27 — ThreadLink: the faces' pictures (#10645), by hand
- `ThreadLink`: `faces` takes image URLs as well as CSS backgrounds, as `CallEvent`'s faces do: a URL (http(s), data, blob or a path) covers its face, on `--surface-3` while it loads. `ChatBubble`'s `threadFaces` and `GroupMessage.threadFaces` say so. `meta.json` updated.
- Used by the app: a thread's link shows the pictures of those in it, and their avatar colour without one, as the old trees' thread summary shows their avatars (pass 8 drew the colours only).
- Not in the design export: to take back to it.

## 2026-11-27 — the headers' buttons one size up (#10643), by hand
- `IconButton`: `size` (optional, default `md`, 34px as before); `lg` is a new token, `--control-header` (38px, the user's call of 2026-11-30, down from `--control-lg`'s 40px), with a 20px icon (17px at md). Not for `overlay`.
- `ConversationHeader`: the voice and video calls, the actions (pins), the kebab and the panel toggle are 38px (the toggle's icon 20px), where they were 34px; the header's height doesn't change (the 42px avatar sets it). `global.css`: a narrow header's call slot is `--control-header` wide to match.
- `ThreadPanel`'s Back and Close take a new `buttonSize` (`md` by default, so native's thread screen keeps 34px; the web passes `lg`, the user's call of 2026-11-30); `ThreadList`'s Back and `ChatListHeader`'s kebab (a community's too) are `size="lg"` as well, to match. `ThreadPanel` and `ThreadList` keep their heights (66px, and the host's `headerHeight`); `ChatListHeader`'s kebab takes back the 4px it grew (`margin-block` of (`--control-md` − `--control-header`) / 2), so that header stays 54px (58px with a community).
- `meta.json` updated (`IconButton.size`).
- Used by the app: the web conversation's header, the threads panel, the list of threads and the chat list's header, at the user's request (v3 web UI polish, #10637).
- Not in the design export: to take back to it.

## 2026-11-27 — NavRail: communities reordered by drag and drop (#10642), by hand
- `NavRail`: `onReorderPins` (optional), `(ids: string[]) => void`. With it (and not for a guest, and with two or more pins) the user reorders the pins: a pointer press that moves 5px becomes a drag (`pinDrag.ts`, with its spec: the drop index from the pin's centre, the room the others make, the edge auto-scroll). The dragged pin follows the pointer on `--overlay-1` with `--shadow-panel` on its picture, the others slide a row to make room (`--duration-base`, none under reduced motion), the list scrolls while the pin is held within 36px of its edges (no further than its range when the drag began, which the dragged pin's offset would otherwise stretch), the accent bar follows an active pin, and Esc or a lost pointer puts it back. The click that ends a drag isn't a pick, and a press let go before it became a drag (moved off sideways, released elsewhere) is over, so a later hover never drags. Touch doesn't drag (it scrolls the list).
- From the keyboard: Move up / Move down (`ui.navRail.moveUp` / `moveDown`, arrow icons) after the host's own items in a pin's menu (right-click, Shift+F10; a pin has a menu now whenever it can move), and Alt+↑ / Alt+↓ on a focused pin, which keeps the focus.
- The rail shows the new order at once and keeps it until the host passes new `pins`; the selected pin follows by id.
- `meta.json` updated.
- Used by the app: the web tree's rail, which saves the order with the client's `updateCommunityIndexes` (#10642).
- Not in the design export.

## 2026-11-27 — EmojiPicker and MessageComposer: the host's emoji, and a bigger picker, by hand
- `EmojiPicker`: `source` (optional, `EmojiPickerSource`), the host's emoji in place of the picker's own 56: by section (`PickerEmojiSection`: a heading, an optional locked note with a lock, its emoji), with a category bar under the search (a button per section, greyed but the one in view; a click goes to it, out of a search), and what the host's search finds for what's typed (`onQuery`; "No emoji for …" once it's found none). An emoji (`PickerEmojiItem`) is a character or an image of the host's (a custom emoji: its code, URL and plain text), which may be `locked` (drawn at half opacity). A pick is `onPickItem`'s; one listener serves the grid's cells. `onOpen` tells the host the picker opened, to get its emoji then. Sections are drawn as they scroll near (`content-visibility`), so going to one re-aims for a few frames as those before it are drawn. `columns` (optional, default 8): emoji in a row. Without `source`, as before (the reaction picker).
- `MessageComposer`: `emoji` (the picker's `source`), `onEmojiPicked` (one was put in) and `onLockedEmoji` (a locked one was picked: not put in, the picker closes, the host offers to unlock it). A character goes in as before; an image emoji through the host editor's new `ComposerEditor.insertEmoji(code)` (optional), or as its text in the textarea. With `emoji`, the picker has 10 columns. `ComposerBar`: the three, passed on.
- `MessageComposer`'s emoji / GIF picker is bigger: `--composer-picker-w` (480px, new token) wide, as the composer allows (about 450px in the web's narrowest window, 919px), and `--composer-picker-h` (520px, new token) high, but never taller than the window less 180px (the chat's header and the composer). It was 360 × 400px.
- New types `PickerEmojiItem`, `PickerEmojiSection`, `EmojiPickerSource`. `meta.json` updated for the three components.
- Used by the app: the web composer's picker (#10638, #10639, #10640): Recent, OpenChat's custom emoji packs, then every emoji by category from the old pickers' emoji data, searched there too.
- Not in the design export: its picker has a small fixed set, no category bar, no custom emoji, and is 360 × 400px.

## 2026-11-30 — EmojiPicker: line icons on the category bar; three new icons, by hand
- `PickerEmojiSection.glyph` (optional): an icon key the category button shows as a line icon in place of its emoji (`--ink-3`, `--ink` on hover, `--accent` while its section is in view), instead of a greyed-out emoji (the user's call, 2026-11-30: "emoji looking disabled are weird"). A section without one shows its emoji as before.
- New icons in `lib/icons.js` (and `icons.css`, `export-manifest.json`'s count, 163), line style as the rest: `paw`, `coffee`, `lightbulb` (for the animals, food and objects categories).
- Used by the app: the web composer's picker (Recent `clock`, the OC Bots pack `bot`, Popular `star`, then `emoji`, `person`, `paw`, `coffee`, `globe`, `trophy`, `lightbulb`, `hash`, `flag`).
- Not in the design export.
- Also: a host's emoji (`source`, the composer's picker) are drawn a size up, 27px (an image 31px), in its wider cells; the reaction picker keeps 22px (the user's call, 2026-11-30).

## 2026-11-30 — MessageComposer: emoji suggestions for a ":name" typed, by hand
- `MessageComposer`: `onEmojiQuery` (optional) hears the ":name" being typed at the caret (without the ":"; undefined once there's none), and `emojiSuggestions` (`ComposerEmojiSuggestions`: the name they're for, the emoji best first, and the one named exactly that) are offered in a strip of emoji over the ":", kept inside the composer's width, with the highlighted one's name after them (and its price, with a lock, while it's locked). ← → or ↑ ↓ move (with no modifier: word and line moves stay the text box's), Enter or Tab picks, Esc closes it for that name, a click picks; a pick goes in the ":name"'s place. ":name:" typed in full (its closing ":" typed, not pasted) puts in `exact`, unless it's locked. A locked one picked is `onLockedEmoji`'s, which now says where it came from (`'picker' | 'suggestion'`). The strip is a listbox (`aria-orientation="horizontal"`, named `ui.messageComposer.emoji`) the text box points at with `aria-activedescendant`, as the mention list; it fades in over 0.12s, not under reduced motion. Suggestions shown for a name stay while the newer ones for a longer one come, so the strip doesn't blink as each letter's typed.
- When a ":name" counts (`emojiQuery.ts`, new, with specs): 2 to 32 letters, digits, "_" or "-" (not first) after a ":" at the start or after anything but a letter, digit, "_" or ":"; none in a URL's word, or in code (a host's editor says so; in the textarea, a "`" span or "```" block that's open).
- The host's editor: `ComposerEditorArgs.onEmojiQuery` (the ":name" at its caret, closed or not, and where its ":" is drawn) and `ComposerEditor.pickEmoji` (optional: the emoji picked, a character or an image emoji by code, in the name's place); an editor without `pickEmoji` gets no suggestions. The textarea measures where its ":" is (`textareaPoint.ts`, new). New types `ComposerEditorEmojiQuery`, `ComposerEmojiSuggestions`; `PickerEmojiItem`'s image emoji take an optional `lockedNote` (its price, shown beside the strip), and its characters an optional `base` (the host's: the emoji without its skin tone, which it counts the use by). `ComposerBar`: the two props, passed on. `meta.json` updated (both).
- Used by the app: the web composer (#10704), with the picker's emoji search and custom emoji. Not the native tree's yet (it doesn't pass `onEmojiQuery`): the strip is built for a keyboard and a mouse.
- Not in the design export.

## 2026-11-30 — PanelCover and IconButton: a cover's buttons stay solid on hover, by hand
- `PanelCover`'s actions (the user profile dialog's close, and the DM, group and info panels' cover buttons) and `IconButton`'s `overlay` variant turned see-through on hover: their solid `--card-2` gave way to `--btn-hover` alone, a light tint that on a cover's image is next to nothing, so the button all but went (#10667). On hover they now lay `--btn-hover` over their own `--card-2`, the tint the other dialogs' close buttons show (`DialogShell`'s ghost `IconButton` on the card), as `ProfileDialog`'s cover buttons already did.
- No props changed: no `meta.json` change.
- Not in the design export: to go back to it.

## 2026-11-30 — ChatListHeader: the chats and a community the same height, by hand
- `ChatListHeader`: a community's header is as tall as the chats' (54px, the design's chats header), so switching between the two doesn't move the panel (#10745). It was 58px: the community's 38px picture set its row, where the chats' is the kebab's 34px. The picture keeps its size and takes the row's 34px, as the kebab does (#10643), standing 2px into the header's padding above and below. Both kinds take the taller of the kebab and the community's name and meta line, so at a larger text size (where the two lines outgrow 34px) they still match. No props change, so `meta.json` is unchanged.
- Used by the app: the web's chat list (`ChatsScreen`, through `ChatListPanel`). Not the native tree's.
- Not in the design export: its community header is 58px.

## 2026-11-30 — ThreadPanel: the faces' and the root's pictures (#10664), by hand
- `ThreadPanel`: `faces` take image URLs as well as colour names, as `ThreadLink`'s faces do (2026-11-27): a URL (http(s), data, blob or a path) covers its face, on `--surface-3` while it loads; a colour name is its gradient as before. `root` takes an optional `avatar` (an image URL), drawn the same way over `root.color` on the root card's face. `meta.json` updated.
- Used by the app: the thread panel's "N people" faces and its root card show the pictures of those in the thread, and their colour without one, as the thread link under a message does (the web's right column and the native thread screen).
- Not in the design export: to take back to it.

## 2026-12-01 — MessageComposer: layout, by hand
- `MessageComposer`: `layout` (optional, `'inline' | 'stacked' | 'auto'`, default `'inline'`, so every composer so far is unchanged). `'stacked'` puts the text the full width on top and a toolbar row under it: + and emoji at its start, mic / Send (and tools placed after the text) at its end, 6px (`--space-6`) under the text, the text with `--space-6` of side padding; the same 36px buttons and colours, no divider. `'auto'` is one row while the draft fits on one line, and stacks once the text wraps or has a line break; it goes back to one row only once the draft is empty (sent, cleared, deleted), never because the text fits on one line again, and focus alone changes nothing.
- The decision is `composerLayout.ts` (new, with specs): `composerStacked` (the layout, stacked now, the draft, whether the text box measures more than one line), `oneLineHeight` (the least the text box measured while the draft was empty) and `measuresMultiLine` (40% or more over one line). The text box's wrap (around the textarea, or the host's editor) is watched with a ResizeObserver, so nothing is measured per key, and once stacked the wider text box can't un-stack it.
- The switch is CSS grid placement on the bar (`.bar.stacked`); the text box is the same element in both layouts (no `{#if}`, not moved), so its caret, selection, focus and IME state stay, the textarea's and a host editor's alike. What sits after the text is in a `.trail` wrapper, `display: contents` in one row (laid out as before); stacked, the + and emoji and the trail are placed after the text with `order` (the tab order stays the markup's: +, emoji, text, Send). The reply / edit card, the staged attachment and the media tray stay above the text; the voice recorder is one row whatever the layout; edit mode's check stays in Send's place. The popups (the + menu, the picker, the lists, the emoji strip) are placed on the composer as before.
- `ComposerBar`: `layout`, passed on. `meta.json` updated (both).
- Used by the app: the web thread panel's composer (`layout="auto"`, #10763). The chat's composer and native's stay one row.
- Not in the design export: option 2b of the design canvas's "Thread Composer - Options" (chosen 2026-12-01).

## 2026-11-30 — MessageComposer: leaving edit mode empties the box, by hand
- `MessageComposer`: an edit ending (saved, cancelled, or straight into a reply) empties the text box. It used to put back the text written before the edit started, and the host's `text` mounted mid-edit was that text; `text` isn't read now when mounted in edit mode. Each composer state replaces the last, and nothing comes back once it ends (the user's rule, #10742).
- Its specs (reply after an edit; edit A → edit B → cancel) now expect the empty box. `meta.json` updated (`text`'s doc).
- Used by the app: the web and native composers, whose drafts empty as an edit ends too (the client's `draftAfter`).
- Not in the design export (it puts back the draft from before the edit).

## 2026-11-30 — MessageComposer: text emoticons turn into emoji, by hand
- `MessageComposer`: `convertEmoticons` (optional, off by default): a text emoticon typed ("<3", ":)") turns into its emoji once a space, ". , ! ?" or Enter to send follows it, as a word of its own (whitespace or the start before it) and not in code; never pasted text (only typed `insertText` input). Backspace or Ctrl/⌘+Z straight after (nothing changed since) puts the emoticon back as typed, and that one isn't turned again. `ComposerBar`: the prop, passed on.
- The table and the rules (`emoticons.ts`, new, with specs): `EMOTICONS` (`<3` ❤️, `</3` 💔, `:)` `:-)` 🙂, `:(` `:-(` 🙁, `;)` `;-)` 😉, `:D` `:-D` 😄, `:P` `:-P` `:p` 😛, `:O` `:o` 😮, `:'(` 😢, `:|` 😐, `:*` 😘, `xD` `XD` 😆, `o/` 👋; `B)` and `^^` left out as too likely to be text), `endsEmoticon`, `emoticonAt` (reusing `emojiQuery.ts`'s `inCodeText`), `replaceEmoticon`, `revertEmoticon`, `undoesEmoticon`.
- The host's editor: `ComposerEditorArgs.emoticons` (it turns the ones typed in it itself) and `ComposerEditor.convertEmoticon` (optional: the one at the caret, as Enter sends).
- `ProfileDialog`: a chat setting `emoticons` ("Turn emoticons into emoji", under Chats after Enter to send; on by default), and `chatText` (optional): literal text in place of a chat setting's own title and hint, for a host's translation. New strings `ui.profileDialog.chats.emoticons`, `emoticonsHint`. `meta.json` updated (the three props).
- Used by the app: the web composer and the web Profile dialog (#10740). Not the native tree's (it doesn't pass `convertEmoticons`).
- Not in the design export.

## 2026-11-30 — skeletons: one shimmer, a message skeleton, a delay (#10705), by hand
- `_mixins.scss`: `skeleton-shimmer($delay)`, the one loading shimmer (`--skeleton-base` with `--skeleton-sheen` sweeping across, keyframes `oc-shimmer`). Under reduced motion it's the tint alone, still: the global reduced-motion rule cut the animation to one frame, which left the sheen's gradient standing at one end of each bar. `Skeleton`, `SkeletonText`, `Avatar`'s `loading` and `DataTable`'s loading rows use it, in place of their own copies.
- `Skeleton`: `variant="message"`, a message run as `MessageGroup` draws it on the web (a 34px avatar at the top, a short name line over a bubble at `--radius-lg`, one-line and two-line bubbles of varied widths), read as "Loading messages" (`ui.skeleton.loadingMessages`, new).
- `skeleton.ts` (new): `SKELETON_DELAY_MS` (300ms), how long a list's skeleton stays invisible before fading in (`Skeleton`'s `delay`), so a load from the cache never shows it; exported from the package entry.
- `ChatListPanel`: while `loading`, its skeleton shows even with no rows yet (it showed the "No chats" empty state on a first load), after `SKELETON_DELAY_MS`.
- Docs: the message skeleton in General's Skeleton section. `meta.json` updated (`Skeleton`).
- Used by the app: the web chat list, and a conversation's or thread's first messages loading (v3 web UI polish, #10705). The native tree's activity skeleton gets the still tint under reduced motion too.
- Not in the design export: to take back to it.

## 2026-12-02 — loading headers: ChatListHeader, ChatListPanel, ConversationHeader (#10705), by hand
- `ChatListHeader`: `loading` (optional). A community's picture, name and meta line are Skeleton's shimmer (`Avatar`'s `loading`, `SkeletonText`), at the real header's height, its name area opens nothing and its ⋯ menu doesn't open. The chats header ("Chats", or the host's title) has no data to wait for and is unchanged.
- `ChatListPanel`: `headerLoading` (optional), passed to `ChatListHeader`'s `loading`.
- `ConversationHeader`: `loading` (optional), for a chat that isn't there yet. The avatar (in `kind`'s shape), the name and the line under it are the shimmer, at the same height; the name area opens nothing; no statuses, badge, chevron, calls, actions or menu show, since the chat decides which it has. They appear at the end of the row when it comes, and nothing else moves. The panel toggle shows when given.
- `meta.json` updated (the three).
- Used by the app: the web chat list's community header while the community loads, and a conversation still loading, both while their screens' code loads and while their data does (v3 web UI polish, #10705). The app draws the real composer under the loading header, inert.

## 2026-11-30 — skeletons for members, pinned messages, threads and activity (#10705), by hand
- `Skeleton`: `variant="thread"`, `ThreadList`'s rows (a 28px face at the top, the author with the time at the end, the reply, a short count line), read as "Loading threads" (`ui.skeleton.loadingThreads`, new).
- `ThreadList`: `loading` (optional): while it has no rows, the list shows the thread skeleton under the header and the filter, where it said there were none.
- `GroupPanel`: `membersLoading` now also shows the member skeleton in the members page's list while it has no rows (it was the quick panel's online list only); `pinnedLoading` (optional, new): the pinned view shows four message runs of skeleton (`ui.skeleton.loadingPinned`, new) in place of "Nothing pinned".
- `GroupPanel`'s member skeletons, `ActivityPanel`'s and `ThreadList`'s wait `SKELETON_DELAY_MS` before fading in.
- Docs: the thread skeleton in General's Skeleton section. `meta.json` updated (`Skeleton`, `GroupPanel`, `ThreadList`).
- Used by the app: the web group panel (members, pinned), the list of threads and the activity feed (#10705). The native tree's thread list doesn't pass `loading`, so it's as before.
- Not in the design export: to take back to it.

## 2026-12-02 — ThreadPanel: loading (#10705), by hand
- `ThreadPanel`: `loading` (optional), for a thread that isn't there yet. The header ("Thread") and its Back / Close are real. The chat's name, the root's face, author and one line of its text, and the people line are Skeleton's shimmer, at about the loaded summary's height. "Jump to message" shows but takes no click, and Follow isn't shown (the thread says whether it's followed). `root` is ignored. `chatName` shows when it's given; a host that doesn't know it yet passes `""`, and it shimmers. The loading parts wait 300ms (as Skeleton's `SKELETON_DELAY_MS`), then fade in, so a thread that's there a moment later never flashes them. The host passes the replies' and composer's stand-ins through `list` / `composer`. `meta.json` updated.
- Used by the app: the web right column's thread while it loads, from a deep link or a reload on `/…/:mi/:tmi`, while the thread's code loads and while its chat, community or root event does. With the message skeleton for the replies and the real composer, inert (v3 web UI polish, #10705). Native's thread screen doesn't pass it.
- Not in the design export: to take back to it.

## 2026-11-30 — WalletPanel: the token skeleton waits (#10705), by hand
- `WalletPanel`'s token skeleton (`loading`) waits `SKELETON_DELAY_MS` before fading in, as the other lists' do. `meta.json` updated (`WalletPanel.loading`'s doc).
- Used by the app: the web wallet's token list, which passes `loading` now (it didn't: the list was blank while the first balances came).
- Not in the design export: to take back to it.

## 2026-12-02 — Skeleton: a transaction row; WalletMain's activity skeleton (#10705), by hand
- `Skeleton`: `variant="transaction"`, `TransactionRow` as the wallet lists it (pressable: 72px, `--space-10` inset): a 40px kind circle, the title over the counterparty, the amount over its value at the end. Read as "Loading transactions" (`ui.skeleton.loadingTransactions`, new).
- `WalletMain`: All activity's, a token's history's and the pending page's skeletons are the transaction rows (they were the token variant, a token list's card rows), waiting `SKELETON_DELAY_MS` (300ms, was 500ms) as the other lists' do. While the tokens load (`tokensLoading`), All activity shows its filter tabs (not with `allActivityNote`, which has none) (All, Sent, Received, Swaps: the same set whatever comes; live, a pick filters what comes) over the skeleton, where they'll be, and no back arrow (it had one only while pending); a token's page keeps its skeleton alone, its balance card above the tabs being the token's data.
- Docs: the transaction skeleton in General's Skeleton section. `meta.json` updated (`Skeleton`, `WalletMain.allActivityLoading`'s doc).
- Used by the app: the web wallet's middle column, both while its activity loads and while its code does (the app draws `WalletMain` itself, loading and inert, in the spinner's place) (#10705).
- Not in the design export: to take back to it.

## 2026-12-02 — skeletons carry on a wait already under way (#10705), by hand
- `Skeleton`'s delayed fade-in and `ThreadPanel`'s loading parts read two optional custom properties an ancestor may set: `--skeleton-delay-from` (the delay left, in place of the whole `delay` / 300ms) and `--skeleton-fade` (the fade's length, 220ms by default). A host whose region has been showing a skeleton already sets them, so the one that takes its place doesn't go blank and wait the whole delay again. Without them, as before. Each keeps the values it mounted with (`pinSkeletonWait`, new in `skeleton.ts`, with a spec: it sets them inline, `initial` where none was set), so a host clearing them later doesn't restart one already fading in. It's attached only to what mounts once per load: `Skeleton`'s root and `ThreadPanel`'s loading parts (`.root.loading`, `.people.loading`, the chat name's shimmer), not `ThreadPanel`'s root, which lives on across threads and would hand a carried zero delay to every later reply skeleton inside it.
- Used by the app: the web regions' first frame, their skeleton modules and the screens that replace them (`skeletonWait`).
- Not in the design export: to take back to it.

## 2026-12-03 — custom emoji reactions, by hand
- `MessageActions`: `emojiSource` and `onPickEmoji` (optional), handed to its `EmojiPicker` as `source` / `onPickItem`, so the reaction picker can offer the host's emoji (the composer's: Recent, custom packs, every emoji by category). Without them, the picker's own set as before.
- `ReactionChips` (and `GroupMessage.reactions`): a reaction's optional `url`, `name` and `label`. A chip with a `url` shows that image (`loading="lazy"`, so it loads only near the viewport) in place of `emoji`, which is still what `onToggle` hands back; `name` is its accessible name. `label` is who reacted. Past 999 a chip's count shows "999+".
- `ReactionChips`: a reaction chip's popover, as the old trees' reaction tooltips: the emoji (or image) large, `label` in bold, then `onDescribe(emoji)`'s text, got as it opens ("reacted with :thumbs_up:"), centred, at most 250px wide. It opens after a hovering pointer rests 400ms, or on keyboard focus (not a tap); it closes on leave, blur, Esc, or scroll. Placed on the page, always inside the viewport (`reactionPopoverPlace`, new in `lib/reactionPopover.ts`, with a spec). `ChatBubble.onDescribeReaction` and `MessageGroup.describeReaction` pass `onDescribe` on.
- `meta.json` updated (`MessageActions.emojiSource`, `onPickEmoji`; `ReactionChips.reactions`'s doc).
- Used by the app: the web message menu's reaction picker, and custom emoji (`@CE(code)`) reaction chips in both trees.
- Not in the design export: to take back to it.

## 2026-12-03 — one reaction glyph and type, by hand
- `ReactionGlyph` (new): a reaction's emoji wherever a reaction shows, the emoji itself or an image emoji (`url`) with `loading="lazy"`. `ReactionChips`' chips and popover and `ActivityRow`'s reactions all draw it.
- `ActivityRow.reactions` and `ActivityItem.reactions` are `Reaction[]` (ReactionChips' type, as `GroupMessage.reactions` now names it), not strings, so the activity feed shows a custom emoji as its image. Docs samples updated.
- `meta.json`: `ReactionGlyph`'s entry.
- Used by the app: the conversation's reaction chips and the activity feed (both trees), from the same `reactionChips` mapping.
- Not in the design export: to take back to it.
- `ReactionChips`: a touch's long-press on a reaction chip opens its popover (at `LONG_PRESS_MS`, or as the browser's `contextmenu` says it's held), not the message's menu (the chip stops the press reaching `MessageGroup`) nor the browser's menu (`contextmenu` prevented, no iOS callout, the image emoji not the press's target); the release's click doesn't toggle the reaction, and the next touch anywhere closes it. A tap still toggles; a right-click is still the message's menu.
- `LongPressMenu`, `MessageLongPressMenu`: their layer prevents `contextmenu`, so a browser that fires its own context menu after the app's long-press (on what's under the finger by then, the layer; seen in a desktop browser's touch emulation) doesn't open it over the menu.
- `LongPressGesture` moves from `native/longPress.ts` to `lib/longPressGesture.ts` (with its spec), so `ReactionChips` uses the same long-press as the native rows (held 450ms, the browser's context menu, the release's click swallowed) without `lib` importing `native`. `native/longPress.ts` re-exports it; nothing that imports it changes. New `pressing` getter: a context menu while a touch is down is the chip's, otherwise a right click (the message's menu).

## 2026-12-03 — CallPanel: the shared screen shows to the one sharing it (#10653), by hand
- `CallPanel`: the top bar's "You're sharing · Stop" pill had the class `sharing`, and the stage gets `class:sharing` while you share. The pill's rule (`display: flex`, `height: 30px`, the accent background) matched the stage too, so while sharing the stage was a 30px pink bar with the shared screen squeezed into it, and the rest of the stage was black. The pill's class is `share-pill` now; the stage and the pill look as the design draws them. No props changed, so `meta.json` is as it was.
- Used by the app: the web call view (v3 web UI polish, #10653). Other people in the call never had this: they see the share as a person's stream, not on the sharing stage.
- In the design export too (the stage and the pill came with it): to take back to it.

## 2026-12-03 — DmPanel, GroupPanel and UserDialog: loading (#10779), by hand
- `DmPanel`: `loading` (optional). The cover with Close, the Mute / Favourite pills, the cards' labels (Member since, About), This chat's settings and the footer are real. The picture is Skeleton's shimmer (the `skeleton-shimmer` mixin), the name and the handle are `SkeletonText`, and the cards' values are `SkeletonText` inside `DetailSection`'s prose slot. Nothing opens the profile meanwhile, and `title` / `memberSince` may be empty.
- `GroupPanel`: `loading` (optional), on the main page (the quick panel). The cover with Close or back, the pills and the online card are real. The picture, the title, the byline and the about are the shimmer, "View all N" is a short shimmer bar, and the online list shows `membersLoading`'s skeleton. `title` may be empty.
- `UserDialog`: `loading` (optional). The dialog opens at once with its cover, Close, the DM pills and tabs, the facts' labels and the footer real. The picture, the name, the handle, the facts' values and an About card are the shimmer. The host passes `facts` with their labels and empty values.
- After review:
  - **The delay:** the loading parts (the picture's shimmer, the text bars) wait the skeletons' delay and then fade in, like `Skeleton`'s rows. This uses `global.css`'s new `.oc-loading-part` (keyframes `oc-loading-in`, reading `--skeleton-delay-from` / `--skeleton-fade`), with `pinSkeletonWait` on each, all per-load elements. A profile that arrives a moment later never flashes them. The picture's place shows plain (`--surface-1`, its ring) meanwhile.
  - **Inert controls:** while loading, the controls are inert, and only the cover's Close / back is live:
    - `DmPanel`: the pills, This chat and the footer.
    - `UserDialog`: the pills, the tabs and the footer.
    - `GroupPanel`: the pills keep their room but are unseen (the chat's settings aren't known), the online card's footer is inert, and the cover has no other buttons. `loading` implies `membersLoading`.
  - **Layout:** `DmPanel`'s loading cards keep the loaded layout (Member since in its pair, no About).
- `skeleton-shimmer` takes an optional `$under`: an opaque colour under the translucent tint, so a picture's shimmer hides what it sits over (the cover), as the picture does. The three panels' pictures use it with `--surface-1`.
- Docs: the DM panel and the group's quick panel in their loading state, beside the loaded ones (Features).
- `meta.json` updated (the three).
- Used by the app: the web right column's DM panel and a group's or channel's quick panel, both while their code loads and while their data does, and the user card, which opened only once the profile was in (v3 web UI polish, #10779).
- Not in the design export: to take back to it.
- Also: `.oc-loading-part` is 1ms under reduced motion (the delay still applies), as `Skeleton` and `ThreadPanel` are.

## 2026-12-03 — ExploreCommunities: flag badges and back to top (#10829), by hand
- `ExploreCommunity.badges` (optional): labels (resource keys or literal text) shown as neutral `Badge`s under a card's name, under the featured card's meta line, and after a table row's name.
- `ExploreCommunities`: once its pane is scrolled past 500px, a round accent button (`RoundIconButton`, `arrow-up`, "Back to top", `ui.exploreCommunities.backToTop`, new) at the pane's foot, above the guest banner when there is one, scrolls it back to the top (smoothly, unless reduced motion is asked for).
- Used by the app: the web Explore labels adult, offensive and under-review communities, as both old Explores did, and has the old Explores' scroll-to-top button.

## 2026-12-03 — ticks, the revealed bin and "Edited" on every message card; voice captions and failed sends (#10803), by hand
- `MessageStamp` (new): a card's stamp, "Edited · " (`edited`), the time, then the mark in its ticks' place, as `ChatBubble`'s: a revealed deleted message's bin (either side) opening `DeletedPopover`'s mark popover (`deletedBy`, `deletedAt`), else on your own (`sent`) its `status`'s tick (clock sending, check sent, double check delivered or read, the failed mark in `--status-danger`). `live` false for a caption's invisible spacer copy. The tick is `--msg-tick`, else `--bubble-tick`; the bin the stamp's text colour. Exports the `MessageStatus` type. `meta.json` (new entry).
- `TransferMessage`, `PollMessage`, `SwapOffer`, `PrizeMessage`, `DailyResultMessage`: `status`, `revealed`, `deletedBy`, `deletedAt`; the stamp is `MessageStamp` (their time rows centre it with a 4px gap). Inside `PrizeMessage` the prop is `delivery`, its `state` being `status` there. `meta.json` (the four each).
- `ProposalMessage`: `revealed`, `deletedBy`, `deletedAt` (the bin beside its time). No `status`: a proposal is never the viewer's own and the card has no `side`. `meta.json` (the three).
- `FileMessage`: `status`, `edited`, `revealed`, `deletedBy`, `deletedAt`, through `MessageStamp`. Its tick had always been the double tick; it now follows `status` (sent messages default to delivered, as `MediaMessage`'s). `meta.json` (the five).
- `MediaMessage`: `edited`, "Edited · " before the time, as `ChatBubble`'s. `meta.json`.
- `VoiceMessage`: `caption` (under the controls; the stamp moves to its end), `edited`, `status`, `revealed`, `deletedBy`, `deletedAt` (through `MessageStamp`), and `upload` as `MediaMessage`'s: uploading puts a progress ring with cancel (`onCancel`) in the play button's place, failed puts retry (`onRetry`) there and a red line under the bubble (`failedText`, default the new `ui.voiceMessage.failed`). Its root is now a column (for the line under the bubble), aligned to the start or, mirrored, the end, as before. New strings `ui.voiceMessage.cancelUpload`, `failed`, `retryUpload`. `meta.json` (the new props).
- Used by the app: every message card in the conversation (web and native), from `messageRow`'s `kindMessage`; a failed voice message's Retry from `retryFor`.

## 2026-12-03 — linked messages and relayed authors in the conversation (#10808), by hand
- `ChatBubble` (and a text `GroupMessage`): `linked`, the OpenChat messages its text links to, each a `ReplyQuote` (who wrote it, its text) first in the card area, so the bubble takes the carded shape; `onOpenLinked(index)` makes each one a button that goes to its message, else it's only shown.
- `MessageGroup`: `avatarBadge` (`{ url, label }`), a small logo over the avatar's bottom end corner, named by its label.
- `meta.json` updated (`ChatBubble.linked`, `onOpenLinked`; `MessageGroup.avatarBadge`).
- Used by the app: the web conversation's text messages that link to other OpenChat messages, and the platform logo on a message a Telegram, Discord or Twitch bridge relayed.

## 2026-12-03 — WalletSend: other chains' routes, a minimum, the note; Save address after a send (#10825), by hand
- `lib/networks`: `detectNetwork` reads a Solana address (`SOL`, a 32-byte key in base58, tested last). `WalletSend` and `WalletRecipients` name it Solana; `RecipientNetwork` takes `SOL`.
- `WalletSend`: `chainRoutes` (optional): the host's routes to an address on a chain other than Bitcoin (Solana, an Ethereum address's chains), shown in the network picker Bitcoin's routes use, the first picked; the request's `network` is the route's id. A route (`SendRoute`, exported) has a `fee` on top of the amount and what the network takes from what arrives (`deducted`): the summary's network fee is both, "They receive" the amount less `deducted`, the total the amount plus `fee`; the receipt's network fee is both too. A route without `fee` can't be sent over ("Network fee unavailable"). A route's time and description are optional.
- `WalletSend`: `minimum` (optional): the least the host sends for the send as it stands. Under it, the amount reads "The least you can send is {amount} {symbol}" (`ui.walletSend.minimumAmount`, new) in the over-balance style, and the button reads "Amount too low" (`ui.walletSend.tooLow`, new) and can't be pressed.
- `WalletSend`: `addressMemo` (default true): false offers no note on an address send, and none goes in its request.
- `WalletSend`, `WalletMain`: `checkAddress` gets the token's id as a third argument (two tokens can share a symbol).
- `WalletMain`: `chainRoutes`, `sendMinimum`, `sendAddressMemo`, passed to `WalletSend`. After a send to an address that isn't in `recipients`, with `onAddRecipient`, the toast's action is "Save address" (`ui.walletMain.saveAddress`, new), which opens Recipients on its add form for that address.
- `WalletRecipients`: `addAddress` (optional): opens on the add form for that address, read-only there; Back goes to the list.
- `meta.json` updated.
- Used by the app: the web wallet's Send, for ckSOL to Solana and oneSec's tokens to Ethereum, Arbitrum and Base, the minimum for a send to a person or through a minter, no note on an address send (the app doesn't keep one), and saving an address just sent to.

## 2026-12-03 — NavRail: a pin's move announced (#10801), by hand
- `NavRail`: moving a pin (Move up / Move down in its menu, Alt+↑ / Alt+↓, or a drag) says its new place in a polite live region, visually hidden: "Moved to 3 of 8" (`ui.navRail.movedTo`, new). The region is emptied before each move, so the same words twice running are read again.
- Used by the app: the web rail's community pins, which now also carry the chat list header's community menu (`menu`).

## 2026-12-03 — demote a broadcast's speaker (#10828), by hand
- `CallPanel`: `CallPerson.demotable` and `onDemote(id)` (optional). A demotable person's tile, on stage or in the sharing strip, gets Make viewer (`ui.callPanel.demote`) in its top corner, a small overlay `RoundIconButton` like the request cards' buttons. Without `onDemote`, nothing shows.
- `meta.json`: `CallPanel.onDemote`, and `people`'s doc names `demotable`.
- Used by the app: the web call view, for a broadcast's host.

## 2026-12-03 — ProfileDialog: the host's reasons, ways to earn, notifications, language (#10824), by hand
- `ProfileDialog`: a profile field, a community name or an unlink whose host call rejects with `{ reason }` (resource key or literal text, as the sign-in steps already took) shows that reason in place of the generic "couldn't save" / "couldn't unlink".
- `ProfileDialog.handleProblem` (optional): why a username typed can't be one, in place of the dialog's own check (3+ letters, numbers and underscores), so a host's rules (5–20, no leading, trailing or double underscore) say why as it's typed, rather than "taken" after asking.
- `ProfileDialog`: "Ways to earn more" hands off to `onEarn` (the backdrop stays, no exit plays), as Claim history and Diamond do; it used to close first.
- `ProfileDialog.chatAvailability` (optional): a chat setting the host can't change here, its toggle `disabled` (the reason in its `chatText` hint) or its row `hidden` (the web's notifications where the browser blocks them, or has none).
- `ProfileDialog.languages`, `language`, `languageTitle`, `onLanguage` (optional): a LANGUAGE block under Appearance, `SelectInput` with the host's languages. New string `ui.profileDialog.appearance.language`. The design has no language setting (TODO(design)).
- `meta.json` updated (the new props, and the docs of `onEarn`, `onSave`, `checkHandle`, `onCommunityName`).

## 2026-12-03 — PrizeBuilderDialog: the old builders' CHIT and account age ranges (#10813), by hand
- `PrizeBuilderDialog`: the minimum CHIT earned chips are the app's bands, 10k, 25k, 50k, 100k, 250k, 500k and 1m (were 1k to 100k); 1m shows as "1m". The minimum account age keeps its chips (7 to 365 days) and adds a field below them for any whole number of days (`ui.prizeBuilderDialog.customAge`, new), as the old desktop builder took any number. A typed age applies as it's typed and leaves the picker open. No props changed, so `meta.json` is as it was.
- Used by the app: the web composer's prize builder (v3 web UI polish, #10813).

## 2026-12-03 — chat list: muted counts, pending search counts, loading senders, New message, by hand
- `ChatRow`: a muted chat's unread count is grey (`--overlay-2` behind `--ink-3`, SegmentedTabs' unpicked count), not the accent. New `previewAuthorLoading`: the preview's sender is still loading, so a `SkeletonText` shows in place of their name.
- `Badge`: new `muted`, the same grey for a count.
- `ChatListPanel`: new `threadsMuted` (the Thread replies count in grey when only muted threads are unread); new `searchPending` (with `onSearch`, the kinds still being looked up have no count on their tab, nor has All); new `onNewMessage`, the empty list's New message, which focuses the search so the search typed there opens on People (the host returns false to stop it, as for a guest). `previewAuthorLoading` passes through to its rows.
- `lib/searchTabs`: `searchTabBadges` takes the pending kinds and gives `null` for their badges and All's.
- `meta.json` updated for the new props.
- Used by the app: the web chat list (and the native Chats rows' `previewAuthorLoading`).

## 2026-12-03 — the group panel's Leave, call tile, role counts and mute lengths (#10822), by hand
- `MuteKey` (`'8h' | '1w' | 'always'`) moves to `lib/types.ts`, shared by `GroupPanel`, `DmPanel` and `UserDialog`, which each had their own copy.
- `GroupPanel`, `DmPanel`, `UserDialog`: `muteSpans` (optional, every length by default), the lengths their mute menus offer. A host that can't keep a length leaves it out.
- `GroupPanel`: `canLeave` (optional, true by default) hides the ⋯ menu's Leave; `canCall` (optional, true by default) hides the Video call tile, whose action is `tileHandlers.video`.
- `GroupPanel`: `ownerCount` / `adminCount` may be `null`, for a host that holds only some members and so can't count them: the summary line gives the member total alone (`ui.groupPanel.memberCount`).
- `meta.json` updated (the new props; `ownerCount` and `adminCount`'s type and doc).
- Used by the app: the web group panel offers Leave only when the user can leave, wires the Video call tile to the header's call, gives a large chat's member total without role counts, and offers only "Until I turn it back on" in every mute menu (the client keeps no mute length yet, #1255).

## 2026-12-03 — ConversationHeader: an action's label and unread dot (#10802), by hand
- `ConversationHeader`: an `actions` object may carry `label` (its IconButton's accessible name and tooltip; IconButton's own for the icon without it) and `dot` (an 8px accent dot on the button's corner, ringed in the header's surface). `meta.json` updated (`ConversationHeader.actions`' doc).
- Used by the app: the web conversation header's pinned messages button, named "Pinned messages" and dotted while there are unread pinned messages, as the old desktop header's pin was.

## 2026-12-03 — InviteDialog: reset confirm, the Add tab's heading, switching on, no gates line (#10821), by hand
- `onResetLink` may resolve `undefined`: nothing was reset (the user backed out of the host's confirm), so no toast and the link stays. `meta.json` updated.
- The Add tab's "<community> MEMBERS" heading shows only over a list: with no `communityMembers` and no search it was a heading over nothing.
- Share link: while sharing is being switched on and the link isn't in yet, a spinner shows where the link will be (it was blank for several seconds).
- The "Anyone with the link can join" box drops its body, `ui.inviteDialog.gatesIgnored` ("Access gates are ignored for people who join by link"), which was untrue: the group and community canisters skip gates only for an explicit invitation, not for an invite code.
- Used by the app: the web Manage dialog's Invite & share page (v3 web UI polish, #10821).

## 2026-12-03 — UserDialog: last seen, badges and your own profile (#10810), by hand
- `UserDialog`: new `lastSeen` (when they were last online, under the handle, hidden while suspended), `badges` (a wrapping row of `Badge`s under the name: Diamond, streak, CHIT, their roles) and `profileAction` (on your own card, `isSelf`, a footer button to your profile, styled as Message with the user icon; it plays the exit, then calls `onAction` and `onCancel`). The old desktop card showed all of these.
- `meta.json`: the three props added to `UserDialog`'s entry.
- Used by the app: the web user card (v3 web UI polish, #10810).
- Not in the design export: to take back to it.

## 2026-12-03 — pickers: people's pictures, and ChatPicker's multi-select (#10798), by hand
- `ChatPicker`: a chat's `avatarUrl`, its picture over `grad` (the gradient alone without one, or while it loads), in the list and on the confirm step. New `multi` and `onSendMany`, as the design's `ChatPicker` has them: each row has a round tick in place of the chevron and a click ticks or unticks it; a footer names the ticked chats ("A and B", "A, B and 3 more") or says "Pick one or more chats", with "Next · N" (disabled until something is ticked); Next opens the one confirm step, its recipient the joined names with the first chat's face, and Send calls `onSendMany({ chatIds, chats, message })` with each ticked chat once. The ticks stay while the search changes, and Back keeps them. The design's `onSendMany` passes names; this passes ids too, as `onSend` does. New `ui.chatPicker` keys: `manyChats`, `next`, `pickSome`, `twoChats`.
- `UserGroupDialog`: `UserGroupPerson.avatarUrl`, their picture over their colour, in the search results and the members.
- `GroupPanel`: a pinned message's `avatarUrl`, its author's picture (passed to its `MessageGroup`).
- `SendCryptoDialog`: `CryptoMember.avatarUrl`, their picture over `grad` in place of the initial, in the recipient button and the member picker.
- `meta.json` updated (`ChatPicker.chats`, `multi`, `onSendMany`; `GroupPanel.pinned`; `SendCryptoDialog.members`; `UserGroupDialog.people`).
- Used by the app: the share and forward pickers, the user group editor, the pinned messages and Send crypto (v3 web UI polish, #10798). Forwarding now picks several chats.
- `avatarUrl` is not in the design export: to take back to it. `multi` is the design's.

## 2026-12-03 — ThreadList: menus and chat pictures (#10800), by hand
- `ThreadList`: `menuItems` (new): the header's ⋯ (`IconButton` `more`) after the title, opening them in a `ContextMenu` under itself; no ⋯ without them.
- `ThreadList`: a thread's `menu` (new): its row menu, opened by a kebab at the row's end (shown on hover, focus, or while the menu is open) or by a right-click at the cursor; one `ContextMenu` for the header's and the rows'. Its aria label is `ui.common.moreOptions`.
- `ThreadList`: a group's `avatarUrl` (new): the chat's picture over its `grad` mark, which shows without one and if it fails to load. `meta.json` (`groups`, `menuItems`).
- Used by the app: the web list of threads' ⋯ (Mark all as read), each thread's menu (Mark as read, Unfollow this thread) and each chat's picture.

## 2026-12-03 — MessageComposer: a text box that can't be written in; PollBuilderDialog: Lock votes with Multiple (#10814), by hand
- `MessageComposer`: `textDisabled` (optional). The textarea is disabled and shows the placeholder (the host's editor isn't shown in its place), and there's no emoji button, so nothing can be typed or pasted in. The + menu and the mic stay. `ComposerBar` passes it through.
- `MessageComposer`, after review: with `textDisabled` and a host that takes GIFs (`onGif` / `onPickGif`), the emoji button stays and opens the picker on its GIF tab, with no Emoji / GIF tabs. A chat that takes no text usually still takes GIFs, and a GIF picked is staged like any attachment, which opens the text box for a caption.
- `PollBuilderDialog`: a multiple-choice poll always lets voters change their votes, so with Multiple on, Lock votes shows off and is disabled, the summary says votes can change, the preview shows it, and the poll is published with `canChange` true. Turning Multiple off again brings back what Lock votes was set to. No props changed.
- `meta.json`: `textDisabled` on both composers.
- Used by the app: a chat that lets the reader send images or files but not text keeps its composer, with the + menu, in the web and native trees (v3 web UI polish, #10814); the web poll builder.
- Not in the design export: to take back to it.

## 2026-12-03 — the payment builders key tokens by id and hold exact amounts (#10812), by hand
- `SendCryptoDialog`, `PrizeBuilderDialog`, `SwapOfferDialog`: a token is told apart by `id` (`CryptoToken.id`, `PrizeToken.id`; the symbol without it), as the wallet's are since 2026-10-27, so two tokens sharing a symbol are both offered and each is its own. The drafts' `tok`, `give` and `get` name the id; the token pickers key their rows by it (`SwapOfferDialog` passes it to `TokenPicker`).
- The same dialogs hold amounts exactly: `CryptoToken` and `PrizeToken` take `decimals`, and `bal`, `fee`, `min` / `minPer` are bigint counts of the token's smallest unit. What's typed is read with `textUnits`, compared as bigints, shown with `formatUnits` (rounded down to `dp`), and the quick chips pick with `shareUnits` (Max is all of what's available, exactly). `pricing` takes and returns units (`amount: bigint` → `{ fees: bigint; min: bigint }`); `depositFees` returns them. `Transfer.amount` / `fee`, `Prize.amount` / `fee` and `SwapOffer.giveAmount` / `getAmount` are bigint units.
- No amount text has more decimals than its token, so what's shown is what's sent. A typed or pasted amount is cut to the token's decimals as it's typed (`capAmount`, as WalletSend's typed amounts are), and again when another token is picked or the swap is flipped. `SwapOfferDialog`'s price chips fill the ask in at 4 significant digits rounded to the asked token's unit (`askText`); they used to give "0.0000008548" for an 8-decimal token, which asked for 85 units, and could give exponent form ("1.234e-7", read back as 1.2347).
- `lib/amount.ts`: `textUnits`, `unitsInput`, `formatUnits`, `shareUnits`, `capAmount`, `askText`, spec'd. `meta.json` (`pricing`, `depositFees`) and the docs' sample tokens updated.
- Used by the app: the web composer's Send crypto, Prize and Swap builders.

## 2026-12-03 — a swap offer's details, and the hover bar at its measured width (#10807), by hand
- `SwapOffer`: `onDetails` (optional): the amounts are a button that opens the offer's details. Without it they're only shown, as before. `meta.json` (the new prop).
- `SwapOffer`: the amounts as a button take Enter and Space as a button does, and are a static `role="button"` (two branches over one `legsBody` snippet), so svelte-check has no a11y warning for them.
- `lib/hoverBar`: `barPlacement` and `overBubble` take the bar's width (`barW`, default `BAR_W`, the widest bar). `MessageGroup` measures the bar it shows once it's laid out and places it again at that width, so a bar with fewer buttons sits at the bubble's end too; the pointer's way to a bar beside a deleted placeholder uses it as well.
- Used by the app: the web conversation's swap offers open a details dialog (DialogShell, ProgressTimeline); every message's hover bar.

## 2026-12-03 — ChatBubble, MessageGroup, Banner and ComposerBar: bot messages (#10805), by hand
- `ChatBubble`: `typing` (optional). A bot still working on its reply shows `TypingIndicator`'s bubble in the bubble's place, with `text` as its label.
- `MessageGroup`: `botBadge` (optional), a label (resource key or literal text). With it, the bot mark (`--icon-bot`, accent, 14px) follows the sender's name, labelled by it.
- `GroupMessage`: `byline` (optional), a line over the message in small `--ink-3` text, truncated. It carries a bot reply's "@alice used /poll".
- `Banner`: `body` (optional), a snippet with the text as the host renders it (markdown, links), shown in its place.
- `ComposerBar`: `bannerBody` and `onBannerDismiss` (optional), passed to its banner as `body` and `onDismiss`.
- `meta.json` updated (the four).
- Used by the app: bot replies in the conversation (both trees). The placeholder while a bot works, the bot mark by its name, who used which command over its reply, and its ephemeral reply over the composer for a minute with a ×.

## 2026-12-03 — GroupSettingsDialog: tipping and adding members on the Permissions page (#10823), by hand
- `GroupSettingsDialog`: two general rows for a group or channel, drawn like the others: "Tip messages" (`tip`, Moderation, default member) and "Add members" (`addMembers`, Members, default admin). The Add members row shows only with the new `addMembers` prop (optional, default false): a channel whose members can be added, not only invited. New strings `ui.groupSettingsDialog.perm.tip` and `perm.addMembers`.
- The general rows move to the module script as the exported `GENERAL_PERMISSIONS` (they were the instance's `GENERAL`), so the app can check that it saves every row the dialog shows. They draw as before.
- `meta.json` updated (`addMembers`).
- Used by the app: Manage's Permissions page, editable for whoever may change the permissions and read only for everyone else (members now reach it from the nav too).
- Not in the design export: to take back to it.

## 2026-12-03 — ProposalMessage: collapsed (#10809), by hand
- `ProposalMessage`: `collapsed`, `expandLabel` and `onExpand` (all optional). Collapsed, the card is one line in the shell: its outcome pill, its title (truncated) and a chevron, with the time under it. Pressing it (or Enter / Space) calls `onExpand`. `expandLabel` is its tooltip and, with the title, its accessible name.
- Used by the app: a proposals chat's proposals whose type the reader's filters hide, or that they collapsed from the message menu, as the old trees' collapsed proposals (v3 web UI polish, #10809).
- Not in the design export: to take back to it. The folded card wants a look from design.

## 2026-12-03 — Wallet: All activity paging, the send's receipt ref, settings' forgotten PIN and token list (#10826), by hand
- `WalletMain`: `allHistory` (`{ more, loadingMore, failed }`), `onMoreAllActivity` and `onRetryAllActivity` (all optional). All activity gets a Load older at its foot, like the token page's, and a line for each token whose history failed (`ui.walletMain.historyFailedBody`) with Try again. A failed token no longer leaves All activity looking empty. Without these props it's as before.
- `lib/wallet`: `txRefOf(result)`, the result's `ref` (a string) when it has one, else its id (`txIdOf`). `WalletSend`'s receipt shows it, so a host can key its activity by an id people don't know the transaction by (the app's is the ledger and the block index) and show the block index. `onSent`'s docs on `WalletMain` and `WalletSend` say so.
- `WalletSettingsDialog`: `onForgotPin(mode)` (optional). Where the current PIN is asked for (changing it or turning it off), "I've forgotten my PIN" (`ui.walletSettingsDialog.forgotPin`, new) closes the sheet and hands over to the host. Not offered without it.
- `WalletSettingsDialog`: the hand-picked token list offers every token in `tokens`, not only those with a balance, so a token about to be received can be picked. Its count is of those. The automatic list still picks from the tokens held.
- `meta.json`: the new props, and `tokens`' doc.
- Used by the app: the web wallet (v3 web UI polish, #10826).

## 2026-12-03 — JoinGateDialog: title, a refused requirement, a row's action (#10815), by hand
- `title` (optional, `ui.joinGateDialog.title` by default): the dialog's title and its Join without a payment, so a channel's requirements after its community's read "Join channel".
- `Gate.refused` (optional): the host's join was refused for this requirement. The row shows not met (`todo`), whatever its other figures say, with this text as its detail. A refused payment or balance shows "Check again" under it (with `onRecheck`); a refused neuron doesn't offer its toggle again.
- `Gate.action` (`other` rows, optional) and `onAction(gate)`: a button under a row that isn't met, for something the user can do here to meet it (the app's is verifying a credential). Its spinner shows until `onAction` settles; a rejection leaves the row as it was.
- `meta.json` updated (`title`, `onAction`). The component's spec is unchanged.
- Used by the app: the web join gate dialog (v3 web UI polish, #10815).

## 2026-12-03 — PinBoxes (#10795), by hand
- `PinBoxes` (new): `WalletSend`'s six-box PIN moved out (one invisible input over the boxes for typing, paste and one-time-code autofill; a dot per digit; the next box ringed in the accent while focused), with `value`, `length` (default `PIN_LENGTH`, 6), `label`, `onInput`, `onComplete` (all the digits in) and `error` (the boxes in the danger colour). Anything but 0-9 is dropped (`lib/pinBoxes.ts`, `typedPin`). It exports `focus()`. `WalletSend` draws it in place of its own markup (and passes `error` after a refused PIN, which it didn't colour before). Exported from `lib/index.ts`; `meta.json` (new entry).
- Used by the app: the web PIN prompt for tips, prizes, swaps and gates, and Set PIN after Forgot PIN, which were one masked field (v3 web UI polish, #10795).
- Not in the design export: to take back to it.

## 2026-12-03 — MediaViewer ported, and MediaMessage's held media (#10804), by hand
- `MediaViewer` (new), ported by hand from `lib/MediaViewer.dc.html` (source hash `70bfbc8d`, the 2026-11-17 export): the header (avatar, sender, time; Download, Reply, Forward, Close), ‹ › and ←/→, dots and "2 / 5", the caption, the quick reactions with `EmojiPicker` over the viewer, the zoom pill, zoom 1×–4× (wheel, double click, pinch, + − 0) with pan only on an overflowing axis, a rubber-band edge and a fling, the bar fading after 3s, and `touch` (drag between items, a tap toggles all the chrome) and `topInset` for native. Esc goes through `use:modal` (the picker first, then the viewer). New strings under `ui.mediaViewer`; Reply is `ui.common.reply`. Exported from `lib/index.ts`; docs: Features › Dialogs; `meta.json` (new entry); `MediaViewerItem` in `types.ts`; `export-manifest.json` and EXPORT.md.
- Beyond the export, to take back to it:
  - `index` is bindable, and an item may carry its message's own `sender`, `senderColor`, `senderAvatar`, `when`, `caption` and `selected`, so a host pages through several messages, not only an album's items. `onReact` gets the item's index too.
  - A button whose callback isn't given isn't shown (Close always is), and without `onReact` there are no quick reactions: a reader who can't reply, forward or react isn't offered it.
  - An item's `video` plays: a video's poster is `src`, the design's play button starts it and the video's own controls take over once it has (`onPlay` tells the host, which stops any other); a GIF's `video` loops, muted. `fallback` shows where `src` won't load (an image's thumbnail).
  - Dots only up to ten items (a chat's gallery can be long); the counter always.
  - A video is `preload="none"`: paging onto one shows its poster and fetches nothing until it's played (low bandwidth).
  - The export's placeholder sender ("Alice Anderson") and time default to empty.
- `MediaMessage`: `held`, low bandwidth's held-back full size: the tile's veil with a download mark and "Load image" / "Load GIF" (`ui.mediaMessage.loadImage`, `loadGif`), which calls `onOpen(0)` as the tile does. `meta.json`.
- Used by the app: `core/MediaViewer`, the web and native conversations' viewer, paging through the loaded events' media (`logic/conversation/mediaGallery`); `held` from `messageRow`.
- `held` is not in the design export: to take back to it.

## 2026-12-03 — WalletSwap and WalletSend: the old wallet's money rules (#10827), by hand
- `WalletSwap`: `slippagePct` (optional): the slippage every swap allows, fixed by the host. With it there's no slippage picker, and "Minimum received" and the swap step's hint use it. Without it, the user picks one as before.
- `WalletSwap`: `minFees` (optional): the least a swap may be, in the token's fees. An amount under it is too small, and the amount reads "Must be at least {min} {symbol}" (`ui.walletSwap.belowMinimum`, new). Without it, 3 fees or less is too small, as before.
- `WalletSend`: `btcDeducted` (optional): what each Bitcoin route takes from what arrives, shown in its fee and taken off "They receive", as a chain route's `deducted` is.
- `WalletMain`: `btcDeducted`, passed to `WalletSend`; `swapOptions` takes `slippagePct` and `minFees`.
- `meta.json` updated.
- Used by the app: the web wallet's Swap at a fixed 2% slippage with a 10-fee minimum, and its Bitcoin sends, where the ckBTC minter's fee comes out of the amount.

## 2026-12-03 — AccessGates: balance tokens and a gate limit (#10817), by hand
- `AccessGates`: `balanceTokens` (optional), the tokens a minimum balance gate's picker offers when they differ from `tokens` (which payment gates keep). Without it, both use `tokens` as before. `max` (optional): once there are that many rules, Add requirement goes and nothing more is added. Without it, no limit.
- `GroupSettingsDialog`, `CreateGroupDialog`: `gateBalanceTokens`, `gateTypes` and `gateMax`, handed to `AccessGates` as `balanceTokens`, `types` and `max`. `GroupSettingsDialog.canEditGates` (optional): whether its gates can be added and changed, in place of `isDiamond` (which still decides going public).
- `meta.json` updated (those props).
- Used by the app: the web gate editors offer every token to balance gates, stop at 10 gates, never offer the unique-person gate, and don't ask for Diamond to edit an existing group's gates.
- Not in the design export: to take back to it.

## 2026-12-03 — MessageComposer: an image emoji from the host's panel (#10839), by hand
- `MessageComposer.insert` also takes `{ key, emoji }`, an image emoji (`PickerEmojiItem` of kind `image`): it goes in at the caret without focusing the field, as one through the host's editor (`insertEmoji(code, false)`), else as its `text`.
- `ComposerEditor.insertEmoji` takes `focus`, as `insertText` does; the composer's own picker passes true.
- `meta.json`: `MessageComposer.insert`'s type and doc.
- Used by the app: the native emoji panel's custom emoji.

## 2026-12-03 — Manage: small fixes and user groups (#10820), by hand
- `GroupSettingsDialog`: a read-only Rules page shows no character counter and no hint under the rules.
- `CreateGroupDialog`: an embedded channel starts private, as its hint says channels do (it started public).
- `GroupPanel`: the bots view says no bots are installed to someone who manages them too, while there are none installed and none to add (it was blank).
- `GroupPanel.viewRequest`: `"usergroup:<key>"` opens that user group.
- `UserGroupDialog`: `checkName` (optional): the host's rules for a name, giving what it is saved as (the @mention shows that, and duplicates are checked on it) and why it can't be one, shown under the field and blocking Save. `nameMaxLength` (default 40) sets the field's maxlength.
- `ui.inviteDialog.inviteAndShare` reads "Invite & share", as Manage's nav has it.
- `meta.json` updated (`UserGroupDialog.checkName`, `nameMaxLength`, and `GroupPanel.viewRequest`'s doc).
- Used by the app: Manage (#10820).

## 2026-12-03 — the type-the-name check moves to `lib/typedName.ts` (#10842), by hand
- `DeleteGroupDialog`'s check that the typed name matches (case and the spaces around it aside) is now `nameTyped` in `lib/typedName.ts`, so the app's native delete sheet arms its Delete by the same rule. The dialog behaves as before.
- Not in the design export: to take back to it.

## 2026-12-03 — SettingsValue's menu for the host, ProfileDialog's site switch (#10833), by hand
- `SettingsValue`: new `onMenuChange(close | undefined)`: the row's menu opened, with how to close it, or closed (also when the row goes with it open). A host that closes what's open itself registers that close: the native tree's Android back closes the menu before it pops the page.
- `ProfileDialog`: new `siteSwitchText` (`{ title, hint, action }`, literal text) and `onSiteSwitch`: with both, Appearance ends with a row like Storage's Clear cache, its outline button switching to the host's other site. The design has no such row (TODO(design)).
- `meta.json`: the three new props.
- Used by the app: the native settings pages with value menus (You → Chats, a group's and a community's permissions, access gates), and the web's "Switch to mobile site" in a build with the native tree.

## 2026-12-03 — ThreadPanel: `header`; ThreadList: `tabsSize` (#10845), by hand
- `ThreadPanel`: `header` (optional, default true): the panel's own header (Back or Close, "Thread", the chat's name). False leaves it out, for a host with a header of its own, as `ThreadList`'s `header` does. `meta.json` (`header`).
- `ThreadList`: `tabsSize` (optional, `md` by default): All / Unread's `SegmentedTabs` size, `sm` for the compact bar. `meta.json` (`tabsSize`).
- Used by the app: a native thread shows the native page header (the platform's back) over the panel, and the native threads list has the compact All / Unread.
- Not in the design export: the prototype's native thread and threads list are drawn inline.

## 2026-12-03 — MessageGroup press feedback, a toast action in place of Undo (#10836), by hand
- `MessageGroup`: `pressScale` (default off): halfway through a touch hold (250ms of the 500ms) the message's row eases down to 0.95 (150ms ease-out), back on release or a move; it snaps back to full size just before the menu opens, so the menu measures and copies it at its size. None under reduced motion. `meta.json` updated.
- `MessageLongPressMenu`: the message's copy eases in from 0.95 (150ms ease-out, none under reduced motion), the way back from the hold.
- `ToastQueue.show` takes a `ToastAction` (`{ label, run }`) in place of an Undo: the toast shows `actionLabel` (`NativeToast`) with the check icon (`Toasts`), stays 5s, and goes as the action runs. `meta.json` updated (`Toasts`).
- Used by the app: the native conversation's long-press (the old mobile tree's press feedback), and the native reminder toast's View, which opens the OpenChat Bot's DM.

## 2026-12-03 — BotDialog: the install button's label (#10796), by hand
- `BotDialog`: new `installLabel` (optional, `ui.botDialog.installIntoGroup` by default), the install step's button, for a place that isn't a group. `meta.json` updated.
- Used by the app: a bot opened from a direct chat with it says "Install bot", with "this chat" as its `groupName`, where it said "Install into group" and "this group".
- Not in the design export: to take back to it.

## 2026-12-06 — native: GettingStartedCard, for a new account's Chats (#10835), by hand
- **GettingStartedCard** (`src/native`), from the prototype's card on Chats (`v.ob`, notes §3.1): 20px radius, 18px 16px 10px padding, a 150° gradient from the accent mixed 22% into `--surface-1` down to `--surface-1`, ringed 1px in the accent at 26%. The title 20px/800 and the line under it 13.5px `--ink-3`; a 4px progress bar in the accent (easing 0.4s, none with reduced motion); the steps, each at least 56px: a 32px dot with the step's icon in the accent and a chevron (mirrored in RTL), or, once done, a tick in `--status-online` on its 16% tint, the label in `--ink-3`, and no press. The close (32px, a 14px `--ink-3` cross) shows only when the host passes `onClose`. All text is the host's (`label`, `title`, `sub`, the steps', `doneLabel`, `closeLabel`). `GettingStartedCardStep` in `types.ts`.
- The prototype's black-alpha track and dots (`rgba(0,0,0,.25)`, `.28`) are `--overlay-2` here, so they work in light mode too.
- `meta.json`: the new component.
- Used by the app: the native Chats screen, for an account under 14 days old, with three steps (the recovery phrase step waits on a backend).
- Not in the design export: to take back to it.

## 2026-12-06 — Avatar: `initial` (#10913), by hand
- `Avatar`: new `initial` (optional, none by default): a letter on the gradient where there is no image, or the image fails to load, at 40% of the size, 700 weight, in AvatarStack's ink on the gradients. `meta.json` updated.
- Used by the app: the incoming call card in both new trees, which shows the chat's picture, else the initial of the person's or group's name, where it used to show an identicon or the default group picture.
- Not in the design export: to take back to it.

## 2026-12-03 — ConversationHeader: search in the chat, by hand
- `ConversationHeader`: `search` (optional), `HeaderSearch` (`open`, `query`, `status`, `onInput`, `onOlder`, `onNewer`, `onClose`; `status` a `HeaderSearchStatus`: idle, searching, the match shown of how many, or none). While `open`, search takes the buttons' place, as the canvas's option 3a (2026-12-03): the header on `--surface-2`; the avatar, name and line under it where they were (the name area giving up room, at most 44%); the call, action and ⋯ buttons fading out to the right while a 38px field on `--field` grows out of where they were (width over 260ms), with the search icon, the query and the count at its end (mono, tabular figures, a steady 7ch, "No matches" in `--status-warning`); Previous (older), Next (newer) and Close fading in a beat later; the side panel toggle staying last. The field shows the accent ring while focused (the input draws none of its own); the caret goes into it as it opens. Enter is the previous (older) match, Shift+Enter the next, Escape closes. Only fades under reduced motion. Strings under `ui.conversationHeader.search`.
- `meta.json` updated. `HeaderSearch` and `HeaderSearchStatus` exported from the component's module script.
- Used by the app: the web conversation's search in the chat (the search icon after the call buttons).
- In the design: the canvas's ConversationHeader and the OpenChat App prototype (2026-12-03).
- Also, by hand after review: the field grows from a header button's 38px (`--control-header`), not 34px; in a narrow header it keeps at least 300px for itself and its buttons (less only if the header can't give it), the name giving way, and below a 480px header the avatar stands alone (the header's width, bound: a container query's layout containment would trap the ⋯ menu's z-index).
- Also, after review: as the search closes, focus goes back to what opened it (the search action), not to the page. Escape closes it from the field or any of its buttons; Enter steps only from the field; neither acts while an IME is composing.
- Also, after a second review: focus goes back to the search action only when the user closed the search (Close, Escape), not when the host closed it (going to another chat, where focus stays where the user clicked). Without `onTogglePanel` the header no longer ends in an empty item (12px more at its right edge than before the search).

## 2026-12-07 — global.css: the search highlight, by hand
- `global.css`: `::highlight(oc-search)`, the look of a chat search's words in the match shown (a CSS custom highlight the app registers as `oc-search`). Behind the words, `--accent-dim`; in a sent bubble (`[data-bubble-sent]`), whose colour is the accent already, `--bubble-text` at 25% instead. The text keeps its own colour.
- Used by the app: the web conversation's search in the chat, which highlights its words in the match shown as well as marking the message.
- Not in the design export: to take back to it.

## 2026-11-24 — the native kit's PinPad, for the native PIN sheet (native N10b #10378), by hand
- `native/PinPad.svelte` (new) and `native/pinPad.ts` (new, specced): the PIN sheet's dots and keypad (native design notes §3.9 PIN sheet; the prototype's PIN sheet): six dots filled in the accent as digits go in, over a 3 × 4 keypad (1–9, then 0 with delete beside it); the keyboard's digits and Backspace work too. The digits are the host's (`value`, `onInput`, `onComplete`); `label`, `deleteLabel` (new keys `ui.native.pinPad.label` / `.delete`) and `disabled`. Exported from `native/index.ts`; `meta.json` (`PinPad`).
- Used by the app: the native shell's PIN sheet, which answers the client's PIN prompt for every transfer (the wallet's Send and Swap now, the builders later).
- Not in the design export: the prototype draws the PIN sheet inline in `NativeApp.svelte`. Its delete key uses the `back` icon, as the prototype's does.

## 2026-12-04 — scrollbars show only while scrolling or hovered (#10896), by hand
- `global.css`: a scroller's thumb is transparent until the scroller has `[data-scroll-hover]` or `[data-scrolling]`, then fades out (0.3s, on `scrollbar-color` in Chrome and Firefox, set only on `[data-scroller]`; Safari's `::-webkit-scrollbar-thumb` can't transition, so it shows and hides at once). No `:hover` rule and no `*` transition: showing the thumb on every hovered element made whole subtrees recalc their style on each pointer move (about 7x the style time of before). Only the thumb's colour changes: the thin bar keeps its width, so nothing shifts. The page's own bar (the root's) shows only while the page scrolls; Safari styles that bar from `<body>`, so `:root[data-scrolling]>body` shows it there. Reduced motion: no fade. Native (`data-platform="native"`) and the scrollers that hide their bar (`scrollbar-width: none`) are as they were.
- `lib/behaviours/scrollActivity`: `installScrollActivity()` (exported from `lib/behaviours`, not part of `installBehaviours`), with passive, capturing listeners on the document. It marks scrollers only: `data-scroller` on an element found to scroll; `data-scroll-hover` on the scrollers under the pointer (`pointerover`, not touch; whether an element scrolls is its computed overflow, read once and cached; never the root or body); `data-scrolling` on a scroller the user scrolls, cleared 0.8s after its last scroll. A scroller is marked scrolling only by a scroll within 0.5s of a wheel, touch move, scroll key or pointer press, so the app's own scrolls (opening a chat, following new messages) don't flash the thumb; once marked, every scroll keeps the mark (momentum, smooth scrolling, dragging the bar). The logic is `scrollActivity` and `scrollHover`, with a spec. No component or prop changed, so `meta.json` is as it was.
- The docs page (`Docs.svelte`) keeps its own always-visible thumbs.
- Used by the app: the web tree calls `installScrollActivity()` (v3 web UI polish, #10896). Not in the design export: to take back to it.

## 2026-12-07 — ChatListPanel: the list's scrollbar beside the rows (#10896), by hand
- `ChatListPanel`: the list's scrollbar sits in the panel's right padding, beside the rows rather than in their width, so the rows' right edge stays where the search field's is, and a bar showing, hiding or taking no room (overlay bars) moves nothing. The list keeps the bar's space whether or not its rows overflow (`scrollbar-gutter: stable`), reaches into the panel's padding by at least the bar's width and pads the rest; a bar wider than the padding (Chrome's thin bar is 11px, the padding 10px) still leaves the rows their width.
- `lib/behaviours/scrollbarGutter` (new): a Svelte attachment keeping `--scrollbar-gutter` on a scroller at its bar's width (0 for overlay bars; CSS can't tell them apart, and the width differs by browser). A ResizeObserver measures it again as the scroller's content box changes (Safari keeps no space for a styled bar until the content overflows; a mouse plugged in turns overlay bars classic). No prop changed, so `meta.json` is as it was.
- Used by the app: the web tree's chat list and a community's channels. Not in the design export: to take back to it.

## 2026-12-07 — ChatListPanel: `scrollTabs`, the tabs scrolling with the chats (#10896), by hand
- `ChatListPanel`: `scrollTabs` (default false): the filter tabs, and a search's tabs in their place, are the first thing in the list and scroll away with the chats; only the header and the search stay put. The Thread replies row then scrolls too, after the tabs, whatever `scrollThreads` says. The tabs and the list are one scroller, its bar beside the rows (the entry above); a search starting or ending, or another search tab picked, scrolls it back to the top, so a search's tabs and first results are in view (without `scrollTabs` each list is a new one, so starts at the top anyway). The push between the filter tabs and the search's is unchanged.
- With `scrollTabs` the list starts a little further below the search, so the rows don't go out of sight right under the field: the scroller starts `--space-4` lower, and the tabs (or the first rows) `--space-8` lower than before, the `--space-4` inside it room for the tab plate's shadow, which the scroller would clip. Without `scrollTabs` the panel is as it was.
- `meta.json` updated.
- Used by the app: the web tree's chat list and a community's channels (the user's request, polish of #10897), and its skeleton.
- Not in the design export, whose tabs stay above the list: to take back to it.
- Also, after review: the list's gutter and the tab plate's room use logical sides (`margin-inline-end`, `padding-inline-start` …), so in a right-to-left page the bar and its space are on the left, the rows still line up with the search field and no thumb sits over the avatars. `scrollbarGutter`'s width doesn't depend on the side.

## 2026-12-03 — BotDialog and AuthDialog: class names that clashed (#10783), by hand
- `BotDialog`: a blocked command chip has `class:blocked`, and the "N commands will stop working" box had the class `blocked`. The box's rule matched the chip too, so a blocked chip was a column flex box with the box's 14/16 padding and large radius. The box's class is `blocked-note` now; a blocked chip is the struck-through chip the design draws, the same size as the others.
- `AuthDialog`: the referrer field's icon, in paste-a-link mode, had `class:link`, and took the resend button's `.link` rule (`margin-top: 6px`, its font). The icon's class is `link-glyph` now, so it sits where the search icon does.
- `classClash.spec.ts` (new, `src/lib/styles`): fails when a `class:x` directive in a library component meets a rule `.x` written for another element whose own class is `x`. Known and left: `ProfileDialog`'s `step-primary` `class:locked` (harmless: the later `.step-primary` rules override all of `.locked` but `flex: none`) and `CallPanel`'s `class:sharing` (#10782 renames the pill's class).
- No props changed, so `meta.json` is as it was.
- Used by the app: the web bot dialog's permissions step (a blocked command's chip) and the web sign-up's referrer field in paste-a-link mode (v3 web UI polish, #10783).

## 2026-12-03 — loading states for the CHIT dialog, the claim history and the share picker (#10705), by hand
- `skeleton-shape` (new mixin, `_mixins.scss`): a skeleton's shape in a component's real chrome, the shimmer invisible for the skeletons' wait, then a short fade in, as Skeleton's rows; the still tint after the same wait under reduced motion. It's the on-shape form of `.oc-loading-part` (a wrapper's, global.css): one keyframe, `oc-loading-in` (moved beside `oc-dlg-in`), and one wait for both, `var(--skeleton-delay-from, var(--skeleton-delay, 300ms))` (`.oc-loading-part` read `--skeleton-delay-from` or 300ms; a host may now also set `--skeleton-delay`).
- `ChitDialog`: `loading` (optional), till the user's CHIT is known. The card (560px), its header (title, Back, settings, leaderboard, close) and the body's chrome are real: the ring's empty track with "Day streak", "Collected", the milestones' box and empty bar, the rows' tiles. The subtitle, streak, balance, all-time line, milestone heading and rate, the claim button, its note and the calendar link, and the rows' text are shapes, after `SKELETON_DELAY_MS` (`pinSkeletonWait` on the loading body), announced once as "Loading…". No claim.
- `ClaimHistoryDialog`: `loading` (optional): the card (600px) and header real, the streak a shape; the calendar loading, inert; the cover row's tile real, its text shapes. `ClaimCalendar`: `loading` (optional, layout "bar"): the month bar (paging off) and the month's days as they'll be, the month's totals and each day's amount as shapes.
- `ChatPicker`: `itemLoading` (optional): the item's card with its tile and its text as shapes (announced once), the search and the chats real but inert till it's known.
- `meta.json` updated (`ChitDialog.loading`, `ClaimHistoryDialog.loading`, `ClaimCalendar.loading`, `ChatPicker.itemLoading`).
- Used by the app: the web CHIT dialog and claim history till the first sync, sharing a puzzle result till today's puzzles are known (#10705), where a spinner in a smaller dialog shell was. The app keeps one instance and turns `loading` / `itemLoading` off as the data comes, so the dialog doesn't enter again (veil and card) and focus stays where it was.
- Not in the design export: to take back to it.

## 2026-12-07 — lib/pollDraft: the poll builder's rules, for native N9 (#10376), by hand
- `lib/pollDraft.ts` (new, specced): what `PollBuilderDialog` held inside, so the app's native Poll screen holds a poll back for the same reasons. `PollDraft` and `PollLimits` (moved here; the dialog's module script re-exports them), `POLL_DURATIONS` (the six lengths, as the dialog's resource keys and milliseconds) and `POLL_DEFAULT_DURATION`, `pollAnswers`, `repeatsAnswer`, `pollBlock` (why it can't be published yet: no question, fewer than two answers, a repeated answer ignoring case, an answer too long), `pollCanChange` and `pollDraft` (the poll as published, its end stamped then).
- `PollBuilderDialog` uses them. Nothing it shows or does changes.
- Used by the app: the web's Poll dialog, and the native Poll screen (N9).

## 2026-12-08 — ChatPicker: chats loading (#10705), by hand
- `ChatPicker`: `chatsLoading` (optional), for chats not known yet: "Recent chats" over six chat rows drawn as the list draws them (56px, a 36px face), their face, name and kind as skeleton shapes after `SKELETON_DELAY_MS` (`pinSkeletonWait`), the search inert; announced once as "Loading…" (by the item's card when `itemLoading` too). `meta.json` updated (`ChatPicker.chatsLoading`).
- Used by the app: the share picker's first frame while its code loads (the web DialogFrame, with `itemLoading`), so the frame is ChatPicker's own loading state rather than a copy of it.
- Not in the design export: to take back to it.

## 2026-12-08 — DialogShell: a named back arrow; ChitDialog: a named close (#10705), by hand
- `DialogShell`: `backLabel` (optional, "Back" by default): the back arrow's name, for a dialog whose Back says where it goes ("Back to CHIT"). `ChitDialog`: its close button is named ("Close", `aria-label` and `title`), as the other dialogs' are. `meta.json` updated (`DialogShell.backLabel`).
- `ChitDialog`'s loading state: the streak's shape in the ring is smaller (38 × 22, was 44 × 28), with a gap over "Day streak" at the same line height; the "Ways to earn" row has its chevron, as when loaded.
- Used by the app: the claim history's first frame, whose Back is named as the screen's; and the hand-off from a frame to its screen keeps focus on the same control, found by its name.
- Not in the design export: to take back to it.

## 2026-12-08 — lib/prizeGates: the values a prize's restrictions offer, for native N9 (#10376), by hand
- `lib/prizeGates.ts` (new): `PRIZE_GATE_OPTIONS`, the CHIT, streak and account-age values `PrizeBuilderDialog` offered from inside, so the app's native Prize screen offers the same.
- `PrizeBuilderDialog` uses them. Nothing it shows or does changes.
- Used by the app: the web's Prize dialog, and the native Prize screen (N9).
- Not in the design export: to take back to it.

## 2026-12-08 — lib/swapOffer: a swap offer's ask priced from the market, for native N9 (#10376), by hand
- `lib/swapOffer.ts` (new): `SWAP_PRICES` (the Market / +2% / +5% / +10% chips), `swapAsk` (what to ask at the market rate plus a premium) and `swapVsMarket` (how far an ask is from it), which `SwapOfferDialog` worked out inside, so the app's native Swap offer screen prices an offer the same way.
- `SwapOfferDialog` uses them. Nothing it shows or does changes.
- Used by the app: the web's Swap offer dialog, and the native Swap offer screen (N9).
- Not in the design export: to take back to it.

## 2026-12-08 — AuthDialog: a host call given up says nothing (#10901), by hand
- `AuthDialog`: a host call (`onMethod`, `onSignup`, `onRequestEmailLink`, `onLinkCode`) that rejects with `CANCELLED` (`lib/behaviours/optimistic`) ends the waiting with no failure line: the person gave it up (dismissed the passkey prompt), so the choices or the sign-up form come back as they were. Any other rejection shows a failure as before. `onMethod` and `onSignup`'s docs say so; `meta.json` updated.
- Used by the app: the web tree's sign-in and sign-up, and signing in again (v3 web UI polish, #10901).

## 2026-12-09 — AuthDialog: busy buttons spin (#10945), by hand
- `AuthDialog`: a button whose host call is under way shows a spinner (Button's busy spinner, in the button's colour) and is `aria-busy`, where before it only went disabled. Continue, while the account is created, keeps its ready look and shows the spinner before "Creating your account…". On sign-in, the passkey button, the method tile or option, the wallet picked, and the email and code send buttons show it in place of their icon. The busy button stays at full strength while the other choices fade (for the send buttons, the rest of their field fades). "Creating your account…" is also said in a visually hidden status, as a disabled button's new label isn't read out. The pointer shows progress over them. No props change.
- Used by the app: the web's sign-in and sign-up dialog.
- Not in the design export: to take back to it.

## 2026-12-13 — NativeAlert: `confirmDisabled` (#11018), by hand
- `NativeAlert`: `confirmDisabled` (new, false by default): the confirm button waits while the dismiss button still works, unlike `busy`, which holds both. `meta.json` updated.
- Used by the app: the native swap offer's Accept, while the wallet's balance is read.

## 2026-12-08 — WalletMain: Send to a saved recipient in an empty wallet (#10904), by hand
- `WalletMain`: a saved recipient's Send, in a wallet that holds nothing, opened `WalletSend` with no token it could send, which shows only its header: a blank pane. It asks which token instead (Send's picker, "Nothing to pick" in an empty wallet), as Send without a token does, and the token picked opens Send to the recipient's address (so balances still loading lose nothing). A wallet holding anything opens Send as before.
- `lib/wallet.ts`: `recipientSendOpensForm` (specced), the decision; `pickedFlow` takes the picker's `address` (specced), kept for a Send.
- No props changed, so `meta.json` is as it was.
- Used by the app: the web wallet's Recipients (v3 web UI polish, #10904; the app's `/wallet/send?token=` for a token you hold none of gets the same picker).
- Not in the design export: to take back to it.

## 2026-12-13 — PollVotesList (new, #11023), by hand
- `PollVotesList`: a public poll's who-voted list (the question, then each answer's share, count and voters as `MemberRow`s). It was inline in the app's web dialog; moved here as it was so the native sheet draws the same list.
- Used by the app: the web's View votes dialog and the native View votes sheet.
- Not in the design export: to take back to it.

## 2026-12-08 — SegmentedTabs: the plate follows the inline direction (#10923), by hand
- `SegmentedTabs`: the sliding plate was placed by the picked tab's physical `offsetLeft` (`left: 0` and `translateX`). Right only for the direction the bar was measured in: when the page's direction flipped afterwards (the app sets `dir` from the locale, the docs page's Direction picker), nothing resized, so nothing measured it again, and the plate stayed on the old side, over another tab ("All" picked, the plate over "Unread"). The plate's place is now kept from the bar's inline start (`lib/tabPlate.ts`, new, specced: `platePlace`) and set as `inset-inline-start`, so it stays under its tab in either direction. The slide is on `inset-inline-start` in place of `transform` (a flip of direction doesn't slide; checked in Chromium, WebKit and Firefox).
- No props changed, so `meta.json` is as it was.
- Checked the other indicator controls: the native `TabBar`, `SettingsSegmented` (SegmentedTabs `sm`, fixed with it), and the profile, wallet and settings choices (`class:on` per item) draw their selection on the item itself, so they follow the direction already.
- Used by the app: every SegmentedTabs in the web and native trees (the chat list's filters, threads, activity, wallet, members, settings rows); the old UIs don't use it.
- Not in the design export, whose plate doesn't move: to take back to it.

## 2026-12-09 — Manage settings: language, permission defaults, pictures (#10819), by hand
- `LanguageSelect` (new): CreateGroupDialog's language field (flag and name, a searchable list below), moved out of it so GroupSettingsDialog asks the same way. CreateGroupDialog uses it and looks as before; an Esc while its list is open now closes only the list.
- `GroupSettingsDialog`: `value.info.language` (`GroupSettings.info.language`, new) puts a community's language field on the Overview page, and Save hands back the one picked; `languages` is the list it offers.
- `GroupSettingsDialog`: `permissionDefaults`, the permissions a new one gets, which the Permissions page counts changes against (the tab counts and "N changed") and "Reset to defaults" sets; without them, its own as before. One whose permissions are the host's defaults shows none changed (the app's swap offers are for nobody, and members can't invite, by default).
- `GroupSettingsDialog`: Esc while the role picker is open closes only the picker (it closed the dialog it was embedded in).
- `GroupSettingsDialog`: `cropImage`, the host's crop step for a photo or cover just picked; what it resolves with is shown and saved, null keeps the one before.
- `GroupPanel`: `permissionDefaults`, which the Permissions row's "N changed" counts against (a community's had counted against a group's, so rows it doesn't have counted as changed). Threads of their own count as the settings dialog counts them.
- `lib/groupPermissions.ts` (new, specced): `changedPermissions`, the count both use.
- `DialogFlow.run`: a call that rejects with `CANCELLED` (lib/behaviours/optimistic) fails with no error, as Optimistic and Waited already treat it: GroupSettingsDialog's Save keeps the edits with no "couldn't save" when the host's user declines a confirm.
- `meta.json` updated (the new props, and `LanguageSelect`).
- Review: `CreateGroupDialog.groupDefaults` (new), the host's default permissions for a group or channel, so a new one starts at what GroupSettingsDialog counts against and resets to (it started at the library's own, which then read as 5 changed); its counts use `changedPermissions` too. `lib/groupPermissions` also holds the general rows (`GENERAL_PERMISSIONS`, moved from GroupSettingsDialog; `generalPermissionRows`) and the starting set (`startingPermissions`), all specced. `GroupPanel.addMembers` (new) counts Add members only where it's offered, with the same rows and defaults as the dialog, so their counts agree.
- Tested by the user: `ManageDialog` and `CreateGroupDialog` no longer keep their card's opening transform once it has played (`oc-dlg-in` fills `backwards`, not `both`): the kept transform made the card the box their fixed popovers are placed in, so Manage's role picker landed offset by the card's position and clipped by it (on a wide window, out of sight). A pill that follows the default (tone `inherited`) shared its class with the threads-follow box, which drew it as a tall dashed column: that box is `.threads-follow` now, in both dialogs. The photo button's hover lays the overlay over its own surface (it went see-through over the photo). `LanguageSelect`'s list is a fixed overlay under the field, or above it without room, and closes on a scroll or resize: it no longer grows or scrolls the form.
- Review: the cards (`ManageDialog`, `CreateGroupDialog`) are `isolation: isolate`, the stacking context the kept transform used to give them, so Manage's "Discard changes?" confirm (z 68) stays above its embedded pages (z 70) without a transform.
- Review: `GroupSettingsDialog`'s Discard, after a photo or cover was picked and saved, goes back to that image (it went back to none, which the next save now sends as a removal).
- Used by the app: Manage's settings pages, Create, and the group panel (v3 web UI polish, #10819).
## 2026-12-09 — MessageComposer: text put back in the box without remounting (#10900), by hand
- `MessageComposer`: new `restore` prop (`{ key, text }`): each new `key` sets the box's text, as an edit's text is set (the host's editor takes it through `setText`), without focusing the field. The host puts back the text of a send the chat refused for its rules once the user turns the rules down. Remounting the composer to start it from the draft again lost what it held outside the draft: a voice take, and the native host's photos and videos picked; the mounted composer keeps them. `ComposerBar` passes it through.
- `meta.json`: `restore` added to `MessageComposer` and `ComposerBar`.
- Used by the app: the web conversation's composer and the native one, from the client's `draftRestoredStore` (logic/composer's `composerRestore`, specced). The old UIs don't use it.
## 2026-12-09 — text sizes follow the font size setting; unused layout tokens removed (#10794), by hand
- Text set in px (`font-size`, or the size in a `font` shorthand) ignored the font size setting (`--text-scale`). 321 such sizes in 48 components now follow it: a px that is exactly a `--text-*` token's size became that token (123), the rest go through `text-size($px)` (198). Library (25): AmountCard, CallEvent, ChatPicker, CopyButton, DailyResultMessage, DetailRow, FileMessage, LinkCard, LinkPreview, ListSectionLabel, MediaMessage, MessageActions, MessageComposer, PollMessage, PrizeMessage, ProgressTimeline, ProposalMessage, QuickAmountChips, RequirementChip, SortableInputList, StepIndicator, SwapOffer, Tooltip, TransferMessage, VoiceMessage. Features (23): AchievementToast, AuthDialog, CallPanel, ClaimCalendar, DiamondContent, ExploreCommunities, GroupStats, LeaderboardDialog, MemeFighterDialog, MiniCall, PollBuilderDialog, PrizeBuilderDialog, ProfileDialog, PuzzleDialog, SendCryptoDialog, SpeakRequests, SwapOfferDialog, VideoTile, WalletMain, WalletReceive, WalletRecipients, WalletSend, WalletSwap. The tooltip behaviour (`lib/behaviours/tooltip.js`, an inline style) sets its size from `--text-scale` when it shows (12px times the scale, 12px where no tree sets it), as it reads its colours.
- At the default setting nothing changes: every new size equals the old px at `--text-scale: 1` (checked per declaration, and every element's computed font size on the docs page matched before and after).
- Left in px, where a bigger or smaller size would break a fixed box or a glyph: initials, numbers and marks in fixed circles or squares (StepIndicator `.num`, ProgressTimeline `.dot`, FileMessage `.type`, ChatPicker `.item-tile`, the VideoTile, ManageChannels, SpeakRequests, MiniCall, SendCryptoDialog and CallPanel avatars, WalletRecipients `.initial` and `.chip-mark`, WalletSettingsDialog `.token-chip-mark`, MemeFighterDialog `.box-n` and `.field-n`, ProfileDialog `.step-n`, PuzzleDialog `.rule-n`, PrizeBuilderDialog's stepper `.step`, SendCryptoDialog's 22px `.to-label`, DiamondContent's 68px `.top-up` tile, ClaimCalendar's 58px day cells); emoji and flag glyphs (the MessageActions and MessageGroup quick reactions, MediaViewer `.quick`, ReactionChips `.peek-glyph`, EmojiPicker's cells and category tabs, MemeFighterDialog `.vibe-emoji`, the CreateGroupDialog and ExploreCommunities flags, native MessageLongPressMenu `.emoji`); badges 18–22px high (Pill, RequirementChip `.sm`, MediaMessage `.gif` and its video and caption chips (`.video-meta`, `.on-media`), PollMessage `.rule`, WalletRecipients `.lock` and `.net`, WalletSettingsDialog `.recipient-badge` and its pin badge, CallPanel's video tile `.tag`); and the invisible code inputs held at 16px so iOS doesn't zoom on focus (PinBoxes, native CodeTiles).
- `tokens.css`: `--bp-*` (1280–2500px), `--panel-list-*` and `--panel-info-*` (325–550px) removed. Nothing read them, and they contradicted the app shell (`app/src/web/shell/layout.ts`: 768 / 1501 / 1876px, and Shell's container queries for the columns' widths). The docs' Layout section, which drew its ladder from them, now lists the layout tokens that remain, read live, and says where the breakpoints live.
- No props changed, so `meta.json` is as it was.
- Used by the app: the web and native trees (both set `--text-scale`); the old UIs don't use these components.
## 2026-12-13: MessageComposer's Send with the command list open
- `MessageComposer`: Send runs an offered "/" command typed by its name (`lib/typedCommand.ts`, new, specced). It used to post the command's text as a message. Closing the list (Esc) first still sends the text, and so does text that only matches part of a command.
- No props changed, so `meta.json` is as it was.
- Used by the app: the web and native conversations' composers; the old UIs have their own, which already held Send back.
- Not in the design export: to take back to it.

## 2026-12-13 — ThreadList: a thread held down (#11025), by hand
- `ThreadList`: a thread's `onLongPress` (new, optional), called with its row: the host opens its own menu on it (native's `LongPressMenu`), in place of `menu`'s kebab and right-click. Without it a row takes no long-press. `groups`' shape only, so `meta.json` is as it was.
- Used by the app: the native Threads screen (Mark as read, Unfollow).
- Not in the design export: the prototype's threads have no row menu.

## 2026-12-13 — JoinGateDialog: a row's action removed (#11024), by hand
- `Gate.action` and `onAction` are gone, with their button: their one use was verifying a credential, which the backend no longer does. Such a row now only says it can't be met, in its `detail`.
- `meta.json` updated (`onAction`). Neither was in the design export.

## 2026-12-13 — InviteDialog: cancel a pending invite (#11034), by hand
- `InviteDialog`: `onCancelInvite` (optional) puts a close icon, named "Cancel invite", after the PENDING badge on each pending row. Without it the rows are as they were. The host removes the row and says how it went. `pending`'s entries have an `id` (required), the user id it is called with.
- `MemberRow`: `iconLabel` (optional) names its icon button (`aria-label` and `title`).
- `meta.json` updated (`InviteDialog.onCancelInvite`, `InviteDialog.pending`, `MemberRow.iconLabel`).
- Used by the app: the web's Invite & share page.
- Not in the design export: to take back to it.

## 2026-12-13 — Activity: the chat's name opens it, and an icon per kind of event (#11033), by hand
- `ActivityRow`: `icon` (optional), the kind of event in an accent circle on the picture's corner (`at`, `emoji`, `reply`, `coins`, `poll` or `swap`), hidden from screen readers as the title says it. `onContext` (optional) makes the place's name a link of its own, underlined on hover; its click doesn't reach the row. The picture keeps to the top of the row and its own height. Without either the row is as it was.
- `ActivityPanel`: `onOpenChat` (optional) opens an item's chat from its name; the item stays unread. `ActivityItem` has an optional `icon`.
- `meta.json` updated (`ActivityRow.icon`, `ActivityRow.onContext`, `ActivityPanel.onOpenChat`).
- Used by the app: the web's activity feed. The native Activity tab passes neither (#11013).
- Not in the design export, which has no icon and no link: to take back to it.

## 2026-12-13 — AuthDialog: pick the app's language (#11036), by hand
- `AuthDialog`: `languages`, `language` and `onLanguage` (optional), as `ProfileDialog`'s: a menu at the foot of every step, the browser's own list of the host's languages. Without `onLanguage` there's none. What's typed stays when one is picked.
- `PageAuth` (Landing and Learn's `auth`) takes the same three.
- `meta.json` updated (`AuthDialog.languages`, `AuthDialog.language`, `AuthDialog.onLanguage`).
- Used by the app: the web's sign-in and sign-up, in the app and on the marketing pages, and the page an email link opens.
- Not in the design export: to take back to it.

## 2026-12-13 — ClaimCalendar: every CHIT event on its day (#11032), by hand
- `ClaimCalendar`: `events` (optional, `ClaimCalendarEvent[]`), the user's CHIT besides the claims (achievements, referrals, puzzles, purchases). A day's CHIT and the month's count them, and each is listed on its day with its time and amount: in the popover, or under the picked day's line in the "card" layout. A day with no claim pops up if it has any. The popover of a day with events opens down from the top three weeks, or where it's too long to fit above. Without `events` nothing changes.
- `ClaimHistoryDialog`: `events`, passed to the calendar. `meta.json` and the samples updated.
- Used by the app: the web's claim history, and the native CHIT screen.
- Not in the design export: to take back to it.

## 2026-12-13 — StreakInsuranceDialog: nothing to insure with no streak (#11049), by hand
- `StreakInsuranceDialog`: with a `streak` of 0, Pay is off and says "Start a streak first" (`ui.streakInsuranceDialog.noStreak`, new). It used to offer a purchase the backend refuses. The prop's doc says so; `meta.json` updated.
- Used by the app: the web's Streak insurance dialog.
- Not in the design export: to take back to it.

## 2026-12-13 — WalletSend: the most a send may be (#11055), by hand
- `WalletSend`: `maximum` (optional), the counterpart of `minimum`. Over it the amount turns red and says the most you can send, and Send can't be confirmed. New string `ui.walletSend.maximumAmount`; `meta.json`.
- `WalletMain`: `sendMaximum` passes it through; `meta.json`.
- Used by the app: the web wallet's Send, for what oneSec takes to each EVM chain.
- Not in the design export: to take back to it.

## 2026-12-13 — PrizeBuilderDialog: Max is an amount that can be attached (#10907), by hand
- `PrizeBuilderDialog`: `pricing` also returns `max`, the most the balance pays for with its fees. Max and the not-enough message use it. They used to take the fees of the amount typed off the balance, so with fees that grow with the amount Max picked one that was then refused. `meta.json` updated.
- Used by the app: the web's Prize builder.
- Not in the design export: to take back to it.

## 2026-12-14 — WalletSend: Max says exactly what it sends (#11078), by hand
- `WalletSend`: `exactMax` (optional), what Max sends, to the last figure. The amount, button, PIN step, summary and receipt say all of it. They used to round it down to the token's shown decimals while the host sent the whole balance. Typed amounts and the other chips are as they were. `meta.json`.
- `WalletMain`: `sendExactMax` passes it through; `meta.json`.
- Used by the app: the web wallet's Send.
- Not in the design export: to take back to it.

## 2026-12-14 — MessageComposer: a long amount keeps the chip's buttons (#11082), by hand
- `MessageComposer`: the attachment chip's label can shrink, with an ellipsis, once its details have no room left. The app now says amounts in full, and a long one pushed Edit and the close button out of view on a phone.
- Used by the app: both composers.
- Not in the design export: to take back to it.

## 2026-12-14 — Builder dialogs: opening never takes the focus from a field being filled in (#11084), by hand
- `SwapOfferDialog`, `SendCryptoDialog`, `PrizeBuilderDialog`, `PollBuilderDialog`, `MemeFighterDialog`: the first field still takes the focus 60ms after opening, but not from another of the dialog's fields, where typing would then land in the first. Shared as `behaviours/openFocus`.
- Used by the app: the web's builders.
- Not in the design export: to take back to it.

## 2026-12-14 — WalletMain: no Save address until the recipients have loaded (#11058), by hand
- `WalletMain`: `recipientsLoaded` (optional, true by default). While it's false, the toast after a send to an address offers View instead of Save address, because the address may already be saved. `meta.json`.
- Used by the app: the web wallet.
- Not in the design export: to take back to it.

## 2026-12-14 — GroupSettingsDialog: rules that haven't loaded can't be edited or saved (#11094), by hand
- `GroupSettingsDialog`: `value.rules` can be null, for rules that haven't loaded. The Rules page then shows the host's `rulesPending` (optional) in place of the editor, and `onSave` gets null for the rules. Once a `value` has them they're filled in, even if the rest of the form has been edited. `meta.json`.
- `GroupSettings`: `rules` is nullable.
- Used by the app: the web's Manage.
- Not in the design export: to take back to it.

## 2026-12-14 — GroupSettingsDialog: newer rules fill the form until they're edited (#11100), by hand
- `GroupSettingsDialog`: rules in a new `value` replace the ones shown even if the rest of the form has been edited, unless the user has edited the rules. `onSave` gets null for rules that weren't edited. No prop changes.
- After a save that asked members to accept the rules again, the form no longer says it has unsaved changes.
- `lib/rulesDraft.ts`: new, when the form takes newer rules.
- Used by the app: the web's Manage.
- Not in the design export: to take back to it.

## 2026-12-14 — WalletSend: a Solana or EVM send doesn't say it takes seconds (#11108), by hand
- `WalletSend`: while a send runs, the receipt says "It usually arrives within a few seconds" only for one to a person or on an ICP ledger. Bitcoin keeps its own line. Any other network goes through a minter and has no line. No prop changes.
- `lib/wallet.ts`: `sendingNote`, the line a network gets.
- Used by the app: the web's wallet.
- Not in the design export: to take back to it.

## 2026-12-14 — Line heights follow the font size setting (#10956), by hand
- `MessageComposer`: the text box's line height was 22px whatever `--text-scale`, so large text's lines overlapped. It's now 22px times the scale, as are its one-line height and its 160px limit. Larger text's limit stops at 30% of the screen's height where that's over 160px.
- `ComposerEditorArgs`: `minHeight` and `maxHeight` (px) removed. The host's editor takes the same limits from CSS: `--composer-text-min-h` and `--composer-text-max-h`, set around it.
- `ComposerBar`: the typing strip's 16px line height follows the scale, and the strip can grow past 24px.
- At the default size nothing changes.
- Left as they were: the counts in `DataTable` and `SectionNav`, numbers in 20px circles. At the web's largest, 1.25, they're 14.4px on a 20px line, which fits.
- Used by the app: both composers.
- Not in the design export: to take back to it.

## 2026-12-15 — The library's strings in the app's other locales (#10797), by hand
- `lib/i18n/<locale>.json`, new: the `ui.*` strings for each of the OpenChat app's other locales (`ar`, `cn`, `de`, `es`, `fa`, `fr`, `hi`, `it`, `iw`, `jp`, `pl`, `ru`, `uk`, `vi`), with the same keys and ICU placeholders as `en.json`.
- `lib/i18n/locales.ts`, new: `loadMessages`, a loader per locale, so a host downloads a locale's strings only with that locale. It doesn't import `en.json`.
- A string added to `en.json` goes in every locale file. The app's `i18n/locales.spec.ts` fails for a locale that's missing one, has one `en.json` doesn't, or changes a translation's placeholders or plural/select options. `scripts/translations-todo.mjs` lists, per locale, what's missing or whose English changed since a git ref.
- Used by the app: `i18n.ts` registers the loaders with svelte-i18n, and the startup script preloads the stored locale's file.
- Not in the design export: to take back to it.

## 2026-12-15 — ProfileDialog's About pages, for the native You tab (#10834), by hand
- `ProfileDialog`: `ABOUT_LINKS` (each About page's label and icon) and `ABOUT_GROUPS` (the pages in their groups) are exported from its module script. No prop changes.
- Used by the app: the native You tab's About page.
- Not in the design export: to take back to it.

## 2026-12-16 — The chat list renders a page at a time, by hand
- `ChatListPanel`: renders its first 30 chats, then 30 more as the list's end comes near (`lib/pageSections.ts`, new); section counts are still the whole section's. Another filter starts again from one page. A row's `menu` may be a function, worked out only for the rows rendered.
- `ChatRow`: its `ContextMenu` is only mounted while the menu is open.
- Not in the design export: to take back to it.

## 2026-12-16 — Rows that come out the same aren't rendered again, by hand
- `lib/keepSame.ts`, new: `keepSame` gives a list's row back as the object it was when nothing in it changed, so its component redoes nothing. `sameFields` is the comparison.
- `ChatListPanel`: passes its rows through `keepSame`. A row in `rows` may be the part the list needs (`id`, `section`, `title`, `kind`, `pinned`, `unreadCount`, `menu`) with a `build` for the rest, called only while the row is rendered. Whole rows still work.
- `GroupPanel`: passes its member rows through `keepSame`. No prop changes.
- Used by the app: both chat lists, and both members lists.
- Not in the design export: to take back to it.

## 2026-12-17 — User badges, Streak years and the year celebration, by hand
- `UserBadges`, new (library): a user's Diamond, streak and CHIT-earned badges next to their name, as overlapping medallions with a popover (hover, focus or tap) or as chips (`size` md spells them out). The rules (which badges show, each year's colours, ring, flame and progress) are `lib/userBadges.ts`, with `streakTimeline` for when each year is reached; specced.
- `StreakYearsDialog`, new (features): your streak year by year (the current year's medallion, the next year, a bar through this one, five tiers), an earned year's card with Replay (`onReplayYear`).
- `YearCelebration`, new (library): a streak year's celebration over the app (`contained` for a device frame). The engine is `lib/yearCelebration.ts`, ported from the prototype's script as it stands; the host mounts it with `pointer-events:none` and marks what rumbles with `data-yc-shake`.
- Icons: `diamond-lifetime`, `flame-core` and `flame-solid` (filled, in `ICON_ATTRS`); `icons.css` and the manifest's count updated.
- Strings: `ui.userBadges.*`, `ui.streakYearsDialog.*`, `ui.yearCelebration.*` in every locale.
- `ChitDialog`: `streakYears` shows a Streak years row under the puzzle (this year's flame in its colours, the next year), reported as `onAction('streakYears')`. Nothing changes without it.
- Not yet: demos on the docs page; the app's own badge, CHIT and Streak years wiring (the prototype in `frontend/openchat-prototype` uses them).

## 2026-12-17 — Badges next to names, by hand
- New optional props, nothing shows without them: `ChatRow userBadges` + `userBadgesMine` (medallions after a person's name; `ChatListPanel` passes a row's), `ConversationHeader userBadges` (chips), `MessageGroup senderBadges` + `senderBadgesMine` (medallions after the sender's name; `ThreadPanel` passes a reply group's `badges`), `MemberRow userBadges` (`GroupPanel` passes a member's), `DmPanel userBadges` (chips, spelled out, under the handle), `UserDialog userBadges` (chips; its `badges` stays the role and tag chips).
- `BadgeData` (`lib/userBadges.ts`, exported): `{ diamond, streak, chit }`, the data UserBadges takes. `MessageGroupItem` gains `badges`.
- `DmPanel`'s and `UserDialog`'s loading rows pass their skeleton to `DetailSection` as its content instead of a `{#snippet}` handed to `children`: same output, and a newer svelte-check (the prototype's) no longer misreads the snippet's type.

## 2026-12-17 — CHIT's streak hero, by hand
- `ChitDialog`: the ring, the milestones card and the "The longer you maintain…" line make way for a streak hero (the design prototype's option A): the balance on one line with the claim calendar as a button at its end, then a card with this year's medallion (UserBadges' year colours; an outline flame in the first year), "N-day streak", what it's working towards, a bar and the claim. In the first year the bar is the milestones bar and ends on the first year's badge, lit for the last stretch; from a year on it runs through the current year in the next year's colours.
- `streakYears` now makes the hero open Streak years (it was a row under the puzzle). `progress` is no longer drawn; kept for hosts that pass it.
- Strings: `ui.chitDialog.firstYear`, `firstYearBadge`, `nextYearBadge` in every locale.
- Not in the design export: to take back to it.

## 2026-12-17 — ProfileDialog: language as a row under Account (#11158), by hand
- `ProfileDialog`: the language picker moved from Appearance to the Profile section, as a Language row at the top of Account showing the language's flag and own name with a chevron. The row opens `LanguageSelect`'s searchable list as a menu. `languages` entries take an optional `flag` (else their code's); `languageTitle` removed (the row's label is the library's `ui.profileDialog.profile.language`, in every locale). `ui.profileDialog.appearance.language` removed. `meta.json`.
- `LanguageSelect`: `trigger`, a snippet in place of the field (label, box and hint) that opens the list as a menu, at most 280px wide and lined up with the trigger's end (its left right-to-left). The field and the trigger say they open a list (`aria-haspopup`, `aria-expanded`), and the list is a labelled `listbox`. When the list closes with focus inside it (a pick, Esc, a click outside), focus goes back to the field or trigger. `meta.json`.
- `ProfileDialog`: Account's Status row is gone, and Language takes its place. Status always said "Online", since no prop fed it. Its `ui.profileDialog.profile.status` and `.online` strings are removed from every locale. No prop changes.
- `ProfileDialog`: Enter or Space on one of its buttons clicked it twice (the library's keyboard activation, then the dialog's own), so a toggle such as this row opened and closed at once. The dialog's handler now leaves a key that was already handled.
- `lib/languages.ts`: Arabic's flag is the globe (🌐), not Saudi Arabia's, since no one country stands for it. That changes every language picker that shows it: Create community, Manage, Explore and this row. Spec'd, along with a flag for each of the app's interface languages by its own codes (cn, jp, iw …).
- Used by the app: the web's profile dialog, which passes no flags (the library's, by code).
- Not in the design export: to take back to it.

## 2026-12-17 — Streak years' "Back to CHIT", by hand (#11168)
- Strings: `ui.streakYearsDialog.backToChit` ("Back to CHIT") in every locale, for `StreakYearsDialog`'s `backLabel` when it's opened from the CHIT dialog. The docs' default for it (and the prototype) named `ui.chitDialog.backToChit`, which doesn't exist, so the arrow's label was the key's text. `StreakYearsDialog`'s `backLabel` now defaults to it (it had none, so "Back"), and `meta.json`'s default names it; the prototype still passes the old key (for its other dialogs' back arrows too), to take back with this.
- `YearCelebration` / `lib/yearCelebration.ts`: without `insuredDays` the story's insurance line is left out, as the CHIT line is without `chit`. It used to say "365 days · not one missed" whenever none were given, which a host that doesn't know them (the app) would show to someone whose insurance did cover days. An empty list still says "not one missed". `meta.json`.
- `lib/yearCelebration.ts`: typed throughout, so it passes the app's strict typecheck now the app imports it (it had `no-explicit-any` turned off and left most types implicit). The years are a record by tier (with the year after each) in place of an array with a hole at 0; particles, the motes before the burst, the grid, the run-up and the burst's effects are interfaces (`Particle` and `Mote` unions by `k`); the engine it returns is `YearCelebrationEngine`. The motes (the ember's trail, what the charge pulls in) are kept apart from the burst's particles, as only one set is ever alive at a time. An element the overlay always has is looked up with a check that throws with its name, where it would have thrown on `null`. Otherwise no behaviour change: the same sequence, timings and drawing.
- `YearCelebration`: Esc goes through the dialog stack (`use:modal`, dismissing it) in place of its own window listener, so while it's mounted the page counts a dialog as open (`dialogOpen()`) and Esc is the celebration's alone. It used to also close a docked thread, whose Esc handler saw no dialog open. Its doc comment says so.
- `GroupPanel`: your own member row (`YOU`) passes `MemberRow`'s `userBadgesMine`, in the members list, the overview's online members and its members section, so the year celebration finds and pops your medallion there too. No prop changes.
- Used by the app: the web's Streak years (`?chit=years`), along with the badges next to names (`userBadges`, `senderBadges`) and the year celebration replayed from Streak years.
- Not in the design export: to take back to it.

## 2026-12-18 — GroupPanel: a pinned message's text as the host renders it, by hand
- `GroupPanel`: `pinnedBody` (a snippet, given the pin) draws the text of a pin marked `rich`, in its bubble in `text`'s place (ChatBubble's `body`). The pinned list showed a message's markdown as typed: `**bold**`, a link's brackets. A pin without `rich`, or a host without `pinnedBody`, shows `text` as before. `meta.json`.
- Used by the app: the web's pinned messages, whose text is the conversation's markdown with its links off.
- Not in the design export: to take back to it.

## 2026-12-21 — UserBadges on native: plain marks, and a popover that stays on screen, by hand (#11031)
- `UserBadges`: `popovers` (on by default). Off, the medallions are plain marks (`role="img"`), for a row or header that is itself the tap target. `ChatRow`'s `userBadgesPopovers` passes it on. `meta.json`.
- `UserBadges`' popover: brings its `MessageGroup` over the messages next to it (`data-oc-popover-open`), where the message above used to cover it; stays 8px inside the window's sides, as a sender's badges sit near a phone's edge; and closes on a press elsewhere or a scroll. Web-visible.
- `NativePageHeader`: `titleMarks`, a snippet right after the title (a person's badges). `meta.json`.
- Used by the app: native's chat rows, members, sender names, DM header and details, and the profile sheet. The design has no native frames for these: they follow the web's.
- Not in the design export: to take back to it.

## 2026-12-21 — ProfileDialog: an unlink the user gives up puts the row back quietly (#11228), by hand
- `ProfileDialog`: a rejection of `onUnlinkMethod` with `CANCELLED` puts the sign-in method's row back with no toast, as the dialog's link steps already do. Any other rejection still puts the row back with the failure toast.
- Used by the app: the web's profile, which asks the user to sign in again before it unlinks, and rejects with `CANCELLED` when they close that.
- Not in the design export: to take back to it.

## 2026-12-21 — JoinGateDialog: a payment that recurs says so (#11227), by hand
- `JoinGateDialog`: `recurring` (optional), the host's text saying the join's payments recur and how often, shown under the charges' split. Without it the dialog is as it was. The lead gives the re-check period for an "any" gate too: new copy `ui.joinGateDialog.leadAnyRecheck`, in every locale. `meta.json` updated.
- Used by the app: the web's join dialog.
- Not in the design export: to take back to it.

## 2026-12-21 — ProposalMessage: voting follows the host, and a decided proposal shows your vote, by hand (#11204)
- `ProposalMessage`: Adopt and Reject follow `canVote`, whatever the `state`. A proposal decided before its deadline can still be voted on, and one still open past it can't. `canVote` has no default now: left out, only an open proposal can be voted on, as before. `meta.json`.
- `ProposalMessage`: a decided proposal the viewer voted on says "You voted to adopt" or "You voted to reject" in a pill beside its outcome (the existing strings). Its outcome pill takes the decision's colour and icon (a cross for Rejected and Failed, a clock for Expired), where it took the vote's colour and a check. An open one is unchanged. A folded card shows the outcome pill only, with the same colour and icon.
- `lib/proposalCard.ts` (new, spec'd): `offersVote` and `voteShownIn`, the two rules, with the `ProposalVote` and `ProposalState` types. Not exported from the package.
- Used by the app: both v3 trees' proposal cards, which already pass `canVote` from the deadline (`logic/conversation/messageRow.ts`).
- Not in the design export: to take back to it.

## 2026-12-21 — JoinGateDialog: the lead's re-check sentence is the host's, by hand (#11265)
- `JoinGateDialog`: `recheckNotice` (the host's sentence saying the gates are checked again and how often, a resource key or literal text) replaces `recheckDays`. The lead ends with it. The library said "Re-checked every {days} days", which read "every 1 days" for a day and could not say hours or weeks. The host picks the unit and the plural form, so the library holds neither. `meta.json`.
- Strings: `ui.joinGateDialog.leadAllRecheck` and `leadAnyRecheck` take `{recheck}` in place of `{days}`, in every locale. Each is its plain lead followed by the host's sentence.
- Docs: the Features page's join gate passes `docs.features.joinGate.recheck` ("Members are re-checked every 12 weeks.").
- Used by the app: the web's join dialog, with the app's `native.community.preview.recheck.*` copy.
- Not in the design export: to take back to it.

## 2026-12-21 — A sheet and a dialog that can't be dismissed, by hand (#11196)
- `BottomSheet`: `onClose` is optional. Without it the sheet can't be dismissed: its handle is hidden, no drag (a drag past 30% used to leave a sheet whose `onClose` did nothing stuck where it was let go), and the veil and Esc do nothing. It stays on the dialog stack, so Esc is still its own and not the page's. Every sheet that passes `onClose` is as it was. `meta.json`.
- `DialogShell`: `closeButton` (on by default). Off, the header has no close button, for a dialog with no `onClose`, whose backdrop and Esc already did nothing. `meta.json`.
- Used by the app: the prompt to accept the terms again once they've changed, native's sheet and the web's dialog.
- Not in the design export: to take back to it.

## 2026-12-21 — BottomSheet: a sheet that can't be dismissed keeps its handle's room, by hand (#11198)
- `BottomSheet`: without `onClose` (#11196) the handle is hidden, not left out, so the title and content start where any other sheet's do. A sheet that can be closed at some times and not at others no longer shifts 12px as it changes. No new prop. The terms sheet gets the same room.
- Used by the app: v3 mobile's update sheet, which leaves `onClose` out while an update is required or downloading.
- Not in the design export: to take back to it.

## 2026-12-22 — What a poll says of its votes, by hand (#11249)
- `lib/pollCard.ts`: the poll card's chips and footer.
- `PollMessage`: `resultsAtEnd` and `totalVotes` props, and chips for "Can't change vote" and "Results hidden until it ends". A poll hiding its results shows its number of votes in the footer.
- `PollBuilderDialog`: its preview passes `resultsAtEnd`.
- Used by the app: the poll card, in v3 desktop and v3 mobile.
- Not in the design export: to take back to it.

## 2026-12-22 — Wallet, swap and send say what went wrong (#11237), by hand
- `WalletSwap`: a swap rejected with a SwapFailed's message keeps its steps on screen, the one it stopped at marked failed, with the reason, Back and Get new quote. A plain error goes back to the form as before.
- `WalletSend` / `WalletMain`: `addressRefusal`, the host's reason for refusing an address, under the address box. An address refused on the token's own network is no longer called the wrong network's.
- `WalletMain`: Receive's token list leaves out tokens whose `actions` lack `receive`.
- New in `lib`: `swapSteps.ts` (`swapStepState`), `addressProblem` in `networks.ts`, `tokenOffers` in `wallet.ts`.
- Used by the app: WalletMainScreen.
- Not in the design export: to take back to it.

## 2026-12-22 — AchievementsDialog: a partner's achievement links to their page (#11245), by hand
- `AchievementsDialog`: an achievement takes `href` (optional), where it's earned. Its name is a link there, in a new tab, in the list and in "next up", until it's done. It also takes `logo` (optional), an image before its name in the list. Without them a row is as it was. `meta.json` updated.
- Used by the app: the web's ways to earn CHIT, for the partners' achievements.
- Not in the design export: to take back to it.

## 2026-12-22 — EmptyState: a second button (#11218), by hand
- `EmptyState`: `secondaryLabel` and `secondaryHandler` (optional), a second button beside the action, in the same style. Without them it is as it was. `meta.json`.
- Used by the app: v3 mobile's crash screen, for Reload beside Try again.
- Not in the design export: to take back to it.

## 2026-12-22 — ChatRow: a channel's community before its name, by hand (#11236)
- `ChatRow`: `community` (optional), a channel's community's name in grey before its title, with "›" between them. A long one shortens before the title does, down to its first few letters. Nothing changes without it. `ChatListPanel` passes a row's. `meta.json`.
- Used by the app: Favourites in the web's chat list and native's.
- Not in the design export: to take back to it.

## 2026-12-22 — a GIF's provider credited, and a webhook's mark (#11211, #11213), by hand
- `MediaMessage`: `credit`, a provider's logo (`{ src, alt }`, the new `MediaCredit`) in the media's bottom left corner.
- `MessageComposer`: a media attachment's item takes `credit`, over its thumbnail. `gifs.credit` shows the provider's logo under the GIF tab's results, on a white pill, and its `searchPlaceholder` replaces "Search GIFs". Nothing changes without them.
- `MessageGroup`: `botBadgeIcon` ('bot' by default, or 'webhook'), the mark that `botBadge` labels.
- `_mixins.scss`: `logo-plate`, the white pill for a dark logo.
- `meta.json` has the new props.
- Used by the app: both v3 trees' messages, the web's composer, and native's GIF panel (the mixin).
- Not in the design export: to take back to it.

## 2026-12-22 — Verified communities, and channels that can only be deleted, by hand (#11215, #11235)
- `Badge`: the `verified` variant takes `label` as its accessible name and tooltip. `meta.json`.
- `ChatListHeader`: `verified`, the check after a community's name. `ChatListPanel` passes it on as `headerVerified`. `meta.json`.
- `GroupPanel`: `verified`, the check after the title. `meta.json`.
- `NavRail`: a pin's `verified`, the check after its name in the expanded rail, and "Verified" in its accessible name.
- `ManageChannels`: a channel's `deleteOnly`, whose row isn't a button and ends in a delete button that calls the new `onDelete`. `meta.json`.
- Used by the app: the web's community header, details, rail and Manage's Channels page. Native uses `Badge` in its community header, details and Explore.
- Not in the design export: to take back to it.

## 2026-12-22 — message captions and removed messages (#11230), by hand
- `MediaMessage`, `FileMessage`, `VoiceMessage`, `TransferMessage`: `captionBody`, a snippet drawn in place of the plain caption. The caption is a `div` now, styled by the `caption-body` mixin in `_mixins.scss`.
- `ChatBubble`: `deletedBody`, a snippet in place of the deleted text.
- `MediaMessage`: `fallback` on an item, shown when its image fails to load.
- `meta.json` has the new props.
- Used by the app: v3 desktop's `MessageArea.svelte`, and v3 mobile's `ConversationScreen.svelte` for `deletedBody`.
- Not in the design export: to take back to it.

## 2026-12-22 — disappearing messages, by hand (#11231, #11209)
- ConversationHeader and NativePageHeader: `disappearing` ({ label, hint }), a timer and the length on the second line. `meta.json`.
- Used by the app: the web's conversation header and native's.
- Not in the design export: to take back to it.

## 2026-12-22 — ProposalMessage: no vote buttons that don't vote, by hand (#11278)
- `ProposalMessage`: Adopt and Reject don't show for a host that passes `myVote` but no `onVote`, as pressing them wouldn't vote. A host that passes neither still has the card remember the vote.
- `lib/proposalCard.ts`: `takesVotes` (new, spec'd), which `offersVote` takes as its fourth argument.
- Used by the app: both v3 trees' proposal cards.
- Not in the design export: to take back to it.

## 2026-12-22 — panel items: refresh in the payment builders, bot picture, formatted descriptions (#11232, #11233, #11235, #11240), by hand
- `IconButton`: `spinning`, the icon turns while what it started is going on.
- `SendCryptoDialog`, `PrizeBuilderDialog`, `SwapOfferDialog`: `onRefresh(id)` and `refreshing`, a refresh button left of Close. Without `onRefresh` there is no button. `SendCryptoDialog` keeps the token it started with when the host's list changes order.
- `BotDialog`: `bot.avatarUrl`, drawn over the colour in the details, configure and remove steps.
- `GroupPanel`: `aboutContent`, drawn in place of `about`. The pinned view opens scrolled to its last pin.
- `GroupSettingsDialog`: `formatted`, draws the description on the About page and rules that can only be read. With it, the read-only Rules page is no longer inert, so its links work.
- `meta.json` updated. No new copy.
- Not in the design export: to take back to it.

## 2026-12-22 — MediaViewer: the host draws the caption, by hand (#11302)
- `MediaViewer`: `captionBody` (a snippet, given the shown item's index) draws the caption in place of its plain text, as `MediaMessage`'s does. Its links are underlined in the viewer's ink. Without it the caption is plain text, as before. `meta.json`.
- `MediaViewer`: a caption hidden with the rest of the chrome takes no taps, so its links can't be opened unseen. A long word in a caption wraps.
- Used by the app: both v3 trees' viewer (`core/MediaViewer.svelte`), whose captions are markdown.
- `PrizeMessage`, `SwapOffer`: `captionBody` draws the note or caption in place of its plain text, as `TransferMessage`'s does. Both are now a `div`, since markdown brings its own paragraphs (#11208).
- Not in the design export: to take back to it.

## 2026-12-22 — CreateGroupDialog: a new community's channel names are checked by the host, by hand (#11235)
- `CreateGroupDialog`: `checkChannels` (optional) says what's wrong with each channel's name, `length` or `duplicate`. With it, a name it refuses can't be added or saved, and a community with no channels can't be created: Create goes to the Channels tab, whose empty text turns red. Without it only exact duplicates are refused, as before. `ChannelProblem` is exported. `meta.json`.
- A channel being renamed says why its name is refused, under its row.
- Strings: `ui.createGroupDialog.channels.tooShort`, in every locale.
- Used by the app: the web's Create community.
- Not in the design export: to take back to it.

## 2026-12-22 — JoinGateDialog: Get Diamond says which row it was pressed on, by hand (#11264)
- `JoinGateDialog`: `onGetDiamond` is called with the row's gate, so the host can offer the plans that meet that requirement. A host that takes no argument works as before. `meta.json`.
- Used by the app: the web's join dialog.
- Not in the design export: to take back to it.

## 2026-12-22 — JoinGateDialog: each neuron gate is confirmed by itself, by hand (#11348)
- `JoinGateDialog`: a confirmation belongs to the neuron gate it was given on. One flag used to stand for all of them, so confirming one showed the others as met. In an "any" gate, confirming one takes back the other. `onJoin` hands back `neurons`, the ids of the gates confirmed, when there are any; `neuronConfirmed` stays. `meta.json`.
- `lib/joinGateConfirm.ts` (new, spec'd): `toggleConfirmed`, that rule. v3 mobile's join sheet uses it too. Not exported from the package.
- Used by the app: the web's join dialog.
- Not in the design export: to take back to it.

## 2026-12-22 — DiamondContent: a note over the plans, by hand (#11264)
- `DiamondContent`: `plansNote` (optional), the host's text about what the plans are bought for, at the top of the plans step in the extension note's style. Without it the step is as it was. `DiamondDialog` passes it on. `meta.json`.
- Used by the app: the web's Diamond dialog opened from a join, when the channel also accepts lifetime Diamond.
- Not in the design export: to take back to it.

## 2026-12-23 — ProfileDialog: Register a bot, by hand (#10984)
- `ProfileDialog`: `onRegisterBot` (optional) puts a Register a bot button under the Bot configuration page's rows. Without it the page is as it was. `meta.json`.
- Strings: `ui.profileDialog.bots.register`, in every locale.
- Used by the app: the web's settings.
- Not in the design export: to take back to it.

## 2026-12-23 — MessageGroup: a trackpad swipe has to be meant, by hand
- `MessageGroup`: two fingers swipe a message only when the gesture starts over its bubble, not beside it in the row, and is clearly sideways: 30px, and twice as far as up or down. A scroll that drifts sideways stays a scroll. A message with a `byline` has its hover bar over its bubble, no longer at the row's end.
- `lib/wheelSwipe.ts` (new, spec'd): that decision, shared by every message. Not exported from the package.
- Not in the design export: to take back to it.

## 2026-12-23 — GroupSettingsDialog: going public is the host's rule, by hand (#11235)
- `GroupSettingsDialog`: `canGoPublic` (optional) says whether a private group can be made public. Without it, `isDiamond` decides, as before. `meta.json`.
- Used by the app: the web's Manage, where editing never needs Diamond.
- Not in the design export: to take back to it.

## 2026-12-23 — DiamondContent: the real group limits and call lengths, and no airdrops row, by hand (#11218)
- `DiamondContent`: `DiamondLimits` has `groups` (free, diamond, lifetime) in place of `privateGroups` and `publicGroups`, as one limit covers both kinds. The table says how many groups you can create and how long a call can be. The highlights are storage, groups and call length. `meta.json`.
- Strings: `ui.diamondDialog` `feature.createGroups`, `highlight.groups`, `highlight.calls`, `highlight.callsValue`, `value.groupsDiamond`, `value.callsFree` and `value.callsDiamond` added, `heroBody` reworded, and the private and public group highlights and `feature.privateGroups` removed, in every locale.
- `DiamondContent`: the comparison's Extras no longer list Airdrops & rewards. The monthly CHIT airdrop has ended.
- Strings: `ui.diamondDialog.feature.airdrops` and `ui.diamondDialog.value.eligible` removed from every locale.
- Used by the app: the web's Diamond dialog and `/diamond`.
- Not in the design export: to take back to it.

## 2026-12-23 — ProfileDialog: no speaker view switch, by hand (#11234)
- `ProfileDialog`: `ChatSettings.activeSpeaker` and its row are gone, as the app's calls have a grid only. #11386 brings them back with the view itself.
- Strings: `ui.profileDialog.chats.activeSpeaker` and `activeSpeakerHint` removed from every locale.
- The design export still has the switch.

## 2026-12-23 — BotDialog: the host says what a new install starts with; ProfileDialog: Metrics on another site, by hand (#11233, #11239)
- `BotDialog`: `bot.granted` is what the switches start from on a new install too, not only for an installed bot. Without it a new install starts with nothing on, as before. The user's switches are kept over it when it changes. `meta.json`.
- `ProfileDialog`: `metricsUrl` (optional), where About's Metrics opens. Without it, `${aboutBaseUrl}/metrics`, as before. About's links are also `noreferrer`. `meta.json`.
- Used by the app: the web's bot dialog and profile.
- `metricsUrl` is not in the design export: to take back to it. The design's BotDialog already starts with everything on.

## 2026-12-23 — UserDialog: the badges have a line of their own, by hand
- `UserDialog`: `userBadges` (Diamond, streak, CHIT earned) are drawn under the name, handle and last seen, spelled out, as `DmPanel` and native's profile sheet draw them. They were short chips after the name, which cut a long name off sooner. They wrap where the card is narrow. The verified and Suspended tags stay beside the name, and the roles stay on the row below. No prop changes. `meta.json`.
- Used by the app: the web's user card, wherever it's opened from.
- Not in the design export: to take back to it.

## 2026-12-23 — MessageGroup: the sender's badges go with their name, by hand
- `MessageGroup`: a swipe on a run's first message takes the sender's badges along with the name and the avatar. Only the name used to move.
- `MessageGroup`: the name is centred on its badges. It sat at the top of their line, 3.75px too high.
- Not in the design export: to take back to it.

## 2026-12-23 — UpdateRow: the app's own update above the tab bar, by hand (#10566)
- `UpdateRow` (new, native): a 48px row at the top of the bottom chrome while the app updates over the air (the design's OTA Update Options 3a). `update` is `{ kind: 'downloading', percent }` ("Updating OpenChat", the percent, a 2px accent line along the top edge) or `{ kind: 'ready' }` ("Update ready" with a Reload pill, `onReload`), or undefined for none. `UpdateRowState`, `UPDATE_ROW_HEIGHT` (`native/updateRow.ts`). `meta.json`.
- `tokens.css`: `--tab-bar-h` counts in `--update-row`, the row's height, which the host sets on the native root (0 while closed). The screens, the FAB, toasts and the call pill already sit above `--tab-bar-h`, so they move up with it. Registered as a length by the component, it opens and closes over 0.32s (none with reduced motion).
- Strings: `ui.native.updateRow.updating`, `.ready`, `.reload`, in every locale.
- Used by the app: v3 mobile's shell.
- Not in the design export: to take back to it.

## 2026-12-26 — AuthDialog and ProfileDialog: a recovery phrase (#11407), by hand
- `AuthDialog`: `onRecoveryPhrase` (optional). "Use a recovery phrase" under the methods opens a field for the 12 words. With `methods` empty it's the only way offered.
- `ProfileDialog`: `onLinkPhrase` and `newPhrase` (optional). Sign-in providers lists a recovery phrase (`SigninMethod` type `phrase`), and generates one: the words are shown once, with Copy.
- `pageAuth`: `onRecoveryPhrase`, for the pages' own dialog. `meta.json`.
- New strings: `ui.recoveryPhrase.*`.
- Used by the app: the web's sign-in and profile. Not in the design export: to take back to it.

## 2026-12-26 — modal: which dialogs are open, by hand (#11393)
- `lib/behaviours/modal.ts`: `openDialogs()` returns the open dialogs' elements: those on the dialog stack, and any marked `aria-modal` that aren't on it (the composer's builders). Nothing looks different.
- Used by the app: the achievement toasts wait while a dialog is open, on the web and on native.
- Not in the design export: to take back to it.

## 2026-12-26 — BotDialog: nothing to install while that isn't known, by hand (#11390)
- `BotDialog`: `unavailable` (optional: `loading`, `failed` or `removed`) shows the bot's details only, with the reason in place of the footnote. `onRetry` (optional) is the failed banner's Retry. Without them, as before. `meta.json`.
- New string: `ui.botDialog.noLongerInstalled`.
- Used by the app: the web's bot dialog. v3 mobile's bot screen uses the string.
- Not in the design export: to take back to it.

## 2026-12-26 — GroupSettingsDialog: Remove cover (#11113), by hand
- `GroupSettingsDialog`: a community with a cover picture has "Remove cover" beside "Change cover", and `onSave` gets `coverUrl: null` with no `coverFile`. The colour swatches show only while there is no picture. No prop changes.
- New string: `ui.groupSettingsDialog.removeCover`.
- Used by the app: the web's Manage. Not in the design export: to take back to it.

## 2026-12-26 — CallPanel: speaker view; ProfileDialog: its switch is back, by hand (#11386)
- `CallPanel`: `large` (optional), the id of the person shown large, with everyone else and you in the strip that sharing your screen has. The strip scrolls. Your own shared screen comes first. Without `large`, the tiles, as before. `meta.json`.
- `ProfileDialog`: `ChatSettings.activeSpeaker` and its row are back, as the design has them.
- Strings: `ui.profileDialog.chats.activeSpeaker` and `activeSpeakerHint` back in every locale.
- Used by the app: the web's calls and profile.
- `large` is not in the design export: to take back to it.

## 2026-12-26 — WalletSend: an amount's decimals (#11423), by hand
- `WalletToken.decimals` (optional): the places Send counts in and accepts, when more than `dp` shows. Without it, `dp`, as before.
- `WalletMain`: the toast and pending row after a send show all of its decimals.
- Used by the app: the web's Send. Not in the design export: to take back to it.

## 2026-12-26 — ProfileDialog: fields that can only be read (#11424), by hand
- `ProfileDialog`: `fieldsReadOnly` (optional) shows the name, username and bio with no editor. Without `onCommunityName`, the community rows no longer show a pencil or a hover. `meta.json`.
- Used by the app: a suspended user's profile on the web. Not in the design export: to take back to it.

## 2026-12-26 — WalletSend: people who load late; WalletSettingsDialog: a name (#11425, #11426), by hand
- `WalletSend`: what's typed is searched again when `onSearchUsers` is a new function. Give it a new one when the people change, and the same one otherwise.
- `WalletSettingsDialog`: its title is its accessible name.
- Used by the app: the web's wallet. Not in the design export: to take back to it.

## 2026-12-26 — DailyPuzzleCard: Play, and How to play beside it, by hand
- `DailyPuzzleCard`: a new puzzle's button is Play, in the accent (was Try it, in grey). How to play is an info button beside Play or Continue, no longer an item of the "⋯" menu, which keeps Remind me daily and Hide. `how` (default true) leaves the button out. The design's Puzzle Entry Options 1a.
- `ChitDialog`: `puzzleHow` passes it on. `meta.json`.
- Strings: `ui.dailyPuzzleCard.play` in place of `.tryIt`, in every locale.
- Used by the app: the web's CHIT dialog, which has no "⋯" menu now (it offered How to play alone).

## 2026-12-27 — ProfileDialog: a recovery phrase is linked before its words are shown (#11407), by hand
- `ProfileDialog`: "Generate recovery phrase" calls `onLinkPhrase` straight away, and the words show once it resolves. "I've saved my phrase" only closes them. Their title says it's linked, with no toast, which covered that button. No prop changes. `meta.json`.
- `ui.recoveryPhrase.next` reworded in every locale: it's said before Generate now.
- Used by the app: the web's profile. v3 mobile's sheet uses the strings. Not in the design export: to take back to it.

## 2026-12-27 — PhraseBoxes: a recovery phrase in 12 boxes (#11407), by hand
- `PhraseBoxes` (new): the 12 words in numbered boxes, to type or paste into or, `readonly`, to show. A whole phrase pasted into any box fills them all (`lib/phraseBoxes.ts`). `size`: `md` | `lg`. `columns`. It exports `focus()`. Exported from `lib/index.ts`; `meta.json` (new entry).
- `AuthDialog`: "Use a recovery phrase" has the boxes in place of the text box. `ProfileDialog`: a new phrase's words are shown in them. No prop changes.
- `ui.recoveryPhrase.placeholder` is gone, and `ui.recoveryPhrase.paste` new, in every locale.
- Used by the app: the web's sign-in and profile, v3 mobile's Recover account, sign-in again and new phrase sheets. Not in the design export: to take back to it.

## 2026-12-27 — AuthDialog: signing in again says why (#11407), by hand
- `AuthDialog`: `confirming` (optional) titles it "Confirm it's you" and drops the grid's minimum height, which left one button above an empty card. `meta.json`.
- New strings: `ui.authDialog.confirmTitle` and `ui.recoveryPhrase.confirm`, in every locale.
- Used by the app: every time the web asks the user to sign in again. v3 mobile's new phrase uses the strings. Not in the design export: to take back to it.

## 2026-12-28 — MediaViewer: a click hides the chrome, by hand
- `MediaViewer`, with a mouse: a click on an image or GIF, zoomed or not, hides all the chrome: the header, arrows and dots too, which stay when it fades by itself after 3s. It hides at once, over 0.15s (the fade after 3s keeps its 0.3s). Moving the mouse more than 12px from the click, clicking again, a wheel zoom, or a key other than ←/→ brings it back. A double click zooms and counts as one click for the chrome; a press that moves more than 4px is a drag, not a click (`lib/mediaPress.ts`). A press on the media no longer brings a faded bar back by itself.
- A video's clicks stay its own: its play button, then its controls. `touch` is unchanged. No prop changes. `meta.json`.
- Used by the app: the web conversation's viewer (`core/MediaViewer`). Not in the design export: to take back to it.

## 2026-12-28 — PrizeMessage: a prize ends on time (#11517), by hand
- `PrizeMessage`: says "Ended" once `endsIn` is empty, whatever its status (`prizeOver` in `lib/prizeCard.ts`). No prop changes.
- Used by the app: the web's and v3 mobile's prize cards. Not in the design export: to take back to it.

## 2026-12-28 — WalletSettingsDialog, ConversationHeader, CreateGroupDialog: small faults (#10550), by hand
- `WalletSettingsDialog`: the automatic list is `walletHoldings`' (`lib/wallet.ts`), so a token's exact value is compared with the minimum, not its value rounded to a dollar. No prop changes.
- `ConversationHeader`: `verified` shows for a group or channel too, and the check has its accessible name.
- Strings reworded in every locale: `ui.walletSettingsDialog.pinOnDesc` and `pinBlurb` (a swap asks for the PIN too), `ui.createGroupDialog.rules.enable` ("Enable rules", whatever is being created).
- Used by the app: the web's wallet settings, chat header and Create dialogs. Not in the design export: to take back to it.

## 2026-12-28 — WalletSwap: an amount's decimals; NavRail: the unread dot's name (#10550), by hand
- `WalletSwap`: the balance and minimum checks (`swapAmountBlock`, new in `lib/wallet.ts`), the minimum's text and the "You pay" amount use `WalletToken.decimals`. Without it, `dp`, as before. No prop changes.
- `NavRail`: a pin with `dot` is named "{name}, new" (`ui.native.tabBar.new`). No prop changes.
- Used by the app: the web's Swap and rail. Not in the design export: to take back to it.

## 2026-12-28 — WalletSwap: Max is the whole balance (#11465), by hand
- `WalletSwap`: the quick picks (`swapPick`, new in `lib/wallet.ts`) round down to `WalletToken.decimals`, not `dp`, and Max is all of the balance. "You pay" shows every digit of the amount. No prop changes.
- `WalletToken.heldText` (optional, new): the balance as exact digits, for a balance a float can't hold.
- Used by the app: the web's Swap. Not in the design export: to take back to it.

## 2026-12-28 — JoinGateDialog: the host's notice (#11454), by hand
- `JoinGateDialog`: `notice` (optional), the host's text shown above the requirements (`role="status"`), for a join that got the user into the community but not its channel. `meta.json`.
- Used by the app: the web's join dialog. Not in the design export: to take back to it.

## 2026-12-28 — DiamondContent: the host says when a plan ends (#11484), by hand
- `DiamondContent`, `DiamondDialog`: `planEnd` (required, new) gives the end of a plan bought now, from the current membership's end when it's extended. The dialog no longer adds calendar months itself. `meta.json`.
- Used by the app: the web's Diamond dialog and `/diamond`. Not in the design export: to take back to it.

## 2026-12-28 — MessageComposer and ConversationHeader: the host can open the GIF tab, or focus the search (#11488), by hand
- `MessageComposer` (and `ComposerBar`, which passes it on): `gifSearch` (optional) `{ key, query }`: each new `key` opens the picker's GIF tab on `query`, in its search field ("" for the trending GIFs). Needs `gifs`. `meta.json`.
- After a command is picked, the text box takes the focus back unless the picker, the host's emoji surface or a search field outside a dialog has it.
- `ConversationHeader`: `HeaderSearch` takes an optional `asked`, how many times the host has asked for the search: each new one puts the caret in the field, open already or not.
- Used by the app: the web's `/gif` and `/search`. Not in the design export: to take back to it.

## 2026-12-28 — CreateGroupDialog: a public community's channel only invites (#11464); ProfileDialog: a username checked as it's typed (#11475), by hand
- `CreateGroupDialog`: `canAddMembers` (default true). False, for a channel, leaves out the choice between adding and inviting, and its tab is Invite, not Members. `meta.json`.
- `ProfileDialog`: `onHandleInput` (optional) hears the username as it's typed, and `handleError` (optional) is shown under it. A field can't be typed in while it's saved, and typing clears the last save's error. `meta.json`.
- Used by the app: the web's New channel and profile. Not in the design export: to take back to it.

## 2026-12-29 — Message ticks and unread pins have names; WebhookDialog: the guide's link (#11500), by hand
- `ChatBubble`, `MediaMessage`, `MessageStamp`: a sent message's tick has an accessible name (`STATUS_LABEL`, new in `MessageStamp`). Nothing looks different.
- `ConversationHeader`: an action with `dot` is named "{label}, new".
- `WebhookDialog`: `guideUrl` (required, new), the bots developer guide its explainer links to. It linked to "#". `meta.json`.
- New strings: `ui.messageStatus.*` and `ui.conversationHeader.actionNew`, in every locale.
- Used by the app: the web's conversation and webhook dialog, and v3 mobile's messages. Not in the design export: to take back to it.
