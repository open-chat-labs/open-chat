<!-- The OpenChat web prototype (v3) as a Svelte 5 app on @openchat/ui: the design prototype's desktop shell, wired with
     sample data (./data.ts, and the library docs' demo props for the panels that need a lot of data). Nothing talks to a
     backend; every action changes local state only. See README.md for what's in and what's still to port. -->
<script lang="ts">
  import {
    CallEvent, ComposerBar, EmptyState, MessageGroup, UnreadDivider, YearCelebration, type CelebrationTier,
  } from '@openchat/ui';
  import {
    ActivityPanel, ChatListPanel, ChitDialog, ConversationHeader, DmPanel, ExploreCommunities, GroupPanel, NavRail,
    ProfileDialog, StreakYearsDialog, WalletMain, WalletPanel,
  } from '@openchat/ui/src/features/index';
  import { demo } from './demo';
  import { CHAT_ROWS, COMMUNITIES, DM_THREAD, GROUP_THREAD, IDENTITY, RAIL_ITEMS } from './data';
  import { addMessage, chatOf, threadFor, type ChatRef, type ThreadItem } from './chats';

  // ── theme ──
  let mode = $state<'dark' | 'light'>('dark');
  let accent = $state<'pink' | 'orange' | 'blue' | 'green'>('pink');

  // ── you ──
  const me = { name: 'James Smith', handle: '@james_smith' };
  let streak = $state(812);
  let balance = $state(102_000);
  let earned = $state(539_400);
  let claimable = $state(true);
  const daily = 1_200;

  // ── where you are ──
  let railIndex = $state(0); // 0 chats · 1 notifications · 2 wallet
  let pin = $state<string | null>(null); // a community's key
  let exploring = $state(false);
  let selected = $state<string>(CHAT_ROWS[0].title);
  let panelOpen = $state(true);

  const community = $derived(pin ? COMMUNITIES.find((c: { key: string }) => c.key === pin) : null);
  const chat = $derived<ChatRef>(chatOf(selected, community));

  // ── messages: each chat's thread, seeded from the samples the first time it opens ──
  const threads = $state<Record<string, ThreadItem[]>>({});
  const thread = $derived(threads[chat.id] ?? threadFor(chat, DM_THREAD, GROUP_THREAD));

  function send(text: string) {
    threads[chat.id] = addMessage(thread, text, new Date());
  }

  // the thread opens on its newest message, and follows what you send
  let log = $state<HTMLDivElement>();
  $effect(() => {
    void thread;
    queueMicrotask(() => log && (log.scrollTop = log.scrollHeight));
  });

  // ── the chat list: your chats, or the open community's channels ──
  const rows = $derived(
    community
      ? community.channels.map((c: Record<string, unknown>) => ({ ...c, id: `${community.key}/${c.title}`, kind: 'channel', selected: chat.id === `${community.key}/${c.title}`, section: c.pinned ? 'Pinned' : undefined }))
      : CHAT_ROWS.map((r: Record<string, unknown>) => ({ ...r, id: r.title as string, selected: r.title === selected })),
  );
  const pins = COMMUNITIES.map((c: { key: string; pin: string; name: string; dot?: boolean }) => ({ id: c.key, color: c.pin, name: c.name, dot: c.dot }));

  function pickChat(id: string) {
    selected = community ? id.slice(id.indexOf('/') + 1) : id;
  }
  function openCommunity(id: string) {
    exploring = false;
    railIndex = 0;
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

  const identity = $derived((IDENTITY as Record<string, { handle?: string; members?: number; typing?: string[] }>)[chat.title] ?? {});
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
                showThreads={!community}
                threadCount={2}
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
            <ConversationHeader
              title={chat.title}
              kind={chat.kind}
              color={chat.color}
              online={chat.online}
              presence={chat.kind === 'user' ? (chat.online ? 'ui.conversationHeader.online' : undefined) : undefined}
              visibility={chat.visibility}
              memberCount={chat.members ?? identity.members}
              titleChevron={!!community}
              titleHint={community?.name}
              panelOpen={panelOpen}
              onTogglePanel={() => (panelOpen = !panelOpen)}
              openDetails={() => (panelOpen = true)}
              onCall={() => {}}
              onVoiceCall={() => {}}
            />
            <div class="thread" role="log" aria-label="Messages" bind:this={log}>
              <span class="push"></span>
              {#each thread as item, i (i)}
                {#if 'divider' in item}
                  <UnreadDivider label={item.divider} tone={item.tone} />
                {:else if 'call' in item}
                  <CallEvent state={item.state} media={item.media} startedBy={item.startedBy} time={item.time} />
                {:else}
                  <MessageGroup side={item.side} senderName={item.name} color={item.color} showName={chat.kind !== 'user' && item.side === 'received'} messages={item.messages} />
                {/if}
              {/each}
            </div>
            <ComposerBar typingNames={identity.typing ?? []} onSend={(text) => send(text)} />
          </section>
        {/if}
      {/if}
    </div>

    {#if panelOpen && railIndex === 0 && !exploring}
      <aside class="panel" aria-label="Details">
        {#if chat.kind === 'user'}
          <DmPanel
            title={chat.title}
            handle={identity.handle}
            color={chat.color}
            online={chat.online}
            memberSince="Nov 2021"
            chit="339,400"
            about="Product designer at OpenChat. Building onboarding flows, mostly. Coffee first, replies second."
            onMuteChange={() => {}}
            onToggleFavourite={() => {}}
          />
        {:else}
          <GroupPanel {...demo<typeof GroupPanel>('GroupPanel')} title={chat.title} memberTotal={chat.members ?? identity.members ?? 18} storageKey="" />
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
      onAction={(k) => k === 'streakYears' && openStreakYears('chit')}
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
      onClose={() => (dialog = null)}
    />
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
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;

    &.center {
      align-items: center;
      justify-content: center;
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
