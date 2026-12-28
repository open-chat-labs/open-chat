<!-- Add or invite people to a group / channel, or share its link. Tabs: Add from community (canAdd: channels inside a
     community), Invite people (search `people`; `frequent` ones are listed until you search) and Share link (toggle,
     copy, share to a chat, QR). embedded renders it as the Invite page of a manage dialog: no veil, own header, no
     footer on Share link, and the host can switch tabs through initialTab.
     People are picked by id. Adding, inviting, switching link sharing, resetting the link and sharing it to a chat all
     wait on the host: the picks are only cleared (and the toast only shown) once it resolves; a rejection keeps them
     and shows an error. The link comes from the host (`shareLink`); without it the link, QR and share are hidden, and
     a spinner shows while sharing is being switched on.
     It can't be dismissed while a host call is pending (lib/behaviours/dialog.svelte.ts); the sharing switch is
     optimistic and falls back to the host's value if the latest change is rejected (optimistic.svelte.ts). -->
<script lang="ts" module>
  export type InviteColor = 'violet' | 'amber' | 'teal' | 'blue' | 'slate' | 'plum';

  export interface InvitePerson {
    id: string;
    name: string;
    handle: string;
    color: InviteColor;
    /** Listed before you search. */
    frequent?: boolean;
  }
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import { useT } from '../../lib/i18n';
  import CopyButton from '../../lib/components/CopyButton.svelte';
  import { onDestroy, untrack } from 'svelte';
  import ChatPicker from '../../lib/components/ChatPicker.svelte';
  import Field from '../../lib/components/Field.svelte';
  import MemberRow from '../../lib/components/MemberRow.svelte';
  import SegmentedTabs from '../../lib/components/SegmentedTabs.svelte';
  import Spinner from '../../lib/components/Spinner.svelte';
  import Toggle from '../../lib/components/Toggle.svelte';
  import UndoToast from '../../lib/components/UndoToast.svelte';
  import { getToastHost, ToastLayer } from '../../lib/toasts.svelte';
  import { modal } from '../../lib/behaviours/modal';
  import { DialogFlow } from '../../lib/behaviours/dialog.svelte';
  import { Optimistic } from '../../lib/behaviours/optimistic.svelte';
  import { AVATAR_GRADIENTS } from '../../lib/components/Avatar.svelte';

  type Color = InviteColor;
  type TabKey = 'add' | 'invite' | 'share';

  const GRADIENTS: Record<Color, string> = {
    // a person's, chat's or community's swatch is Avatar's, as everywhere (one gradient per name)
    ...AVATAR_GRADIENTS,
    slate: 'linear-gradient(140deg,#8E9BB3,#5A6478)',
  };

  interface Props {
    groupName: string;
    /** "people" opens Add from community when canAdd, else Invite people. */
    initialTab?: 'people' | 'invite' | 'share';
    shareOn?: boolean;
    /** The invite link, as the host issued it (a full URL). Without it the link, QR and share-to-chat are hidden. */
    shareLink?: string;
    /** Turn link sharing on or off. Rolls back with an error if it rejects; the switch is read-only without it. */
    onShareToggle?: (on: boolean) => Promise<unknown> | void;
    /** Issue a new link (the old one stops working). Resolve `undefined` when nothing was reset and there's nothing to
     *  say (the user backed out of the host's confirm). Hidden without it. */
    onResetLink?: () => Promise<{ link: string } | undefined>;
    /** Renders a QR code for the link (the host brings the QR library). The QR card is hidden without it. */
    qr?: Snippet<[string]>;
    /** Which share copy to use: "group", "channel" or "community". */
    noun?: string;
    /** Channels inside a community: adds the "Add from community" tab. */
    canAdd?: boolean;
    communityName?: string;
    communityMembers?: { id: string; name: string; handle: string; color: Color }[];
    /** User ids already in the channel (shown, not pickable). */
    inChannel?: string[];
    /** Everyone you can invite. */
    people: InvitePerson[];
    /** Searches for people to add ('add') or invite ('invite') as the query changes (debounced, latest query
     *  wins); the results stand in for filtering `communityMembers` / `people`. A failed search falls back to
     *  that filter. */
    onSearch?: (query: string, tab: 'add' | 'invite') => Promise<InvitePerson[]>;
    /** Invited but not accepted yet. */
    pending?: { id: string; title: string; handle: string; color: Color }[];
    /** Cancel a pending person's invite (user id). The host says how it went. Without it their rows have no Cancel. */
    onCancelInvite?: (userId: string) => void;
    /** Invite rights. Without them (the default) the page is view-only: no footer, no sharing switch. */
    canInvite?: boolean;
    embedded?: boolean;
    /** Add community members (user ids) to the channel. */
    onAdd?: (userIds: string[]) => Promise<unknown> | void;
    /** Invite people (user ids). */
    onInvite?: (userIds: string[]) => Promise<unknown> | void;
    onCancel?: () => void;
    /** Embedded: the close button. */
    onClose?: () => void;
    /** Embedded: reports whether anything is picked. */
    onDirtyChange?: (dirty: boolean) => void;
    chats?: { id: string; name: string; kind?: string; sub?: string; group?: string; grad: string; radius?: string }[];
    /** Send the link to a chat; resolve `false` when nothing was sent and there's nothing to say (the user backed out),
     *  which leaves the picker open with no toast. */
    onShareToChat?: (v: { chatId: string; message: string; link: string }) => Promise<unknown> | void;
    /** The host's search for the picker's chats (see ChatPicker's `filter`). */
    filterChats?: (query: string) => { id: string; name: string; kind?: string; sub?: string; group?: string; grad: string; radius?: string }[];
  }

  let {
    groupName,
    initialTab = 'people',
    shareOn: shareOnProp = true,
    shareLink,
    onShareToggle,
    onResetLink,
    qr,
    noun = 'group',
    canAdd = false,
    communityName = 'the community',
    communityMembers = [],
    inChannel = [],
    people,
    onSearch,
    pending = [],
    onCancelInvite,
    canInvite = false,
    embedded = false,
    onAdd,
    onInvite,
    onCancel,
    onClose,
    onDirtyChange,
    chats = [],
    onShareToChat,
    filterChats,
  }: Props = $props();
  const t = useT();

  const keys = $derived<TabKey[]>(canAdd ? ['add', 'invite', 'share'] : ['invite', 'share']);
  const tabFor = (want: Props['initialTab']) => {
    const k: TabKey = want === 'share' ? 'share' : want === 'invite' ? 'invite' : canAdd ? 'add' : 'invite';
    return Math.max(0, keys.indexOf(k));
  };

  let tab = $state(untrack(() => tabFor(initialTab)));
  let addQuery = $state('');
  let addPicked = $state<string[]>([]);
  let query = $state('');
  let picked = $state<string[]>([]);
  // the sharing switch: optimistic, latest change wins, falls back to the host's value when it's rejected
  const share = new Optimistic(() => shareOnProp);
  $effect.pre(() => {
    void shareOnProp;
    untrack(() => share.sync());
  });
  const shareOn = $derived(share.current);
  let linkOverride = $state<string | null>(null);
  let pickerOpen = $state(false);
  // one host call at a time (add, invite, reset, share to chat); `action` says which one is pending.
  // No exit animation here, so it leaves at once (exitMs 0) — but never while a call is pending.
  const flow = new DialogFlow({ exitMs: 0 });
  let action = $state<'add' | 'invite' | 'reset' | 'chat'>('add');
  const busy = $derived(flow.busy ? action : '');
  // toasts go to the host's toast layer, above the dialog and its veil (design pass 7); with no host they show here
  const toastHost = getToastHost();
  const ownToasts = new ToastLayer();
  onDestroy(() => {
    ownToasts.dispose();
    flow.destroy();
  });

  // embedded: the host can re-point the open page at another tab
  let lastInitial = untrack(() => initialTab);
  $effect(() => {
    const want = initialTab;
    untrack(() => {
      if (embedded && want !== lastInitial && want) tab = tabFor(want);
      lastInitial = want;
    });
  });

  // embedded: tell the host when there is something picked
  let reportedDirty: boolean | undefined;
  $effect(() => {
    const dirty = picked.length > 0 || addPicked.length > 0;
    untrack(() => {
      if (reportedDirty !== undefined && reportedDirty !== dirty) onDirtyChange?.(dirty);
      reportedDirty = dirty;
    });
  });

  const key = $derived(keys[tab] ?? keys[0]);
  const matches = (p: { name: string; handle: string }, q: string) => `${p.name} ${p.handle}`.toLowerCase().includes(q);

  // the host's search results for the current query of each tab (null: none yet, or it failed), and everyone a search
  // has turned up, so a pick stays shown as its person
  let addFound = $state<{ query: string; people: InvitePerson[] } | null>(null);
  let inviteFound = $state<{ query: string; people: InvitePerson[] } | null>(null);
  let found = $state<InvitePerson[]>([]);
  function searchSoon(tabKey: 'add' | 'invite', asked: string) {
    if (!onSearch || !asked) return;
    const timer = setTimeout(async () => {
      try {
        const results = await onSearch(asked, tabKey);
        // a later query has taken over: its own search answers it
        const now = (tabKey === 'add' ? addQuery : query).trim().toLowerCase();
        if (now !== asked) return;
        found = [...found.filter((f) => !results.some((p) => p.id === f.id)), ...results];
        if (tabKey === 'add') addFound = { query: asked, people: results };
        else inviteFound = { query: asked, people: results };
      } catch {
        // the local filter stands
      }
    }, 250);
    return () => clearTimeout(timer);
  }

  const aq = $derived(addQuery.trim().toLowerCase());
  $effect(() => searchSoon('add', aq));
  const addPool = $derived(
    (aq ? (addFound?.query === aq ? addFound.people : communityMembers.filter((p) => matches(p, aq))) : communityMembers).slice(0, 30),
  );
  const outsideMatch = $derived(!!aq && people.some((p) => !communityMembers.some((m) => m.id === p.id) && matches(p, aq)));

  const q = $derived(query.trim().toLowerCase());
  $effect(() => searchSoon('invite', q));
  const pool = $derived(q ? (inviteFound?.query === q ? inviteFound.people : people.filter((p) => matches(p, q))) : people.filter((p) => p.frequent));
  const knownPeople = $derived([...people, ...found.filter((f) => !people.some((p) => p.id === f.id))]);
  const knownMembers = $derived([...communityMembers, ...found.filter((f) => !communityMembers.some((p) => p.id === f.id))]);

  // copied exactly as issued; shown without the scheme
  const link = $derived(linkOverride ?? shareLink ?? '');
  const linkShown = $derived(link.replace(/^https?:\/\//, ''));
  const tabLabels = $derived(keys.map((k) => t(k === 'add' ? 'ui.inviteDialog.tabAdd' : k === 'invite' ? 'ui.inviteDialog.tabInvite' : 'ui.inviteDialog.tabShare')));
  const tabCounts = $derived(keys.map((k) => (k === 'add' ? addPicked.length || null : k === 'invite' ? picked.length || null : null)));

  const personOf = (id: string, list: { id: string; handle: string; color: Color }[]) => list.find((p) => p.id === id);
  const gradientOf = (id: string, list: { id: string; handle: string; color: Color }[]) => GRADIENTS[personOf(id, list)?.color ?? 'violet'] ?? GRADIENTS.slate;
  const toggleIn = (list: string[], id: string) => (list.includes(id) ? list.filter((h) => h !== id) : [...list, id]);
  const countLabel = (n: number) => t('ui.inviteDialog.selectedCount', { count: n });

  // nothing dismisses while a call (or a sharing change) is pending
  function cancel() {
    if (flow.locked || share.pending) return;
    if (embedded && onClose) onClose();
    else flow.leave(onCancel);
  }

  function showToast(text: string, tone: 'success' | 'neutral' = 'success') {
    (toastHost ?? ownToasts.show)({ message: text, tone, icon: tone === 'success' ? 'check' : 'none', duration: 4000 });
  }

  // runs one host call at a time; resolves true when it succeeded
  async function attempt(what: typeof action, call: () => Promise<unknown> | void): Promise<boolean> {
    if (flow.locked) return false;
    action = what;
    const result = await flow.run(call);
    if (!result.ok) showToast(t('ui.inviteDialog.failed'), 'neutral');
    return result.ok;
  }

  async function sentToChat(x: { chatId: string; chat: string; message: string }) {
    const chat = chats.find((c) => c.id === x.chatId);
    if (!chat || !onShareToChat) return;
    let sent = true;
    const shared = await attempt('chat', async () => {
      sent = (await onShareToChat({ chatId: chat.id, message: x.message, link })) !== false;
    });
    if (shared && sent) {
      pickerOpen = false;
      showToast(t('ui.inviteDialog.linkSent', { chat: chat.name }));
    }
  }

  async function add() {
    if (!addPicked.length || !onAdd) return;
    const ids = addPicked.slice();
    if (!(await attempt('add', () => onAdd(ids)))) return;
    // done: drop the people just added (so they can't be sent twice) and confirm, embedded or not; anyone picked while
    // the call was pending stays picked
    addPicked = addPicked.filter((id) => !ids.includes(id));
    if (!addPicked.length) addQuery = '';
    showToast(t('ui.inviteDialog.peopleAdded', { count: ids.length }));
  }

  async function send() {
    if (!picked.length || !onInvite) return;
    const ids = picked.slice();
    if (!(await attempt('invite', () => onInvite(ids)))) return;
    picked = picked.filter((id) => !ids.includes(id));
    if (!picked.length) query = '';
    showToast(t('ui.inviteDialog.invitesSent', { count: ids.length }));
  }

  // optimistic: the switch moves at once and goes back if the host rejects
  async function toggleSharing(on: boolean) {
    if (!onShareToggle || flow.closing) return;
    const toggle = onShareToggle;
    if (!(await share.set(on, (v) => toggle(v))) && share.failed) showToast(t('ui.inviteDialog.failed'), 'neutral');
  }

  async function resetLink() {
    if (!onResetLink || flow.locked) return;
    const reset = onResetLink;
    action = 'reset';
    const result = await flow.run(() => reset());
    if (!result.ok) {
      showToast(t('ui.inviteDialog.failed'), 'neutral');
      return;
    }
    if (result.value === undefined) return;
    linkOverride = result.value.link;
    showToast(t('ui.inviteDialog.linkReset'));
  }
</script>

{#snippet chips(ids: string[], list: { id: string; handle: string; color: Color }[], label: string, clear: () => void, toggle: (h: string) => void)}
  <div class="picked">
    <div class="picked-head">
      <span class="list-label">{label}</span>
      <span class="grow"></span>
      <span class="clear-all" onclick={clear} role="button" tabindex="0">{t('ui.inviteDialog.clearAll')}</span>
    </div>
    <div class="chips">
      {#each ids as id}
        <span class="chip">
          <span class="chip-face" style:background={gradientOf(id, list)}></span>
          <span class="chip-handle">{personOf(id, list)?.handle ?? id}</span>
          <span class="chip-remove" onclick={() => toggle(id)} role="button" tabindex="0"><span class="chip-remove-icon"></span></span>
        </span>
      {/each}
    </div>
  </div>
{/snippet}

{#snippet tabs()}
  <SegmentedTabs labels={tabLabels} counts={tabCounts} countsAt="corner" selectedIndex={tab} dotIndexes={[]} onSelect={(i) => (tab = i)} />
{/snippet}

<div class="layer" class:embedded use:modal={embedded || flow.closing ? undefined : cancel}>
  {#if !embedded}
    <div class="veil" onclick={cancel} aria-hidden="true"></div>
  {/if}

  <div class="card">
    {#if embedded}
      <div class="embedded-head">
        <span class="embedded-title">{t('ui.inviteDialog.inviteAndShare')}</span>
        <span class="icon-button large" onclick={cancel} role="button" tabindex="0" aria-label={t('ui.common.close')} title={t('ui.common.close')}><span class="close-icon large"></span></span>
      </div>
    {:else}
      <div class="head">
        <div class="head-row">
          <span class="head-tile"><span class="head-icon"></span></span>
          <div class="head-text">
            <span class="head-title">{t(canAdd ? 'ui.inviteDialog.addOrInvite' : 'ui.inviteDialog.tabInvite')}</span>
            <span class="head-sub">{groupName}</span>
          </div>
          <span class="icon-button" onclick={cancel} role="button" tabindex="0" aria-label={t('ui.common.close')} title={t('ui.common.close')}><span class="close-icon"></span></span>
        </div>
        <div class="tabs">{@render tabs()}</div>
      </div>
    {/if}

    <div class="body">
      <div class="column">
        {#if embedded}
          <div class="tabs embedded-tabs">{@render tabs()}</div>
        {/if}

        {#if key === 'add'}
          <div class="field">
            <Field
              placeholder={t('ui.inviteDialog.searchMembers', { community: communityName })}
              value={addQuery}
              onInput={(e) => (addQuery = e.currentTarget.value)}
              onClear={() => (addQuery = '')}
              showShortcut={false}
            />
          </div>
          <span class="hint">{t('ui.inviteDialog.addHint', { group: groupName, community: communityName })}</span>

          {#if addPicked.length > 0}
            {@render chips(addPicked, knownMembers, t('ui.inviteDialog.selected', { count: addPicked.length }), () => (addPicked = []), (h) => (addPicked = toggleIn(addPicked, h)))}
          {/if}

          <div class="list-block">
            {#if aq || addPool.length > 0}<span class="list-label start">{aq ? t('ui.inviteDialog.searchResults') : t('ui.inviteDialog.communityMembers', { community: communityName.toUpperCase() })}</span>{/if}
            <div class="rows">
              {#each addPool as u}
                {@const member = inChannel.includes(u.id)}
                <div class="row">
                  <MemberRow
                    title={u.name}
                    subtitle={u.handle}
                    color={u.color || 'slate'}
                    icon="toggle"
                    selected={addPicked.includes(u.id)}
                    disabled={member}
                    badge={member ? t('ui.inviteDialog.inChannel') : ''}
                    onClick={() => !member && (addPicked = toggleIn(addPicked, u.id))}
                  />
                </div>
              {/each}
            </div>
            {#if aq && addPool.length === 0}
              <div class="no-results">
                <span class="no-results-text">{t('ui.inviteDialog.noOneMatches', { community: communityName, query: addQuery })}</span>
                {#if outsideMatch}
                  <span
                    class="invite-instead"
                    onclick={() => {
                      tab = keys.indexOf('invite');
                      query = addQuery;
                    }}
                    role="button"
                    tabindex="0"><span>{t('ui.inviteDialog.inviteInstead', { query: addQuery })}</span></span
                  >
                {/if}
              </div>
            {/if}
          </div>
        {/if}

        {#if key === 'invite'}
          <div class="field">
            <Field placeholder={t('ui.inviteDialog.searchPeople')} value={query} onInput={(e) => (query = e.currentTarget.value)} onClear={() => (query = '')} showShortcut={false} />
          </div>

          {#if picked.length > 0}
            {@render chips(picked, knownPeople, t('ui.inviteDialog.selected', { count: picked.length }), () => (picked = []), (h) => (picked = toggleIn(picked, h)))}
          {/if}

          <div class="list-block">
            {#if q || pool.length > 0}<span class="list-label start">{t(q ? 'ui.inviteDialog.searchResults' : 'ui.inviteDialog.frequent')}</span>{/if}
            <div class="rows">
              {#each pool as u}
                <div class="row">
                  <MemberRow title={u.name} subtitle={u.handle} color={u.color} icon="toggle" selected={picked.includes(u.id)} onClick={() => (picked = toggleIn(picked, u.id))} />
                </div>
              {/each}
            </div>
            {#if q && pool.length === 0}
              <span class="no-people">{t('ui.inviteDialog.noPeopleMatch', { query })}</span>
            {/if}
          </div>

          {#if pending.length > 0 && !q}
            <div class="pending">
              <span class="list-label start">{t('ui.inviteDialog.pendingCount', { count: pending.length })}</span>
              <span class="hint plain">{t('ui.inviteDialog.pendingHint')}</span>
              <div class="rows">
                {#each pending as u (u.id)}
                  <div class="row">
                    <MemberRow
                      title={u.title}
                      subtitle={u.handle}
                      color={u.color}
                      muted={true}
                      badge={t('ui.inviteDialog.pending')}
                      showMenu={false}
                      icon={onCancelInvite ? 'close' : ''}
                      iconLabel="ui.inviteDialog.cancelInvite"
                      onIcon={() => onCancelInvite?.(u.id)}
                    />
                  </div>
                {/each}
              </div>
            </div>
          {/if}
        {/if}

        {#if key === 'share'}
          <div class="share-toggle">
            <div class="share-text">
              <span class="share-title">{t('ui.inviteDialog.enableSharing')}</span>
              <span class="share-sub">{t('ui.inviteDialog.shareSub', { noun })}</span>
            </div>
            <div class="toggle"><Toggle on={shareOn} ariaLabel="ui.inviteDialog.enableSharing" disabled={!canInvite || !onShareToggle} onChange={toggleSharing} /></div>
          </div>

          {#if shareOn && link}
            <div class="share-body">
              <div class="warning">
                <div class="warning-head">
                  <span class="warning-icon"></span>
                  <span class="warning-title">{t('ui.inviteDialog.anyoneCanJoin')}</span>
                </div>
              </div>

              <div class="link-box">
                <div class="link-text">
                  <span class="link-heading">{t('ui.inviteDialog.shareViaLink', { noun })}</span>
                  <span class="link">{linkShown}</span>
                </div>
                <span class="link-actions">
                  <CopyButton value={link} label="ui.inviteDialog.copyLink" size="md" />
                  {#if onShareToChat && chats.length}
                    <span class="icon-button large" onclick={() => (pickerOpen = true)} role="button" tabindex="0" title={t('ui.inviteDialog.shareToChat')} aria-label={t('ui.inviteDialog.shareToChat')}><span class="send-icon"></span></span>
                  {/if}
                </span>
              </div>
              {#if onResetLink && canInvite}
                <span class="reset-link" onclick={resetLink} role="button" tabindex="0" aria-disabled={busy === 'reset'}>{t(busy === 'reset' ? 'ui.inviteDialog.resetting' : 'ui.inviteDialog.resetLink')}</span>
              {/if}

              {#if qr}
                <div class="qr-box">
                  <span class="qr">{@render qr(link)}</span>
                  <span class="qr-caption">{t('ui.inviteDialog.qrCaption', { noun })}</span>
                </div>
              {/if}
            </div>
          {:else if shareOn && share.pending}
            <div class="share-busy"><Spinner size={24} /></div>
          {/if}
        {/if}
      </div>
    </div>

    <!-- the Add tab is sent with add rights (canAdd), the others with invite rights -->
    {#if (key === 'add' ? canAdd : canInvite) && !(embedded && key === 'share')}
      <div class="footer">
        {#if !embedded}
          <span class="cancel" onclick={cancel} role="button" tabindex="0" aria-disabled={flow.locked || share.pending}>{t(key === 'share' ? 'ui.common.done' : 'ui.common.cancel')}</span>
        {/if}
        <span class="grow"></span>
        {#if key === 'add'}
          {#if addPicked.length > 0}
            <span class="note">{countLabel(addPicked.length)}</span>
          {/if}
          <div class="cta" class:ready={addPicked.length > 0 && !busy && !!onAdd} onclick={add} role="button" tabindex="0" aria-disabled={!addPicked.length || !!busy || !onAdd}>
            <span class="cta-icon" style:mask="var(--icon-plus) center/contain no-repeat"></span>
            <span>{t('ui.inviteDialog.addTo', { group: groupName })}</span>
          </div>
        {/if}
        {#if key === 'invite'}
          {#if picked.length > 0}
            <span class="note">{countLabel(picked.length)}</span>
          {/if}
          <div class="cta" class:ready={picked.length > 0 && !busy && !!onInvite} onclick={send} role="button" tabindex="0" aria-disabled={!picked.length || !!busy || !onInvite}>
            <span class="cta-icon" style:mask="var(--icon-invite) center/contain no-repeat"></span>
            <span>{t('ui.inviteDialog.sendInvites')}</span>
          </div>
        {/if}
      </div>
    {/if}
  </div>
  {#if pickerOpen}
    <ChatPicker title={t('ui.inviteDialog.shareInviteLink')} previewLabel={t('ui.inviteDialog.inviteLinkCaps')} item={{ title: t('ui.inviteDialog.inviteLink'), sub: linkShown, icon: 'link' }} {chats} filter={filterChats} z={95} onSend={sentToChat} onClose={() => (pickerOpen = false)} />
  {/if}
  {#if ownToasts.current}
    {@const toast = ownToasts.current}
    <div class="toast-layer">
      <div class="toast">
        {#key toast.id}<UndoToast tone={toast.tone} icon={toast.icon} message={toast.message} onClose={() => ownToasts.close()} />{/key}
      </div>
    </div>
  {/if}
</div>

<style lang="scss">
  .layer {
    position: fixed;
    inset: 0;
    z-index: 70;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--space-22);
    box-sizing: border-box;
  }

  .layer.embedded {
    position: absolute;
    padding: 0;
  }

  .reset-link {
    align-self: flex-start;
    font: var(--weight-semibold) var(--text-sm) / 1 var(--font-sans);
    color: var(--accent);
    cursor: pointer;
  }

  .veil {
    position: absolute;
    inset: 0;
    background: var(--oc-veil, rgba(3, 3, 6, 0.72));
    backdrop-filter: var(--oc-veil-blur, blur(4px));
    -webkit-backdrop-filter: var(--oc-veil-blur, blur(4px));
  }

  .card {
    position: relative;
    width: 100%;
    max-width: 640px;
    height: min(700px, 100%);
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    border-radius: var(--radius-xl);
    background: var(--surface-1);
    box-shadow:
      inset 0 0 0 1px var(--line-2),
      0 30px 70px rgba(0, 0, 0, 0.45);
    overflow: hidden;
  }

  .embedded .card {
    max-width: none;
    height: 100%;
    border-radius: 0;
    box-shadow: none;
  }

  .embedded-head {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-10);
    height: 71px;
    box-sizing: border-box;
    padding: 0 var(--space-16) 0 var(--space-24);
    border-block-end: 1px solid var(--line-1);
  }

  .embedded-title {
    flex: 1;
    min-width: 0;
    font: var(--weight-bold) var(--text-lg) / 1.2 var(--font-sans);
    color: var(--ink);
  }

  .icon-button {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border-radius: var(--radius-sm);
    cursor: pointer;
  }

  .icon-button.large {
    width: 34px;
    height: 34px;
  }

  .icon-button:hover {
    background: var(--overlay-2);
  }

  .close-icon {
    width: 15px;
    height: 15px;
    background: var(--ink-3);
    mask: var(--icon-close) center/contain no-repeat;
  }

  .close-icon.large {
    width: 16px;
    height: 16px;
  }

  .head {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: var(--space-14);
    padding: var(--space-16) var(--space-18);
    border-block-end: 1px solid var(--line-1);
  }

  .head-row {
    display: flex;
    align-items: center;
    gap: var(--space-12);
    min-width: 0;
  }

  .head-tile {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border-radius: var(--radius-md);
    background: var(--overlay-1);
    box-shadow: inset 0 0 0 1px var(--line-2);
  }

  .head-icon {
    width: 18px;
    height: 18px;
    background: var(--ink-2);
    mask: var(--icon-invite) center/contain no-repeat;
  }

  .head-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .head-title {
    font: var(--weight-bold) var(--text-lg) / 1.25 var(--font-sans);
    color: var(--ink);
  }

  .head-sub {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font: var(--weight-regular) var(--text-sm) / 1.3 var(--font-sans);
    color: var(--ink-4);
  }

  .tabs,
  .field,
  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }

  .field {
    min-width: 0;
  }

  .embedded-tabs {
    margin-bottom: calc(var(--space-10) - var(--space-22));
  }

  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    padding: var(--space-22) var(--space-18) var(--space-26);
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .column {
    width: 100%;
    max-width: 520px;
    display: flex;
    flex-direction: column;
    gap: var(--space-22);
    min-width: 0;
  }

  .hint {
    padding-inline: var(--space-4);
    margin-top: calc(var(--space-12) * -1);
    font: var(--weight-regular) var(--text-sm) / 1.45 var(--font-sans);
    color: var(--ink-4);
    text-wrap: pretty;
  }

  .hint.plain {
    margin-top: 0;
  }

  .picked {
    display: flex;
    flex-direction: column;
    gap: var(--space-16);
    min-width: 0;
    margin-top: var(--space-10);
  }

  .picked-head {
    display: flex;
    align-items: baseline;
    gap: var(--space-10);
    min-width: 0;
    padding-inline: var(--space-4);
  }

  .list-label {
    font: var(--weight-semibold) var(--text-sm) / 1 var(--font-mono);
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--ink-4);
  }

  .list-label.start {
    padding-inline-start: var(--space-4);
  }

  .grow {
    flex: 1;
  }

  .clear-all {
    font: var(--weight-semibold) var(--text-sm) / 1 var(--font-sans);
    color: var(--accent);
    cursor: pointer;
    user-select: none;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-8);
    min-width: 0;
  }

  .chip {
    display: flex;
    align-items: center;
    gap: var(--space-8);
    padding: 4px var(--space-10) 4px 4px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--status-verified) 12%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--status-verified) 34%, transparent);
  }

  .chip-face {
    flex: none;
    width: 24px;
    height: 24px;
    border-radius: var(--radius-pill);
  }

  .chip-handle {
    font: var(--weight-medium) var(--text-md) / 1 var(--font-sans);
    color: var(--ink);
    white-space: nowrap;
  }

  .chip-remove {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    cursor: pointer;
  }

  .chip-remove-icon {
    width: 11px;
    height: 11px;
    background: var(--ink-2);
    mask: var(--icon-close) center/contain no-repeat;
  }

  .list-block {
    display: flex;
    flex-direction: column;
    gap: var(--space-12);
    min-width: 0;
    margin-top: var(--space-10);
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }

  .no-results {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-10);
    padding: var(--space-14) var(--space-10);
  }

  .no-results-text {
    font: var(--weight-regular) var(--text-base) / 1.45 var(--font-sans);
    color: var(--ink-4);
    text-wrap: pretty;
  }

  .invite-instead {
    display: flex;
    align-items: center;
    gap: var(--space-8);
    height: 38px;
    padding: 0 var(--space-14);
    border-radius: var(--radius-md);
    background: var(--overlay-2);
    font: var(--weight-semibold) var(--text-md) / 1 var(--font-sans);
    color: var(--ink);
    cursor: pointer;
    user-select: none;
  }

  .invite-instead:hover {
    background: var(--overlay-3);
  }

  .no-people {
    padding: var(--space-14) var(--space-10);
    font: var(--weight-regular) var(--text-base) / 1.45 var(--font-sans);
    color: var(--ink-4);
    text-wrap: pretty;
  }

  .pending {
    display: flex;
    flex-direction: column;
    gap: var(--space-12);
    min-width: 0;
  }

  .share-toggle {
    display: flex;
    align-items: flex-start;
    gap: var(--space-14);
    min-width: 0;
    padding-inline: var(--space-4);
    margin-top: var(--space-12);
  }

  .share-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .share-title {
    font: var(--weight-semibold) var(--text-base) / 1.2 var(--font-sans);
    color: var(--ink);
  }

  .share-sub {
    font: var(--weight-regular) var(--text-sm) / 1.45 var(--font-sans);
    color: var(--ink-4);
    text-wrap: pretty;
  }

  .toggle {
    flex: none;
    display: flex;
  }

  .share-body {
    display: flex;
    flex-direction: column;
    gap: var(--space-16);
    min-width: 0;
  }

  .warning {
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
    padding: var(--space-14) var(--space-16);
    box-sizing: border-box;
    border-radius: var(--radius-lg);
    background: var(--status-chit-soft);
    box-shadow: inset 0 0 0 1px var(--status-chit);
  }

  .warning-head {
    display: flex;
    align-items: center;
    gap: var(--space-8);
    min-width: 0;
  }

  .warning-icon {
    flex: none;
    width: 16px;
    height: 16px;
    background: var(--status-chit);
    mask: var(--icon-warning) center/contain no-repeat;
  }

  .warning-title {
    flex: 1;
    min-width: 0;
    font: var(--weight-semibold) var(--text-base) / 1.25 var(--font-sans);
    color: var(--ink);
    text-wrap: pretty;
  }

  .share-busy {
    display: flex;
    justify-content: center;
    padding: var(--space-18);
  }

  .link-box,
  .qr-box {
    padding: var(--space-14) var(--space-16);
    box-sizing: border-box;
    border-radius: var(--radius-lg);
    background: var(--overlay-1);
    box-shadow: inset 0 0 0 1px var(--line-2);
  }

  .link-box {
    display: flex;
    align-items: flex-start;
    gap: var(--space-12);
    min-width: 0;
  }

  .link-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .link-heading {
    font: var(--weight-medium) var(--text-xs) / 1 var(--font-mono);
    letter-spacing: var(--tracking-wide);
    color: var(--ink-4);
  }

  .link {
    font: var(--weight-semibold) var(--text-md) / 1.5 var(--font-mono);
    color: var(--ink);
    overflow-wrap: anywhere;
  }

  .link-actions {
    flex: none;
    display: flex;
    gap: var(--space-4);
  }

  .send-icon {
    width: 16px;
    height: 16px;
    background: var(--ink-3);
  }

  .send-icon {
    mask: var(--icon-send) center/contain no-repeat;
  }

  .qr-box {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-10);
    padding: var(--space-18);
  }

  .qr {
    width: 100%;
    max-width: 230px;
    aspect-ratio: 1;
    border-radius: var(--radius-md);
    background: var(--surface-2);
    box-shadow: inset 0 0 0 1px var(--line-2);
    display: flex;
    align-items: center;
    justify-content: center;
    font: var(--weight-medium) var(--text-sm) / 1.4 var(--font-mono);
    color: var(--ink-4);
    text-align: center;
  }

  .qr-caption {
    font: var(--weight-regular) var(--text-sm) / 1.4 var(--font-sans);
    color: var(--ink-4);
    text-align: center;
    text-wrap: pretty;
  }

  .footer {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-8);
    padding: var(--space-16) var(--space-18);
    border-block-start: 1px solid var(--line-1);
  }

  .cancel {
    flex: none;
    padding: var(--space-10) var(--space-14);
    border-radius: var(--radius-md);
    font: var(--weight-semibold) var(--text-base) / 1 var(--font-sans);
    color: var(--accent);
    cursor: pointer;
    user-select: none;
  }

  .cancel:hover {
    background: var(--accent-soft);
  }

  .note {
    margin-inline-end: var(--space-8);
    font: var(--weight-regular) var(--text-sm) / 1 var(--font-sans);
    color: var(--ink-4);
  }

  .cta {
    --cta-ink: var(--ink-4);
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-8);
    padding: 0 var(--space-18);
    height: var(--control-lg);
    box-sizing: border-box;
    border-radius: var(--radius-md);
    background: var(--overlay-1);
    font: var(--weight-semibold) var(--text-base) / 1 var(--font-sans);
    color: var(--cta-ink);
    cursor: not-allowed;
    user-select: none;
  }

  .cta.ready {
    --cta-ink: var(--on-accent);
    background: var(--accent);
    cursor: pointer;
  }

  .cta:hover {
    filter: brightness(1.08);
  }

  .cta-icon {
    width: 17px;
    height: 17px;
    background: var(--cta-ink);
  }

  .toast-layer {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 24px;
    z-index: 96;
    display: flex;
    justify-content: center;
    pointer-events: none;
  }

  .toast {
    pointer-events: auto;
    width: min(420px, calc(100% - 48px));
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
</style>
