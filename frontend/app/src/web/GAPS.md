# Gaps

This file lists only what needs significant design work or a product decision before anyone can build it, in the web (`src/web`) and native (`src/native`) trees. Polish that can be built with the existing design language lives as issues under #10637 (web) and #10793 (native).

## Needs a product decision

- **External wallets in payment dialogs.** The builders (Send crypto, Prize, Swap offer), tips, swap accept, Diamond and a MultiUser user's own wallet pay from the OpenChat wallet only. The old `SourceWalletSelector`, with an approval popup and fee per payment, has no v3 design. Decide whether v3 offers it at all, then design the picker. `TipForm.sourceWallet`, `externalWalletPayment` and `DiamondPayment.pay`'s `fromAccount` keep the plumbing.
- **Message search across chats.** The design's Messages tab (web/04, native Chats search) has nothing behind it: `searchChat` returns indexes, no text, and there's no cross-chat search. Options: search the device cache (`chatsDb` `chat_events`, needs an agent method and an index, results "on this device" only) or a backend message index.
- **Gates of one kind.** The native plan says several entries of a kind (two payment tokens) means any one satisfies. The backend has one gate list under one All/Any, so under All both must be paid. Change the backend or the plan.
- **Several attachments in one message.** The backend holds one, so extra photos go as separate messages (web "+" tray and native gallery strip).
- **Pinned messages in DMs.** The backend has no DM pins.
- **Report a chat or community.** The design's menus offer Report; the backend only takes reports of messages (`reportMessage`). Decide what reporting a chat means first. Related: #7794.
- **Bots for developers, and bots on native.** No v3 flow registers or updates a bot (owner picker: `botOwnerCandidates`), proposes publishing or removing one, or backs the built-in `/register_bot`, `/update_bot`, `/remove_bot`. Native has no bot install screen (a DM with an uninstalled bot doesn't ask). Decide which tree hosts the developer flows, then design.
- **Bot and read-only DMs' right panel.** Only the OpenChat Bot's DM has no right column (`chatHasRightColumn`, `router/regions.ts:180`). Should all bot DMs, or all read-only DMs, lose it?
- **Daily puzzle opt-in and reminder.** The prototype's You-tab puzzle card ("for those opted in"), "Remind me each day?", and the profile's puzzle setting (`puzzleSetting={false}`) all need an opt-in and a reminder the app doesn't have.
- **Profile rows with no place.** Translation edit mode, named light and dark themes, crash log, Diamond expiry and extend, referred users, Discord and Telegram accounts. Decide which survive, then design them.
- **Native Chats search: Public groups.** The section is built from the other sections' rows, with no design. Should Explore list groups too?

## Needs design

- **Accepting a chat's rules** (web and native). No design for Agree and join, the pre-send `RulesSheet` or the web's rules dialogs, nor for how rules and join requirements follow each other. Ours borrows the pre-send sheet.
- **Pending reminders.** A ⏰ on a message with a reminder still to go off (time in its tooltip, Cancel reminder in its menu), and a list of every pending reminder. Both need the OpenChat Bot DM's `message_reminder_created_content` collected by message (`reminderId`, `remindAt`, cancelled once `hidden`). Waiting for Julian's design round (2026-11-19). Related: #5304.
- **Incoming call.** A ringing call is an improvised card in the top-right corner (`features/call/IncomingCall.svelte`, `TODO(design)`), and native's ringing card is improvised too. Also undecided: how a second call rings while a call is full screen, and whether to play a ringtone during a call.
- **Buying with CHIT.** Paying CHIT for a premium item (profile background, emoji packs) is a `DialogShell` with the old UI's words (`features/profile/PremiumItemDialog.svelte`); native's cover photo CHIT buy sheet (cost, balance, Pay, "keep collecting") has no design either. Needs the item, price against balance, paying state, and what to offer when the balance is too low.
- **Photo crop on native.** Sign-up and Edit profile's photo and cover have no crop step in the native design; `svelte-easy-crop` in a sheet stands in. A design pass, then a native cropper.
- **Diamond purchase on native.** The design shows only a lifetime member: no step for length, token, price or auto-renew. The button sends people to oc.app for now. (N10b's PIN sheet can take the payment's PIN.)
- **Native wallet: All activity and wallet settings.** Neither screen is designed for native (notes §3.9), so the root header's two icons aren't shown.
- **Native wallet: Recipients and Scan QR.** The address book (`/wallet/recipients`) has no native screen in the notes or the plan's 13, so its URL shows a placeholder; Send's recipient sheet offers the saved addresses the token can reach. Native Send has no Scan QR (the web's has): an address is typed or pasted.
- **Native Swap's value warning.** A quote's value warning is confirmed with a checkbox above the button (`TODO(design)` in `SwapFlow`): the 6c invariant needs a confirmation, and the design has no place for one.
- **Native PIN sheet: forgotten PIN, and setting one.** The sheet's only way out is closing it (the web's prompt offers "I've forgotten my PIN", which signs in again, S3), and there's no native screen to set or change the PIN (wallet settings aren't designed: see above).
- **Native user group editor.** A community's user group page (name, members picked from the community, Delete, the read-only view) is built without a layout in the plan (`UserGroupScreen`): #10919.
- **Native daily puzzle leaderboard.** None in the native design, so a fully solved day opens the result instead.
- **Achievement icons.** Native shows each achievement's group icon (`ACHIEVEMENT_GROUPS`); the prototype draws one per achievement. Needs the icons drawn.
- **Pinned messages from a chat's details** (native). The plan has no way there; a design brief is owed (2026-11-10).
- **Native Chats: archived chats and Favourites.** No view for archived chats (search only) and no way into Favourites except a link.
- **Swap offer flow.** `SwapOfferDialog` hands over to a plain `DialogShell` confirmation of the app's own; the design has no review step. Needs a pass on both as one flow.
- **Picking someone in a chat's search** (web). The header's search (the design's 3a, 2026-12-03) searches for a sender when "@name" names someone, as the old header did, but the old header's mention picker under the field has no place in the design.
- **A community's cover: swatch or banner** (web). Manage's Overview offers cover swatches beside an uploaded banner, but a swatch's colour isn't saved and there's no "Remove cover", so a swatch picked over a banner changes nothing (#10819). Needs whether a swatch replaces (removes) the banner, or an explicit remove.
- **Sign-in methods in the profile.** The dialog has no place for Ethereum, Solana or NFID methods, so they aren't listed or linkable.

## Built without a design: for the next design review

Each works today; the design hasn't seen it. `TODO(design)` markers in code mark many more of the same kind.

- Offline strip (web and native, #10564): the strip, its words, and whether actions should say they wait for the connection.
- Sending offline: no "waiting for connection" look; the chat row's failed mark has no words; a thread's unsent reply isn't in the row.
- Toasts: no failure tone, so a failure looks like any other toast (`shell/Toasts.svelte`); native's toast has a waiting state of its own.
- Token price card (`features/cashtag/TokenDialogScreen.svelte`, `PriceChart.svelte`): laid out like the old UI's card.
- Nothing selected (`web/features/chats/NoChatScreen.svelte`): which words, icon and action, and what shows beside the activity feed or threads.
- `/diamond`: the page's head ("Diamond", "Benefits of Diamond") and the card under it (`DiamondPageScreen`); the old page showed the feature table alone.
- Native tab swipe: the sideways drag between tabs isn't in the design.
- Native tab bar's Chats count: unmuted unread DMs and groups, favourite DMs and groups in, favourite channels out.
- Native sign-up: the app opens a DM with the referrer after sign-up.
- Native Text size is the interface size (four steps), not the prototype's chat-only size.
- Native Sign out confirmation, and the Copy user ID warning (and whether it belongs on You).
- Native Communities settings page with no communities (empty state).
- Native Delete account steps as a pushed screen (the design draws them as a web sub-dialog).
- Native calls: request-to-speak cards and the minimised call's request badge.
- Native "Unread messages" divider (not in the design).
- Native emoji panel: a skin tone picker or not; rest height 304 or 282px.
- Native `TimedToggle` label at 12.5px under 15px settings rows.

## Data the backend doesn't have

- **Wallet.** No 24h price change (7-day history from the price service only). Transaction history only for tokens with an index canister, one token at a time: no all-tokens activity, swaps not told apart from transfers, no chat context, no BTC/EVM/SOL-side transfers. Saved recipients have no id, token lock or last sent (an edit only renames). No native ETH deposit address.
- **Native wallet: daily change.** "Today" compares against on-device snapshots (`logic/wallet/totalSnapshots`) and shows only if the wallet was open about 24h ago; per-token change isn't tracked. Needs a data source (background refresh, or price history).
- **Explore.** One server ranking, so no featured vs popular and no sorts (#10405); Landing's featured list is the top of that ranking. Results have no created date, activity metric or channel list, and no per-language counts.
- **Activity.** Read state is a single timestamp, so per-item read only moves the mark. No paging.
- **Chats.** Typing reaches peers only in the selected chat (WebRTC). Read receipts exist only in DMs.
- **Presence.** A polled last-online time, with no status for yourself (#8814).
- **Stats.** The backend keeps only all-time counters (`metrics`), so there's no Stats page (the design's `GroupStats`: last 30 days, a 12-week series, top senders), no Stats item in the community menu, and native Manage's Stats row is a placeholder. What it should show is also a product call.
- **CHIT.** No leaderboard place for a user below the top 10 (`ChitDialog` `boardRank`, `LeaderboardDialog` `you`).
