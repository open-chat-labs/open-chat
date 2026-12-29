<!-- A photo, video or GIF full screen (ported by hand from lib/MediaViewer.dc.html, #10804). Header: the sender's
     avatar, name and time; Download, Reply, Forward, Close. Several items: ‹ › and ←/→ (not while zoomed), dots and
     "2 / 5". Under the media: the caption, the quick reactions (the reader's most used, topped up to six) with the
     full EmojiPicker above the viewer, and the zoom pill (− % +). Zoom 1×–4× (wheel, double click, pinch toward the fingers (lib/imageGesture), + − 0 keys);
     pan only on an axis that overflows, with a rubber-band edge and a fling. The bar fades after 3s idle and comes
     back on pointer movement. A click on an image or GIF hides all the chrome at once, header and arrows too, until
     the mouse moves off (lib/mediaPress), a click, a wheel zoom or a key other than ←/→ (by hand). Esc closes the
     picker, then the viewer. Fits its container (container query units).
     `touch` (native): no arrows or zoom pill; drag between items (past ~22% or a flick slides the next in), a tap
     shows or hides all the chrome, header too. `topInset`: room for a status bar.
     By hand, beyond the export: `index` is bindable, so a host can page through a gallery of several messages, each
     item carrying its own sender, time, caption and reactions (MediaViewerItem); a button whose callback isn't given
     isn't shown (Close always is), nor are the quick reactions without `onReact`; a video plays from `video` with its
     poster `src`, the design's play button starting it and the video's own controls taking over once it has; a GIF's
     `video` loops, muted; `fallback` shows where `src` won't load; dots only up to ten items (the counter always);
     `captionBody` draws the caption (its markdown), by hand (#11302). -->
<script lang="ts">
  import { flushSync, onMount, type Snippet } from 'svelte';
  import { useT } from '../i18n';
  import { modal } from '../behaviours/modal';
  import { MediaPress } from '../mediaPress';
  import { ImageFingers, panSpan, ZOOMED_ABOVE, type Point, type View } from '../imageGesture';
  import type { AVATAR_GRADIENTS } from '../avatarGradients';
  import type { MediaViewerItem } from '../types';
  import Avatar from './Avatar.svelte';
  import EmojiPicker from './EmojiPicker.svelte';

  interface Props {
    items?: MediaViewerItem[];
    /** The item shown (bindable: the viewer moves it as the reader pages). */
    index?: number;
    /** The items' kind where an item doesn't say ('album' is several images). */
    kind?: 'image' | 'album' | 'video' | 'gif';
    /** Literal text. An item's own `sender`, `senderColor`, `senderAvatar`, `when` and `caption` win. */
    sender?: string;
    senderColor?: keyof typeof AVATAR_GRADIENTS;
    senderAvatar?: string;
    when?: string;
    caption?: string;
    /** The shown item's caption as the host renders it (markdown, mentions, links), given its index; without it, plain text. */
    captionBody?: Snippet<[number]>;
    /** A video's length ("0:42") where its item doesn't say. */
    duration?: string;
    /** The reader's most used reactions, first in the quick row. */
    recent?: string[];
    /** The reader's reactions on the message (an item's own `selected` wins). */
    selected?: string[];
    z?: number;
    onReact?: (emoji: string, index: number) => void;
    onDownload?: (index: number) => void;
    onReply?: (index: number) => void;
    onForward?: (index: number) => void;
    onClose?: () => void;
    /** A video started playing (the host stops any other). */
    onPlay?: (video: HTMLVideoElement) => void;
    /** Room for a device status bar (native), as a CSS length. */
    topInset?: string;
    touch?: boolean;
  }

  let {
    items = [],
    index = $bindable(0),
    kind = 'image',
    sender = '',
    senderColor = 'violet',
    senderAvatar,
    when = '',
    caption = '',
    captionBody,
    duration = '',
    recent = [],
    selected = [],
    z = 96,
    onReact,
    onDownload,
    onReply,
    onForward,
    onClose,
    onPlay,
    topInset = '0px',
    touch = false,
  }: Props = $props();
  const t = useT();

  const QUICK = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
  const MAX_ZOOM = 4;
  const MAX_DOTS = 10;
  // how far in from the screen's edge a zoomed image's edge may come
  const EDGE = 84;
  const PLACEHOLDER = 'var(--overlay-2)';

  let rootEl = $state<HTMLDivElement>();
  let mediaEl = $state<HTMLDivElement>();
  let stripEl = $state<HTMLDivElement>();
  let videoEl = $state<HTMLVideoElement | null>(null);

  let playing = $state(false);
  // a video has been started: its own controls take over from the play button
  let started = $state(false);
  let picker = $state(false);
  let idle = $state(false);
  // mouse: a click on the media hid all the chrome, what stays when idle too
  let cleared = $state(false);
  let zs = $state(1);
  let x = $state(0);
  let y = $state(0);
  let drag = $state(false);
  let gliding = $state(false);
  let swAnim = $state(false);
  // bumped once a zoom has settled, so the cursor measures again
  let settled = $state(0);
  let failedSrc = $state<string>();

  const list = $derived<MediaViewerItem[]>(items.length ? items : [{}]);
  const n = $derived(list.length);
  const idx = $derived(Math.max(0, Math.min(n - 1, index)));
  const it = $derived(list[idx]);
  const itemKind = $derived(it.kind ?? (kind === 'video' ? 'video' : kind === 'gif' ? 'gif' : 'image'));
  const video = $derived(itemKind === 'video');
  const zoomed = $derived(zs > ZOOMED_ABOVE);
  const name = $derived(it.sender ?? sender);
  const mine = $derived(it.selected ?? selected);
  const text = $derived(it.caption ?? caption);
  const quick = $derived([...recent, ...QUICK].filter((c, i, a) => a.indexOf(c) === i).slice(0, 6));
  const actions = $derived(
    (
      [
        ['ui.mediaViewer.download', 'download', onDownload],
        ['ui.common.reply', 'reply', onReply],
        ['ui.mediaViewer.forward', 'forward', onForward],
      ] as const
    ).filter(([, , fn]) => fn !== undefined),
  );
  const src = $derived(it.src !== undefined && it.src === failedSrc && it.fallback ? it.fallback : it.src);

  const reduce = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  const ratio = (q: MediaViewerItem) => (q.w && q.h ? `${q.w} / ${q.h}` : '4 / 3');
  const boxH = (q: MediaViewerItem) => (q.w && q.h && q.w < q.h ? 'min(64cqh, calc(100cqh - 230px))' : 'min(56cqh, calc(100cqh - 230px))');

  function close() {
    onClose?.();
  }

  function resetItem() {
    stopGlide();
    playing = false;
    started = false;
    zs = 1;
    x = 0;
    y = 0;
  }

  function go(i: number) {
    const next = clamp(i, 0, n - 1);
    if (next === idx) return;
    index = next;
    resetItem();
  }

  // ---- zoom and pan

  type Range = { x0: number; x1: number; y0: number; y1: number };
  let zT: ReturnType<typeof setTimeout> | undefined;

  const view = (): View => ({ x, y, z: zs });

  // the image's centre at rest, from the viewer's top left. From layout alone: a rectangle measured while a transform
  // (the image's own, or the strip's) is part-way through its transition is somewhere else
  function rest(): Point {
    let cx = 0, cy = 0;
    for (let el: Element | null | undefined = mediaEl; el instanceof HTMLElement && el !== rootEl; el = el.offsetParent) {
      cx += el.offsetLeft;
      cy += el.offsetTop;
    }
    return { x: cx + (mediaEl?.offsetWidth ?? 0) / 2, y: cy + (mediaEl?.offsetHeight ?? 0) / 2 };
  }

  // how far the image may move on each axis at zoom z: towards a side only once its other edge is past EDGE in from the
  // viewer's, so it can't drift off-screen
  function range(z: number): Range {
    if (!mediaEl || !rootEl) return { x0: 0, x1: 0, y0: 0, y1: 0 };
    const c = rest();
    const [x0, x1] = panSpan(mediaEl.offsetWidth * z, c.x, rootEl.clientWidth, EDGE);
    const [y0, y1] = panSpan(mediaEl.offsetHeight * z, c.y, rootEl.clientHeight, EDGE);
    return { x0, x1, y0, y1 };
  }

  // put the image there, as near as it may pan at that zoom
  function place(v: View) {
    const g = range(v.z);
    zs = v.z;
    x = clamp(v.x, g.x0, g.x1);
    y = clamp(v.y, g.y0, g.y1);
    clearTimeout(zT);
    zT = setTimeout(() => (settled += 1), 320);
  }

  function zoomTo(next: number, cx?: number, cy?: number) {
    stopGlide();
    next = clamp(next, 1, MAX_ZOOM);
    if (next === 1) {
      zs = 1;
      x = 0;
      y = 0;
      return;
    }
    const k = next / zs;
    const nx = cx !== undefined ? cx - (cx - x) * k : x * k;
    const ny = cy !== undefined ? cy - (cy - y) * k : y * k;
    place({ x: nx, y: ny, z: next });
  }

  // rubber band past the edge: the further you pull, the less it moves
  function rubber(v: number, a: number, b: number): number {
    if (v < a) {
      const o = a - v;
      return a - (o * 0.55) / (1 + o / 160);
    }
    if (v > b) {
      const o = v - b;
      return b + (o * 0.55) / (1 + o / 160);
    }
    return v;
  }

  // after a fling, keep panning with friction until it slows down or reaches an edge
  let raf = 0;
  function stopGlide() {
    cancelAnimationFrame(raf);
    raf = 0;
    gliding = false;
  }

  function glide(vx: number, vy: number, g: Range) {
    stopGlide();
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(32, now - last);
      last = now;
      const f = Math.pow(0.94, dt / 16);
      vx *= f;
      vy *= f;
      let nx = x + vx * dt, ny = y + vy * dt;
      if (nx < g.x0 || nx > g.x1) {
        nx = clamp(nx, g.x0, g.x1);
        vx = 0;
      }
      if (ny < g.y0 || ny > g.y1) {
        ny = clamp(ny, g.y0, g.y1);
        vy = 0;
      }
      x = nx;
      y = ny;
      if (Math.hypot(vx, vy) > 0.02) raf = requestAnimationFrame(step);
      else stopGlide();
    };
    gliding = true;
    raf = requestAnimationFrame(step);
  }

  // grab only when there is somewhere to pan; otherwise show what a double click will do
  const cursor = $derived.by(() => {
    void settled;
    if (video) return 'default';
    if (drag) return 'grabbing';
    if (!zoomed) return 'zoom-in';
    const g = range(zs);
    return g.x0 !== g.x1 || g.y0 !== g.y1 ? 'grab' : 'zoom-out';
  });

  // ---- the chrome: the bar fades after a pause and comes back on any pointer movement or tap

  let hold = false;
  let idleT: ReturnType<typeof setTimeout> | undefined;
  let tapT: ReturnType<typeof setTimeout> | undefined;
  let dragEnd = 0;

  function arm() {
    clearTimeout(idleT);
    idleT = setTimeout(() => {
      if (!hold && !picker) idle = true;
    }, 3000);
  }

  function wake() {
    if (touch) return;
    press.clear();
    idle = false;
    cleared = false;
    arm();
  }

  // mouse: a press on an image or GIF may be the click that hides the chrome, so it doesn't bring it back first
  const press = new MediaPress();
  const at = (e: MouseEvent): Point => ({ x: e.clientX, y: e.clientY });

  function onRootDown(e: PointerEvent) {
    if (!touch && !video && e.button === 0 && e.target instanceof Node && mediaEl?.contains(e.target)) {
      press.down(at(e));
      arm();
    } else {
      wake();
    }
  }

  function onRootMove(e: PointerEvent) {
    if (!touch && !press.resting(at(e))) wake();
  }

  // focus put on a button (a screen reader moves it with no key press) shows it; the viewer itself has it after a click
  function onRootFocus(e: FocusEvent) {
    if (cleared && e.target !== rootEl) wake();
  }

  // mouse: a click on the media hides all the chrome, or shows it again, at once. A double click (zoom) counts as one
  // click, so its second doesn't undo the first
  function clickToggle(e: MouseEvent) {
    if (video || !press.click(at(e)) || e.detail > 1) return;
    if (cleared) {
      wake();
      return;
    }
    clearTimeout(idleT);
    idle = true;
    cleared = true;
  }

  function holdOn() {
    hold = true;
    wake();
  }

  function holdOff() {
    hold = false;
    arm();
  }

  // touch: a tap on the media toggles the chrome; it waits so a double tap (zoom) wins, and ignores the end of a drag
  function tapToggle() {
    if (performance.now() - dragEnd < 300) return;
    clearTimeout(tapT);
    tapT = setTimeout(() => {
      const show = idle;
      idle = !show;
      if (show) arm();
      else clearTimeout(idleT);
    }, 260);
  }

  // ---- events

  function onKey(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') wake();
    // the picker has the keys (its Esc closes it); Esc otherwise is use:modal's
    if (picker || e.key === 'Escape') return;
    if ((e.key === '+' || e.key === '=') && !video) zoomTo(zs * 1.5);
    else if (e.key === '-' && !video) zoomTo(zs / 1.5);
    else if (e.key === '0' && !video) zoomTo(1);
    else if (e.key === 'ArrowLeft' && !zoomed) {
      e.preventDefault();
      go(idx - 1);
    } else if (e.key === 'ArrowRight' && !zoomed) {
      e.preventDefault();
      go(idx + 1);
    }
  }

  function onBackdrop() {
    if (touch) tapToggle();
    else if (zoomed) zoomTo(1);
    else close();
  }

  function onMediaClick(e: MouseEvent) {
    e.stopPropagation();
    if (touch) tapToggle();
    else clickToggle(e);
  }

  // where the pointer is, from the image's resting centre
  function centre(e: MouseEvent): Point {
    const R = rootEl?.getBoundingClientRect(), c = rest();
    return { x: e.clientX - (R?.left ?? 0) - c.x, y: e.clientY - (R?.top ?? 0) - c.y };
  }

  function onWheel(e: WheelEvent) {
    if (video) return;
    e.preventDefault();
    const c = centre(e);
    zoomTo(zs * Math.exp(-e.deltaY * 0.0022), c.x, c.y);
    wake();
  }

  function onDbl(e: MouseEvent) {
    clearTimeout(tapT);
    if (video) return;
    e.stopPropagation();
    if (zoomed) {
      zoomTo(1);
      return;
    }
    const c = centre(e);
    zoomTo(2.5, c.x, c.y);
  }

  function togglePlay(e: MouseEvent) {
    e.stopPropagation();
    if (!videoEl) {
      playing = !playing;
    } else if (videoEl.paused) {
      void videoEl.play().catch(() => {});
    } else {
      videoEl.pause();
    }
  }

  function played(e: Event) {
    playing = true;
    started = true;
    onPlay?.(e.currentTarget as HTMLVideoElement);
  }

  // ---- pointers: pan, pinch and (touch) the swipe between items

  const fingers = new ImageFingers(MAX_ZOOM);
  // one finger panning a zoomed image: where the image was when it took hold (x, y), and where and how fast it last took it
  let pan: { x: number; y: number; t: number; px: number; py: number; vx: number; vy: number; g: Range } | null = null;
  let sw: { x: number; y: number; t: number; on: boolean } | null = null;
  let swT: ReturnType<typeof setTimeout> | undefined;
  const swEase = () => `transform ${reduce() ? 0 : 0.28}s cubic-bezier(.22,.8,.24,1)`;

  function capture(e: PointerEvent) {
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // the pointer has already gone
    }
  }

  // a finger has landed or lifted: one pans a zoomed image from where it is now, and while fingers hold the image
  // its transform follows them with no easing
  function grip() {
    pan = null;
    if (fingers.count === 1 && zoomed) {
      const g = range(zs);
      if (g.x0 !== g.x1 || g.y0 !== g.y1) pan = { x, y, t: performance.now(), px: x, py: y, vx: 0, vy: 0, g };
    }
    drag = pan !== null || fingers.count > 1;
  }

  function onPDown(e: PointerEvent) {
    // a second finger is a pinch: a swipe the first had started goes back
    if (sw?.on && stripEl) {
      stripEl.style.transition = swEase();
      stripEl.style.transform = 'translate3d(0,0,0)';
    }
    sw = touch && !zoomed && !swAnim && !fingers.count ? { x: e.clientX, y: e.clientY, t: performance.now(), on: false } : null;
    if (video) {
      if (sw) {
        capture(e);
        fingers.down(e.pointerId, centre(e), view());
      }
      return;
    }
    stopGlide();
    capture(e);
    fingers.down(e.pointerId, centre(e), view());
    grip();
  }

  function onPMove(e: PointerEvent) {
    const v = fingers.move(e.pointerId, centre(e));
    if (!v) return;
    // touch gallery: at fit zoom the item follows the finger horizontally; past the first/last item it resists
    if (sw) {
      const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
      if (!sw.on && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) sw.on = true;
      if (sw.on) {
        const edge = (dx > 0 && idx === 0) || (dx < 0 && idx === n - 1);
        if (stripEl) {
          stripEl.style.transition = 'none';
          stripEl.style.transform = `translate3d(${edge ? dx * 0.3 : dx}px,0,0)`;
        }
        return;
      }
    }
    if (fingers.count > 1) {
      place(v);
      return;
    }
    if (pan) {
      const now = performance.now(), dt = Math.max(1, now - pan.t);
      pan.vx = 0.6 * pan.vx + (0.4 * (v.x - pan.px)) / dt;
      pan.vy = 0.6 * pan.vy + (0.4 * (v.y - pan.py)) / dt;
      pan.t = now;
      pan.px = v.x;
      pan.py = v.y;
      x = rubber(v.x, pan.g.x0, pan.g.x1);
      y = rubber(v.y, pan.g.y0, pan.g.y1);
    }
  }

  function onPUp(e: PointerEvent) {
    if (!fingers.has(e.pointerId)) return;
    const s = sw;
    sw = null;
    if (s && s.on) {
      swipeEnd(e, s);
      return;
    }
    const pn = pan;
    // a pinch let go at (as good as) 1x goes back to rest
    const to = fingers.up(e.pointerId, view());
    zs = to.z;
    x = to.x;
    y = to.y;
    grip();
    if (!pn) return;
    if (Math.abs(x - pn.x) > 4 || Math.abs(y - pn.y) > 4) dragEnd = performance.now();
    const g = pn.g;
    // pulled past an edge: snap back (the transform's transition animates it); otherwise keep the fling going
    if (x < g.x0 || x > g.x1 || y < g.y0 || y > g.y1) {
      x = clamp(x, g.x0, g.x1);
      y = clamp(y, g.y0, g.y1);
    } else if (performance.now() - pn.t < 80 && Math.hypot(pn.vx, pn.vy) > 0.15 && !reduce()) {
      glide(pn.vx, pn.vy, g);
    }
  }

  function swipeEnd(e: PointerEvent, s: { x: number; t: number }) {
    dragEnd = performance.now();
    fingers.up(e.pointerId, view());
    const W = rootEl?.getBoundingClientRect().width || 400, dx = e.clientX - s.x, v = dx / Math.max(1, performance.now() - s.t);
    const dir = (dx < -W * 0.22 || v < -0.5) && idx < n - 1 ? 1 : (dx > W * 0.22 || v > 0.5) && idx > 0 ? -1 : 0;
    const strip = stripEl;
    if (!strip) return;
    const ease = swEase();
    if (!dir) {
      strip.style.transition = ease;
      strip.style.transform = 'translate3d(0,0,0)';
      return;
    }
    // the strip glides until the neighbour is centred, then the index swaps underneath it with no jump
    const nb = strip.querySelector<HTMLElement>(dir > 0 ? '[data-sw-nx]' : '[data-sw-pv]');
    const step = nb ? Math.abs(nb.offsetLeft) : strip.offsetWidth + 40;
    const target = idx + dir;
    swAnim = true;
    strip.style.transition = ease;
    strip.style.transform = `translate3d(${-dir * step}px,0,0)`;
    const done = (ev?: TransitionEvent) => {
      if (ev && ev.target !== strip) return;
      strip.removeEventListener('transitionend', done);
      clearTimeout(swT);
      if (!swAnim) return;
      // the new item and the strip's reset land in one frame
      flushSync(() => {
        index = target;
        resetItem();
      });
      strip.style.transition = 'none';
      strip.style.transform = 'translate3d(0,0,0)';
      swAnim = false;
    };
    strip.addEventListener('transitionend', done);
    clearTimeout(swT);
    swT = setTimeout(done, reduce() ? 0 : 340);
  }

  onMount(() => {
    rootEl?.focus();
    arm();
    // not passive: a wheel zooms the image rather than scrolling what's under the viewer
    const media = mediaEl;
    media?.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      media?.removeEventListener('wheel', onWheel);
      clearTimeout(swT);
      clearTimeout(tapT);
      clearTimeout(idleT);
      clearTimeout(zT);
      stopGlide();
    };
  });

  // neighbours sit either side of the current item so a drag reveals the next one (touch only)
  const prevItem = $derived(touch ? list[idx - 1] : undefined);
  const nextItem = $derived(touch ? list[idx + 1] : undefined);
</script>

{#snippet still(q: MediaViewerItem, live: boolean)}
  {#if q.src}
    <img class="shot" src={live ? src : q.src} alt={live ? t(q.alt || (video ? 'ui.mediaViewer.video' : 'ui.mediaViewer.image'), { index: idx + 1, count: n }) : ''} draggable="false" onerror={live ? () => (failedSrc = q.src) : undefined} />
  {:else}
    <div class="shot box" role={live ? 'img' : undefined} aria-label={live ? t(q.alt || (video ? 'ui.mediaViewer.video' : 'ui.mediaViewer.image'), { index: idx + 1, count: n }) : undefined} style:height={boxH(q)} style:aspect-ratio={ratio(q)} style:background={q.bg || PLACEHOLDER}></div>
  {/if}
{/snippet}

{#snippet dots()}
  {#if n <= MAX_DOTS}
    <div class="dots" role="tablist" aria-label={t('ui.mediaViewer.items')}>
      {#each list as _, i}
        <span class="dot" class:on={i === idx} onclick={() => go(i)} role="tab" aria-selected={i === idx} aria-label={t('ui.mediaViewer.item', { index: i + 1 })} tabindex="0"></span>
      {/each}
    </div>
  {/if}
  <span class="counter">{idx + 1} / {n}</span>
{/snippet}

<div
  bind:this={rootEl}
  class="media-viewer"
  class:idle
  class:cleared
  class:touch
  role="dialog"
  aria-modal="true"
  aria-label={t(video ? 'ui.mediaViewer.videoFrom' : 'ui.mediaViewer.imageFrom', { sender: name })}
  tabindex="-1"
  style:z-index={z}
  style:--top-inset={topInset}
  onkeydown={onKey}
  onpointermove={onRootMove}
  onpointerdown={onRootDown}
  onfocusin={onRootFocus}
  use:modal={() => (picker ? (picker = false) : close())}
>
  <div class="header">
    <Avatar size={36} color={it.senderColor ?? senderColor} url={it.senderAvatar ?? senderAvatar} />
    <div class="who">
      <span class="sender">{name}</span>
      <span class="when">{it.when ?? when}</span>
    </div>
    <div class="actions">
      {#each actions as [label, icon, fn]}
        <span class="action" onclick={() => fn?.(idx)} role="button" tabindex="0" aria-label={t(label)} title={t(label)}><span class="glyph" style:mask="var(--icon-{icon}) center/contain no-repeat"></span></span>
      {/each}
      <span class="action" onclick={close} role="button" tabindex="0" aria-label={t('ui.common.close')} title={t('ui.common.close')}><span class="glyph" style:mask="var(--icon-close) center/contain no-repeat"></span></span>
    </div>
  </div>

  <div class="stage" onclick={onBackdrop} role="presentation">
    <div class="strip" bind:this={stripEl}>
      {#if prevItem}<div class="pane prev" data-sw-pv="" aria-hidden="true">{@render still(prevItem, false)}</div>{/if}
      {#if nextItem}<div class="pane next" data-sw-nx="" aria-hidden="true">{@render still(nextItem, false)}</div>{/if}
      <div class="pop">
        <div
          bind:this={mediaEl}
          class="media"
          style:transform="translate({x}px,{y}px) scale({zs})"
          style:transition={drag || gliding || swAnim ? 'none' : 'transform .28s cubic-bezier(.2,.9,.3,1.15)'}
          style:cursor
          onclick={onMediaClick}
          ondblclick={onDbl}
          onpointerdown={onPDown}
          onpointermove={onPMove}
          onpointerup={onPUp}
          onpointercancel={onPUp}
          role="presentation"
        >
          {#key idx}
            {#if it.video && itemKind === 'video'}
              <!-- svelte-ignore a11y_media_has_caption -->
              <video bind:this={videoEl} class="shot" src={it.video} poster={src} preload="none" controls={started} playsinline onplay={played} onpause={() => (playing = false)}></video>
            {:else if it.video}
              <video class="shot" src={it.video} poster={src} autoplay loop muted playsinline aria-label={t(it.alt || 'ui.mediaViewer.image', { index: idx + 1, count: n })}></video>
            {:else}
              {@render still(it, true)}
            {/if}
          {/key}
          {#if video && !started}
            <span class="play" onclick={togglePlay} role="button" tabindex="0" aria-label={t(playing ? 'ui.mediaViewer.pause' : 'ui.mediaViewer.play')}>
              <span class="play-disc" class:playing><span class="play-glyph" class:playing></span></span>
            </span>
            {#if it.duration || duration}<span class="duration">{it.duration || duration}</span>{/if}
          {/if}
        </div>
      </div>
    </div>
    {#if n > 1 && !touch}
      <span class="arrow prev" class:off={idx === 0} onclick={(e) => { e.stopPropagation(); go(idx - 1); }} role="button" tabindex="0" aria-label={t('ui.mediaViewer.previous')} aria-disabled={idx === 0}><span class="chevron"></span></span>
      <span class="arrow next" class:off={idx === n - 1} onclick={(e) => { e.stopPropagation(); go(idx + 1); }} role="button" tabindex="0" aria-label={t('ui.mediaViewer.next')} aria-disabled={idx === n - 1}><span class="chevron"></span></span>
    {/if}
  </div>

  <div class="footer">
    <span class="shade" aria-hidden="true"></span>
    {#if text}<div class="caption">{#if captionBody}{@render captionBody(idx)}{:else}{text}{/if}</div>{/if}
    {#if n > 1 && !touch}<div class="paging">{@render dots()}</div>{/if}
    <div class="bar" onmouseenter={holdOn} onmouseleave={holdOff} role="presentation">
      {#if onReact}
        <div class="pill" role="toolbar" aria-label={t('ui.mediaViewer.react')} tabindex="-1" onfocusin={holdOn} onfocusout={holdOff}>
          {#each quick as c}
            {@const on = mine.includes(c)}
            <span class="quick" class:on onclick={() => onReact?.(c, idx)} role="button" tabindex="0" aria-label={t(on ? 'ui.mediaViewer.removeReaction' : 'ui.mediaViewer.reactWith', { emoji: c })} aria-pressed={on}>{c}</span>
          {/each}
          <span class="rule"></span>
          <span class="round" onclick={() => (picker = true)} role="button" tabindex="0" aria-label={t('ui.mediaViewer.moreReactions')} title={t('ui.mediaViewer.moreReactions')}><span class="glyph" style:mask="var(--icon-emoji) center/contain no-repeat"></span></span>
        </div>
      {/if}
      {#if !video && !touch}
        <div class="pill" role="group" aria-label={t('ui.mediaViewer.zoom')} onfocusin={holdOn} onfocusout={holdOff}>
          <span class="round" class:off={!zoomed} onclick={() => zoomTo(zs / 1.5)} role="button" tabindex="0" aria-label={t('ui.mediaViewer.zoomOut')} aria-disabled={!zoomed} title={t('ui.mediaViewer.zoomOut')}><span class="glyph" style:mask="var(--icon-zoom-out) center/contain no-repeat"></span></span>
          <span class="percent" onclick={() => zoomTo(1)} role="button" tabindex="0" aria-label={t('ui.mediaViewer.resetZoom')} title={t('ui.mediaViewer.resetZoom')}>{Math.round(zs * 100)}%</span>
          <span class="round" class:off={zs >= MAX_ZOOM} onclick={() => zoomTo(zs * 1.5)} role="button" tabindex="0" aria-label={t('ui.mediaViewer.zoomIn')} aria-disabled={zs >= MAX_ZOOM} title={t('ui.mediaViewer.zoomIn')}><span class="glyph" style:mask="var(--icon-zoom-in) center/contain no-repeat"></span></span>
        </div>
      {/if}
    </div>
    {#if n > 1 && touch}<div class="paging fades">{@render dots()}</div>{/if}
  </div>

  {#if picker}
    <div class="picker-veil" onclick={() => (picker = false)} role="presentation">
      <div class="picker" data-mode="dark" onclick={(e) => e.stopPropagation()} role="presentation">
        <EmojiPicker
          {recent}
          selected={mine}
          onPick={(c) => {
            picker = false;
            onReact?.(c, idx);
          }}
          onClose={() => (picker = false)}
          onBack={() => (picker = false)}
        />
      </div>
    </div>
  {/if}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  $ink: #f4f4f8;
  $side: clamp(12px, 7cqw, 72px);
  $chrome: opacity 0.3s ease, transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
  // a click's hide, quicker than the idle fade: it answers the click
  $click-hide: 0.15s;

  .media-viewer {
    position: fixed;
    inset: 0;
    container-type: size;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    background: rgba(4, 4, 8, 0.9);
    backdrop-filter: blur(4px);
    color: $ink;
    outline: none;
    animation: oc-mv-in 0.18s ease-out;

    @include reduced-motion {
      &,
      & * {
        animation: none !important;
        transition: none !important;
      }
    }
  }

  @keyframes oc-mv-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @keyframes oc-mv-pop {
    from {
      opacity: 0;
      transform: scale(0.97);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }

  .header {
    position: relative;
    z-index: 2;
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-12);
    height: calc(64px + var(--top-inset));
    padding: var(--top-inset) var(--space-12) 0 var(--space-16);
    box-sizing: border-box;
    background: linear-gradient(rgba(4, 4, 8, 0.82), rgba(4, 4, 8, 0.5) var(--top-inset), rgba(4, 4, 8, 0));
    transition: $chrome;

    // touch, or a click with a mouse: the header hides with the rest of the chrome
    .touch.idle &,
    .cleared & {
      opacity: 0;
      transform: translateY(-8px);
      pointer-events: none;
    }

    .cleared & {
      transition-duration: $click-hide;
    }
  }

  .who {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .sender {
    font: var(--weight-semibold) var(--text-md) / 1.2 var(--font-sans);
    color: $ink;
    @include truncate;
  }

  .when {
    font: var(--weight-medium) var(--text-sm) / 1 var(--font-sans);
    color: rgba(244, 244, 248, 0.62);
  }

  .actions {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-4);
  }

  .action {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    @include flex-center;
    cursor: pointer;

    &:hover {
      background: rgba(255, 255, 255, 0.1);
    }

    .glyph {
      width: 19px;
      height: 19px;
    }
  }

  .glyph {
    display: block;
    width: 20px;
    height: 20px;
    background: $ink;
  }

  .stage {
    position: absolute;
    inset: 0;
    z-index: 0;
    @include flex-center;
    padding: calc(72px + var(--top-inset)) $side 168px;
    box-sizing: border-box;
    overflow: hidden;
  }

  .strip {
    position: relative;
    width: 100%;
    height: 100%;
    display: flex;
    will-change: transform;
    backface-visibility: hidden;
  }

  .pane {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 100%;
    @include flex-center;
    pointer-events: none;

    &.prev {
      right: calc(100% + #{$side} + 16px);
    }

    &.next {
      left: calc(100% + #{$side} + 16px);
    }
  }

  .pop {
    position: relative;
    width: 100%;
    height: 100%;
    @include flex-center;
    animation: oc-mv-pop 0.22s cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  .media {
    position: relative;
    display: flex;
    max-width: 100%;
    max-height: 100%;
    transform-origin: center;
    touch-action: none;
    user-select: none;
    -webkit-user-drag: none;
  }

  .shot {
    display: block;
    max-width: 100%;
    max-height: calc(100cqh - 240px);
    border-radius: var(--radius-md);
    object-fit: contain;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);

    &.box {
      max-width: min(860px, calc(100cqw - 2 * #{$side}));
    }
  }

  .play {
    position: absolute;
    inset: 0;
    @include flex-center;
    cursor: pointer;
  }

  .play-disc {
    width: 68px;
    height: 68px;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.55);
    backdrop-filter: blur(6px);
    @include flex-center;
    transition: opacity 0.2s;

    &.playing {
      opacity: 0;
    }
  }

  .play-glyph {
    width: 26px;
    height: 26px;
    margin-left: 3px;
    background: #fff;
    mask: var(--icon-play) center/contain no-repeat;

    &.playing {
      margin-left: 0;
    }
  }

  .duration {
    position: absolute;
    left: 12px;
    bottom: 12px;
    height: 24px;
    padding: 0 9px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    background: rgba(0, 0, 0, 0.6);
    font: var(--weight-semibold) var(--text-xs) / 1 var(--font-mono);
    color: #fff;
  }

  .arrow {
    position: absolute;
    z-index: 3;
    top: calc(50% - 48px);
    transform: translateY(-50%);
    width: 44px;
    height: 44px;
    border-radius: 50%;
    @include flex-center;
    background: rgba(255, 255, 255, 0.1);
    cursor: pointer;
    transition: opacity 0.2s, background 0.15s;

    &:hover {
      background: rgba(255, 255, 255, 0.18);
    }

    &.prev {
      left: 16px;
    }

    &.next {
      right: 16px;
    }

    &.off {
      opacity: 0.3;
    }

    .cleared & {
      opacity: 0;
      pointer-events: none;
      transition-duration: $click-hide;
    }
  }

  .chevron {
    width: 20px;
    height: 20px;
    background: #fff;
    mask: var(--icon-chevron-right) center/contain no-repeat;

    .prev & {
      transform: rotate(180deg);
    }
  }

  .footer {
    position: relative;
    z-index: 2;
    margin-top: auto;
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-12);
    padding: var(--space-32) var(--space-16) var(--space-22);
    pointer-events: none;
  }

  .shade {
    position: absolute;
    inset: 0;
    z-index: -1;
    background: linear-gradient(rgba(4, 4, 8, 0), rgba(4, 4, 8, 0.78));
    transition: opacity 0.3s ease;

    .idle & {
      opacity: 0;
    }

    .cleared & {
      transition-duration: $click-hide;
    }
  }

  .caption,
  .bar {
    pointer-events: auto;
    transition: $chrome;

    .idle & {
      opacity: 0;
      transform: translateY(8px);
    }

    .cleared & {
      transition-duration: $click-hide;
    }
  }

  .caption {
    max-width: 640px;
    text-align: center;
    font: var(--weight-regular) var(--text-md) / 1.45 var(--font-sans);
    color: rgba(244, 244, 248, 0.86);
    text-wrap: pretty;
    overflow-wrap: anywhere;

    // a hidden caption's links aren't there to tap
    .idle & {
      pointer-events: none;
    }

    :global(a) {
      @include message-link($ink);
    }
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: var(--space-10);

    .idle & {
      pointer-events: none;
    }
  }

  .paging {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: var(--space-10);
    transition: opacity 0.3s ease;

    &.fades {
      .idle & {
        opacity: 0;
      }
    }

    .cleared & {
      opacity: 0;
      pointer-events: none;
      transition-duration: $click-hide;
    }
  }

  .dots {
    display: flex;
    gap: 6px;
  }

  .dot {
    width: 6px;
    height: 6px;
    border-radius: 3px;
    background: rgba(255, 255, 255, 0.3);
    cursor: pointer;
    transition: width 0.25s, background 0.25s;

    &.on {
      width: 18px;
      background: $ink;
    }
  }

  .counter {
    font: var(--weight-semibold) var(--text-xs) / 1 var(--font-mono);
    color: rgba(244, 244, 248, 0.62);
  }

  .pill {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    padding: var(--space-4);
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.08);
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08);
    outline: none;
  }

  .quick {
    width: 42px;
    height: 42px;
    border-radius: 50%;
    @include flex-center;
    font: 400 22px/1 var(--font-sans);
    cursor: pointer;
    transition: transform 0.12s, background 0.15s;

    &.on {
      background: color-mix(in oklch, var(--accent) 35%, transparent);
    }

    &:hover {
      transform: scale(1.15);
      background: rgba(255, 255, 255, 0.12);
    }
  }

  .rule {
    width: 1px;
    height: 22px;
    margin: 0 var(--space-4);
    background: rgba(255, 255, 255, 0.14);
  }

  .round {
    width: 42px;
    height: 42px;
    border-radius: 50%;
    @include flex-center;
    cursor: pointer;
    transition: opacity 0.2s;

    &:hover {
      background: rgba(255, 255, 255, 0.12);
    }

    &.off {
      opacity: 0.35;
    }
  }

  .percent {
    min-width: 50px;
    height: 42px;
    border-radius: 21px;
    @include flex-center;
    font: var(--weight-semibold) var(--text-xs) / 1 var(--font-mono);
    color: $ink;
    cursor: pointer;

    &:hover {
      background: rgba(255, 255, 255, 0.12);
    }
  }

  .picker-veil {
    position: absolute;
    inset: 0;
    z-index: 3;
    @include flex-center;
    background: rgba(0, 0, 0, 0.45);
    animation: oc-mv-in 0.16s ease-out;
  }

  .picker {
    width: 340px;
    max-width: calc(100cqw - 32px);
    height: 380px;
    max-height: calc(100cqh - 32px);
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    border-radius: var(--radius-lg);
    overflow: hidden;
    background: var(--surface-2);
    box-shadow: 0 24px 70px rgba(0, 0, 0, 0.6);
  }
</style>
