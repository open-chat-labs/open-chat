# OpenChat prototype (web, v3)

The design prototype's desktop app (OpenChat App in the design project) as a Svelte 5 app built on `@openchat/ui`. It
runs on sample data only: nothing talks to a backend, and every action changes local state. Use it to click through
the new UI, try flows end to end and check library components in context.

## Run
```
cd frontend/openchat-prototype
npm install
npm run dev      # http://localhost:5173
npm run check    # svelte-check
```
`@openchat/ui` is compiled from source (`../openchat-ui`), as the app does. Tests (`src/*.spec.ts`: the chat and
thread rules) run with the frontend's `npm test`.

## What's in
- The shell: nav rail (chats, notifications, wallet, community pins, Explore, CHIT, profile), chat list, conversation,
  details panel. Light / dark and the four accents (the switch at the bottom right).
- Badges next to names (`@openchat/ui`'s `userBadges` / `senderBadges`): chat rows, the conversation header, sender
  names in groups and channels (yours as your full name), thread replies, the DM panel and group members.
- Messages: send, react, reply (the composer quotes it), edit and delete your own, forward to other chats, copy, pin,
  and the media viewer for pictures and videos.
- Thread replies: the reply link under a thread's root message, the thread panel (reply in it), Thread replies in the
  list, and Reply in thread from any message's menu.
- Pinned messages: the strip under the header (step through them, View all opens the pinned list).
- Calls: join the live call in a group, the call stage, minimise to the floating mini call, leave.
- Manage: a group's menu → its settings, members, invite & share, rules, permissions, access gates and bots.
- Communities: a pin opens its channels; Explore lists communities. Notifications and the wallet.
- CHIT: the daily claim, Streak years from its row, and a year's celebration from Streak years' Replay. Profile.

## Data
`src/data.ts` is the design prototype's sample data (chats, threads, communities, badges). Panels that need a lot of
data (GroupPanel, the wallet, Explore, Activity, Profile) use the library docs' demo props (`demoProps`).

## Still to port from the design prototype
The CHIT dialog's streak hero (the library's ChitDialog still has the earlier layout), the conversation search, polls,
prizes and the other attachment builders, the bot and webhook dialogs, and the native prototype.
