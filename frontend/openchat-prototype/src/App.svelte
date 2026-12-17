<!-- The OpenChat web prototype (v3) as a Svelte 5 app on @openchat/ui: the design prototype's desktop shell, wired with
     sample data (./data.ts, and the library docs' demo props for the panels that need a lot of data). Nothing talks to a
     backend; every action changes local state only. See README.md for what's in. -->
<script lang="ts">
  import {
    CallEvent, ChatPicker, ComposerBar, EmptyState, MediaViewer, MessageActions, MessageGroup, UnreadDivider,
    YearCelebration, type BadgeData, type CelebrationTier,
  } from '@openchat/ui';
  import {
    ActivityPanel, CallPanel, ChatListPanel, ChitDialog, ConversationHeader, DmPanel, ExploreCommunities, GroupPanel,
    GroupSettingsDialog, InviteDialog, MiniCall, NavRail, ProfileDialog, StreakYearsDialog, ThreadList,
    ThreadPanel, WalletMain, WalletPanel,
  } from '@openchat/ui/src/features/index';
  import ManageDialog from '@openchat/ui/src/features/components/ManageDialog.svelte';
  import type { MessageMenuPos } from '@openchat/ui/src/lib/components/MessageGroup.svelte';
  import type { Component } from 'svelte';
  import { demo, demoData } from './demo';
  import { CHANNEL_PINS, CHAT_ROWS, COMMUNITIES, DEFAULT_PINS, DM_THREAD, GROUP_THREAD, IDENTITY, RAIL_ITEMS, USER_BADGES } from './data';
  import { addMessage, chatOf, searchMatches, threadFor, type ChatRef, type ThreadItem } from './chats';
  import { DEMO_NAME, DIALOGS, FROM_CHIT, type DialogKey } from './dialogs';
  import { GRADIENTS, threadEntries, threadGroups, threadView, unreadThreads, withThreadLinks, type ThreadEntry, type ThreadState } from './threads';

  // ── theme ──
  let mode = $state<'dark' | 'light'>('dark');
  let accent = $state<'pink' | 'orange' | 'blue' | 'green'>('pink');

  // ── you ──
  const me = { name: 'James Smith', handle: '@james_smith' };
  let streak = $state(Number(new URLSearchParams(location.search).get("streak") ?? 812));
  let balance = $state(102_000);
  let earned = $state(539_400);
  let claimable = $state(true);
  const daily = 1_200;
  const myBadges = $derived<BadgeData>({ diamond: 'active', streak, chit: earned });
  const badgesOf = (name: string): BadgeData | null => USER_BADGES[name] ?? null;

  // ── where you are ──
  let railIndex = $state(0); // 0 chats · 1 notifications · 2 wallet
  let pin = $state<string | null>(null); // a community's key
  let exploring = $state(false);
  let selected = $state<string>(CHAT_ROWS[0].title);
  let panelOpen = $state(true);
  let listMode = $state<'chats' | 'threads'>('chats');

  const community = $derived(pin ? COMMUNITIES.find((c: { key: string }) => c.key === pin) : null);
  const chat = $derived<ChatRef>(chatOf(selected, community));
  const identity = $derived((IDENTITY as Record<string, { handle?: string; members?: number; typing?: string[] }>)[chat.title] ?? {});
  const groupish = $derived(chat.kind !== 'user');

  // ── messages: each chat's thread, seeded from the samples the first time it opens ──
  const threads = $state<Record<string, ThreadItem[]>>({});
  const baseThread = $derived(threads[chat.id] ?? threadFor(chat, DM_THREAD, GROUP_THREAD));
  const setThread = (t: ThreadItem[]) => (threads[chat.id] = t);

  // ── the chat list: your chats, or the open community's channels ──
  const listRows = $derived<{ title: string; kind?: string; color?: string }[]>(community ? community.channels : CHAT_ROWS);
  const rows = $derived(
    community
      ? community.channels.map((c: Record<string, unknown>) => ({ ...c, id: `${community.key}/${c.title}`, kind: 'channel', selected: chat.id === `${community.key}/${c.title}`, section: c.pinned ? 'Pinned' : undefined }))
      : CHAT_ROWS.map((r: Record<string, unknown>) => ({ ...r, id: r.title as string, selected: r.title === selected, userBadges: r.kind ? null : badgesOf(r.title as string) })),
  );
  const pins = COMMUNITIES.map((c: { key: string; pin: string; name: string; dot?: boolean }) => ({ id: c.key, color: c.pin, name: c.name, dot: c.dot }));

  function pickChat(id: string) {
    selected = community ? id.slice(id.indexOf('/') + 1) : id;
    searchOpen = false;
    searchQuery = '';
    menu = null;
    context = null;
  }
  function openCommunity(id: string) {
    exploring = false;
    railIndex = 0;
    listMode = 'chats';
    pin = id;
    selected = COMMUNITIES.find((c: { key: string }) => c.key === id).channels[0].title;
  }
  function selectRail(i: number) {
    exploring = false;
    railIndex = i;
    if (i === 0 && pin) {
      pin = null;
      selected = CHAT_ROWS[0].title;
    }
  }

  // ── thread replies: the samples, threads started here, what you've read and written ──
  const ts = $state<ThreadState>({ seen: {}, mine: {} });
  let started = $state<ThreadEntry[]>([]);
  let openThread = $state<{ entry: ThreadEntry; keepNew: boolean } | null>(null);
  const entries = $derived(threadEntries(listRows, !!community, started));
  function openThreadEntry(e: ThreadEntry) {
    if (e.chat !== chat.title) selected = e.chat;
    openThread = { entry: e, keepNew: !ts.seen[e.id] };
    ts.seen[e.id] = true;
    panelOpen = true;
  }
  const hereEntries = $derived(entries.filter((e) => e.chat === chat.title));
  const openHere = $derived(openThread && openThread.entry.chat === chat.title ? openThread : null);
  const openView = $derived(openHere ? threadView(openHere.entry, ts, openHere.keepNew) : null);

  // ── the conversation as drawn: thread links, your name and badges in groups, menus, media ──
  const thread = $derived.by(() => {
    const linked = withThreadLinks(baseThread, hereEntries, ts, openHere?.entry.id ?? null, openThreadEntry);
    return linked.map((it, gi) => {
      if (!('side' in it)) return it;
      return {
        ...it,
        name: groupish && it.side === 'sent' ? me.name : it.name,
        messages: it.messages.map((m, mi) => (m.kind === 'image' || m.kind === 'video' || m.kind === 'album' ? { ...m, onOpen: (index: number) => openMedia(gi, mi, index) } : m)),
      };
    });
  });

  function send(text: string) {
    if (context?.mode === 'reply') {
      setThread(addMessage(baseThread, text, new Date()));
      const last = threads[chat.id][threads[chat.id].length - 1] as { messages: Record<string, unknown>[] };
      last.messages[last.messages.length - 1] = { ...last.messages[last.messages.length - 1], quoteName: context.name, quoteText: context.quote };
      context = null;
      return;
    }
    setThread(addMessage(baseThread, text, new Date()));
  }

  // the thread opens on its newest message, and follows what you send
  let log = $state<HTMLDivElement>();
  $effect(() => {
    void baseThread;
    void chat.id;
    queueMicrotask(() => log && (log.scrollTop = log.scrollHeight));
  });

  // ── search in this chat: the header's field, older / newer through the matches ──
  let searchOpen = $state(false);
  let searchQuery = $state('');
  let searchAt = $state(0);
  const matches = $derived(searchOpen ? searchMatches(baseThread as never, searchQuery) : []);
  const match = $derived(matches.length ? matches[Math.min(searchAt, matches.length - 1)] : null);
  function step(by: number) {
    if (!matches.length) return;
    searchAt = (Math.min(searchAt, matches.length - 1) + by + matches.length) % matches.length;
  }
  $effect(() => {
    const m = match;
    if (!m || !log) return;
    queueMicrotask(() => log?.querySelector<HTMLElement>(`[data-gi="${m[0]}"]`)?.firstElementChild?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  });
  const search = $derived({
    open: searchOpen,
    query: searchQuery,
    status: !searchQuery.trim() ? { kind: 'idle' as const } : matches.length ? { kind: 'matches' as const, current: Math.min(searchAt, matches.length - 1) + 1, total: matches.length } : { kind: 'none' as const },
    onInput: (q: string) => {
      searchQuery = q;
      searchAt = Math.max(0, searchMatches(baseThread as never, q).length - 1);
    },
    onOlder: () => step(-1),
    onNewer: () => step(1),
    onClose: () => {
      searchOpen = false;
      searchQuery = '';
    },
  });

  // ── a message's menu: react, reply, reply in thread, forward, copy, pin, edit and delete your own ──
  let menu = $state<{ gi: number; mi: number; pos: MessageMenuPos } | null>(null);
  let context = $state<{ key: string; mode: 'reply' | 'edit'; name?: string; quote: string; original?: string; at?: [number, number] } | null>(null);
  const recent = ['❤️', '👍', '🔥', '😂', '🎉'];
  const icon = (name: string) => `var(--icon-${name})`;
  const at = (gi: number, _mi?: number) => (baseThread[gi] as { side: 'sent' | 'received'; name: string; color?: string; messages: Record<string, unknown>[] }) ?? null;

  function react(gi: number, mi: number, emoji: string) {
    const t = structuredClone($state.snapshot(baseThread)) as ThreadItem[];
    const m = (t[gi] as { messages: { reactions?: { emoji: string; count: number; mine?: boolean }[] }[] }).messages[mi];
    const rs = (m.reactions ??= []);
    const r = rs.find((x) => x.emoji === emoji);
    if (!r) rs.push({ emoji, count: 1, mine: true });
    else if (r.mine) {
      r.count--;
      r.mine = false;
      if (!r.count) rs.splice(rs.indexOf(r), 1);
    } else {
      r.count++;
      r.mine = true;
    }
    setThread(t);
  }
  function startThread(gi: number, mi: number) {
    const g = at(gi, mi);
    const existing = hereEntries.find((e) => e.at?.[0] === gi && e.at?.[1] === mi);
    if (existing) return openThreadEntry(existing);
    const m = g.messages[mi];
    const e: ThreadEntry = {
      id: `${chat.title}|new-${gi}-${mi}`, chat: chat.title, label: community ? '#' + chat.title : chat.title,
      grad: GRADIENTS[g.color ?? 'violet'] ?? GRADIENTS.violet, radius: community ? '6px' : '50%', key: `new-${gi}-${mi}`, at: [gi, mi],
      root: { author: g.side === 'sent' ? 'You' : g.name, color: (g.side === 'sent' ? 'plum' : g.color) as never, text: (m.text as string) ?? 'Voice message', time: (m.time as string) ?? '' },
    };
    started = [...started, e];
    openThreadEntry(e);
  }
  const menuItems = $derived.by(() => {
    if (!menu) return [];
    const { gi, mi } = menu;
    const g = at(gi, mi);
    const m = g?.messages[mi];
    if (!m) return [];
    const own = g.side === 'sent';
    const text = typeof m.text === 'string' ? m.text : '';
    const close = (f: () => void) => () => {
      menu = null;
      f();
    };
    return [
      { label: 'Reply', mask: icon('reply'), onSelect: close(() => (context = { key: `${gi}:${mi}`, mode: 'reply', name: own ? 'You' : g.name, quote: text || 'Message' })) },
      { label: 'Reply in thread', mask: icon('threads'), onSelect: close(() => startThread(gi, mi)) },
      { label: 'Forward', mask: icon('forward'), onSelect: close(() => (forward = { text: text || 'Message' })) },
      ...(text ? [{ label: 'Copy text', mask: icon('copy'), onSelect: close(() => navigator.clipboard?.writeText(text)) }] : []),
      ...(groupish ? [{ label: 'Pin', mask: icon('pin'), onSelect: close(() => pinMessage(g.name, text)) }] : []),
      ...(own && text ? [{ label: 'Edit', mask: icon('edit'), onSelect: close(() => (context = { key: `${gi}:${mi}`, mode: 'edit', quote: text, original: text, at: [gi, mi] })) }] : []),
      ...(own ? [{ label: '', variant: 'separator' as const }, { label: 'Delete', variant: 'danger' as const, mask: icon('trash'), onSelect: close(() => remove(gi, mi)) }] : []),
    ];
  });
  function remove(gi: number, mi: number) {
    const t = structuredClone($state.snapshot(baseThread)) as ThreadItem[];
    (t[gi] as { messages: Record<string, unknown>[] }).messages[mi] = { ...(t[gi] as { messages: Record<string, unknown>[] }).messages[mi], deleted: true };
    setThread(t);
  }
  function submitEdit(text: string) {
    if (!context?.at) return;
    const [gi, mi] = context.at;
    const t = structuredClone($state.snapshot(baseThread)) as ThreadItem[];
    const msgs = (t[gi] as { messages: Record<string, unknown>[] }).messages;
    msgs[mi] = { ...msgs[mi], text, edited: true };
    setThread(t);
    context = null;
  }

  // ── forwarding a message to another chat ──
  let forward = $state<{ text: string } | null>(null);
  const pickerChats = CHAT_ROWS.map((r: { title: string; kind?: string; color?: string }) => ({
    id: r.title, name: r.title, kind: r.kind === 'group' ? 'Group' : 'Direct chat', grad: GRADIENTS[r.color ?? 'violet'], radius: r.kind === 'group' ? '11px' : '50%',
  }));
  function forwardTo(chatIds: string[]) {
    for (const id of chatIds) {
      const ref = chatOf(id, null);
      const t = addMessage(threads[ref.id] ?? threadFor(ref, DM_THREAD, GROUP_THREAD), forward!.text, new Date());
      const last = t[t.length - 1] as { messages: Record<string, unknown>[] };
      last.messages[last.messages.length - 1].forwarded = true;
      threads[ref.id] = t;
    }
    forward = null;
  }

  // ── media: a message's picture or video full screen ──
  let media = $state<{ gi: number; mi: number; index: number } | null>(null);
  function openMedia(gi: number, mi: number, index: number) {
    media = { gi, mi, index };
  }
  const mediaOf = $derived.by(() => {
    if (!media) return null;
    const g = at(media.gi, media.mi);
    const m = g?.messages[media.mi] as Record<string, unknown> | undefined;
    if (!m) return null;
    const items = ((m.items as Record<string, unknown>[]) ?? [{ bg: m.bg, w: m.w, h: m.h }]).map((it) => ({ ...it, kind: m.kind === 'video' ? 'video' : 'image' }));
    return { items, kind: m.kind === 'album' ? 'album' : m.kind, sender: g.side === 'sent' ? me.name : g.name, color: g.color, caption: m.caption as string | undefined, when: m.time as string, duration: m.duration as string | undefined };
  });

  // ── pinned messages: a strip under the header in groups and channels; the panel lists them all ──
  const extraPins = $state<Record<string, { author: string; color: string; date: string; time: string; text: string }[]>>({});
  const pinList = $derived(
    groupish ? [...((community ? CHANNEL_PINS[chat.title] : DEFAULT_PINS) ?? []), ...(extraPins[chat.id] ?? [])] : [],
  );
  let pinAt = $state(0);
  const pinShown = $derived(pinList.length ? pinList[Math.min(pinAt, pinList.length - 1)] : null);
  function pinMessage(author: string, text: string) {
    extraPins[chat.id] = [...(extraPins[chat.id] ?? []), { author, color: 'violet', date: 'Today', time: '', text }];
    pinAt = pinList.length;
  }
  // the panel's view on request (its pinned list); a request is a fresh value each time, so the same view can be asked again
  let panelView = $state<string | null>(null);
  function showPinned() {
    panelOpen = true;
    openThread = null;
    panelView = null;
    queueMicrotask(() => (panelView = 'pinned'));
  }

  // ── calls: join the live one, full stage in its chat, a mini call elsewhere ──
  let call = $state<{ chat: string; media: 'voice' | 'video'; start: number; muted: boolean; minimised: boolean } | null>(null);
  const callPeople = [
    { id: 'u-tom', name: 'tom_beckett', initial: 'T', grad: GRADIENTS.blue, speaking: true },
    { id: 'u-ana', name: 'ana_ferreira', initial: 'A', grad: GRADIENTS.violet },
    { id: 'u-priya', name: 'priya_raman', initial: 'P', grad: GRADIENTS.teal, muted: true },
  ];
  function joinCall(media: 'voice' | 'video', where = chat.title) {
    call = { chat: where, media, start: Date.now() - 754_000, muted: false, minimised: false };
  }
  const callHere = $derived(!!call && call.chat === chat.title && !call.minimised && railIndex === 0 && !exploring);

  // ── manage: overview, members, settings, invite, rules, permissions, access gates ──
  let manage = $state<{ current: string } | null>(null);
  const manageNav = [
    { label: 'ui.manageDialog.general', items: [
      { key: 'main', label: 'ui.manageDialog.overview', icon: 'main' },
      { key: 'settings', label: 'Settings', icon: 'settings' },
      { key: 'members', label: 'ui.manageDialog.members', icon: 'members' },
      { key: 'invite', label: 'ui.manageDialog.invite', icon: 'invite' },
      { key: 'rules', label: 'ui.manageDialog.rules', icon: 'rules' },
    ] },
    { label: 'ui.manageDialog.advanced', items: [
      { key: 'permissions', label: 'ui.manageDialog.permissions', icon: 'permissions' },
      { key: 'gates', label: 'ui.manageDialog.gates', icon: 'gates' },
      { key: 'bots', label: 'Bots', icon: 'bots' },
    ] },
  ];
  function onGroupDialog(kind: string, payload?: unknown) {
    if (kind === 'invite') manage = { current: 'invite' };
    else if (kind === 'settings') manage = { current: 'settings' };
    else if (kind in DIALOGS) {
      manage = null;
      open(kind as DialogKey, undefined, (payload ?? undefined) as Record<string, unknown> | undefined);
    }
  }
  const groupMembers = $derived(
    (demo<typeof GroupPanel>('GroupPanel').members ?? []).map((m) => ({ ...m, userBadges: badgesOf(m.title) })),
  );

  // ── the other dialogs, on the library docs' demo data: from CHIT (they come back to it), the profile, the composer's
  //    attach menu, a group's panel ──
  let other = $state<{ key: DialogKey; back?: 'chit' | 'profile'; payload?: Record<string, unknown> } | null>(null);
  function open(key: DialogKey, back?: 'chit' | 'profile', payload?: Record<string, unknown>) {
    dialog = null;
    other = { key, back, payload };
  }
  function otherProps(o: NonNullable<typeof other>): Record<string, unknown> {
    const base: Record<string, unknown> = { ...demoData(DEMO_NAME[o.key]), onClose: () => (other = null), onCancel: () => (other = null) };
    if (o.back) {
      base.onBack = () => {
        dialog = o.back!;
        other = null;
      };
      base.backLabel = o.back === 'chit' ? 'ui.chitDialog.backToChit' : 'ui.common.back';
    }
    if (o.key === 'insurance' || o.key === 'history') Object.assign(base, { streak, balance });
    if (o.key === 'user' && o.payload) Object.assign(base, { title: o.payload.title, handle: o.payload.handle, color: o.payload.color, userBadges: badgesOf(String(o.payload.title)) });
    if (o.key === 'bot' && o.payload) Object.assign(base, { bot: { ...(base.bot as object), ...o.payload } });
    if ((o.key === 'leave' || o.key === 'delete' || o.key === 'webhook' || o.key === 'newchannel' || o.key === 'convert') && chat) Object.assign(base, { groupName: chat.title, name: chat.title });
    return base;
  }
  const Other = $derived(other ? (DIALOGS[other.key] as unknown as Component<Record<string, unknown>>) : null);

  // ── dialogs: CHIT → Streak years → a year's celebration; your profile ──
  let dialog = $state<'chit' | 'streakYears' | 'profile' | null>(null);
  let yearsBack = $state<'chit' | 'profile' | null>(null);
  let celebrate = $state<CelebrationTier | null>(null);
  function openStreakYears(from: 'chit' | 'profile') {
    yearsBack = from;
    dialog = 'streakYears';
  }
  function claim() {
    return new Promise<void>((done) =>
      setTimeout(() => {
        streak += 1;
        balance += daily;
        earned += daily;
        claimable = false;
        done();
      }, 400),
    );
  }
</script>

<div class="shell" data-mode={mode} data-accent={accent}>
  <div class="rail">
    <NavRail
      items={RAIL_ITEMS}
      {pins}
      activeIndex={pin || exploring ? -1 : railIndex}
      activePin={pin ? pins.findIndex((p) => p.id === pin) : null}
      onSelect={(i) => selectRail(i)}
      onSelectPin={(id) => openCommunity(id)}
      exploreActive={exploring}
      onExplore={() => (exploring = true)}
      profileLabel={me.name}
      profileHandle={me.handle}
      chitShown
      chitStreak={streak}
      chitClaimable={claimable}
      onChit={() => (dialog = 'chit')}
      onProfile={() => (dialog = 'profile')}
    />
  </div>

  <div class="row" data-yc-shake>
    <div class="island">
      {#if call?.minimised}
        <div class="mini">
          <MiniCall
            title={call.chat}
            media={call.media}
            start={call.start}
            people={callPeople}
            muted={call.muted}
            onOpen={() => {
              selectRail(0);
              selected = call!.chat;
              call!.minimised = false;
            }}
            onToggleMute={() => (call!.muted = !call!.muted)}
            onLeave={() => (call = null)}
          />
        </div>
      {/if}

      {#if exploring}
        <div class="fill">
          <ExploreCommunities {...demo<typeof ExploreCommunities>('ExploreCommunities')} onOpen={(key: string) => COMMUNITIES.some((c: { key: string }) => c.key === key) && openCommunity(key)} />
        </div>
      {:else}
        <section class="list" aria-label="Chat list">
          {#if railIndex === 1}
            <div class="fill"><ActivityPanel {...demo<typeof ActivityPanel>('ActivityPanel')} /></div>
          {:else if railIndex === 2}
            <div class="fill"><WalletPanel {...demo<typeof WalletPanel>('WalletPanel')} /></div>
          {:else if listMode === 'threads'}
            <div class="fill">
              <ThreadList
                scopeLabel={community ? community.name : 'Groups and direct chats'}
                groups={threadGroups(entries, ts, openThread?.entry.id ?? null, openThreadEntry)}
                onBack={() => (listMode = 'chats')}
              />
            </div>
          {:else}
            <div class="fill">
              <ChatListPanel
                {rows}
                onSelect={(id) => pickChat(id)}
                headerKind={community ? 'community' : 'dms'}
                headerTitle={community ? community.name : 'ui.chatListHeader.chats'}
                headerMembers={community?.members}
                headerColor={community?.color}
                headerVisibility={community?.visibility}
                searchable
                showThreads
                threadCount={unreadThreads(entries, ts)}
                threadsAction={() => (listMode = 'threads')}
                onCreateGroup={() => open('createGroup')}
              />
            </div>
          {/if}
        </section>

        {#if railIndex === 2}
          <section class="main"><div class="fill"><WalletMain {...demo<typeof WalletMain>('WalletMain')} /></div></section>
        {:else if railIndex === 1}
          <section class="main center">
            <EmptyState preset="no-conversations" title="Notifications" body="Pick one on the left to jump to where it happened." />
          </section>
        {:else}
          <section class="main" aria-label="Conversation">
            {#if callHere && call}
              <div class="stage">
                <CallPanel
                  title={call.chat}
                  media={call.media}
                  people={callPeople}
                  start={call.start}
                  muted={call.muted}
                  {panelOpen}
                  onTogglePanel={() => (panelOpen = !panelOpen)}
                  onToggleMute={() => (call!.muted = !call!.muted)}
                  onMinimise={() => (call!.minimised = true)}
                  onLeave={() => (call = null)}
                />
              </div>
            {/if}
            {#if call && !callHere && !call.minimised}
              <button type="button" class="call-bar" onclick={() => (selected = call!.chat)}>
                <span class="call-dot"></span>
                <span class="call-title">{call.chat}</span>
                <span class="call-kind">{call.media === 'video' ? 'Video call' : 'Voice call'} · back to call</span>
              </button>
            {/if}
            <ConversationHeader
              title={chat.title}
              kind={chat.kind}
              color={chat.color}
              online={chat.online}
              presence={chat.kind === 'user' && chat.online ? 'ui.conversationHeader.online' : undefined}
              userBadges={chat.kind === 'user' ? badgesOf(chat.title) : null}
              visibility={chat.visibility}
              memberCount={chat.members ?? identity.members}
              titleChevron={!!community}
              titleHint={community?.name}
              {panelOpen}
              onTogglePanel={() => (panelOpen = !panelOpen)}
              openDetails={() => (panelOpen = true)}
              onCall={() => joinCall('video')}
              onVoiceCall={() => joinCall('voice')}
              actionHandlers={{ search: () => (searchOpen = true) }}
              {search}
            />
            {#if pinShown}
              <div class="pin-strip">
                <span class="pin-glyph"></span>
                <span class="pin-text"><b>{pinShown.author}:</b> {pinShown.text}</span>
                {#if pinList.length > 1}
                  <span class="pin-pos">{Math.min(pinAt, pinList.length - 1) + 1}/{pinList.length}</span>
                  <button type="button" class="pin-btn" aria-label="Next pin" onclick={() => (pinAt = (Math.min(pinAt, pinList.length - 1) + 1) % pinList.length)}>›</button>
                {/if}
                <button type="button" class="pin-all" onclick={showPinned}>View all</button>
              </div>
            {/if}
            <div class="thread" role="log" aria-label="Messages" bind:this={log}>
              <span class="push"></span>
              {#each thread as item, gi (gi)}
                {#if 'divider' in item}
                  <UnreadDivider label={item.divider} tone={item.tone} />
                {:else if 'call' in item}
                  <CallEvent
                    state={call?.chat === chat.title ? 'live' : item.state}
                    media={item.media}
                    startedBy={item.startedBy}
                    time={item.time}
                    joined={call?.chat === chat.title}
                    onJoin={() => joinCall(item.media)}
                    onLeave={() => (call = null)}
                  />
                {:else}
                  <div class="group-slot" data-gi={gi}>
                  <MessageGroup
                    side={item.side}
                    senderName={item.name}
                    color={item.color}
                    senderBadges={groupish ? (item.side === 'sent' ? myBadges : badgesOf(item.name)) : null}
                    senderBadgesMine={item.side === 'sent'}
                    showName={groupish}
                    messages={item.messages}
                    recentReactions={recent}
                    activeMenu={menu?.gi === gi ? menu.mi : undefined}
                    marked={match?.[0] === gi ? match[1] : context?.at?.[0] === gi ? context.at[1] : menu?.gi === gi ? menu.mi : undefined}
                    onMessageMenu={(mi, pos) => (menu = { gi, mi, pos })}
                    onReactPicker={(mi, pos) => (menu = { gi, mi, pos })}
                    onReact={(mi, emoji) => react(gi, mi, emoji)}
                    onReply={(mi) => (context = { key: `${gi}:${mi}`, mode: 'reply', name: item.side === 'sent' ? 'You' : item.name, quote: String(item.messages[mi]?.text ?? 'Message') })}
                    onEdit={(mi) => (context = { key: `${gi}:${mi}`, mode: 'edit', quote: String(item.messages[mi]?.text ?? ''), original: String(item.messages[mi]?.text ?? ''), at: [gi, mi] })}
                  />
                  </div>
                {/if}
              {/each}
            </div>
            <ComposerBar
              typingNames={identity.typing ?? []}
              context={context ? { key: context.key, mode: context.mode, name: context.name, quote: context.quote, text: context.original } : null}
              onCancelContext={() => (context = null)}
              onSubmitEdit={submitEdit}
              onSend={(text) => send(text)}
              onAttach={(kind) => {
                if (kind in DIALOGS) open(kind as DialogKey);
              }}
            />
          </section>
        {/if}
      {/if}
    </div>

    {#if panelOpen && railIndex === 0 && !exploring}
      <aside class="panel" aria-label="Details">
        {#if openHere && openView}
          <ThreadPanel
            threadKey={openHere.entry.id}
            chatName={community ? '#' + chat.title : chat.title}
            root={openView.root}
            replies={openView.replies}
            newReplies={openView.fresh}
            faces={openView.faces.map((c) => GRADIENTS[c] ?? GRADIENTS.violet)}
            following
            onSend={({ text }) => {
              const d = new Date();
              ts.mine[openHere.entry.id] = [...(ts.mine[openHere.entry.id] ?? []), { text, time: `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` }];
            }}
            onClose={() => (openThread = null)}
          />
        {:else if chat.kind === 'user'}
          <DmPanel
            title={chat.title}
            handle={identity.handle}
            color={chat.color}
            online={chat.online}
            userBadges={badgesOf(chat.title)}
            memberSince="Nov 2021"
            chit="339,400"
            about="Product designer at OpenChat. Building onboarding flows, mostly. Coffee first, replies second."
            onMuteChange={() => {}}
            onToggleFavourite={() => {}}
          />
        {:else}
          {#key chat.id}
            <GroupPanel
              {...demo<typeof GroupPanel>('GroupPanel')}
              title={chat.title}
              memberTotal={chat.members ?? identity.members ?? 18}
              members={groupMembers}
              pinned={pinList.map((p, i) => ({ messageId: String(i), date: p.date, time: p.time, author: p.author, color: p.color as never, text: p.text, code: p.code }))}
              viewRequest={panelView}
              onManage={(view) => (manage = { current: view === 'main' ? 'main' : view })}
              onDialog={(kind, payload) => onGroupDialog(kind, payload)}
              storageKey=""
            />
          {/key}
        {/if}
      </aside>
    {/if}
  </div>

  <div class="tweaks" aria-label="Prototype settings">
    <button type="button" onclick={() => (mode = mode === 'dark' ? 'light' : 'dark')}>{mode === 'dark' ? 'Light' : 'Dark'}</button>
    {#each ['pink', 'orange', 'blue', 'green'] as const as a (a)}
      <button type="button" class="swatch {a}" class:on={accent === a} aria-label="Accent {a}" onclick={() => (accent = a)}></button>
    {/each}
  </div>

  {#if menu}
    <MessageActions
      open
      items={menuItems}
      point={menu.pos.point ?? null}
      anchor={menu.pos.anchor ?? null}
      align={menu.pos.align ?? 'end'}
      focusRect={menu.pos.rect}
      focusEl={menu.pos.el ?? null}
      focusFirst={menu.pos.keyboard ?? false}
      reactions
      {recent}
      onReact={(emoji) => {
        react(menu!.gi, menu!.mi, emoji);
        menu = null;
      }}
      onClose={() => (menu = null)}
    />
  {/if}

  {#if forward}
    <ChatPicker title="Forward to" sendLabel="Forward" item={{ title: 'Message', sub: forward.text }} chats={pickerChats} multi onSendMany={({ chatIds }) => forwardTo(chatIds)} onSend={({ chatId }) => forwardTo([chatId])} onClose={() => (forward = null)} />
  {/if}

  {#if mediaOf && media}
    <MediaViewer
      items={mediaOf.items as never}
      index={media.index}
      kind={mediaOf.kind as never}
      sender={mediaOf.sender}
      senderColor={mediaOf.color as never}
      when={mediaOf.when}
      caption={mediaOf.caption}
      duration={mediaOf.duration}
      {recent}
      onReact={(emoji) => react(media!.gi, media!.mi, emoji)}
      onReply={() => {
        const g = at(media!.gi, media!.mi);
        context = { key: `${media!.gi}:${media!.mi}`, mode: 'reply', name: g.side === 'sent' ? 'You' : g.name, quote: mediaOf!.caption ?? 'Photo' };
        media = null;
      }}
      onForward={() => {
        forward = { text: mediaOf!.caption ?? 'Photo' };
        media = null;
      }}
      onClose={() => (media = null)}
    />
  {/if}

  {#if manage}
    <ManageDialog
      title={chat.title}
      subtitle={`${chat.visibility ?? 'Public'} ${chat.kind === 'channel' ? 'channel' : 'group'} · ${(chat.members ?? identity.members ?? 18).toLocaleString()} members`}
      color={GRADIENTS[chat.color] ?? GRADIENTS.teal}
      nav={manageNav}
      current={manage.current}
      onSelect={(key) => (manage = { current: key })}
      danger={{ kind: 'delete', noun: chat.kind === 'channel' ? 'channel' : 'group', onPress: () => (manage = null) }}
      onClose={() => (manage = null)}
    >
      {#if manage.current === 'settings'}
        <GroupSettingsDialog
          {...demo<typeof GroupSettingsDialog>('GroupSettingsDialog')}
          embedded
          value={{ info: { name: chat.title, about: 'Where the product and design teams argue about spacing, then ship anyway.', color: chat.color, coverKey: 'plum', coverUrl: null, avatar: '' } } as never}
          noun={chat.kind === 'channel' ? 'channel' : 'group'}
          onClose={() => (manage = null)}
        />
      {:else if manage.current === 'invite'}
        <InviteDialog {...demo<typeof InviteDialog>('InviteDialog')} groupName={chat.title} embedded onClose={() => (manage = null)} />
      {:else}
        {#key manage.current}
          <GroupPanel
            {...demo<typeof GroupPanel>('GroupPanel')}
            title={chat.title}
            members={groupMembers}
            memberTotal={chat.members ?? identity.members ?? 18}
            embedded
            viewRequest={manage.current}
            onViewChange={(view) => manage && view !== manage.current && (manage = { current: view })}
            onDialog={(kind, payload) => onGroupDialog(kind, payload)}
            storageKey=""
          />
        {/key}
      {/if}
    </ManageDialog>
  {/if}

  {#if dialog === 'chit'}
    <ChitDialog
      {streak}
      {balance}
      {earned}
      {daily}
      {claimable}
      countdown="10:10:10"
      achievements={{ total: 51, left: 12 }}
      streakYears
      onClaim={claim}
      onAction={(k) => (k === 'streakYears' ? openStreakYears('chit') : FROM_CHIT[k] ? open(FROM_CHIT[k]!, 'chit') : undefined)}
      onClose={() => (dialog = null)}
    />
  {:else if dialog === 'streakYears'}
    <StreakYearsDialog
      {streak}
      backLabel={yearsBack === 'chit' ? 'ui.chitDialog.backToChit' : 'ui.common.back'}
      onBack={() => (dialog = yearsBack)}
      onClose={() => (dialog = null)}
      onReplayYear={(tier) => {
        dialog = null;
        celebrate = tier;
      }}
    />
  {:else if dialog === 'profile'}
    <ProfileDialog
      {...demo<typeof ProfileDialog>('ProfileDialog')}
      name={me.name}
      handle={me.handle.slice(1)}
      userId="2vxsx-fae"
      {streak}
      {balance}
      chitEarned={earned}
      isDiamond
      themePref={mode}
      accentPref={accent}
      onDiamond={() => open('diamond', 'profile')}
      onEarn={() => open('achievements', 'profile')}
      onChitHistory={() => open('history', 'profile')}
      onClose={() => (dialog = null)}
    />
  {/if}

  {#if other && Other}
    {#key other}
      <Other {...otherProps(other)} />
    {/key}
  {/if}

  {#if celebrate}
    <div class="celebration-mount">
      <YearCelebration tier={celebrate} {streak} insuredDays={[88, 241]} chit={46_100} onClose={() => (celebrate = null)} />
    </div>
  {/if}
</div>

<style lang="scss">
  :global(html),
  :global(body) {
    margin: 0;
    height: 100%;
    background: #07070a;
    font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }

  .shell {
    position: relative;
    height: 100vh;
    min-width: 900px;
    min-height: 640px;
    box-sizing: border-box;
    display: flex;
    gap: 10px;
    padding: 12px;
    background: var(--surface-0);
    color: var(--ink);
    overflow: hidden;
  }

  .rail {
    flex: none;
    display: flex;
    width: 60px;
    position: relative;
    z-index: 30;
  }

  .row {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 10px;
  }

  .island {
    position: relative;
    flex: 1;
    min-width: 0;
    display: flex;
    border-radius: 22px;
    background: var(--surface-1);
    box-shadow: inset 0 0 0 1px var(--line-1);
    overflow: hidden;
  }

  .mini {
    position: absolute;
    inset: 0;
    z-index: 30;
    pointer-events: none;
  }

  .fill {
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  }

  .list {
    flex: none;
    width: clamp(320px, 28%, 480px);
    display: flex;
    flex-direction: column;
    border-inline-end: 1px solid var(--line-1);
  }

  .main {
    position: relative;
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;

    &.center {
      align-items: center;
      justify-content: center;
    }
  }

  .stage {
    position: absolute;
    inset: 0;
    z-index: 8;
    padding: 10px;
    box-sizing: border-box;
    display: grid;
    background: var(--surface-1);
  }

  .call-bar {
    flex: none;
    display: flex;
    align-items: center;
    gap: 12px;
    height: 44px;
    padding: 0 14px;
    border: 0;
    background: color-mix(in oklch, var(--status-online) 14%, var(--surface-1));
    box-shadow: inset 0 -1px 0 color-mix(in oklch, var(--status-online) 30%, transparent);
    color: var(--ink);
    text-align: start;
    cursor: pointer;
  }

  .call-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--status-online);
  }

  .call-title {
    font: 600 13px/1 var(--font-sans);
  }

  .call-kind {
    font: 500 12px/1 var(--font-mono);
    color: var(--status-online);
  }

  .pin-strip {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-10);
    height: 40px;
    padding: 0 var(--space-8) 0 var(--space-18);
    border-bottom: 1px solid var(--line-1);
    background: var(--overlay-1);
  }

  .pin-glyph {
    flex: none;
    width: 14px;
    height: 14px;
    background: var(--accent);
    mask: var(--icon-pin) center / contain no-repeat;
  }

  .pin-text {
    flex: 1;
    min-width: 0;
    font: var(--weight-regular) var(--text-md) / 1 var(--font-sans);
    color: var(--ink-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;

    b {
      font-weight: var(--weight-semibold);
      color: var(--ink);
    }
  }

  .pin-pos {
    font: var(--weight-medium) var(--text-sm) / 1 var(--font-mono);
    color: var(--ink-3);
  }

  .pin-btn,
  .pin-all {
    height: 28px;
    border: 0;
    border-radius: var(--radius-sm);
    padding: 0 var(--space-10);
    background: transparent;
    color: var(--ink-3);
    font: var(--weight-semibold) var(--text-sm) / 1 var(--font-sans);
    cursor: pointer;

    &:hover {
      background: var(--overlay-2);
      color: var(--accent);
    }
  }

  .thread {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: var(--space-18);
    padding: var(--space-10) var(--space-18) var(--space-16);
  }

  .group-slot {
    display: contents;
  }

  .push {
    margin-top: auto;
  }

  .panel {
    flex: none;
    width: 375px;
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    border-radius: 22px;
    overflow: hidden;
    box-shadow: inset 0 0 0 1px var(--line-1);
  }

  .tweaks {
    position: fixed;
    right: 18px;
    bottom: 18px;
    z-index: 50;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px;
    border-radius: 999px;
    background: var(--surface-3);
    box-shadow: 0 0 0 1px var(--line-2), 0 8px 24px rgba(0, 0, 0, 0.35);

    button {
      height: 26px;
      border: 0;
      border-radius: 999px;
      padding: 0 10px;
      background: var(--overlay-2);
      color: var(--ink);
      font: 600 12px/1 var(--font-sans);
      cursor: pointer;
    }

    .swatch {
      width: 22px;
      height: 22px;
      padding: 0;

      &.on {
        box-shadow: 0 0 0 2px var(--surface-3), 0 0 0 4px var(--ink-3);
      }

      &.pink {
        background: #ff5672;
      }
      &.orange {
        background: #ff9f45;
      }
      &.blue {
        background: #5fa8ff;
      }
      &.green {
        background: #2ee6a8;
      }
    }
  }

  // the celebration's mount lets the pointer through; the overlay takes it while it plays
  .celebration-mount {
    position: fixed;
    inset: 0;
    z-index: 300;
    pointer-events: none;
  }
</style>
