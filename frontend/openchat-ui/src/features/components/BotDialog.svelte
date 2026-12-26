<!-- Bot details → permissions → install (or edit / remove an installed bot). The bot's definition (creator, the
     permissions it asks for, its commands) comes from the host. The switches start from the host's `granted`: for a
     new install what to offer (the app: everything it asks for), for an installed bot what it has now. Revoking a permission greys out the commands that need it. Without
     `canManage` (bot rights) the dialog shows details only. Install / save / remove wait on the host's promise: the
     dialog closes when it resolves and stays open with an error if it rejects.
     By hand (2026-12-26): `unavailable`, when the host can't say whether it's installed or it's just been removed:
     the details, with that said in place of the footnote, and nothing to install, change or remove. -->
<script lang="ts" module>
  export type BotPerm = 'read' | 'summary' | 'members' | 'pinned' | 'threads' | 'react' | 'send' | 'images' | 'remove' | 'pin' | 'everyone';
  export type BotColor = 'violet' | 'amber' | 'teal' | 'blue' | 'rose' | 'plum' | 'slate';

  /** A bot as its definition declares it, plus what its permission switches start from. */
  export interface BotDefinition {
    id: string;
    name: string;
    /** Handle of the bot's creator. */
    creator: string;
    /** Resource key (or literal text). */
    description?: string;
    color?: BotColor;
    /** Its picture, in place of the colour. */
    avatarUrl?: string;
    /** Permissions the bot asks for: BotPerm keys, or the host's own keys with `permissions`. */
    perms: string[];
    /** `about` is a resource key (or literal text); `needs` lists the permissions each command requires. */
    commands: { name: string; about: string; needs: string[] }[];
    /** What the switches start from. Installed bots: what is granted now. A new install: what is on to begin with.
     *  Missing = off. */
    granted?: Partial<Record<string, boolean>>;
  }

  export interface BotInstall {
    botId: string;
    /** Every requested permission with its final on/off state. */
    granted: Record<string, boolean>;
  }

  /** A permission as the host describes it (with `permissions`): its label and the heading it's listed under are
   *  resource keys (or literal text); `risky` ones are called out in the summary. */
  export interface BotPermissionInfo {
    key: string;
    label: string;
    group: string;
    risky?: boolean;
  }
</script>

<script lang="ts">
  import { segments, useT } from '../../lib/i18n';
  import Translate from '../../lib/components/Translate.svelte';
  import { onDestroy } from 'svelte';
  import Banner from '../../lib/components/Banner.svelte';
  import Toggle from '../../lib/components/Toggle.svelte';
  import { cssUrl } from '../../lib/cssUrl';
  import { modal } from '../../lib/behaviours/modal';
  import { DialogFlow } from '../../lib/behaviours/dialog.svelte';
  import { AVATAR_GRADIENTS } from '../../lib/components/Avatar.svelte';

  type PermKey = BotPerm;
  type Color = BotColor;

  const GRADIENTS: Record<Color, string> = {
    // a person's, chat's or community's swatch is Avatar's, as everywhere (one gradient per name)
    ...AVATAR_GRADIENTS,
    rose: 'linear-gradient(140deg,#FF6B8B,#C13584)',
    slate: 'linear-gradient(140deg,#8E9BB3,#5A6478)',
  };

  // permission vocabulary — the two scopes a bot can be granted in a chat
  const PERMS: Record<PermKey, { label: string; scope: 'chat' | 'message'; risky?: boolean }> = {
    read: { label: 'ui.botDialog.perms.readMessages', scope: 'chat' },
    summary: { label: 'ui.botDialog.perms.readSummary', scope: 'chat' },
    members: { label: 'ui.botDialog.perms.readMembers', scope: 'chat' },
    pinned: { label: 'ui.botDialog.perms.readPinned', scope: 'chat' },
    threads: { label: 'ui.botDialog.perms.readThreads', scope: 'chat' },
    react: { label: 'ui.botDialog.perms.react', scope: 'chat' },
    send: { label: 'ui.botDialog.perms.sendText', scope: 'message' },
    images: { label: 'ui.botDialog.perms.sendImages', scope: 'message' },
    remove: { label: 'ui.botDialog.perms.deleteMessages', scope: 'message', risky: true },
    pin: { label: 'ui.botDialog.perms.pinMessages', scope: 'message', risky: true },
    everyone: { label: 'ui.botDialog.perms.mentionAll', scope: 'message', risky: true },
  };

  // plain-language phrases for the summary sentence, in the order they are listed; `text` names the phrase, which
  // comes in two forms: ui.botDialog.can.* ("reads messages", installed) and ui.botDialog.ask.* ("read messages")
  const CAN_DO: Partial<Record<PermKey, { text: string; risky?: boolean }>> = {
    read: { text: 'read' },
    summary: { text: 'summary' },
    threads: { text: 'threads' },
    pinned: { text: 'pinned' },
    react: { text: 'react' },
    members: { text: 'members' },
    send: { text: 'send' },
    images: { text: 'images' },
    remove: { text: 'remove', risky: true },
    pin: { text: 'pin', risky: true },
    everyone: { text: 'everyone', risky: true },
  };
  const CAN_DO_ORDER: PermKey[] = ['read', 'summary', 'threads', 'pinned', 'members', 'react', 'send', 'images', 'remove', 'pin', 'everyone'];

  interface Props {
    bot: BotDefinition;
    /** Group name (data); defaults to "this group". */
    groupName?: string;
    /** The install step's button (text or a ui.* key); defaults to "Install into group". */
    installLabel?: string;
    installed?: boolean;
    /** The viewer has bot rights here: can install, change permissions and remove. Without it: details only. */
    canManage?: boolean;
    /** Why there's nothing to do for now: whether it's installed is still loading, or couldn't be loaded, or it was
     *  installed and has been removed since. Shows the details only, and says so. */
    unavailable?: 'loading' | 'failed' | 'removed';
    /** Loads it again, once it `failed`. */
    onRetry?: () => void;
    initialStep?: 'details' | 'configure' | 'remove';
    onRemove?: (b: { botId: string }) => Promise<unknown> | void;
    /** Install a new bot, or save an installed bot's permissions. */
    onInstall?: (bot: BotInstall) => Promise<unknown> | void;
    /** The host's permissions, in place of the built-in vocabulary (BotPerm): every key in `bot.perms` and the
     *  commands' `needs`, with its label and heading, in the order to list them. */
    permissions?: BotPermissionInfo[];
    onCancel?: () => void;
  }

  let { bot, groupName = 'ui.botDialog.thisGroup', installLabel = 'ui.botDialog.installIntoGroup', installed = false, canManage = false, unavailable, onRetry, initialStep = 'details', onRemove, onInstall, permissions, onCancel }: Props = $props();

  const t = useT();
  // "a", "a and b", "a, b and c" — separator and final conjunction are translatable
  const list = (a: string[]) =>
    a.length > 1 ? t('ui.botDialog.listAnd', { items: a.slice(0, -1).join(t('ui.botDialog.listSeparator')), last: a[a.length - 1] }) : (a[0] ?? '');
  const group = $derived(t(groupName));

  let stepOverride = $state<'details' | 'configure' | 'remove' | null>(null);
  const changed = $state<Record<string, boolean>>({});
  // busy / leaving / the exit: the shared dialog contract (lib/behaviours/dialog.svelte.ts)
  const flow = new DialogFlow();
  onDestroy(() => flow.destroy());
  const dismiss = () => flow.dismiss(onCancel);

  const name = $derived(bot.name);
  const spec = $derived(bot);
  const color = $derived<Color>(bot.color ?? 'slate');
  // its picture over its colour, which shows while the picture loads or if it can't
  const face = $derived(bot.avatarUrl ? `${cssUrl(bot.avatarUrl)} center/cover no-repeat, ${GRADIENTS[color] ?? GRADIENTS.slate}` : (GRADIENTS[color] ?? GRADIENTS.slate));
  const description = $derived(bot.description || 'ui.botDialog.noDescription');
  const viewOnly = $derived(!canManage || unavailable !== undefined);
  // without bot rights, or while it's unavailable, only the details step exists
  const step = $derived(viewOnly ? 'details' : (stepOverride ?? initialStep));
  const isConfigure = $derived(step === 'configure');
  const isRemove = $derived(step === 'remove');

  // what the host starts it from, with the user's switches over it: what an installed bot has can arrive after they show
  const granted = $derived<Partial<Record<string, boolean>>>({ ...bot.granted, ...changed });
  const asked = $derived(
    permissions
      ? permissions.filter((p) => spec.perms.includes(p.key))
      : spec.perms.filter((k): k is PermKey => k in PERMS).map((k) => ({ key: k as string, ...PERMS[k] })),
  );
  // the host's permissions are listed under their own headings, in their order
  const groups = $derived(
    permissions
      ? [...new Set(asked.map((p) => (p as BotPermissionInfo).group))].map((label) => ({
          label,
          icon: 'chat',
          items: asked.filter((p) => (p as BotPermissionInfo).group === label),
        }))
      : [
          { label: 'ui.botDialog.inThisChat', icon: 'chat', items: asked.filter((p) => 'scope' in p && p.scope === 'chat') },
          { label: 'ui.botDialog.forMessages', icon: 'message', items: asked.filter((p) => 'scope' in p && p.scope === 'message') },
        ].filter((g) => g.items.length > 0),
  );

  // view-only: commands the bot can't run here are simply left out
  const commands = $derived(
    (viewOnly && installed ? spec.commands.filter((c) => c.needs.every((k) => granted[k])) : spec.commands).map((c) => ({
      ...c,
      blocked: isConfigure && c.needs.some((k) => !granted[k]),
    })),
  );
  const blocked = $derived(commands.filter((c) => c.blocked));

  // one plain-language sentence for everyone; the parts that act on people's messages are highlighted
  // the host's labels in a sentence: "Pin messages" reads as "pin messages"
  const phrase = (label: string) => {
    const text = t(label);
    return text.charAt(0).toLowerCase() + text.slice(1);
  };
  const summary = $derived.by(() => {
    // installed: what it can do now; not installed: everything it asks for
    const form = installed ? 'can' : 'ask';
    let plain: string;
    let risky: string;
    if (permissions) {
      const on = asked.filter((p) => !installed || granted[p.key]) as BotPermissionInfo[];
      // a permission asked for under two headings (commands and autonomous use) is said once
      const said = (ps: BotPermissionInfo[]) => [...new Set(ps.map((p) => phrase(p.label)))];
      plain = list(said(on.filter((p) => !p.risky)));
      risky = list(said(on.filter((p) => p.risky)));
    } else {
      const on = CAN_DO_ORDER.filter((k) => spec.perms.includes(k) && (!installed || granted[k]));
      plain = list(on.filter((k) => !CAN_DO[k]!.risky).map((k) => t(`ui.botDialog.${form}.${CAN_DO[k]!.text}`)));
      risky = list(on.filter((k) => CAN_DO[k]!.risky).map((k) => t(`ui.botDialog.ask.${CAN_DO[k]!.text}`)));
    }
    // the risky phrase is highlighted inside the sentence: one message, with {risky} rendered as markup
    // nothing granted (or nothing it asks for has a description): its own sentence instead of an empty list
    const key =
      !plain && !risky
        ? installed
          ? 'summaryInstalledNothing'
          : 'summaryAskNothing'
        : plain
          ? installed
            ? 'summaryInstalled'
            : 'summaryAsk'
          : installed
            ? 'summaryInstalledRiskyOnly'
            : 'summaryAskRiskyOnly';
    const parts = segments(t, `ui.botDialog.${key}`, ['risky'], { plain, group, hasRisky: risky ? 'yes' : 'no' });
    // sentence case: the message can start with a lowercase list item
    const first = parts[0];
    if (first && 'text' in first) parts[0] = { text: first.text.charAt(0).toUpperCase() + first.text.slice(1) };
    return { parts, risky };
  });

  const headerTitle = $derived(t(isRemove ? 'ui.botDialog.removeBot' : isConfigure ? (installed ? 'ui.botDialog.botPermissions' : 'ui.botDialog.installBot') : 'ui.botDialog.botDetails'));
  const headerSub = $derived(t(isConfigure && !installed ? 'ui.botDialog.stepSub' : 'ui.botDialog.sub', { name, group }));
  const primaryLabel = $derived(
    t(isRemove ? 'ui.botDialog.removeBot' : isConfigure ? (installed ? 'ui.botDialog.savePermissions' : installLabel) : installed ? 'ui.botDialog.editPermissions' : 'ui.botDialog.choosePermissions'),
  );
  const primaryIcon = $derived(isRemove ? 'trash' : isConfigure ? (installed ? 'check' : 'receive') : 'arrow');
  const detailsFootnote = $derived(
    t(viewOnly ? (installed ? 'ui.botDialog.footnoteViewOnly' : 'ui.botDialog.footnoteViewOnlyNotInstalled') : installed ? 'ui.botDialog.footnoteInstalled' : 'ui.botDialog.footnoteInstall', { name, group }),
  );

  // waits on the host; leaves when it resolves, stays with an error when it rejects
  async function run(call: () => Promise<unknown> | void) {
    const result = await flow.run(call);
    if (result.ok) flow.leave(onCancel);
  }

  function primary() {
    if (flow.locked || viewOnly) return;
    if (isRemove) {
      if (onRemove) run(() => onRemove({ botId: bot.id }));
    } else if (isConfigure) {
      if (!onInstall) return;
      const all = Object.fromEntries(spec.perms.map((k) => [k, !!granted[k]])) as Record<string, boolean>;
      run(() => onInstall({ botId: bot.id, granted: all }));
    } else stepOverride = 'configure';
  }

  function secondary() {
    if (flow.locked) return;
    flow.failed = false;
    if (isConfigure || isRemove) stepOverride = 'details';
    else flow.leave(onCancel);
  }
</script>

<div class="layer oc-dialog-layer" class:closing={flow.closing} role="dialog" aria-modal="true" use:modal={flow.escape(onCancel)}>
  <div class="oc-veil" class:closing={flow.closing} onclick={dismiss} aria-hidden="true"></div>
  <div class="card" class:closing={flow.closing}>
    <div class="header">
      <span class="header-tile"><span class="header-icon"></span></span>
      <div class="header-text">
        <span class="header-title">{headerTitle}</span>
        <span class="header-sub">{headerSub}</span>
      </div>
      <span class="close" onclick={dismiss} role="button" tabindex="0" aria-label={t('ui.common.close')}><span class="close-icon"></span></span>
    </div>

    <div class="body">
      {#if !isConfigure && !isRemove}
        <div class="identity">
          <span class="bot-face" style:background={face}></span>
          <div class="identity-text">
            <span class="bot-name">{name}</span>
            <span class="byline"
              ><span><Translate key="ui.botDialog.createdBy">{#snippet creator()}<span class="creator">{spec.creator}</span>{/snippet}</Translate></span>{#if installed}<span class="dot">·</span><span class="installed"><span class="installed-icon"></span>{t('ui.botDialog.installed')}</span>{/if}</span
            >
          </div>
          {#if installed && !!onRemove && !viewOnly}
            <div class="identity-actions">
              <span
                class="remove"
                onclick={() => !flow.locked && (stepOverride = 'remove')}
                aria-label={t('ui.botDialog.removeFrom', { name, group })}
                role="button"
                tabindex="0"
                title={t('ui.botDialog.removeFrom', { name, group })}>{t('ui.common.remove')}</span
              >
            </div>
          {/if}
        </div>

        <span class="description">{t(description)}</span>

        <div class="section">
          <span class="section-label">{t('ui.botDialog.commands', { count: commands.length })}</span>
          <div class="panel">
            {#each commands as c}
              <div class="command">
                <span class="command-name">{c.name}</span>
                <span class="command-about">{t(c.about)}</span>
              </div>
            {/each}
          </div>
        </div>

        <div class="plain">
          <span class="lock"></span>
          <span class="plain-text">{#each summary.parts as part}{#if 'slot' in part}<span class="risky-text">{summary.risky}</span>{:else}{part.text}{/if}{/each}</span>
        </div>

        {#if unavailable === 'failed'}
          <Banner tone="danger" text="ui.dataTable.errorTitle" actionLabel={onRetry ? 'ui.common.retry' : ''} actionHandler={onRetry} />
        {:else if unavailable === 'removed'}
          <Banner text={t('ui.botDialog.noLongerInstalled', { name, group })} />
        {:else}
          <span class="footnote" role={unavailable ? 'status' : undefined}>{unavailable ? t('ui.common.loading') : detailsFootnote}</span>
        {/if}
      {/if}

      {#if isRemove}
        <div class="remove-head">
          <div class="remove-face">
            <span class="remove-face-fill" style:background={face}></span>
            <span class="remove-badge"><span class="remove-badge-icon"></span></span>
          </div>
          <span class="remove-title">{t('ui.botDialog.removeTitle', { name, group })}</span>
        </div>
        <div class="panel">
          <div class="fact"><span class="fact-icon danger" style:mask="var(--icon-warning) center/contain no-repeat"></span><span class="fact-text">{t('ui.botDialog.factCommandsStop', { group })}</span></div>
          <div class="fact"><span class="fact-icon" style:mask="var(--icon-lock) center/contain no-repeat"></span><span class="fact-text">{t('ui.botDialog.factRevoked')}</span></div>
          <div class="fact"><span class="fact-icon" style:mask="var(--icon-rotate-back) center/contain no-repeat"></span><span class="fact-text">{t('ui.botDialog.factReinstall')}</span></div>
        </div>
      {/if}

      {#if isConfigure}
        {#if !installed}
          <div class="target">
            <span class="target-face" style:background={face}></span>
            <span class="target-bot">{name}</span>
            <span class="target-arrow"></span>
            <span class="target-group">{group}</span>
          </div>
        {/if}

        <div class="intro-row">
          <span class="intro">{t('ui.botDialog.intro')}</span>
        </div>

        {#each groups as g}
          <div class="section">
            <div class="group-head">
              <span class="group-icon" style:mask="var(--icon-{g.icon}) center/contain no-repeat"></span>
              <span class="group-label">{t(g.label)}</span>
            </div>
            <div class="panel">
              {#each g.items as p}
                <div class="perm">
                  <span class="perm-label" class:off={!granted[p.key]}>
                    <span>{t(p.label)}</span>
                    {#if p.risky}
                      <span class="risky" title={t('ui.botDialog.consequentialHint')}>
                        <span class="risky-icon"></span>
                        <span class="risky-label">{t('ui.botDialog.consequential')}</span>
                      </span>
                    {/if}
                  </span>
                  <div class="perm-toggle"><Toggle on={!!granted[p.key]} ariaLabel={p.label} onChange={(on) => (changed[p.key] = on)} /></div>
                </div>
              {/each}
            </div>
          </div>
        {/each}

        <div class="section">
          <span class="section-label">{t('ui.botDialog.commands', { count: commands.length })}</span>
          <div class="chips">
            {#each commands as c}
              <span class="command-chip" class:blocked={c.blocked} title={t(c.about)}>{c.name}</span>
            {/each}
          </div>
        </div>

        {#if blocked.length > 0}
          <div class="blocked-note">
            <div class="blocked-head">
              <span class="blocked-icon"></span>
              <span class="blocked-title">{t('ui.botDialog.blockedTitle', { count: blocked.length })}</span>
            </div>
            <span class="blocked-body">{t('ui.botDialog.blockedBody', { count: blocked.length, commands: blocked.map((c) => c.name).join(', ') })}</span>
          </div>
        {/if}

        <span class="footnote">{t(installed ? 'ui.botDialog.footnoteSaving' : 'ui.botDialog.footnoteInstalling', { name, group })}</span>
      {/if}
    </div>

    <div class="footer">
      <span class="secondary" onclick={secondary} role="button" tabindex="0" aria-disabled={flow.locked}>{t(isConfigure || isRemove ? 'ui.common.back' : viewOnly ? 'ui.common.close' : 'ui.common.cancel')}</span>
      <span class="grow"></span>
      {#if flow.failed && !unavailable}
        <span class="error" role="alert">{t(isRemove ? 'ui.botDialog.removeFailed' : installed ? 'ui.botDialog.saveFailed' : 'ui.botDialog.installFailed')}</span>
      {/if}
      {#if !viewOnly && (step === 'details' || (isConfigure ? !!onInstall : !!onRemove))}
        <div class="primary" class:danger={isRemove} class:busy={flow.busy} onclick={primary} role="button" tabindex="0" aria-disabled={flow.locked}>
          <span>{flow.busy ? t('ui.botDialog.working') : primaryLabel}</span>
          <span class="primary-icon" style:mask="var(--icon-{primaryIcon}) center/contain no-repeat"></span>
        </div>
      {/if}
    </div>
  </div>
</div>

<style lang="scss">

  .layer {
    z-index: 70;
  }

  .card {
    position: relative;
    width: 100%;
    max-width: 600px;
    max-height: 100%;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    border-radius: var(--radius-xl);
    background: var(--surface-1);
    box-shadow:
      inset 0 0 0 1px var(--line-2),
      var(--shadow-modal);
    overflow: hidden;
    animation: oc-dlg-in var(--duration-slow) var(--ease-out) both;
  }

  .card.closing {
    animation: oc-dlg-out 170ms var(--ease-standard) both;
  }

  .header {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-12);
    padding: var(--space-16) var(--space-18);
    border-block-end: 1px solid var(--line-1);
  }

  .header-tile {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    border-radius: var(--radius-md);
    background: var(--accent-soft);
    box-shadow: inset 0 0 0 1px var(--accent-dim);
  }

  .header-icon {
    width: 19px;
    height: 19px;
    background: var(--accent);
    mask: var(--icon-bot) center/contain no-repeat;
  }

  .header-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .header-title,
  .header-sub {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .header-title {
    font: var(--weight-bold) var(--text-lg) / 1.25 var(--font-sans);
    color: var(--ink);
  }

  .header-sub {
    font: var(--weight-regular) var(--text-sm) / 1.3 var(--font-sans);
    color: var(--ink-4);
  }

  .close {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border-radius: var(--radius-sm);
    cursor: pointer;
  }

  .close:hover {
    background: var(--overlay-2);
  }

  .close-icon {
    width: 15px;
    height: 15px;
    background: var(--ink-3);
    mask: var(--icon-close) center/contain no-repeat;
  }

  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    padding: var(--space-26) var(--space-18) var(--space-32);
    display: flex;
    flex-direction: column;
    gap: var(--space-26);
  }

  .identity {
    display: flex;
    align-items: center;
    gap: var(--space-14);
    min-width: 0;
  }

  .bot-face {
    flex: none;
    width: 58px;
    height: 58px;
    border-radius: var(--radius-lg);
  }

  .identity-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .bot-name {
    font: var(--weight-bold) var(--text-2xl) / 1.2 var(--font-sans);
    letter-spacing: var(--tracking-tight);
    color: var(--ink);
    text-wrap: pretty;
  }

  .byline {
    font: var(--weight-regular) var(--text-md) / 1.3 var(--font-sans);
    color: var(--ink-4);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-6);
  }

  .creator {
    color: var(--accent);
  }

  .dot {
    color: var(--ink-4);
  }

  .installed {
    display: inline-flex;
    align-items: center;
    gap: var(--space-4);
    font-weight: var(--weight-semibold);
    color: var(--status-online);
  }

  .installed-icon {
    width: 13px;
    height: 13px;
    background: var(--status-online);
    mask: var(--icon-check) center/contain no-repeat;
  }

  .identity-actions {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-6);
  }

  .remove {
    flex: none;
    display: flex;
    align-items: center;
    height: 34px;
    padding: 0 var(--space-14);
    border-radius: var(--radius-md);
    box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--status-danger) 50%, transparent);
    font: var(--weight-semibold) var(--text-md) / 1 var(--font-sans);
    color: var(--status-danger);
    cursor: pointer;
    user-select: none;
  }

  .remove:hover {
    background: color-mix(in oklch, var(--status-danger) 12%, transparent);
  }

  .description {
    font: var(--weight-regular) var(--text-base) / 1.55 var(--font-sans);
    color: var(--ink-2);
    text-wrap: pretty;
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: var(--space-10);
    min-width: 0;
  }

  .section-label {
    padding-inline-start: var(--space-2);
    font: var(--weight-semibold) var(--text-xs) / 1 var(--font-mono);
    letter-spacing: var(--tracking-wide);
    color: var(--ink-4);
  }

  .panel {
    display: flex;
    flex-direction: column;
    border-radius: var(--radius-lg);
    background: var(--overlay-1);
    box-shadow: inset 0 0 0 1px var(--line-1);
  }

  .command,
  .perm {
    display: flex;
    min-width: 0;
    padding: var(--space-12) var(--space-14);
    border-block-end: 1px solid var(--line-1);
  }

  .command:last-child,
  .perm:last-child {
    border-block-end-color: transparent;
  }

  .command {
    align-items: baseline;
    gap: var(--space-12);
  }

  .command-name {
    flex: none;
    font: var(--weight-medium) var(--text-md) / 1.3 var(--font-mono);
    color: var(--accent-bright);
  }

  .command-about {
    flex: 1;
    min-width: 0;
    font: var(--weight-regular) var(--text-sm) / 1.45 var(--font-sans);
    color: var(--ink-3);
    text-wrap: pretty;
  }

  .plain {
    display: flex;
    align-items: center;
    gap: var(--space-10);
    min-width: 0;
    padding: var(--space-14) var(--space-16);
    box-sizing: border-box;
    border-radius: var(--radius-lg);
    border: 1px solid var(--line-2);
  }

  .lock {
    flex: none;
    width: 16px;
    height: 16px;
    background: var(--ink-4);
    mask: var(--icon-lock) center/contain no-repeat;
  }

  .plain-text {
    flex: 1;
    min-width: 0;
    font: var(--weight-regular) var(--text-md) / 1.45 var(--font-sans);
    color: var(--ink-2);
    text-wrap: pretty;
  }

  .risky-text {
    color: var(--status-chit);
  }

  .footnote {
    font: var(--weight-regular) var(--text-sm) / 1.5 var(--font-sans);
    color: var(--ink-4);
    text-wrap: pretty;
  }

  .remove-head {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-16);
    padding-top: var(--space-8);
    text-align: center;
  }

  .remove-face {
    position: relative;
    width: 64px;
    height: 64px;
  }

  .remove-face-fill {
    position: absolute;
    inset: 0;
    border-radius: var(--radius-lg);
  }

  .remove-badge {
    position: absolute;
    right: -6px;
    bottom: -6px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: var(--radius-pill);
    background: var(--status-danger);
    box-shadow: 0 0 0 3px var(--surface-1);
  }

  .remove-badge-icon {
    width: 14px;
    height: 14px;
    background: #fff;
    mask: var(--icon-trash) center/contain no-repeat;
  }

  .remove-title {
    font: var(--weight-bold) var(--text-xl) / 1.25 var(--font-sans);
    letter-spacing: var(--tracking-tight);
    color: var(--ink);
    text-wrap: balance;
  }

  .fact {
    display: flex;
    align-items: center;
    gap: var(--space-12);
    min-height: 56px;
    padding: var(--space-10) var(--space-16);
    box-sizing: border-box;
  }

  .fact + .fact {
    border-block-start: 1px solid var(--line-1);
  }

  .fact-icon {
    flex: none;
    width: 16px;
    height: 16px;
    background: var(--ink-3);
  }

  .fact-icon.danger {
    background: var(--status-danger);
  }

  .fact-text {
    flex: 1;
    min-width: 0;
    font: var(--weight-regular) var(--text-md) / 1.45 var(--font-sans);
    color: var(--ink-2);
    text-wrap: pretty;
  }

  .target {
    display: flex;
    align-items: center;
    gap: var(--space-12);
    min-width: 0;
    padding: var(--space-12) var(--space-14);
    box-sizing: border-box;
    border-radius: var(--radius-lg);
    background: var(--overlay-1);
    box-shadow: inset 0 0 0 1px var(--line-1);
  }

  .target-face {
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: var(--radius-md);
  }

  .target-bot,
  .target-group {
    min-width: 0;
    font: var(--weight-semibold) var(--text-base) / 1.25 var(--font-sans);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .target-bot {
    flex: none;
    color: var(--ink);
  }

  .target-group {
    flex: 1;
    color: var(--ink-2);
  }

  .target-arrow {
    flex: none;
    width: 16px;
    height: 16px;
    background: var(--ink-4);
    mask: var(--icon-arrow) center/contain no-repeat;
  }

  .intro-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-8);
    min-width: 0;
  }

  .intro {
    flex: 1;
    min-width: 220px;
    font: var(--weight-regular) var(--text-base) / 1.55 var(--font-sans);
    color: var(--ink-2);
    text-wrap: pretty;
  }

  .group-head {
    display: flex;
    align-items: center;
    gap: var(--space-8);
    min-width: 0;
    padding-inline-start: var(--space-2);
  }

  .group-icon {
    flex: none;
    width: 14px;
    height: 14px;
    background: var(--ink-4);
  }

  .group-label {
    flex: 1;
    min-width: 0;
    font: var(--weight-semibold) var(--text-xs) / 1 var(--font-mono);
    letter-spacing: var(--tracking-wide);
    color: var(--ink-4);
  }

  .section:has(.group-head) {
    gap: var(--space-8);
  }

  .perm {
    align-items: center;
    gap: var(--space-14);
  }

  .perm-label {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--space-8);
    font: var(--weight-medium) var(--text-md) / 1.3 var(--font-sans);
    color: var(--ink);
  }

  .perm-label.off {
    color: var(--ink-4);
  }

  .risky {
    flex: none;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 2px var(--space-6);
    border-radius: var(--radius-pill);
    background: var(--status-chit-soft);
    box-shadow: inset 0 0 0 1px var(--status-chit);
  }

  .risky-icon {
    flex: none;
    width: 10px;
    height: 10px;
    background: var(--status-chit);
    mask: var(--icon-warning) center/contain no-repeat;
  }

  .risky-label {
    font: var(--weight-semibold) var(--text-2xs) / 1.3 var(--font-mono);
    letter-spacing: var(--tracking-wide);
    color: var(--status-chit);
  }

  .perm-toggle {
    flex: none;
    display: flex;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-6);
    min-width: 0;
  }

  .command-chip {
    padding: 5px var(--space-10);
    border-radius: var(--radius-sm);
    background: var(--accent-soft);
    box-shadow: inset 0 0 0 1px var(--accent-dim);
    font: var(--weight-medium) var(--text-sm) / 1.3 var(--font-mono);
    color: var(--accent-bright);
  }

  .command-chip.blocked {
    background: none;
    box-shadow: inset 0 0 0 1px var(--line-2);
    color: var(--ink-4);
    text-decoration: line-through;
  }

  .blocked-note {
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
    padding: var(--space-14) var(--space-16);
    box-sizing: border-box;
    border-radius: var(--radius-lg);
    background: var(--status-chit-soft);
    box-shadow: inset 0 0 0 1px var(--status-chit);
  }

  .blocked-head {
    display: flex;
    align-items: center;
    gap: var(--space-8);
    min-width: 0;
  }

  .blocked-icon {
    flex: none;
    width: 16px;
    height: 16px;
    background: var(--status-chit);
    mask: var(--icon-warning) center/contain no-repeat;
  }

  .blocked-title {
    flex: 1;
    min-width: 0;
    font: var(--weight-semibold) var(--text-base) / 1.25 var(--font-sans);
    color: var(--ink);
  }

  .blocked-body {
    font: var(--weight-regular) var(--text-md) / 1.5 var(--font-sans);
    color: var(--ink-2);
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

  .secondary {
    flex: none;
    padding: var(--space-10) var(--space-14);
    border-radius: var(--radius-md);
    font: var(--weight-semibold) var(--text-base) / 1 var(--font-sans);
    color: var(--accent);
    cursor: pointer;
    user-select: none;
  }

  .secondary:hover {
    background: var(--accent-soft);
  }

  .grow {
    flex: 1;
  }

  .primary {
    --primary-ink: var(--on-accent);
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-8);
    padding: 0 var(--space-18);
    height: var(--control-lg);
    box-sizing: border-box;
    border-radius: var(--radius-md);
    background: var(--accent);
    font: var(--weight-semibold) var(--text-base) / 1 var(--font-sans);
    color: var(--primary-ink);
    cursor: pointer;
    user-select: none;
  }

  .primary.busy {
    opacity: 0.6;
    cursor: default;
  }

  .error {
    font: var(--weight-medium) var(--text-sm) / 1.4 var(--font-sans);
    color: var(--status-danger);
  }

  .primary.danger {
    --primary-ink: #fff;
    background: var(--status-danger);
  }

  .primary:hover {
    filter: brightness(1.08);
  }

  .primary-icon {
    width: 16px;
    height: 16px;
    background: var(--primary-ink);
  }
</style>
