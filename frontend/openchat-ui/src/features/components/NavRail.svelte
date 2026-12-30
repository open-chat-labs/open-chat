<!-- App navigation rail: destinations (chats, notifications, wallet …), pinned communities, create / explore,
     the CHIT streak button, profile and a collapse toggle. Collapsed it is an icon column; expanded it shows labels.
     When the host says so (`floating`), or gives the rail a fixed slot ([data-rail-slot] narrower than 200px), the
     expanded rail floats over the content, so it closes again on an outside press or a pick. Guests get Home and Sign in instead of their own items.
     Pins (communities) are identified by `id`; onSelectPin reports it. Pin and profile images come from avatarUrl.
     The pins fill the rail down to Create and Explore, and past that scroll on their own.
     With onReorderPins the user can reorder the pins: drag one by pointer, or Move up / Move down in its menu (or
     Alt+↑ / Alt+↓ on a focused pin); the rail shows the new order at once and reports the ids in it, and a screen
     reader hears the pin's new place ("Moved to 3 of 8", a polite live region).
     A pin with a `menu` opens it on right-click (at the pointer) or Shift+F10 / the Menu key (under the pin).
     `footItems` are the host's own destinations at the rail's foot, above CHIT (the app's Admin, for platform
     operators); onSelectFoot reports one's id. -->
<script lang="ts" module>
  /** A destination of the host's at the rail's foot, above CHIT (the app's Admin, for platform operators). */
  export interface RailFootItem {
    /** Reported by onSelectFoot. */
    id: string;
    /** Icon name (the library's icon set). */
    icon: string;
    /** Resource key (or literal text): the expanded rail's label, the collapsed one's tooltip and accessible name. */
    label: string;
    /** It's the page open: the rail's highlight and accent bar (the host leaves activeIndex at -1 meanwhile). */
    active?: boolean;
  }
</script>

<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { useT } from '../../lib/i18n';
  import { cssUrl } from '../../lib/cssUrl';
  import ContextMenu from '../../lib/components/ContextMenu.svelte';
  import { AVATAR_GRADIENTS } from '../../lib/components/Avatar.svelte';
  import Badge from '../../lib/components/Badge.svelte';
  import type { MenuItem } from '../../lib/types';
  import { barJumps, barPlacement, type BarClip, type ListView } from './railBar';
  import { autoScrolled, autoScrollStep, dragStarted, dropIndex, moveItem, pressHeld, shiftFor } from './pinDrag';

  // nav item keys → canonical names in lib/icons.js
  const ICONS = { messages: 'messages', bell: 'bell', wallet: 'wallet', chit: 'zap', heart: 'heart' };
  // default accessible names (resource keys)
  const NAMES = { messages: 'ui.navRail.chats', bell: 'ui.navRail.notifications', wallet: 'ui.navRail.wallet', chit: 'ui.navRail.chitRewards', heart: 'ui.navRail.favourites' };
  const GRADIENTS = {
    // a person's, chat's or community's swatch is Avatar's, as everywhere (one gradient per name)
    ...AVATAR_GRADIENTS,
    sunset: 'linear-gradient(140deg,#ff8a3d,#ff2d74)',
  };

  type ItemIcon = keyof typeof ICONS;

  interface Item {
    icon: ItemIcon;
    /** Resource key (or literal text). */
    label?: string;
    /** Shows the unread count (expanded) or a dot (collapsed). */
    dot?: boolean;
    count?: number;
  }

  interface Pin {
    /** The community's id, reported by onSelectPin. */
    id: string;
    /** Community avatar image; the colour gradient shows without it. */
    avatarUrl?: string;
    color: keyof typeof GRADIENTS;
    name?: string;
    /** Accessible name. Resource key (or literal text); defaults to the name. */
    label?: string;
    dot?: boolean;
    /** A verified community: the verified check after its name (expanded). */
    verified?: boolean;
    /** Previewing a community you haven't joined: dashed outline and an eye badge. */
    preview?: boolean;
    /** The community's menu (mute, mark read, leave …), opened by right-click or Shift+F10. */
    menu?: MenuItem[];
  }

  interface Props {
    items: Item[];
    pins: Pin[];
    expanded?: boolean;
    /** The user expanded or collapsed the rail (its toggle), for a host that remembers it. Not called when a floating rail closes itself. */
    onExpandedChange?: (expanded: boolean) => void;
    /** Whether the expanded rail floats over the content (and closes itself on a pick or a click elsewhere). Without it,
     *  the rail measures its slot, which reads as floating while a pushing rail is still widening. */
    floating?: boolean;
    activeIndex?: number;
    /** Selected pin; set it to control pin selection from outside. */
    activePin?: number | null;
    profileLabel: string;
    profileHandle: string;
    /** Your avatar image. */
    profileAvatarUrl?: string;
    /** Your swatch, shown without an avatar image (and while it loads). Defaults to violet. */
    profileColor?: keyof typeof AVATAR_GRADIENTS;
    /** Your own presence dot, shown only when the host says so (defaults to false). A future status (away, busy …)
     *  would replace this flag. */
    profileOnline?: boolean;
    onSelect?: (i: number, item: Item) => void;
    onSelectPin?: (id: string, pin: Pin) => void;
    /** Lets the user reorder the pins (drag and drop, or Move up / Move down): the pins' ids in their new order. The
     *  rail keeps that order until the host passes new `pins`. Not for a guest. */
    onReorderPins?: (ids: string[]) => void;
    /** The host's destinations at the rail's foot, above CHIT; none by default. */
    footItems?: RailFootItem[];
    onSelectFoot?: (id: string) => void;
    exploreActive?: boolean;
    onExplore?: () => void;
    guest?: boolean;
    /** Guests: where Home goes. */
    homeHref?: string;
    onSignIn?: () => void;
    onCreateCommunity?: () => void;
    chitShown?: boolean;
    chitStreak?: number;
    /** Today's CHIT is still to claim. */
    chitClaimable?: boolean;
    /** Today's puzzle is ready (adds to the CHIT dot). */
    puzzleDue?: boolean;
    onChit?: () => void;
    onProfile?: () => void;
  }

  let {
    items,
    pins,
    expanded = false,
    onExpandedChange,
    floating,
    activeIndex = 0,
    activePin,
    profileLabel,
    profileHandle,
    profileAvatarUrl,
    profileColor = 'violet',
    profileOnline = false,
    onSelect,
    onSelectPin,
    onReorderPins,
    footItems = [],
    onSelectFoot,
    exploreActive = false,
    onExplore,
    guest = false,
    homeHref = '/',
    onSignIn,
    onCreateCommunity,
    chitShown = true,
    chitStreak = 0,
    chitClaimable = false,
    puzzleDue = false,
    onChit,
    onProfile,
  }: Props = $props();
  const t = useT();

  // local clicks win until the host changes the matching prop
  let open = $derived(expanded);
  let localActive = $derived.by<number | null>(() => {
    void activeIndex;
    // a host that changes which items it shows changes their indexes too
    void items;
    return null;
  });
  let localPin = $derived.by<number | null | undefined>(() => {
    void activeIndex;
    void activePin;
    return undefined;
  });

  // the pins in the order the user last left them (drag and drop, Move up / down), until the host
  // passes new pins (in that order, once it has kept it)
  let localOrder = $derived.by<string[] | null>(() => {
    void pins;
    return null;
  });
  const shownPins = $derived.by<Pin[]>(() => {
    if (localOrder === null) return pins;
    const byId = new Map(pins.map((p) => [p.id, p]));
    return localOrder.flatMap((id) => byId.get(id) ?? []);
  });
  const reorderable = $derived(onReorderPins !== undefined && !guest && pins.length > 1);

  const pinIndex = $derived(activePin !== undefined ? activePin : (localPin ?? null));
  // the selected pin, by id: pinIndex is the host's index, which a local order doesn't follow
  const activePinId = $derived(pinIndex !== null ? pins[pinIndex]?.id : undefined);
  const active = $derived(pinIndex !== null ? -1 : (localActive ?? activeIndex));

  // the open pin menu: which pin, and where (the pointer, or under the pin from the keyboard)
  let pinMenu = $state<{ id: string; point: { x: number; y: number } | null; anchor: { left: number; right: number; top: number; bottom: number } | null } | null>(null);
  const pinMenuItems = $derived.by<MenuItem[]>(() => {
    if (!pinMenu) return [];
    const id = pinMenu.id;
    const own = pins.find((p) => p.id === id)?.menu ?? [];
    return [...own, ...(own.length > 0 && reorderable ? [{ label: '', variant: 'separator' as const }] : []), ...moveItems(id)];
  });

  // Move up / Move down, the keyboard's way to reorder (and the pointer's, without a drag)
  function moveItems(id: string): MenuItem[] {
    if (!reorderable) return [];
    const i = shownPins.findIndex((p) => p.id === id);
    if (i < 0) return [];
    const out: MenuItem[] = [];
    if (i > 0) out.push({ id: 'move-up', label: 'ui.navRail.moveUp', icon: 'arrow-up', onSelect: () => movePin(i, i - 1) });
    if (i < shownPins.length - 1) out.push({ id: 'move-down', label: 'ui.navRail.moveDown', icon: 'arrow-down', onSelect: () => movePin(i, i + 1) });
    return out;
  }

  // the dot is drawn only: a screen reader hears "new", as on the native tab bar
  function pinLabel(pin: Pin, i: number): string {
    const name = pin.label ? t(pin.label) : pin.name || t('ui.navRail.communityN', { n: i + 1 });
    const label = pin.verified ? `${name}, ${t('ui.exploreCommunities.verified')}` : name;
    return pin.dot ? t('ui.native.tabBar.new', { label }) : label;
  }

  function hasMenu(pin: Pin) {
    return (pin.menu?.length ?? 0) > 0 || reorderable;
  }

  // the pin at `from` goes to `to`: shown at once, and reported to the host
  function movePin(from: number, to: number) {
    if (from === to) return;
    const ids = moveItem(
      shownPins.map((p) => p.id),
      from,
      to,
    );
    localOrder = ids;
    onReorderPins?.(ids);
    void announceMove(to, ids.length);
  }

  // a move's new place, for a screen reader ("Moved to 3 of 8"): emptied first, so the same words
  // twice running are read again
  let moved = $state('');
  async function announceMove(to: number, total: number) {
    moved = '';
    await tick();
    moved = t('ui.navRail.movedTo', { position: to + 1, total });
  }

  // ---- drag and drop (the pure parts, where a pin lands and how the others make room, are pinDrag's)

  // a press on a pin, which becomes a drag once it moves far enough (else it's a click)
  let press: { from: number; startY: number; pointerId: number; row: HTMLElement } | null = null;
  // the drag: the pin's index (from) and where it would land (to), how far it has moved (dy), and
  // how far each row it passes makes room (pitch)
  let drag = $state<{ from: number; to: number; dy: number; pitch: number } | null>(null);
  // dropped: the rows take their new places without sliding there again
  let settling = $state(false);
  // the click that ends a drag isn't a pick
  let dragClick = false;
  let dragMids: number[] = [];
  let dragStartScroll = 0;
  let dragMaxScroll = 0;
  let dragY = 0;
  let dragFrame = 0;

  function pinRows(): HTMLElement[] {
    return pinList ? [...pinList.querySelectorAll<HTMLElement>(':scope > .row')] : [];
  }

  function onPinPointerDown(e: PointerEvent, i: number) {
    // touch scrolls the list; the keyboard and the menu reorder there
    if (!reorderable || e.button !== 0 || e.pointerType === 'touch') return;
    press = { from: i, startY: e.clientY, pointerId: e.pointerId, row: e.currentTarget as HTMLElement };
  }

  function onPinPointerMove(e: PointerEvent) {
    if (!press || e.pointerId !== press.pointerId) return;
    if (!drag && !pressHeld(e.buttons)) {
      // released somewhere the rows didn't hear it (off the rail, sideways): a hover isn't a drag
      press = null;
      return;
    }
    dragY = e.clientY;
    if (!drag) {
      if (!dragStarted(e.clientY - press.startY) || !pinList) return;
      startDrag(press);
    }
    updateDrag();
  }

  function startDrag(p: NonNullable<typeof press>) {
    if (!pinList) return;
    p.row.setPointerCapture(p.pointerId);
    const listTop = pinList.getBoundingClientRect().top - pinList.scrollTop;
    const rows = pinRows();
    dragMids = rows.map((r) => {
      const box = r.getBoundingClientRect();
      return box.top - listTop + box.height / 2;
    });
    const pitch = dragMids.length > 1 ? dragMids[1] - dragMids[0] : 0;
    dragStartScroll = pinList.scrollTop;
    // the list's own range, before the dragged pin's offset adds to its overflow
    dragMaxScroll = Math.max(0, pinList.scrollHeight - pinList.clientHeight);
    drag = { from: p.from, to: p.from, dy: 0, pitch };
    pinMenu = null;
    dragFrame = requestAnimationFrame(dragTick);
  }

  function updateDrag() {
    if (!drag || !press || !pinList) return;
    const dy = dragY - press.startY + (pinList.scrollTop - dragStartScroll);
    const to = dropIndex(drag.from, dragMids[drag.from] + dy, dragMids);
    drag = { ...drag, dy, to };
  }

  // each frame of a drag: the list scrolls while the pin is held near its edges, and the accent bar
  // follows the active pin (moving with the drag, or making room)
  function dragTick() {
    if (!drag || !pinList) return;
    const box = pinList.getBoundingClientRect();
    const step = autoScrollStep(dragY, box.top, box.bottom);
    const next = autoScrolled(pinList.scrollTop, step, dragMaxScroll);
    if (next !== pinList.scrollTop) {
      pinList.scrollTop = next;
      updateDrag();
    }
    trackBar();
    dragFrame = requestAnimationFrame(dragTick);
  }

  // the drag ends: dropped (`commit`) where it was held, or cancelled (Esc, the pointer lost)
  function endDrag(commit: boolean) {
    cancelAnimationFrame(dragFrame);
    const ended = drag;
    if (press?.row.hasPointerCapture(press.pointerId)) press.row.releasePointerCapture(press.pointerId);
    press = null;
    if (!ended) return;
    settling = true;
    drag = null;
    if (commit) movePin(ended.from, ended.to);
    requestAnimationFrame(() => (settling = false));
  }

  function onPinPointerUp(e: PointerEvent) {
    if (!press || e.pointerId !== press.pointerId) return;
    if (drag) {
      dragClick = true;
      // a release away from the pin fires no click to swallow
      setTimeout(() => (dragClick = false), 0);
      endDrag(true);
    } else {
      press = null;
    }
  }

  function onPinPointerCancel(e: PointerEvent) {
    if (press && e.pointerId === press.pointerId) endDrag(false);
  }

  // Alt+↑ / Alt+↓ on a focused pin moves it; focus stays on it
  async function movePinByKey(i: number, by: -1 | 1) {
    const to = i + by;
    if (to < 0 || to >= shownPins.length) return;
    const id = shownPins[i].id;
    movePin(i, to);
    await tick();
    pinRows()
      .find((r) => r.dataset.pinId === id)
      ?.focus({ preventScroll: false });
  }

  // a pin's offset while one is dragged: the dragged pin follows the pointer, the ones it passed make room
  function dragOffset(i: number): number | undefined {
    if (!drag) return undefined;
    if (i === drag.from) return drag.dy;
    const shift = shiftFor(i, drag.from, drag.to, drag.pitch);
    return shift === 0 ? undefined : shift;
  }

  let root: HTMLDivElement;
  let barTop = $state<number | null>(null);
  // a move into or out of the foot (far down the rail) grows the bar in place rather than sliding it
  // there: a new bar each time (barGen), so it has no top to slide from
  let barGen = $state(0);
  let barGrows = $state(false);
  // where the bar last showed (null before it first has), kept while no row is active in between
  let barInFoot: boolean | null = null;
  // the communities scroll on their own: the bar of a pin follows it as the list scrolls (with no
  // slide), and is clipped to the list's edges (hidden once the pin is scrolled out of view)
  let pinList = $state<HTMLDivElement>();
  let barTracks = $state(false);
  let barClip = $state<BarClip | null>(null);
  // the active pin is scrolled wholly out of view: the bar is hidden, parked inside the list
  let barHidden = $state(false);
  // the pin the list last brought into view, so it does that once per pick, not on every sync
  let shownPin: string | null | undefined = undefined;

  // where the bar goes for the active row (its top in the rail), and how much of it the
  // communities list's edges cut off (railBar's barPlacement)
  function measure(row: Element) {
    const rootTop = root.getBoundingClientRect().top;
    let list: ListView | null = null;
    if (pinList && pinList.contains(row)) {
      const box = pinList.getBoundingClientRect();
      list = { top: box.top - rootTop, bottom: box.bottom - rootTop };
    }
    return barPlacement(row.getBoundingClientRect().top - rootTop, list);
  }

  // a newly active pin outside the list's view scrolls into it (to the nearest edge)
  function revealPin(row: Element) {
    if (!pinList || !pinList.contains(row) || (activePinId ?? null) === shownPin) return;
    const box = pinList.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    // the list's own padding keeps a pin's ring and dot clear of its edges
    const pad = parseFloat(getComputedStyle(pinList).paddingTop) || 0;
    if (r.top < box.top + pad) pinList.scrollTop -= box.top + pad - r.top;
    else if (r.bottom > box.bottom - pad) pinList.scrollTop += r.bottom - (box.bottom - pad);
  }

  // the list scrolled or changed size: the bar of an active pin moves with it, at once
  function trackBar() {
    if (!root) return;
    const row = root.querySelector('[data-active-row]');
    if (!row || !pinList?.contains(row)) return;
    const { top, clip, hidden } = measure(row);
    if (top !== barTop) barTracks = true;
    barTop = top;
    barClip = clip;
    barHidden = hidden;
  }

  $effect(() => {
    const list = pinList;
    if (!list) return;
    const observer = new ResizeObserver(trackBar);
    observer.observe(list);
    return () => observer.disconnect();
  });

  // the accent bar slides to whichever row is active
  async function syncBar() {
    await tick();
    // the rail may have been unmounted while it waited
    if (!root) return;
    const row = root.querySelector('[data-active-row]');
    // from a bar the list's edges cut off, a slide would start outside the list, over the rows
    // around it: it jumps instead (fading in where it lands, if it was hidden)
    const jumps = barJumps(barTop === null ? null : { clip: barClip, hidden: barHidden });
    if (!row) {
      barTracks = false;
      barTop = null;
      barClip = null;
      barHidden = false;
      shownPin = activePinId ?? null;
      return;
    }
    revealPin(row);
    shownPin = activePinId ?? null;
    const { top, clip, hidden } = measure(row);
    barClip = clip;
    barHidden = hidden;
    // only a move decides: a re-run that leaves the bar where it is (several changes in one pick)
    // keeps the way it's going there
    if (top !== barTop) barTracks = jumps;
    const inFoot = row.hasAttribute('data-foot-row');
    if (barInFoot !== null && inFoot !== barInFoot) {
      // across the spacer, either way: grow a new bar where it lands
      barGrows = true;
      barGen += 1;
    } else if (barTop !== null && top !== barTop) {
      // a move within one group slides (a re-run that leaves the bar where it is keeps a grow playing)
      barGrows = false;
    }
    barInFoot = inFoot;
    barTop = top;
  }

  $effect(() => {
    void active;
    void pinIndex;
    void open;
    void exploreActive;
    void guest;
    void items;
    void shownPins;
    void footItems;
    syncBar();
  });

  function overlaying() {
    if (!open) return false;
    if (floating !== undefined) return floating;
    const slot = root.closest('[data-rail-slot]');
    return !!(slot && slot.getBoundingClientRect().width < 200);
  }

  // the user's own expand or collapse (the toggle, by pointer or keyboard)
  function toggle() {
    open = !open;
    onExpandedChange?.(open);
  }

  function picked() {
    if (overlaying()) open = false;
  }

  onMount(() => {
    const away = (e: PointerEvent) => {
      if (overlaying() && !root.contains(e.target as Node)) open = false;
    };
    // Esc puts a dragged pin back where it was
    const escape = (e: KeyboardEvent) => {
      if (drag && e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        endDrag(false);
      }
    };
    // a press let go anywhere before it became a drag (it isn't captured until then) is over
    const released = (e: PointerEvent) => {
      if (press && !drag && e.pointerId === press.pointerId) press = null;
    };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', escape, true);
    document.addEventListener('pointerup', released, true);
    document.addEventListener('pointercancel', released, true);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', escape, true);
      document.removeEventListener('pointerup', released, true);
      document.removeEventListener('pointercancel', released, true);
      cancelAnimationFrame(dragFrame);
    };
  });

  const chitTitle = $derived(
    chitClaimable ? t('ui.navRail.chitClaim', { streak: chitStreak }) : t('ui.navRail.chitClaimed', { streak: chitStreak, puzzle: puzzleDue ? 'yes' : 'no' }),
  );
</script>

<div class="rail" class:open bind:this={root} data-rail-expanded={open ? 'true' : 'false'}>
  {#key barGen}
    <span
      class="bar"
      class:grows={barGrows}
      class:tracks={barTracks}
      style:top="{barTop ?? 13}px"
      style:opacity={barTop === null || barHidden ? 0 : 1}
      style:clip-path={barClip ? `inset(${barClip.top}px 0 ${barClip.bottom}px 0)` : undefined}
    ></span>
  {/key}
  {#if !guest}
    {#each items as item, i}
      <div
        class="row"
        class:active={i === active}
        data-active-row={i === active ? '' : undefined}
        onclick={() => {
          picked();
          localActive = i;
          localPin = null;
          onSelect?.(i, item);
        }}
        role="button"
        tabindex="0"
        aria-label={t('ui.navRail.itemLabel', { name: t(item.label || NAMES[item.icon] || item.icon), count: item.count ?? 0 })}
      >
        <span class="item-icon" style:mask="var(--icon-{ICONS[item.icon] ?? ICONS.messages}) center/contain no-repeat"></span>
        <span class="label fold">{item.label ? t(item.label) : ''}</span>
        {#if item.dot}
          <span class="badge-slot"><span class="count">{item.count ?? ''}</span></span>
          <span class="dot"></span>
        {/if}
      </div>
    {/each}
  {/if}

  {#if guest}
    <a class="row" href={homeHref} data-home="" title={t('ui.navRail.backHome')}>
      <span class="slot"><span class="home-icon"></span></span>
      <span class="label muted">{t('ui.navRail.home')}</span>
    </a>
  {/if}
  <div class="heading">
    <span class="heading-label">{t('ui.navRail.communities')}</span>
    <div class="heading-line"></div>
  </div>
  <div class="pins">
    <!-- the communities fill the rail down to Create and Explore, and scroll on their own past that -->
    {#if shownPins.length > 0}
      <div class="pin-list" class:reordering={drag !== null} class:settling bind:this={pinList} onscroll={trackBar}>
        {#each shownPins as pin, i (pin.id)}
          {@const selected = pin.id === activePinId}
          {@const withMenu = hasMenu(pin)}
          {@const offset = dragOffset(i)}
          <div
            class="row"
            class:active={selected}
            class:dragged={drag?.from === i}
            data-active-row={selected ? '' : undefined}
            data-pin-id={pin.id}
            style:transform={offset === undefined ? undefined : `translateY(${offset}px)`}
            onclick={() => {
              if (dragClick) {
                dragClick = false;
                return;
              }
              picked();
              localPin = pins.findIndex((p) => p.id === pin.id);
              onSelectPin?.(pin.id, pin);
            }}
            onpointerdown={(e) => onPinPointerDown(e, i)}
            onpointermove={onPinPointerMove}
            onpointerup={onPinPointerUp}
            onpointercancel={onPinPointerCancel}
            onlostpointercapture={onPinPointerCancel}
            oncontextmenu={(e) => {
              if (!withMenu || drag) return;
              e.preventDefault();
              pinMenu = { id: pin.id, point: { x: e.clientX, y: e.clientY }, anchor: null };
            }}
            onkeydown={(e) => {
              if (e.target !== e.currentTarget) return;
              if (reorderable && e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                e.preventDefault();
                movePinByKey(i, e.key === 'ArrowUp' ? -1 : 1);
                return;
              }
              if (!withMenu) return;
              if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
                e.preventDefault();
                const r = e.currentTarget.getBoundingClientRect();
                pinMenu = { id: pin.id, point: null, anchor: { left: r.left, right: r.right, top: r.top, bottom: r.bottom } };
              }
            }}
            role="button"
            tabindex="0"
            aria-haspopup={withMenu ? 'menu' : undefined}
            aria-label={pinLabel(pin, i)}
            aria-current={selected ? 'page' : undefined}
          >
            <span class="slot">
              <span
                class="pin"
                class:selected
                class:preview={selected && pin.preview}
                style:background={pin.avatarUrl ? `center/cover no-repeat ${cssUrl(pin.avatarUrl)}` : (GRADIENTS[pin.color] ?? GRADIENTS.blue)}
              >
                {#if selected && pin.preview}
                  <span class="pin-veil"></span>
                  <span class="pin-eye" title={t('ui.navRail.previewing')}><span class="pin-eye-icon"></span></span>
                {/if}
                {#if pin.dot}
                  <span class="pin-dot" aria-hidden="true"></span>
                {/if}
              </span>
            </span>
            {#snippet pinName()}{pin.name ?? t('ui.navRail.community')}{#if selected && pin.preview}<span class="preview-tag"> {t('ui.navRail.previewTag')}</span>{/if}{/snippet}
            {#if pin.verified}
              <span class="label checked"><span class="checked-name">{@render pinName()}</span><Badge variant="verified" label="ui.exploreCommunities.verified" /></span>
            {:else}
              <span class="label">{@render pinName()}</span>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
    {#if !guest}
      <div class="row" onclick={() => onCreateCommunity?.()} role="button" tabindex="0" aria-label={t('ui.navRail.createCommunity')} title={t('ui.navRail.createCommunity')}>
        <span class="slot"><span class="create"><span class="create-icon"></span></span></span>
        <span class="label muted">{t('ui.navRail.create')}</span>
      </div>
    {/if}
    <div
      class="row explore"
      class:on={exploreActive}
      onclick={() => onExplore?.()}
      role="button"
      tabindex="0"
      aria-label={t('ui.navRail.exploreCommunities')}
      title={t('ui.navRail.exploreCommunities')}
      data-active-row={exploreActive ? '' : undefined}
    >
      <span class="slot centered"><span class="explore-icon"></span></span>
      <span class="label explore-label">{t('ui.navRail.explore')}</span>
    </div>
  </div>

  <div class="grow"></div>

  {#if !guest}
    {#each footItems as item (item.id)}
      <div
        class="row"
        class:active={item.active}
        data-active-row={item.active ? '' : undefined}
        data-foot-row=""
        onclick={() => {
          picked();
          localActive = -1;
          localPin = null;
          onSelectFoot?.(item.id);
        }}
        role="button"
        tabindex="0"
        aria-label={t(item.label)}
        aria-current={item.active ? 'page' : undefined}
        title={t(item.label)}
      >
        <span class="item-icon" style:mask="var(--icon-{item.icon}) center/contain no-repeat"></span>
        <span class="label fold">{t(item.label)}</span>
      </div>
    {/each}
  {/if}

  <!-- CHIT is a personal action, so it never takes the destination highlight -->
  {#if chitShown && !guest}
    <div class="row chit" class:claimable={chitClaimable} onclick={() => onChit?.()} role="button" tabindex="0" aria-label={chitTitle} title={chitTitle}>
      <span class="chit-slot">
        <span class="chit-icon"></span>
        <span class="chit-dot" style:opacity={(chitClaimable || puzzleDue) && !open ? 1 : 0}></span>
      </span>
      <span class="label fold">CHIT</span>
      <span class="badge-slot"><span class="streak">{chitStreak}</span></span>
    </div>
  {/if}

  {#if guest}
    <div class="row sign-in" onclick={() => onSignIn?.()} aria-label={t('ui.navRail.signIn')} role="button" tabindex="0" title={t('ui.navRail.signIn')}>
      <span class="key-slot"><span class="key-icon"></span></span>
      <span class="label sign-in-label">{t('ui.navRail.signIn')}</span>
    </div>
  {:else}
    <div class="row profile" onclick={() => onProfile?.()} role="button" tabindex="0">
      <span class="slot tall">
        <span class="me" style:background={profileAvatarUrl ? `center/cover no-repeat ${cssUrl(profileAvatarUrl)}, ${AVATAR_GRADIENTS[profileColor] ?? AVATAR_GRADIENTS.violet}` : (AVATAR_GRADIENTS[profileColor] ?? AVATAR_GRADIENTS.violet)}
          >{#if profileOnline}<span class="me-online"></span>{/if}</span
        >
      </span>
      <div class="profile-text">
        <span class="profile-name">{profileLabel}</span>
        <span class="profile-handle">{profileHandle}</span>
      </div>
    </div>
  {/if}

  <div
    class="row collapse"
    onclick={toggle}
    onkeydown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    }}
    role="button"
    tabindex="0"
  >
    <span class="collapse-icon"></span>
    <span class="label collapse-label">{t('ui.navRail.collapse')}</span>
  </div>
  <span class="moved" aria-live="polite">{moved}</span>
  <ContextMenu open={pinMenuItems.length > 0} point={pinMenu?.point} anchor={pinMenu?.anchor} align="start" items={pinMenuItems} onClose={() => (pinMenu = null)} />
</div>

<style lang="scss">
  @use '../../lib/styles/mixins' as *;

  .rail {
    position: relative;
    height: 100%;
    min-height: 560px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    padding: var(--space-6) var(--space-8) var(--space-2);
    gap: var(--space-6);
    width: var(--rail-collapsed);
    transition: width var(--duration-slow) var(--ease-out);
  }

  .rail.open {
    width: var(--rail-expanded);
  }

  /* the live region a pin's move is announced in: read, not seen, and out of the rail's flow */
  .moved {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .bar {
    position: absolute;
    inset-inline-start: 0;
    width: 3px;
    height: 28px;
    border-radius: var(--radius-pill);
    background: var(--accent);
    z-index: 2;
    pointer-events: none;
    transition:
      top 0.3s var(--ease-out),
      opacity var(--duration-base) ease;

    &.grows {
      animation: bar-grow 0.2s var(--ease-out);
    }

    /* following a pin as the communities scroll: at once, not a slide */
    &.tracks {
      transition: opacity var(--duration-base) ease;
    }

    @media (prefers-reduced-motion: reduce) {
      transition: none;

      &.grows {
        animation: none;
      }
    }
  }

  @keyframes bar-grow {
    from {
      transform: scaleY(0);
    }
  }

  .row {
    position: relative;
    z-index: 1;
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-26);
    height: 42px;
    padding: 0 var(--space-12);
    box-sizing: border-box;
    border-radius: var(--radius-lg);
    text-decoration: none;
    cursor: pointer;
  }

  .row:hover {
    background: var(--overlay-1);
  }

  .row.active,
  .row.active:hover,
  .explore.on {
    background: var(--accent-soft);
  }

  .explore.on:hover {
    background: var(--overlay-1);
  }

  .item-icon {
    flex: none;
    width: 20px;
    height: 20px;
    background: var(--ink-3);
  }

  .active .item-icon {
    background: var(--accent-bright);
  }

  .label {
    flex: 1;
    min-width: 0;
    font: var(--weight-medium) var(--text-base) / 1 var(--font-sans);
    color: var(--ink-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    @include glyph-room;
    opacity: 0;
    transition: opacity var(--duration-base) ease;
  }

  // a verified community's: the name cut short before the check, never the check
  .label.checked {
    display: flex;
    align-items: center;
    gap: var(--space-6);
  }

  .checked-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    @include glyph-room;
  }

  .open .label {
    opacity: 1;
  }

  .label.fold {
    max-width: 0px;
    transition:
      max-width var(--duration-slow) var(--ease-out),
      opacity var(--duration-base) ease;
  }

  .open .label.fold {
    max-width: 207px;
  }

  .active .label {
    font-weight: var(--weight-semibold);
    color: var(--ink);
  }

  .label.muted {
    color: var(--ink-3);
  }

  .badge-slot {
    flex: none;
    overflow: hidden;
    display: flex;
    max-width: 0px;
    transition: max-width var(--duration-slow) var(--ease-out);
  }

  .open .badge-slot {
    max-width: 48px;
  }

  .count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 var(--space-4);
    box-sizing: border-box;
    border-radius: var(--radius-pill);
    background: var(--accent);
    color: var(--on-accent);
    font: var(--weight-bold) var(--text-xs) / 1 var(--font-sans);
  }

  .dot {
    position: absolute;
    top: 4px;
    inset-inline-start: 32px;
    width: 8px;
    height: 8px;
    border-radius: var(--radius-pill);
    background: var(--accent);
    box-shadow: 0 0 0 2.5px var(--bg);
    opacity: 1;
    transition: opacity var(--duration-base) ease;
  }

  .active .dot {
    width: 7px;
    height: 7px;
  }

  .open .dot {
    opacity: 0;
  }

  .slot {
    position: relative;
    flex: none;
    width: 20px;
    height: 34px;
  }

  .slot.centered,
  a .slot {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .slot.tall {
    height: 38px;
  }

  .home-icon {
    width: 21px;
    height: 21px;
    background: var(--ink-3);
    mask: var(--icon-home) center/contain no-repeat;
  }

  .heading {
    position: relative;
    z-index: 1;
    flex: none;
    display: flex;
    align-items: center;
    gap: 0;
    padding: var(--space-24) var(--space-12);
    overflow: hidden;
  }

  .heading-label {
    flex: 0 1 auto;
    box-sizing: border-box;
    padding-inline-end: 0;
    min-width: 0;
    max-width: 0px;
    overflow: hidden;
    white-space: nowrap;
    @include glyph-room;
    font: var(--weight-medium) var(--text-2xs) / 1 var(--font-mono);
    letter-spacing: 0.06em;
    color: var(--ink-4);
    opacity: 0;
    transition:
      max-width var(--duration-slow) var(--ease-out),
      opacity var(--duration-base) ease;
  }

  .open .heading-label {
    max-width: 207px;
    opacity: 1;
  }

  .heading-line {
    flex: 1;
    min-width: 34px;
    margin-inline-start: -7px;
    height: 3px;
    border-radius: var(--radius-pill);
    background: var(--line-2);
    transition: margin-inline-start var(--duration-slow) var(--ease-out);
  }

  .open .heading-line {
    margin-inline-start: 10px;
  }

  .pins {
    position: relative;
    z-index: 1;
    /* shrinks below its content (the communities scrolling) to leave room for the rail's foot */
    flex: 0 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-14);
  }

  .pin-list {
    flex: 0 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-14);
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
    /* room for a pin's ring and unread dot at the list's edges, without moving the rows */
    padding-block: var(--space-6);
    margin-block: calc(-1 * var(--space-6));
    /* no scrollbar: in the collapsed rail it would push the pins off centre; a cut-off pin shows there's more */
    scrollbar-width: none;

    &::-webkit-scrollbar {
      display: none;
    }

    /* a pin being dragged: the others slide to make room, the dragged one follows the pointer */
    &.reordering .row {
      user-select: none;
      transition: transform var(--duration-base) var(--ease-out);
    }

    &.reordering .row.dragged {
      z-index: 2;
      cursor: grabbing;
      transition: none;
      background: var(--overlay-1);
    }

    &.reordering .row.dragged .pin {
      box-shadow: var(--shadow-panel);
    }

    /* dropped: each row is already where it lands */
    &.settling .row {
      transition: none;
    }

    @include reduced-motion {
      &.reordering .row {
        transition: none;
      }
    }
  }

  .pins .row {
    z-index: auto;
  }

  .pin,
  .create,
  .me {
    position: absolute;
    top: 0;
    inset-inline-start: 50%;
    /* --oc-dir is -1 under dir="rtl", where inset-inline-start measures from the right */
    transform: translateX(calc(-50% * var(--oc-dir)));
    width: 34px;
    height: 34px;
    border-radius: var(--radius-md);
  }

  .pin:not(.selected):hover {
    box-shadow:
      0 0 0 2px var(--bg),
      0 0 0 4px var(--line-2);
  }

  .pin.selected {
    box-shadow:
      0 0 0 2px var(--bg),
      0 0 0 4px var(--accent);
    outline: none;
    outline-offset: 3px;
  }

  .pin.preview {
    box-shadow: none;
    outline: 1.5px dashed var(--accent);
  }

  .pin-veil {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: rgba(7, 7, 10, 0.45);
  }

  .pin-eye {
    position: absolute;
    inset-inline-end: -6px;
    bottom: -6px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    border-radius: var(--radius-pill);
    background: var(--surface-2);
    box-shadow: 0 0 0 2px var(--bg);
  }

  .pin-eye-icon {
    width: 11px;
    height: 11px;
    background: var(--ink);
    mask: var(--icon-eye) center/contain no-repeat;
  }

  .pin-dot {
    position: absolute;
    top: -5px;
    inset-inline-start: 28px;
    width: 8px;
    height: 8px;
    border-radius: var(--radius-pill);
    background: var(--accent);
    border: 4px solid var(--bg);
  }

  .preview-tag {
    font-weight: var(--weight-medium);
    color: var(--ink-4);
  }

  .create {
    box-sizing: border-box;
    border: 1.5px dashed var(--line-3);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .create-icon {
    width: 16px;
    height: 16px;
    background: var(--ink-3);
    mask: var(--icon-plus) center/contain no-repeat;
  }

  .explore-icon {
    width: 22px;
    height: 22px;
    background: var(--ink-3);
    mask: var(--icon-compass) center/contain no-repeat;
  }

  .explore.on .explore-icon {
    background: var(--accent);
  }

  .explore-label {
    color: var(--ink-3);
  }

  .explore.on .explore-label {
    color: var(--ink);
  }

  .grow {
    flex: 1;
  }

  .chit {
    margin-block-end: var(--space-4);
    overflow: hidden;
  }

  .chit-slot {
    position: relative;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
  }

  .chit-icon {
    width: 19px;
    height: 19px;
    background: var(--ink-3);
    mask: var(--icon-zap) center/contain no-repeat;
  }

  .claimable .chit-icon {
    background: var(--status-chit);
  }

  .chit-dot {
    position: absolute;
    top: -2px;
    inset-inline-end: -4px;
    width: 7px;
    height: 7px;
    border-radius: var(--radius-pill);
    background: var(--accent);
    box-shadow: 0 0 0 2.5px var(--bg);
  }

  .chit .label.fold {
    transition: opacity var(--duration-base) ease;
  }

  .streak {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 0 var(--space-6);
    height: 20px;
    box-sizing: border-box;
    border-radius: var(--radius-pill);
    background: var(--overlay-2);
    font: var(--weight-semibold) var(--text-sm) / 1 var(--font-mono);
    color: var(--ink-3);
    white-space: nowrap;
  }

  .claimable .streak {
    background: var(--status-chit-soft);
    color: var(--status-chit);
  }

  .sign-in {
    height: 46px;
    margin-block-end: var(--space-4);
    background: var(--accent);
    overflow: hidden;
  }

  .sign-in:hover {
    background: var(--accent);
    filter: brightness(1.08);
  }

  .key-slot {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
  }

  .key-icon {
    width: 18px;
    height: 18px;
    background: var(--on-accent);
    mask: var(--icon-key) center/contain no-repeat;
  }

  .sign-in-label {
    font-weight: var(--weight-semibold);
    color: var(--on-accent);
    overflow: visible;
  }

  .profile {
    height: 54px;
  }

  .me {
    width: 38px;
    height: 38px;
    border-radius: var(--radius-pill);
    background: linear-gradient(140deg, #ff5f9e, #6a2bff);
    box-shadow: inset 0 0 0 1px var(--line-2);
  }

  .me-online {
    position: absolute;
    top: 26px;
    inset-inline-start: 28px;
    width: 11px;
    height: 11px;
    border-radius: var(--radius-pill);
    background: var(--status-online);
    border: 2.5px solid var(--bg);
  }

  .profile-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    /* no overflow: hidden: each line truncates itself, and clipping here would cut off their glyph room */
    opacity: 0;
    transition: opacity var(--duration-base) ease;
  }

  .open .profile-text {
    opacity: 1;
  }

  .profile-name,
  .profile-handle {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    @include glyph-room;
  }

  .profile-name {
    font: var(--weight-bold) var(--text-base) / 1 var(--font-sans);
    color: var(--ink);
  }

  .profile-handle {
    font: var(--weight-regular) var(--text-sm) / 1 var(--font-mono);
    color: var(--ink-4);
  }

  .collapse {
    height: 38px;
    margin-bottom: 4px;
    border-radius: var(--radius-sm);
    overflow: hidden;
  }

  .collapse-icon {
    flex: none;
    width: 20px;
    height: 20px;
    background: var(--ink-4);
    mask: var(--icon-chevrons-right) center/contain no-repeat;
    transform: scaleX(var(--oc-dir));
    transition: transform var(--duration-slow) var(--ease-out);
  }

  .open .collapse-icon {
    transform: scaleX(var(--oc-dir)) rotate(180deg);
  }

  .collapse-label {
    font-size: var(--text-md);
    color: var(--ink-4);
  }
</style>
