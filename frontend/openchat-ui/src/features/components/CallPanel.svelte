<!-- Live call surface. Inline (in the conversation column, under the header) or full screen (`full`).
     Layout rule: with 1–2 other people your own video floats as a draggable window that snaps to a corner;
     with 3+ others everyone, you included, gets an equal tile. A voice call (`media="voice"`) is always the equal tiles:
     there's no camera to float. Sharing your screen puts it on stage with people (their
     camera feeds, yours included) in a strip. `large` (speaker view) does the same with that person on stage.
     Full screen hides the top bar and controls after 3s without input (pointer, keys, focus); they stay while focused.
     The host owns every media state: mute (`muted` + onToggleMute), camera (`camera` + onToggleCamera) and screen sharing
     (`sharing` + onToggleShare). Camera / share flip at once and roll back if the host's promise rejects; their buttons are
     hidden without the callback. Feeds are MediaStreams (person.stream, self.stream, screenStream); who is talking comes
     from person.speaking. The timer only shows with `start`. -->
<script lang="ts" module>
  export interface CallPerson {
    id?: string;
    name: string;
    initial: string;
    grad: string;
    /** Their picture, over the avatar; the letter shows without it. */
    avatarUrl?: string;
    muted?: boolean;
    /** Highlighted as the active speaker (from the host's audio levels). */
    speaking?: boolean;
    /** Live video; the avatar shows without it. */
    stream?: MediaStream | null;
    /** Placeholder feed background when there is no stream; defaults from a palette. */
    bg?: string;
    /** Feed aspect ratio, width / height. */
    ratio?: number;
    /** A broadcast's speaker the host can send back to the audience: Demote on their tile, with onDemote. */
    demotable?: boolean;
  }

  /** A microphone, speaker or camera the user can pick, as the host names it. */
  export interface CallDevice {
    id: string;
    label: string;
  }

  /** The devices on offer and the ones in use. A list with fewer than two shows no choice. */
  export interface CallDevices {
    mics: CallDevice[];
    speakers: CallDevice[];
    cameras: CallDevice[];
    mic?: string;
    speaker?: string;
    camera?: string;
  }

  export type CallDeviceKind = 'mic' | 'speaker' | 'camera';

  /** Someone in a broadcast asking the host to let them speak. */
  export interface CallSpeakRequest {
    id: string;
    name: string;
    initial: string;
    grad: string;
    avatarUrl?: string;
  }
</script>

<script lang="ts">
  import { Optimistic } from '../../lib/behaviours/optimistic.svelte';
  import { onMount, tick, untrack } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import SpeakRequests from './SpeakRequests.svelte';
  import RoundIconButton from '../../lib/components/RoundIconButton.svelte';
  import Menu from '../../lib/components/Menu.svelte';
  import VideoTile from './VideoTile.svelte';
  import { useT } from '../../lib/i18n';

  interface Props {
    title: string;
    /** The other participants. */
    people: CallPerson[];
    /** You: avatar letter / background and your camera stream. */
    self?: { initial?: string; grad?: string; avatarUrl?: string; stream?: MediaStream | null };
    /** The id of the person shown large, everyone else in a strip beside them (speaker view); tiles without it. Your own shared screen comes first. */
    large?: string;
    media?: 'video' | 'voice';
    full?: boolean;
    muted?: boolean;
    /** Your camera is on (defaults to on for video calls). */
    camera?: boolean;
    /** You are sharing your screen. */
    sharing?: boolean;
    /** Your shared screen, shown on stage while sharing. */
    screenStream?: MediaStream | null;
    /** Call start, ms epoch; the duration is hidden without it. */
    start?: number;
    /** Header avatar; defaults to the first participant's. */
    avatarGrad?: string;
    onToggleMute?: () => void;
    /** Turn your camera on / off. Hidden without it; rolls back if it rejects. */
    onToggleCamera?: (on: boolean) => Promise<unknown> | void;
    /** Start / stop sharing your screen. Hidden without it; rolls back if it rejects. */
    onToggleShare?: (on: boolean) => Promise<unknown> | void;
    onToggleFull?: (full: boolean) => void;
    panelOpen?: boolean;
    /** Shows the details toggle (with panelOpen state). */
    onTogglePanel?: () => void;
    /** Shows the details button when there is no onTogglePanel. */
    onDetails?: () => void;
    onMinimise?: () => void;
    onLeave?: () => void;
    /**
     * Microphones, speakers and cameras to pick from: a chevron on Mute opens the microphones and
     * speakers, one on Camera the cameras (each where there's more than one). Hidden without
     * onSelectDevice.
     */
    devices?: CallDevices;
    onSelectDevice?: (kind: CallDeviceKind, id: string) => void;
    /**
     * A broadcast's viewer, who can't send their microphone or camera: `'ask'` shows Ask to speak
     * in place of Mute, Camera and Share, `'asked'` the same pressed while the host decides.
     */
    speak?: 'ask' | 'asked';
    onAskToSpeak?: () => void;
    /** The host's queue of requests to speak, as cards under the top bar. */
    requests?: CallSpeakRequest[];
    onApprove?: (id: string) => void;
    onReject?: (id: string) => void;
    /** The host sends a speaker (a `demotable` person, by id) back to the audience. */
    onDemote?: (id: string) => void;
  }

  let {
    title,
    people,
    large,
    media = 'video',
    full = false,
    muted = false,
    camera,
    sharing: sharingProp = false,
    screenStream = null,
    self,
    start,
    avatarGrad,
    onToggleMute,
    onToggleCamera,
    onToggleShare,
    onToggleFull,
    panelOpen = false,
    onTogglePanel,
    onDetails,
    onMinimise,
    onLeave,
    devices,
    onSelectDevice,
    speak,
    onAskToSpeak,
    requests = [],
    onApprove,
    onReject,
    onDemote,
  }: Props = $props();
  const t = useT();

  const ME_GRAD = 'linear-gradient(140deg,#FF9F45,#FF5672)';
  const ME_BG = 'linear-gradient(165deg,#3d434c,#22262d)';
  const BGS = [
    'linear-gradient(165deg,#4a3b45,#1d1a22)',
    'linear-gradient(165deg,#2f3a44,#1a2026)',
    'linear-gradient(165deg,#43392f,#221d18)',
    'linear-gradient(165deg,#3b3446,#1e1a24)',
    'linear-gradient(165deg,#2e4038,#18221e)',
  ];
  const fmt = (s: number) => {
    const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
    return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(x).padStart(2, '0')}`;
  };

  let root: HTMLDivElement;
  let pip = $state<HTMLDivElement>();
  let idle = $state(false);
  let corner = $state('br');
  let now = $state(Date.now());

  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let drag: { x: number; y: number; moved: boolean } | null = null;

  // camera / share flip at once (lib/behaviours/optimistic.svelte.ts): the latest call wins, a rejected latest call
  // falls back to the host's last accepted value with an error, host changes are followed once nothing is in flight
  const camState = new Optimistic(() => camera ?? media === 'video');
  const shareState = new Optimistic(() => sharingProp);
  $effect.pre(() => {
    void camera;
    void media;
    untrack(() => camState.sync());
  });
  $effect.pre(() => {
    void sharingProp;
    untrack(() => shareState.sync());
  });
  const cam = $derived(camState.current);
  const sharing = $derived(shareState.current);
  let lastFlip = $state<'cam' | 'share'>('cam');
  const flipFailed = $derived(lastFlip === 'cam' ? camState.failed : shareState.failed);

  function flip(kind: 'cam' | 'share') {
    const state = kind === 'cam' ? camState : shareState;
    const call = kind === 'cam' ? onToggleCamera : onToggleShare;
    if (!call) return;
    lastFlip = kind;
    const next = !state.current;
    state.set(next, () => call(next));
  }

  const others = $derived(people.map((o, i) => ({ bg: BGS[i % BGS.length], ...o })));
  const lead = $derived(sharing || large === undefined ? -1 : others.findIndex((o) => o.id === large));
  // one thing on stage and the people beside it: your shared screen, or whoever is large
  const staged = $derived(sharing || lead >= 0);
  // your own camera floats over 1:1 and 3-person video calls; a voice call has no camera to show,
  // so you're an avatar in the grid beside everyone else
  const pipMode = $derived(media === 'video' && !staged && others.length <= 2);

  type Tile = { key: string; name: string; initial: string; grad: string; avatarUrl?: string; bg: string; ratio: number; muted: boolean; speaking: boolean; big: boolean; stream: MediaStream | null; demote?: string };
  const selfTile = $derived<Tile>({
    key: 'self',
    name: t('ui.callPanel.you'),
    initial: self?.initial ?? t('ui.callPanel.you').slice(0, 1),
    grad: self?.grad ?? ME_GRAD,
    avatarUrl: self?.avatarUrl,
    bg: cam ? ME_BG : '#16161c',
    ratio: 4 / 3,
    muted,
    speaking: false,
    big: false,
    stream: cam ? (self?.stream ?? null) : null,
  });
  const tileOf = (o: (typeof others)[number], i: number, big = false): Tile => ({
    key: o.id ?? `p${i}`,
    name: o.name,
    initial: o.initial,
    grad: o.grad,
    avatarUrl: o.avatarUrl,
    bg: o.bg,
    ratio: o.ratio || 4 / 3,
    muted: !!o.muted,
    speaking: !!o.speaking,
    big,
    stream: o.stream ?? null,
    // the id Demote hands back, on a speaker the host can demote
    demote: onDemote && o.demotable ? o.id : undefined,
  });
  const tiles = $derived(sharing ? [] : lead >= 0 ? [tileOf(others[lead], lead, true)] : pipMode ? others.map((o, i) => tileOf(o, i, others.length === 1)) : [...others.map((o, i) => tileOf(o, i)), selfTile]);
  const strip = $derived(staged ? [...others.map((o, i) => tileOf(o, i)).filter((_, i) => i !== lead), selfTile] : []);

  // a MediaStream can't be set as an attribute; bind it as srcObject
  function feed(node: HTMLVideoElement, stream: MediaStream | null) {
    node.srcObject = stream;
    return {
      update(next: MediaStream | null) {
        if (node.srcObject !== next) node.srcObject = next;
      },
      destroy() {
        node.srcObject = null;
      },
    };
  }
  const cols = $derived(
    staged || (pipMode && others.length !== 2)
      ? 'minmax(0,1fr)'
      : pipMode
        ? 'repeat(2,minmax(0,1fr))'
        : `repeat(${tiles.length <= 1 ? 1 : tiles.length <= 4 ? 2 : tiles.length <= 9 ? 3 : 4},minmax(0,1fr))`,
  );

  const panelShown = $derived(!!onTogglePanel && panelOpen);
  // the controls stay while keyboard focus is on them: hiding focused buttons would leave a keyboard user lost
  let focusInChrome = $state(false);
  const chromeHidden = $derived(full && idle && !focusInChrome);
  const inChrome = (el: EventTarget | null) => el instanceof Element && root.contains(el) && !!el.closest('.chrome');

  // any input brings the controls back: mouse, keys, focus moving and touch
  function wake() {
    clearTimeout(idleTimer);
    idle = false;
    if (full) idleTimer = setTimeout(() => (idle = true), 3000);
  }

  onMount(() => {
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => {
      clearInterval(timer);
      clearTimeout(idleTimer);
    };
  });

  $effect(() => {
    void full;
    untrack(wake);
  });

  function pipDown(e: PointerEvent) {
    if (!pip) return;
    drag = { x: e.clientX, y: e.clientY, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pip.style.transition = 'none';
  }

  function pipMove(e: PointerEvent) {
    if (!drag || !pip) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    pip.style.transform = `translate(${dx}px,${dy}px)`;
  }

  async function pipUp() {
    const d = drag, el = pip;
    drag = null;
    if (!d || !el) return;
    const r = root.getBoundingClientRect(), b = el.getBoundingClientRect();
    const cx = b.left + b.width / 2 - r.left, cy = b.top + b.height / 2 - r.top;
    const v = cy < r.height / 3 ? 't' : cy > (r.height * 2) / 3 ? 'b' : 'm';
    const h = cx < r.width / 3 ? 'l' : cx > (r.width * 2) / 3 ? 'r' : 'c';
    // the centre is the stage: push to the nearer horizontal edge instead
    // FLIP: positions jump between auto/px (not animatable), so glide from the drop point with a transform
    el.style.transform = '';
    el.style.transition = 'none';
    corner = v === 'm' && h === 'c' ? 'm' + (cx < r.width / 2 ? 'l' : 'r') : v + h;
    await tick();
    const n = el.getBoundingClientRect();
    el.style.transform = `translate(${b.left - n.left}px,${b.top - n.top}px)`;
    void el.offsetWidth;
    el.style.transition = 'transform 720ms cubic-bezier(.16,1,.3,1)';
    el.style.transform = '';
  }

  const pipInset = $derived(full ? '20px' : '12px');
  type DeviceMenu = 'audio' | 'video';
  type Control = { label: string; icon: string; variant: 'default' | 'off' | 'on' | 'danger'; pressed: boolean | undefined; press: () => void; menu?: DeviceMenu };

  // the device menus: microphones and speakers from Mute, cameras from Camera; only a real choice
  const choice = (list: CallDevice[] | undefined) => onSelectDevice !== undefined && (list?.length ?? 0) > 1;
  const audioMenu = $derived(choice(devices?.mics) || choice(devices?.speakers));
  const videoMenu = $derived(choice(devices?.cameras));
  let openMenu = $state<DeviceMenu>();
  const deviceItems = (kind: CallDeviceKind, list: CallDevice[], current: string | undefined) =>
    list.map((d) => ({
      id: d.id,
      label: d.label,
      checkMask: d.id === current ? 'var(--icon-check) center/contain no-repeat' : '',
      onSelect: () => {
        openMenu = undefined;
        onSelectDevice?.(kind, d.id);
      },
    }));
  // pictures that failed to load: their letter shows instead
  const failedFaces = new SvelteSet<string>();
  function closeMenuOutside(e: PointerEvent) {
    if (openMenu !== undefined && !(e.target as Element | null)?.closest?.('[data-device-menu]')) openMenu = undefined;
  }
  const controls = $derived(
    speak !== undefined
      ? [
          { label: speak === 'asked' ? 'ui.callPanel.askedToSpeak' : 'ui.callPanel.askToSpeak', icon: 'mic', variant: speak === 'asked' ? 'on' : 'default', pressed: speak === 'asked', press: () => { if (speak === 'ask') onAskToSpeak?.(); } },
          { label: 'ui.callPanel.leave', icon: 'phone-off', variant: 'danger', pressed: undefined, press: () => onLeave?.() },
        ] as Control[]
      : [
      { label: muted ? 'ui.callPanel.unmute' : 'ui.callPanel.mute', icon: muted ? 'mic-off' : 'mic', variant: muted ? 'off' : 'default', pressed: muted, press: () => onToggleMute?.(), menu: audioMenu ? 'audio' : undefined },
      onToggleCamera && { label: cam ? 'ui.callPanel.cameraOff' : 'ui.callPanel.cameraOn', icon: cam ? 'video' : 'video-off', variant: cam ? 'default' : 'off', pressed: !cam, press: () => flip('cam'), menu: videoMenu ? 'video' : undefined },
      onToggleShare && { label: sharing ? 'ui.callPanel.stopSharing' : 'ui.callPanel.shareScreen', icon: 'screen-share', variant: sharing ? 'on' : 'default', pressed: sharing, press: () => flip('share') },
      { label: 'ui.callPanel.leave', icon: 'phone-off', variant: 'danger', pressed: undefined, press: () => onLeave?.() },
    ].filter(Boolean) as Control[],
  );
</script>

<!-- a small avatar's face: the person's picture, or their letter without one or if it fails -->
{#snippet face(url: string | undefined, initial: string)}
  {#if url && !failedFaces.has(url)}<img class="face-image" src={url} alt="" onerror={() => failedFaces.add(url)} />{:else}{initial}{/if}
{/snippet}

<!-- a speaker's Demote, over their tile's corner, as the request cards' buttons -->
{#snippet demote(tile: Tile)}
  {#if tile.demote !== undefined}
    {@const id = tile.demote}
    <span class="demote"><RoundIconButton icon="user-minus" label="ui.callPanel.demote" variant="overlay" size="sm" onPress={() => onDemote?.(id)} /></span>
  {/if}
{/snippet}

<svelte:window
  onpointerdown={closeMenuOutside}
  onkeydown={(e) => {
    if (e.key === 'Escape') openMenu = undefined;
  }} />

<div
  class="call"
  class:full
  class:idle={chromeHidden}
  bind:this={root}
  onmousemove={wake}
  onpointerdown={wake}
  onkeydown={wake}
  onfocusin={(e) => {
    focusInChrome = inChrome(e.target);
    wake();
  }}
  onfocusout={(e) => (focusInChrome = inChrome(e.relatedTarget))}
  data-screen-label={full ? 'Call · full screen' : 'Call'} role="group">
  <div class="stage" class:staged style:grid-template-columns={cols}>
    {#if sharing}
      <div class="shared">
        {#if screenStream}<video class="shared-video" use:feed={screenStream} autoplay playsinline muted></video>{/if}
        <span class="shared-label">{t('ui.callPanel.yourSharedScreen')}</span>
      </div>
    {/if}
    {#each tiles as tile (tile.key)}
      <div class="cell">
        <VideoTile nameLabel={tile.name} initial={tile.initial} grad={tile.grad} avatarUrl={tile.avatarUrl} feed={tile.bg} stream={tile.stream} mirror={tile.key === 'self'} ratio={tile.ratio} muted={tile.muted} speaking={tile.speaking} big={tile.big} />
        {@render demote(tile)}
      </div>
    {/each}
  </div>

  {#if staged}
    <div class="strip" class:scrolls={!sharing}>
      {#each strip as tile (tile.key)}
        <div class="strip-tile" class:speaking={tile.speaking} style:background={tile.bg}>
          {#if tile.stream}
            <video class="strip-video" class:mirror={tile.key === 'self'} use:feed={tile.stream} autoplay playsinline muted></video>
          {:else}
            <div class="strip-center"><span class="strip-avatar" style:background={tile.grad}>{@render face(tile.avatarUrl, tile.initial)}</span></div>
          {/if}
          <span class="tag"><span class="tag-mic" class:muted={tile.muted} style:mask="var(--icon-{tile.muted ? 'mic-off' : 'mic'}) center/contain no-repeat"></span>{tile.name}</span>
          {@render demote(tile)}
        </div>
      {/each}
    </div>
  {/if}

  {#if pipMode}
    <div
      class="pip"
      bind:this={pip}
      style:top={corner[0] === 't' ? (full ? '70px' : '62px') : corner[0] === 'm' ? '50%' : 'auto'}
      style:bottom={corner[0] === 'b' ? (full ? '108px' : '86px') : 'auto'}
      style:left={corner[1] === 'l' ? pipInset : corner[1] === 'c' ? '50%' : 'auto'}
      style:right={corner[1] === 'r' ? pipInset : 'auto'}
      style:translate="{corner[1] === 'c' ? '-50%' : '0'} {corner[0] === 'm' ? '-50%' : '0'}"
      style:background={selfTile.bg}
      onpointerdown={pipDown}
      onpointermove={pipMove}
      onpointerup={pipUp}
      title={t('ui.callPanel.dragToMove')}
      role="img"
      aria-label={t('ui.callPanel.yourVideo')}
    >
      {#if selfTile.stream}
        <video class="pip-video" use:feed={selfTile.stream} autoplay playsinline muted></video>
      {:else}
        <div class="strip-center"><span class="pip-avatar" style:background={selfTile.grad}>{@render face(selfTile.avatarUrl, selfTile.initial)}</span></div>
      {/if}
      <span class="tag"><span class="tag-mic" class:muted style:mask="var(--icon-{muted ? 'mic-off' : 'mic'}) center/contain no-repeat"></span>{t('ui.callPanel.you')}</span>
    </div>
  {/if}

  <div class="top chrome">
    <span class="top-avatar" style:background={avatarGrad ?? others[0]?.grad ?? 'transparent'}></span>
    <span class="top-text">
      <span class="top-title">{title}</span>
      <span class="top-meta"
        ><span class="live-dot"></span>{start != null
          ? t('ui.callPanel.duration', { time: fmt(Math.max(0, Math.floor((now - start) / 1000))), count: others.length + 1 })
          : t('ui.callPanel.inCall', { count: others.length + 1 })}</span
      >
    </span>
    {#if sharing}
      <span class="share-pill" onclick={() => flip('share')} role="button" tabindex="0"><span class="sharing-icon"></span>{t('ui.callPanel.youreSharing')}<span class="sharing-stop">{t('ui.callPanel.stop')}</span></span>
    {/if}
    {#if !full && (onTogglePanel || onDetails)}
      <span
        class="top-button"
        class:on={panelShown}
        onclick={() => (onTogglePanel ? onTogglePanel() : onDetails?.())}
        role="button"
        tabindex="0"
        aria-label={t(panelShown ? 'ui.callPanel.hideDetails' : 'ui.callPanel.details')}
        aria-pressed={panelShown}
        title={t(panelShown ? 'ui.callPanel.hideDetails' : 'ui.callPanel.details')}><span class="top-icon" style:mask="var(--icon-panel) center/contain no-repeat"></span></span
      >
    {/if}
    <span class="top-button" onclick={() => onMinimise?.()} role="button" tabindex="0" aria-label={t('ui.callPanel.minimise')} title={t('ui.callPanel.minimise')}
      ><span class="top-icon" style:mask="var(--icon-chat) center/contain no-repeat"></span></span
    >
    <span class="top-button" onclick={() => onToggleFull?.(!full)} role="button" tabindex="0" aria-label={t(full ? 'ui.callPanel.exitFullScreen' : 'ui.callPanel.fullScreen')} title={t(full ? 'ui.callPanel.exitFullScreen' : 'ui.callPanel.fullScreen')}
      ><span class="top-icon" style:mask="var(--icon-{full ? 'minimize' : 'maximize'}) center/contain no-repeat"></span></span
    >
  </div>

  {#if requests.length > 0}
    <div class="requests">
      <SpeakRequests {requests} {onApprove} {onReject} />
    </div>
  {/if}

  <div class="bottom chrome">
    {#if flipFailed}<span class="flip-error" role="alert">{t('ui.callPanel.toggleFailed')}</span>{/if}
    {#if openMenu !== undefined && devices}
      <div class="device-menu" data-device-menu>
        {#if openMenu === 'audio'}
          {#if choice(devices.mics)}<Menu heading="ui.callPanel.microphone" items={deviceItems('mic', devices.mics, devices.mic)} />{/if}
          {#if choice(devices.speakers)}<Menu heading="ui.callPanel.speaker" items={deviceItems('speaker', devices.speakers, devices.speaker)} />{/if}
        {:else}
          <Menu heading="ui.callPanel.camera" items={deviceItems('camera', devices.cameras, devices.camera)} />
        {/if}
      </div>
    {/if}
    <div class="pill" role="toolbar" aria-label={t('ui.callPanel.controls')}>
      {#each controls as b}
        {#if b.menu}
          <span class="with-menu">
            <RoundIconButton icon={b.icon} label={b.label} variant={b.variant} pressed={b.pressed} size={full ? 'lg' : 'md'} onPress={b.press} />
            <button
              type="button"
              class="caret"
              data-device-menu
              aria-label={t(b.menu === 'audio' ? 'ui.callPanel.audioDevices' : 'ui.callPanel.cameras')}
              aria-haspopup="menu"
              aria-expanded={openMenu === b.menu}
              onclick={() => (openMenu = openMenu === b.menu ? undefined : b.menu)}
              ><span class="caret-icon"></span></button
            >
          </span>
        {:else}
          <RoundIconButton icon={b.icon} label={b.label} variant={b.variant} pressed={b.pressed} size={full ? 'lg' : 'md'} onPress={b.press} />
        {/if}
      {/each}
    </div>
  </div>
</div>

<style lang="scss">
  @use '../../lib/styles/mixins' as *;

  .call {
    position: relative;
    width: 100%;
    height: 100%;
    box-sizing: border-box;
    overflow: hidden;
    border-radius: 14px;
    background: #0b0b0f;
    cursor: default;
    color: #fff;
  }

  .call.full {
    border-radius: 0;
  }

  .call.idle {
    cursor: none;
  }

  .stage {
    position: absolute;
    inset: 62px 12px 86px 12px;
    display: grid;
    grid-auto-rows: minmax(0, 1fr);
    gap: 8px;
  }

  .stage.staged {
    inset: 62px 168px 86px 12px;
  }

  .full .stage {
    inset: 70px 20px 108px 20px;
  }

  .full .stage.staged {
    inset: 70px 200px 108px 20px;
  }

  .shared {
    position: relative;
    border-radius: 10px;
    overflow: hidden;
    background: repeating-linear-gradient(135deg, #191921 0 14px, #15151b 14px 28px);
    box-shadow: inset 0 0 0 2px var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .shared-label {
    font: 500 text-size(13px) / 1 var(--font-mono);
    color: var(--ink-4);
  }

  .cell {
    position: relative;
    min-width: 0;
    min-height: 0;
  }

  .demote {
    position: absolute;
    z-index: 1;
    top: 6px;
    inset-inline-end: 6px;
  }

  .strip {
    position: absolute;
    top: 62px;
    inset-inline-end: 12px;
    bottom: 86px;
    width: 144px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    overflow: hidden;
  }

  // speaker view is for calls of any size: everyone in it can be reached
  .strip.scrolls {
    overflow-y: auto;
  }

  .full .strip {
    top: 70px;
    bottom: 108px;
    width: 168px;
  }

  .strip-tile {
    position: relative;
    flex: none;
    aspect-ratio: 4/3;
    border-radius: 10px;
    overflow: hidden;
    box-shadow:
      inset 0 0 0 1px rgba(255, 255, 255, 0.06),
      0 8px 20px rgba(0, 0, 0, 0.4);
  }

  .strip-tile.speaking {
    box-shadow:
      inset 0 0 0 2px var(--accent),
      0 8px 20px rgba(0, 0, 0, 0.4);
  }

  .strip-center {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .strip-avatar,
  .pip-avatar {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font: 700 14px/1 var(--font-sans);
    color: #0e0e12;
    overflow: hidden;
  }

  .face-image {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .pip-avatar {
    width: 40px;
    height: 40px;
    font-size: 15px;
  }

  .tag {
    position: absolute;
    inset-inline-start: 6px;
    bottom: 6px;
    height: 20px;
    padding: 0 8px;
    display: flex;
    align-items: center;
    gap: 5px;
    border-radius: 10px;
    background: rgba(0, 0, 0, 0.55);
    font: 600 11px/1 var(--font-sans);
  }

  .tag-mic {
    width: 10px;
    height: 10px;
    background: #fff;
  }

  .tag-mic.muted {
    background: var(--status-danger);
  }

  .pip {
    position: absolute;
    z-index: 2;
    width: 281px;
    aspect-ratio: 4/3;
    border-radius: 12px;
    overflow: hidden;
    box-shadow:
      0 10px 28px rgba(0, 0, 0, 0.45),
      inset 0 0 0 1px rgba(255, 255, 255, 0.16);
    cursor: grab;
    touch-action: none;
    transition: none;
  }

  .full .pip {
    width: 375px;
  }

  .chrome {
    position: absolute;
    z-index: 3;
    opacity: 1;
    transition: opacity 300ms;
    pointer-events: auto;
  }

  .idle .chrome {
    opacity: 0;
    pointer-events: none;
  }

  .top {
    inset: 0 0 auto;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    background: linear-gradient(180deg, rgba(0, 0, 0, 0.6), transparent);
  }

  .full .top {
    padding: 14px 16px;
  }

  .top-avatar {
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: 50%;
  }

  .top-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .top-title {
    font: 700 text-size(15px) / 1 var(--font-sans);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    @include glyph-room;
  }

  .top-meta {
    display: flex;
    align-items: center;
    gap: 6px;
    font: 600 text-size(12px) / 1 var(--font-mono);
    color: rgba(255, 255, 255, 0.8);
  }

  .live-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--status-online);
  }

  .share-pill {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
    height: 30px;
    padding: 0 6px 0 12px;
    border-radius: 15px;
    background: var(--accent);
    color: var(--on-accent);
    font: 700 var(--text-md) / 1 var(--font-sans);
    cursor: pointer;
  }

  .sharing-icon {
    width: 13px;
    height: 13px;
    background: currentColor;
    mask: var(--icon-screen-share) center/contain no-repeat;
  }

  .sharing-stop {
    height: 22px;
    padding: 0 9px;
    display: flex;
    align-items: center;
    border-radius: 11px;
    background: rgba(46, 5, 18, 0.18);
  }

  .top-button {
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.4);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
  }

  .top-button.on {
    background: rgba(255, 255, 255, 0.22);
  }

  .top-button:hover {
    background: rgba(0, 0, 0, 0.6);
  }

  .top-icon {
    width: 15px;
    height: 15px;
    background: #fff;
  }

  .bottom {
    inset-inline: 0;
    bottom: 12px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }

  .full .bottom {
    bottom: 20px;
  }

  .flip-error {
    padding: 6px 12px;
    border-radius: 999px;
    background: rgba(14, 14, 18, 0.8);
    font: 500 text-size(13px) / 1.3 var(--font-sans);
    color: var(--status-danger);
  }

  .requests {
    position: absolute;
    top: 62px;
    right: 12px;
    z-index: 3;
    width: min(320px, calc(100% - 24px));
  }

  .full .requests {
    top: 70px;
    right: 20px;
  }

  .device-menu {
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 60vh;
    overflow-y: auto;
  }

  .with-menu {
    position: relative;
    display: inline-flex;
  }

  .caret {
    position: absolute;
    inset-inline-end: -4px;
    bottom: -2px;
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: rgba(40, 40, 48, 0.95);
    box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.14);
    color: #fff;
    cursor: pointer;
  }

  .caret:focus-visible {
    outline: 2px solid var(--accent);
  }

  .caret-icon {
    width: 10px;
    height: 10px;
    background: currentColor;
    mask: var(--icon-chevron-up) center/contain no-repeat;
  }

  .pill {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px;
    border-radius: 999px;
    background: rgba(14, 14, 18, 0.8);
    backdrop-filter: blur(12px);
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.1);
  }

  .shared-video,
  .pip-video,
  .strip-video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    border-radius: inherit;
  }

  .pip-video,
  .strip-video {
    object-fit: cover;
  }

  .pip-video,
  .strip-video.mirror {
    transform: scaleX(-1);
  }
</style>
