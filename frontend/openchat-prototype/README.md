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
`@openchat/ui` is compiled from source (`../openchat-ui`), as the app does. Tests (`src/*.spec.ts`) run with the
frontend's `npm test`.

## What's in
- The shell: nav rail (chats, notifications, wallet, community pins, CHIT, profile), chat list, conversation (header,
  thread, composer that sends), details panel (DmPanel for people, GroupPanel for groups and channels).
- Communities: a pin opens its channels; Explore lists communities.
- Notifications (ActivityPanel) and the wallet (WalletPanel + WalletMain).
- CHIT: the daily claim, Streak years from its row, and a year's celebration from Streak years' Replay. Profile.
- Light / dark and the four accents (the switch at the bottom right).

## Data
`src/data.ts` is the design prototype's sample data (chats, threads, communities, badges). Panels that need a lot of
data (GroupPanel, the wallet, Explore, Activity, Profile) use the library docs' demo props (`demoProps`).

## Still to port from the design prototype
Calls, threads, the manage dialog, invites and access gates, pinned messages, media viewer, message menus, user badges
next to names (the library's rows, headers and sender names need a `badges` prop first), the CHIT dialog's streak hero,
and the native prototype.
