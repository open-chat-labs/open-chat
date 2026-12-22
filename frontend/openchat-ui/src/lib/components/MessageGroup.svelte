<!-- One sender's run of messages: avatar, name, then each message rendered by its kind.
     Message actions. Pointer: hover bar (3 recent reactions, 🙂, Reply/Edit, ⋯) + right-click. Keyboard: Shift+F10 / Menu key.
     Touch: long-press (onMessageMenu with touch:true → host shows focus mode). Swipe (touch, mouse drag, trackpad two-finger):
     toward start = onReply, toward end = onEdit (own text) / onSwipeLeft — rubber-banded past the threshold, accent + haptic there,
     mirrored in RTL (host: edit own / forward others'); not from the window's inline start edge, the back swipe's (edgeSwipe.ts). A message's `swipeLeft` puts the host's say on the left swipe (it then
     calls onSwipeLeft, and the right one replies). pos always carries el (the message node) and rect for the focus clone.
     A message's `menu` says whether it has a menu and hover bar (by default all but a deleted one); the bar offers reactions only
     with onReact / onReactPicker, and Reply / Edit only with onReply / onEdit.
     Native (design notes §3.3): `mirror` puts a sent run at the inline end with mirrored corners, `avatarSize` 28, and
     `swipeStyle="inset"` the native swipe (the hint in the freed space, armed at 60px), `hoverBar={false}` no hover bar,
     `pressVibration={false}` no vibration of its own on a long-press (the host plays its haptic as the menu opens), and
     `pressScale` the message easing down to 0.95 halfway through a touch hold (150ms), back on release or a move, and
     at full size as the menu opens (its copy plays the way back: MessageLongPressMenu; by hand, #10836). The host may set
     `--group-gap` (the avatar's gap), `--group-ring` (the avatar's ring), and the marked row's tint: `--message-mark`
     (its colour), `--message-mark-start` / `--message-mark-end` (how far it reaches past the message) and
     `--message-mark-radius`.
     By hand (2026-12-03): `botBadge`, the bot mark after the name, labelled by it; a message's `byline`, a line over it
     (a bot's reply: who used which command).
     A message of a kind the library doesn't draw (`kind: 'custom'`) is drawn by the host's `customContent` snippet for its
     `customKind`, given the message's index (by hand, 2026-11-25). `avatarBadge`, a small logo over the avatar's
     bottom end corner (a relayed message's platform, by hand, 2026-12-03). `roleMarks`, the sender's roles in the chat, a
     small picture each after the name (by hand, 2026-12-22, #11230). -->
<script lang="ts">
  import { useT } from '../i18n';
  import { onDestroy, tick, type ComponentProps, type Snippet } from 'svelte';
  import type { GroupMessage } from '../types';
  import Avatar from './Avatar.svelte';
  import ChatBubble from './ChatBubble.svelte';
  import DailyResultMessage from './DailyResultMessage.svelte';
  import { BAR_W, barBeside, barPlacement, overBubble, type BarPlacement } from '../hoverBar';
  import { atStartEdge } from '../edgeSwipe';
  import ReactionChips from './ReactionChips.svelte';
  import ReplyQuote from './ReplyQuote.svelte';
  import FileMessage from './FileMessage.svelte';
  import LinkPreview from './LinkPreview.svelte';
  import MediaMessage from './MediaMessage.svelte';
  import PollMessage from './PollMessage.svelte';
  import PrizeMessage from './PrizeMessage.svelte';
  import ProposalMessage from './ProposalMessage.svelte';
  import SwapOffer from './SwapOffer.svelte';
  import ThreadLink from './ThreadLink.svelte';
  import TransferMessage from './TransferMessage.svelte';
  import VoiceMessage from './VoiceMessage.svelte';
  import UserBadges from './UserBadges.svelte';
  import type { BadgeData } from '../userBadges';

  type Rect = { left: number; right: number; top: number; bottom: number; width: number; height: number };
  type SwipeAction = 'reply' | 'edit' | 'forward';

  export interface MessageMenuPos {
    el: HTMLElement | undefined;
    rect: Rect | null;
    point?: { x: number; y: number };
    anchor?: Rect | null;
    align?: 'start' | 'end';
    keyboard?: boolean;
    fromBar?: boolean;
    touch?: boolean;
  }

  interface Props {
    side?: 'received' | 'sent';
    senderName: string;
    color?: 'violet' | 'blue' | 'teal' | 'amber' | 'plum';
    /** The sender's picture over their colour (Avatar's `url`); the colour alone without it. */
    avatarUrl?: string;
    /** A small logo over the avatar's bottom end corner, named by `label` (a relayed message's platform). */
    avatarBadge?: { url: string; label: string };
    showAvatar?: boolean;
    showName?: boolean;
    /** The sender is a bot: the bot mark after the name, labelled by this (resource key or literal text). */
    botBadge?: string;
    /** The sender's roles in the chat (owner, admin …) after the name: a small picture each, named by `label` (resource key or
     *  literal text). */
    roleMarks?: { url: string; label: string }[];
    /** With showAvatar off, keeps the avatar's space, so a sender's run split over several groups lines up. */
    avatarSpace?: boolean;
    /** Whether the last message ends the sender's run (the bubble's last-in-group shape); off when the run carries on in the next group. */
    endsRun?: boolean;
    messages: GroupMessage[];
    onMessageMenu?: (index: number, pos: MessageMenuPos) => void;
    /** Index whose menu is open: hides its hover bar and marks ⋯ as expanded. */
    activeMenu?: number;
    /** Index tinted as the current menu / reply / edit target. */
    marked?: number;
    /** First three are offered on the hover bar. */
    recentReactions?: string[];
    onReact?: (index: number, emoji: string) => void;
    onReactPicker?: (index: number, pos: MessageMenuPos) => void;
    onReply?: (index: number, el?: HTMLElement) => void;
    /** Own text messages only. */
    onEdit?: (index: number, el?: HTMLElement) => void;
    onSwipeLeft?: (index: number) => void;
    /** A message's tip chip pressed (by the tip's `id`): the viewer tips again in its token (by hand, web 5b). */
    onTip?: (index: number, id: string) => void;
    /** What a reaction chip's popover says after who reacted ("reacted with :thumbs_up:"), got as it opens. */
    describeReaction?: (emoji: string) => Promise<string | undefined>;
    /** The sender's avatar or name was clicked (or pressed with Enter / Space); gets the element clicked. Plain text without it. */
    onSenderClick?: (el: HTMLElement) => void;
    /** Right-aligned sent messages (native): a sent run sits at the inline end, its bubbles' corners mirrored. */
    mirror?: boolean;
    /** GIFs at three quarters (native, by choice; MediaMessage's `compactGif`). */
    compactGifs?: boolean;
    /** The avatar's size (px). Native groups use 28. */
    avatarSize?: number;
    /**
     * How a swipe looks. gutter (web): the hint waits outside the row, armed past 150px, rubber-banded after.
     * inset (native, design notes §3.3): a 32px hint in the space the message frees, 4px in from the row's edge,
     * growing in as it's pulled; armed at 60px (accent, two bounces, a haptic), and it stops at 90px.
     */
    swipeStyle?: 'gutter' | 'inset';
    /** The hover bar for a pointer that hovers (web). Off on native (design notes §3.3): a long-press or a right click
     *  opens the message's menu there. */
    hoverBar?: boolean;
    /** A short vibration as a touch long-press opens the message's menu (web). Off where the host plays its own haptic
     *  as it opens the menu (native), so a long-press gives one. */
    pressVibration?: boolean;
    /** A touch hold's feedback (native): the message eases down to 0.95 halfway through the hold, and back on release
     *  or a move; at full size again as the menu opens. None under reduced motion. */
    pressScale?: boolean;
    /**
     * The host's own message kinds (by hand, 2026-11-25): a `kind: 'custom'` message is drawn by the snippet for its
     * `customKind`, given the message's index, full width in the column; one with no snippet shows its `fallback` in a
     * text bubble. The library stays out of what they are.
     */
    customContent?: Record<string, Snippet<[index: number]>>;
    /** The sender's badges after their name (groups and channels), as UserBadges medallions; null for none. */
    senderBadges?: BadgeData | null;
    /** The sender is the current user (the year celebration finds and pops their badges). */
    senderBadgesMine?: boolean;
  }

  let {
    side = 'received',
    senderName,
    color = 'violet',
    avatarUrl,
    avatarBadge,
    showAvatar = true,
    showName = true,
    botBadge = '',
    roleMarks = [],
    avatarSpace = false,
    endsRun = true,
    messages,
    onSenderClick,
    onMessageMenu,
    activeMenu = -1,
    marked = -1,
    recentReactions = [],
    onReact,
    onReactPicker,
    onReply,
    onEdit,
    onSwipeLeft,
    onTip,
    describeReaction,
    mirror = false,
    compactGifs = false,
    avatarSize = 34,
    swipeStyle = 'gutter',
    hoverBar = true,
    pressVibration = true,
    pressScale = false,
    customContent = {},
    senderBadges = null,
    senderBadgesMine = false,
  }: Props = $props();
  const t = useT();

  const inset = $derived(swipeStyle === 'inset');
  const mirrored = $derived(mirror && side === 'sent');
  const SWIPE_AT_GUTTER = 150;
  const SWIPE_AT_INSET = 60;
  const SWIPE_MAX = 400;
  const SWIPE_MAX_INSET = 90;
  // the inset hint: its gap from the row's edge
  const INSET_GAP = 4;

  const rows: HTMLDivElement[] = $state([]);
  const mores: HTMLSpanElement[] = $state([]);
  const emojis: HTMLSpanElement[] = $state([]);

  let hover = $state(-1);
  let bar = $state<BarPlacement>({ left: 8 });
  // the bar's width as last measured: a bar with fewer buttons than it can hold is shorter (lib/hoverBar)
  let barW = BAR_W;

  // gesture bookkeeping (never rendered)
  let touch = false;
  let pending: number | null = null;
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;
  let pressTimer: ReturnType<typeof setTimeout> | undefined;
  let shrinkTimer: ReturnType<typeof setTimeout> | undefined;
  // the row eased down by a touch hold (pressScale)
  let shrunk: HTMLElement | null = null;
  let wheelTimer: ReturnType<typeof setTimeout> | undefined;
  let pressFired = false;
  let justSwiped = 0;
  let gesture: { x: number; y: number; i: number; swiping: boolean; fromEdge: boolean; id: number; type: string } | null = null;
  let swipe: { i: number; d: number; past: boolean } | null = null;
  let wheel: { i: number; dx: number } | null = null;
  let group = $state<HTMLDivElement>();
  onDestroy(() => {
    clearTimeout(hoverTimer);
    clearTimeout(pressTimer);
    clearTimeout(wheelTimer);
    clearTimeout(shrinkTimer);
  });

  const quickReactions = $derived((recentReactions.length ? recentReactions : ['👍', '❤️', '😂']).slice(0, 3));
  const isText = (m: GroupMessage) => !m.kind || m.kind === 'text';
  const menuable = (m: GroupMessage) => !!onMessageMenu && (m.menu ?? !m.deleted);
  const barred = (m: GroupMessage) => hoverBar && menuable(m);

  function senderKey(e: KeyboardEvent & { currentTarget: HTMLElement }) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    onSenderClick?.(e.currentTarget);
  }

  function rectOf(el: Element | null | undefined): Rect | null {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
  }

  function pos(i: number, extra: Partial<MessageMenuPos> = {}): MessageMenuPos {
    return { el: rows[i], rect: rectOf(rows[i]), ...extra };
  }

  function openMenu(i: number, extra: Partial<MessageMenuPos>) {
    onMessageMenu?.(i, pos(i, extra));
  }

  // the visual bubble inside a full-width row: descend while the element spans the row, stop at the first narrower one
  function bubbleOf(wrap: HTMLElement | undefined) {
    if (!wrap) return null;
    const W = wrap.getBoundingClientRect();
    let el: Element | null | undefined = [...wrap.children].find(
      (c) => !c.hasAttribute('data-msg-acts') && !c.hasAttribute('data-swipe-hint') && !c.hasAttribute('data-swipe-hint-end') && !c.hasAttribute('data-msg-mark'),
    );
    for (let n = 0; el && n < 8; n++) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.width < W.width - 1) return { left: r.left - W.left, top: r.top - W.top, width: r.width, height: r.height };
      el = el.firstElementChild;
    }
    return { left: 0, top: 0, width: W.width, height: W.height };
  }

  // a deleted message's placeholder, and a revealed one, have their bar beside them (lib/hoverBar), clear of the
  // bubble and its popover
  const besideBar = (m: GroupMessage) => barBeside(m);

  async function showBar(i: number) {
    const place = () => {
      const b = bubbleOf(rows[i]);
      const m = messages[i];
      bar = b && m ? barPlacement(b, rows[i].getBoundingClientRect().width, besideBar(m), mirrored, barW) : { left: 8 };
    };
    place();
    hover = i;
    // placed again at its measured width once it's laid out, before it's painted
    await tick();
    const el = hover === i ? rows[i]?.querySelector<HTMLElement>('[data-msg-acts]') : null;
    if (el && el.offsetWidth !== barW) {
      barW = el.offsetWidth;
      place();
    }
  }

  // own text: right = edit, left = reply · everything else: right = reply, left = forward;
  // with the host's `swipeLeft`: right = reply, left = what it says (through onSwipeLeft)
  function swipeMap(m: GroupMessage): { right: SwipeAction; left: SwipeAction } {
    if (m.swipeLeft) return { right: 'reply', left: m.swipeLeft };
    return side === 'sent' && isText(m) && !!onEdit ? { right: 'edit', left: 'reply' } : { right: 'reply', left: 'forward' };
  }

  function swipeAllowed(m: GroupMessage) {
    const map = swipeMap(m);
    const has = (a: SwipeAction) => (a === 'edit' ? !!onEdit : a === 'reply' ? !!onReply : !!onSwipeLeft);
    return { right: has(map.right), left: m.swipeLeft ? !!onSwipeLeft : has(map.left) };
  }

  // the run's avatar and name, which go with its first message when that's swiped
  function head(i: number): HTMLElement[] {
    return i === 0 && group ? [...group.querySelectorAll<HTMLElement>('[data-group-head]')] : [];
  }

  // swipe: logical dx (+ = toward the reply side; flips for RTL), free up to the threshold then rubber-banded
  function swipeTo(i: number, raw: number, m: GroupMessage) {
    const el = rows[i];
    if (!el) return;
    const rtl = getComputedStyle(el).direction === 'rtl';
    const ok = swipeAllowed(m);
    let d = rtl ? -raw : raw;
    if ((d > 0 && !ok.right) || (d < 0 && !ok.left)) d = 0;
    const a = Math.abs(d);
    const at = inset ? SWIPE_AT_INSET : SWIPE_AT_GUTTER;
    d = Math.sign(d) * (inset ? Math.min(a, SWIPE_MAX_INSET) : a <= at ? a : Math.min(SWIPE_MAX, at + (a - at) * 0.6));
    const g = swipe && swipe.i === i ? swipe : (swipe = { i, d: 0, past: false });
    g.d = d;
    for (const n of [el, ...head(i)]) {
      n.style.transition = 'none';
      n.style.transform = `translateX(${rtl ? -d : d}px)`;
    }
    const past = Math.abs(d) >= at;
    const crossed = past && !g.past;
    if (crossed) navigator.vibrate?.(10);
    g.past = past;
    const paint = (h: HTMLElement | null, on: boolean, amount: number) => {
      if (!h) return;
      h.style.display = on ? 'flex' : 'none';
      const p = Math.min(1, amount / at);
      h.style.opacity = String(p);
      if (inset) {
        // in the space the message frees: the hint moves with the row, so it's set back by as far as the row has gone
        if (h.hasAttribute('data-swipe-hint')) h.style.insetInlineStart = `${INSET_GAP - amount - leadOf(el)}px`;
        else h.style.insetInlineEnd = `${INSET_GAP - amount - trailOf(el)}px`;
        h.style.transform = `scale(${0.6 + 0.4 * p})`;
        if (crossed && on && !reducedMotion())
          h.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.22)' }, { transform: 'scale(0.94)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], {
            duration: 560,
            easing: 'ease-out',
          });
      } else {
        h.style.transform = past && on ? 'scale(1.3)' : 'scale(1)';
        if (crossed && on)
          h.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.55)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1.38)' }, { transform: 'scale(1.3)' }], {
            duration: 420,
            easing: 'ease-out',
          });
      }
      h.style.background = past && on ? 'var(--accent)' : 'var(--overlay-2)';
      const icon = h.firstElementChild as HTMLElement | null;
      if (icon) icon.style.background = past && on ? 'var(--on-accent)' : 'var(--ink)';
    };
    paint(el.querySelector('[data-swipe-hint]'), d > 0, Math.max(0, d));
    paint(el.querySelector('[data-swipe-hint-end]'), d < 0, Math.max(0, -d));
  }

  // how far a message's row starts in from the group's start edge (the avatar's column), and ends in from its end
  // edge, untransformed: the inset hint sits that much further out, at the group's edge
  function leadOf(el: HTMLElement): number {
    if (!group) return 0;
    const rtl = getComputedStyle(el).direction === 'rtl';
    return rtl ? group.clientWidth - el.offsetLeft - el.offsetWidth : el.offsetLeft;
  }

  function trailOf(el: HTMLElement): number {
    if (!group) return 0;
    const rtl = getComputedStyle(el).direction === 'rtl';
    return rtl ? el.offsetLeft : group.clientWidth - el.offsetLeft - el.offsetWidth;
  }

  function reducedMotion(): boolean {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }

  function swipeEnd(i: number, m: GroupMessage) {
    const el = rows[i];
    const g = swipe && swipe.i === i ? swipe : null;
    swipe = null;
    if (el) {
      for (const n of [el, ...head(i)]) {
        n.style.transition = 'transform .22s cubic-bezier(.2,.8,.3,1.2)';
        n.style.transform = '';
      }
      el.querySelectorAll<HTMLElement>('[data-swipe-hint],[data-swipe-hint-end]').forEach((n) => {
        n.style.opacity = '0';
        n.style.display = 'none';
        n.style.transform = 'scale(1)';
        n.style.insetInlineStart = '';
        n.style.insetInlineEnd = '';
      });
    }
    if (!g || Math.abs(g.d) < (inset ? SWIPE_AT_INSET : SWIPE_AT_GUTTER)) return;
    if (g.d < 0 && m.swipeLeft) return onSwipeLeft?.(i);
    const act = g.d > 0 ? swipeMap(m).right : swipeMap(m).left;
    if (act === 'edit') onEdit?.(i, el);
    else if (act === 'reply') onReply?.(i, el);
    else onSwipeLeft?.(i);
  }

  function primary(i: number, m: GroupMessage) {
    hover = -1;
    if (side === 'sent' && isText(m) && onEdit) onEdit(i, rows[i]);
    else onReply?.(i, rows[i]);
  }

  const onKeys = (fn: () => void) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fn();
    }
  };

  function reactPicker(i: number) {
    const bar = emojis[i]?.closest('[data-msg-acts]');
    onReactPicker?.(i, pos(i, { anchor: rectOf(bar ?? emojis[i]), align: 'end' }));
  }

  // the bar belongs to the bubble: show it only while the cursor is over the bubble (or the bar itself)
  function mouseMove(e: MouseEvent, i: number, m: GroupMessage) {
    if (!barred(m) || touch) return;
    const target = e.target as Element;
    let over = !!target.closest?.('[data-msg-acts]');
    if (!over) {
      const w = rows[i], b = bubbleOf(w);
      if (w && b) {
        const x = e.clientX - w.getBoundingClientRect().left;
        over = overBubble(x, b, besideBar(m), mirrored, barW);
      }
    }
    if (over && hover !== i) {
      // short intent delay so the bar doesn't flicker while the cursor passes over the chat
      if (pending !== i) {
        clearTimeout(hoverTimer);
        pending = i;
        hoverTimer = setTimeout(() => {
          pending = null;
          void showBar(i);
        }, 350);
      }
    } else if (!over) {
      if (pending === i) {
        clearTimeout(hoverTimer);
        pending = null;
      }
      if (hover === i) hover = -1;
    }
  }

  function leave(i: number) {
    if (pending === i) {
      clearTimeout(hoverTimer);
      pending = null;
    }
    if (hover === i) hover = -1;
  }

  function contextMenu(e: MouseEvent, i: number, m: GroupMessage) {
    if (!menuable(m)) return;
    if ((e.target as Element).closest?.('a,input,textarea')) return;
    e.preventDefault();
    if (pressFired) {
      pressFired = false;
      return;
    }
    // the platform's own long-press can come first
    unshrink(false);
    openMenu(i, { point: { x: e.clientX, y: e.clientY } });
  }

  function keyDown(e: KeyboardEvent, i: number, m: GroupMessage) {
    if (!menuable(m)) return;
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      e.preventDefault();
      openMenu(i, { anchor: rectOf(rows[i]), align: side === 'sent' ? 'end' : 'start', keyboard: true });
    }
  }

  // a touch hold's feedback (pressScale, as the old mobile tree's long-press): halfway through the hold the row eases
  // down to 0.95 (150ms ease-out)
  const PRESS_MS = 500;
  const PRESS_SCALE_MS = 150;

  function shrinkAfter(i: number) {
    clearTimeout(shrinkTimer);
    if (!pressScale || reducedMotion()) return;
    shrinkTimer = setTimeout(() => {
      const el = rows[i];
      if (!el) return;
      shrunk = el;
      el.style.transition = `scale ${PRESS_SCALE_MS}ms ease-out`;
      el.style.scale = '0.95';
    }, PRESS_MS / 2);
  }

  // back to full size: eased on a release or a move; at once as the menu opens, so it measures and copies the message
  // at its size (the copy plays the way back)
  function unshrink(eased: boolean) {
    clearTimeout(shrinkTimer);
    const el = shrunk;
    shrunk = null;
    if (!el) return;
    el.style.transition = eased ? `scale ${PRESS_SCALE_MS}ms ease-out` : 'none';
    el.style.scale = '';
  }

  function pointerDown(e: PointerEvent, i: number, m: GroupMessage) {
    touch = e.pointerType === 'touch';
    if (!menuable(m)) return;
    if (e.pointerType === 'mouse' && (e.button !== 0 || (e.target as Element).closest?.('a,button,input,textarea,[role=button],[data-msg-acts],[role=slider]'))) return;
    // a touch drag from the window's inline start edge is the back swipe (edgeSwipe.ts), not the message's: a hold
    // there still opens its menu
    const fromEdge = touch && atStartEdge(e.clientX, window.innerWidth, getComputedStyle(rows[i]).direction === 'rtl');
    gesture = { x: e.clientX, y: e.clientY, i, swiping: false, fromEdge, id: e.pointerId, type: e.pointerType };
    clearTimeout(pressTimer);
    unshrink(false);
    if (touch) {
      shrinkAfter(i);
      pressTimer = setTimeout(() => {
        if (!gesture || gesture.swiping) return;
        pressFired = true;
        if (pressVibration) navigator.vibrate?.(8);
        unshrink(false);
        openMenu(i, { touch: true });
        gesture = null;
      }, PRESS_MS);
    }
  }

  function pointerMove(e: PointerEvent, i: number, m: GroupMessage) {
    const g = gesture;
    if (!g || g.i !== i || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.swiping) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        clearTimeout(pressTimer);
        unshrink(true);
        gesture = null;
        return;
      }
      if (!(Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy))) return;
      if (g.fromEdge) {
        clearTimeout(pressTimer);
        unshrink(true);
        gesture = null;
        return;
      }
      g.swiping = true;
      clearTimeout(pressTimer);
      unshrink(false);
      hover = -1;
      try {
        rows[i].setPointerCapture(e.pointerId);
      } catch {
        // the pointer is already gone (released or cancelled): nothing to capture
      }
      window.getSelection?.()?.removeAllRanges();
    }
    e.preventDefault();
    swipeTo(i, dx, m);
  }

  function pointerUp(i: number, m: GroupMessage) {
    clearTimeout(pressTimer);
    unshrink(true);
    const g = gesture;
    gesture = null;
    if (!g || g.i !== i || !g.swiping) return;
    if (g.type === 'mouse') justSwiped = Date.now();
    swipeEnd(i, m);
  }

  // trackpad: two-finger horizontal scroll drives the same swipe; ends ~140ms after the last wheel event
  function onWheel(e: WheelEvent, i: number, m: GroupMessage) {
    if (!menuable(m) || Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 1) return;
    const w = wheel && wheel.i === i ? wheel : (wheel = { i, dx: 0 });
    w.dx -= e.deltaX;
    swipeTo(i, w.dx, m);
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => {
      wheel = null;
      swipeEnd(i, m);
    }, 140);
  }

  // a mouse drag that swiped must not also click whatever it ended over
  function clickCapture(e: MouseEvent) {
    if (justSwiped && Date.now() - justSwiped < 300) {
      e.stopPropagation();
      e.preventDefault();
      justSwiped = 0;
    }
  }
</script>

{#snippet badge()}{#if avatarBadge}<img class="avatar-badge" src={avatarBadge.url} alt={avatarBadge.label} title={avatarBadge.label} draggable="false" />{/if}{/snippet}

<div class="group" class:raised={hover >= 0} class:mirrored class:inset bind:this={group} style:--group-avatar="{avatarSize}px">
  {#if showAvatar}
    {#if onSenderClick}
      <span class="avatar sender" data-group-head onclick={(e) => onSenderClick(e.currentTarget)} onkeydown={(e) => senderKey(e)} role="button" tabindex="0" aria-label={senderName}
        ><Avatar size={avatarSize} {color} url={avatarUrl} online={false} />{@render badge()}</span
      >
    {:else}
      <span class="avatar" data-group-head><Avatar size={avatarSize} {color} url={avatarUrl} online={false} />{@render badge()}</span>
    {/if}
  {:else if avatarSpace}
    <span class="avatar-space" aria-hidden="true"></span>
  {/if}
  <div class="column">
    {#if showName}
      {#if onSenderClick}
        <span class="name-row"><span class="name sender" class:badged={botBadge} data-group-head onclick={(e) => onSenderClick(e.currentTarget)} onkeydown={(e) => senderKey(e)} role="button" tabindex="0"><span class="name-text">{senderName}</span>{@render botMark()}</span>{@render senderMarks()}</span>
      {:else}
        <span class="name-row"><span class="name" class:badged={botBadge} data-group-head><span class="name-text">{senderName}</span>{@render botMark()}</span>{@render senderMarks()}</span>
      {/if}
    {/if}
    {#each messages as m, i (m.id ?? i)}
      {@const last = i === messages.length - 1 && endsRun}
      {@const map = swipeMap(m)}
      {@const mine = (m.reactions ?? []).filter((r) => r.mine).map((r) => r.emoji)}
      {@const canEdit = side === 'sent' && isText(m) && !!onEdit}
      {@const canReply = !!onReply}
      <div
        class="message"
        class:marked={marked === i}
        bind:this={rows[i]}
        data-msg={m.id ?? ''}
        onmousemove={(e) => mouseMove(e, i, m)}
        onmouseleave={() => leave(i)}
        onfocusin={() => barred(m) && !touch && hover !== i && void showBar(i)}
        onfocusout={(e) => !rows[i]?.contains(e.relatedTarget as Node | null) && hover === i && (hover = -1)}
        oncontextmenu={(e) => contextMenu(e, i, m)}
        onkeydown={(e) => keyDown(e, i, m)}
        onpointerdown={(e) => pointerDown(e, i, m)}
        onpointermove={(e) => pointerMove(e, i, m)}
        onpointerup={() => pointerUp(i, m)}
        onpointercancel={() => pointerUp(i, m)}
        onwheel={(e) => onWheel(e, i, m)}
        onclickcapture={clickCapture}
        draggable="false"
        ondragstart={(e) => e.preventDefault()}
        role="group"
      >
        <span class="mark" aria-hidden="true" data-msg-mark=""></span>
        <span class="hint start" class:past-avatar={i === 0 && showAvatar} aria-hidden="true" data-swipe-hint=""><span class="hint-icon" style:mask="var(--icon-{map.right}) center/contain no-repeat"></span></span>
        <span class="hint end" aria-hidden="true" data-swipe-hint-end=""><span class="hint-icon" style:mask="var(--icon-{map.left}) center/contain no-repeat"></span></span>
        {#if m.byline}
          <span class="byline">{t(m.byline)}</span>
        {/if}
        {#if m.kind === 'voice'}
          <VoiceMessage {...m} {side} lastInGroup={last} mirror={mirrored} />
        {:else if m.kind === 'image' || m.kind === 'album' || m.kind === 'video' || m.kind === 'gif'}
          <MediaMessage {...m} {side} lastInGroup={last} mirror={mirrored} compactGif={compactGifs} />
        {:else if m.kind === 'file'}
          <FileMessage {...m} {side} lastInGroup={last} mirror={mirrored} />
        {:else if m.kind === 'link'}
          <LinkPreview {...m} {side} lastInGroup={last} mirror={mirrored} />
        {:else if m.kind === 'transfer'}
          <TransferMessage {...m} {side} lastInGroup={last} mirror={mirrored} />
        {:else if m.kind === 'swap'}
          <SwapOffer {...m} {side} lastInGroup={last} mirror={mirrored} />
        {:else if m.kind === 'poll'}
          <PollMessage {...m} {side} lastInGroup={last} mirror={mirrored} />
        {:else if m.kind === 'prize'}
          <PrizeMessage {...m} {side} lastInGroup={last} mirror={mirrored} />
        {:else if m.kind === 'proposal'}
          <ProposalMessage {...m} lastInGroup={last} />
        {:else if m.kind === 'daily_result'}
          <DailyResultMessage {...m} {side} lastInGroup={last} mirror={mirrored} />
        {:else if m.kind === 'custom'}
          {@const draw = customContent[m.customKind]}
          {#if draw}
            <div class="custom" data-custom-kind={m.customKind}>
              {#if m.quoteName}<ReplyQuote name={m.quoteName} text={m.quoteText} thumb={m.quoteThumb} sent={side === 'sent'} onOpen={m.onQuote} />{/if}
              {@render draw(i)}
            </div>
          {:else}
            <ChatBubble text={m.fallback ?? ''} time={m.time} quoteName={m.quoteName} quoteText={m.quoteText} quoteThumb={m.quoteThumb} onQuote={m.onQuote} {side} lastInGroup={last} mirror={mirrored} />
          {/if}
        {:else if !m.kind || m.kind === 'text'}
          <ChatBubble {...(m as ComponentProps<typeof ChatBubble>)} {side} lastInGroup={last} mirror={mirrored} onToggleReaction={onReact ? (c) => onReact(i, c) : undefined} onTip={onTip ? (id) => onTip(i, id) : undefined} onDescribeReaction={describeReaction} />
        {/if}
        <!-- every other kind's reactions and thread, under it as under a text bubble (ChatBubble draws its own) -->
        {#if m.kind && m.kind !== 'text' && (m.reactions?.length || m.tips?.length)}
          <ReactionChips reactions={m.reactions ?? []} tips={m.tips} mirror={mirrored} onToggle={onReact ? (c) => onReact(i, c) : undefined} onTip={onTip ? (id) => onTip(i, id) : undefined} onDescribe={describeReaction} />
        {/if}
        {#if m.kind && m.kind !== 'text' && (m.threadCount ?? 0) > 0}
          <ThreadLink
            count={m.threadCount ?? 0}
            lastAt={m.threadLastAt}
            faces={m.threadFaces}
            newCount={m.threadNew}
            active={m.threadActive}
            mirror={mirrored}
            onOpen={m.onOpenThread}
          />
        {/if}
        {#if barred(m) && hover === i && !touch && activeMenu !== i}
          <span
            class="bar"
            class:beside={bar.top !== undefined}
            style:left={bar.left === undefined ? undefined : `${bar.left}px`}
            style:right={bar.right === undefined ? undefined : `${bar.right}px`}
            style:top={bar.top === undefined ? undefined : `${bar.top}px`}
            data-msg-acts="" role="toolbar" aria-label={t('ui.messageGroup.actions')}>
            {#each onReact ? quickReactions : [] as c}
              {@const on = mine.includes(c)}
              <span
                class="quick"
                class:on
                onclick={() => onReact?.(i, c)}
                onkeydown={onKeys(() => onReact?.(i, c))}
                role="button"
                tabindex="0"
                aria-label={t(on ? 'ui.messageGroup.removeReaction' : 'ui.messageGroup.react', { emoji: c })}
                aria-pressed={on}>{c}</span
              >
            {/each}
            {#if onReactPicker}
              <span
                class="tool"
                bind:this={emojis[i]}
                onclick={(e) => {
                  e.stopPropagation();
                  reactPicker(i);
                }}
                onkeydown={onKeys(() => reactPicker(i))}
                role="button"
                tabindex="0"
                aria-label={t('ui.messageGroup.moreReactions')}
                aria-haspopup="dialog"
                data-tip={t('ui.messageGroup.reactTip')}><span class="tool-icon" style:mask="var(--icon-emoji) center/contain no-repeat"></span></span
              >
            {/if}
            {#if onReact || onReactPicker}
              <span class="divider"></span>
            {/if}
            {#if canEdit || canReply}
              <span
                class="tool"
                onclick={() => primary(i, m)}
                onkeydown={onKeys(() => primary(i, m))}
                role="button"
                tabindex="0"
                aria-label={t(canEdit ? 'ui.common.edit' : 'ui.common.reply')}
                data-tip={t(canEdit ? 'ui.common.edit' : 'ui.common.reply')}><span class="tool-icon" style:mask="var(--icon-{canEdit ? 'edit' : 'reply'}) center/contain no-repeat"></span></span
              >
            {/if}
            {#if m.barNote}
              <!-- informational, not a button: plain text in the toolbar, read with it -->
              <span class="note">{t(m.barNote)}</span>
            {/if}
            <span
              class="tool"
              class:active={activeMenu === i}
              bind:this={mores[i]}
              onclick={(e) => {
                e.stopPropagation();
                if (activeMenu !== i) openMenu(i, { anchor: rectOf(mores[i]), align: 'end', fromBar: true });
              }}
              onkeydown={onKeys(() => openMenu(i, { anchor: rectOf(mores[i]), align: 'end', keyboard: true, fromBar: true }))}
              aria-label={t('ui.messageGroup.moreActions')}
              aria-haspopup="menu"
              aria-expanded={activeMenu === i}
              role="button"
              tabindex="0"
              data-tip={t('ui.common.more')}><span class="tool-icon" style:mask="var(--icon-more) center/contain no-repeat"></span></span
            >
          </span>
        {/if}
      </div>
    {/each}
  </div>
</div>

<!-- the bot mark after a bot's name -->
{#snippet senderMarks()}{#each roleMarks as r (r.url)}<img class="role-mark" src={r.url} alt={t(r.label)} title={t(r.label)} draggable="false" />{/each}{#if senderBadges}<span class="sender-badges"><UserBadges {...senderBadges} mine={senderBadgesMine} /></span>{/if}{/snippet}

{#snippet botMark()}{#if botBadge}<span class="bot-badge" role="img" aria-label={t(botBadge)} title={t(botBadge)}></span>{/if}{/snippet}

<style lang="scss">
  @use '../styles/mixins' as *;

  .group {
    position: relative;
    z-index: 0;

    /* a message's hover bar sits over the message before it, which a chat list laid out newest
       first (column-reverse: VirtualChatList) puts after it in the document, in its own group's
       stacking context: the group showing a bar comes forward so nothing paints over it */
    &.raised {
      z-index: 1;
    }

    /* a message's open popover (a deleted placeholder's, ChatBubble) reaches over its neighbours, before or after it
       in the document: its group comes forward past a raised group's hover bar and a host's sticky date pill
       (z-index 1 and 2 over the list), staying under dialogs and toasts (2026-11-20) */
    &:has(:global([data-oc-popover-open])) {
      z-index: 3;
    }
    width: 100%;
    box-sizing: border-box;
    display: flex;
    gap: var(--group-gap, var(--space-10));
    align-items: flex-start;
    flex-direction: row;
  }

  .avatar {
    position: relative;
    z-index: 1;
    flex: none;
    width: var(--group-avatar);
    height: var(--group-avatar);
    display: grid;
    place-items: center;
    overflow: visible;
    border-radius: 50%;
    box-shadow: 0 0 0 4px var(--group-ring, var(--surface-1));
  }

  .avatar-badge {
    position: absolute;
    inset-inline-end: -3px;
    bottom: -3px;
    width: 40%;
    height: 40%;
    border-radius: 50%;
    background: var(--surface-1);
    box-shadow: 0 0 0 2px var(--group-ring, var(--surface-1));
    object-fit: contain;
  }

  .avatar-space {
    flex: none;
    width: var(--group-avatar);
  }

  .column {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    align-items: stretch;
    text-align: start;
  }

  .name-row {
    align-self: flex-start;
    max-width: 100%;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--space-4);

    .name {
      min-width: 0;
    }
  }

  .role-mark {
    flex: none;
    width: 14px;
    height: 13px;
  }

  .sender-badges {
    flex: none;
    display: inline-flex;
  }

  .name {
    /* only the name is its hit target (the column would stretch it across the chat): at the
       inline start, as wide as it is, truncated past the column */
    align-self: flex-start;
    max-width: 100%;
    min-width: 0;
    box-sizing: border-box;
    padding: 0 var(--space-4);
    font: var(--weight-semibold) var(--text-sm) / 1 var(--font-sans);
    color: var(--ink-3);

    &.sender:hover {
      text-decoration: underline;
    }

    &.badged {
      display: flex;
      align-items: center;
      gap: var(--space-4);
    }
  }

  .bot-badge {
    @include icon(bot, 14px, var(--accent));
  }

  /* a line over a message (a bot's reply: who used which command) */
  .byline {
    @include truncate;
    padding: 0 var(--space-4) var(--space-4);
    font: var(--weight-regular) var(--text-xs) / 1.3 var(--font-sans);
    color: var(--ink-3);
  }

  /* the name's text, truncated in its own box, so the room its glyphs need (glyph-room) reaches past the name's
     box without growing it: the hit target, focus ring and the rect a profile popover anchors to stay the name's
     line; the room takes no pointer events, so clicks just outside the name don't land on it */
  .name-text {
    display: block;
    @include truncate;
    @include glyph-room;
    pointer-events: none;
  }

  .sender {
    cursor: pointer;
  }

  /* the host's own kind: as wide as the column allows, up to a card's width */
  .custom {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    min-width: 0;
    max-width: 560px;
  }

  .message {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    border-radius: var(--radius-lg);
    -webkit-touch-callout: none;
    touch-action: pan-y;
    z-index: auto;

    &.marked {
      z-index: 0;
    }
  }

  /* row tint while this message is the menu / reply / edit target */
  .mark {
    position: absolute;
    top: -5px;
    bottom: -5px;
    inset-inline-start: var(--message-mark-start, -64px);
    inset-inline-end: var(--message-mark-end, -24px);
    z-index: -1;
    border-radius: var(--message-mark-radius, 0);
    background: var(--message-mark, color-mix(in oklch, var(--ink) 2.5%, transparent));
    opacity: 0;
    transition: opacity 0.2s ease-out;
    pointer-events: none;

    .marked & {
      opacity: 1;
    }
  }

  /* swipe hints: shown and painted from script while a swipe is in progress */
  .hint {
    position: absolute;
    top: 50%;
    transition:
      transform 0.14s ease-out,
      background 0.14s;
    width: 26px;
    height: 26px;
    margin-top: -13px;
    border-radius: 50%;
    background: var(--overlay-2);
    display: none;
    align-items: center;
    justify-content: center;
    opacity: 0;
    pointer-events: none;

    &.start {
      inset-inline-start: -48px;
    }

    /* the first message takes the avatar along, so its hint shows past it */
    &.start.past-avatar {
      inset-inline-start: calc(-48px - var(--group-avatar) - var(--group-gap, var(--space-10)));
    }

    &.end {
      inset-inline-end: -34px;
    }
  }

  .hint-icon {
    width: 14px;
    height: 14px;
    background: var(--ink);
  }

  /* the inset swipe (native): a larger hint in the space the message frees, placed from script */
  .inset .hint {
    width: 32px;
    height: 32px;
    margin-top: -16px;
    transition: background 0.15s;
  }

  .inset .hint-icon {
    width: 16px;
    height: 16px;
  }

  /* right-aligned sent messages: every kind sits at the inline end (text and voice bubbles align themselves) */
  .mirrored .message {
    justify-items: end;
  }

  .mirrored .name {
    align-self: flex-end;
  }

  .bar {
    position: absolute;
    top: -26px;
    z-index: 3;
    animation: ocActsIn 0.16s ease-out;
    display: flex;
    align-items: center;
    gap: 2px;
    height: 34px;
    padding: 0 3px;
    border-radius: 17px;
    background: var(--surface-3);
    box-shadow:
      inset 0 0 0 1px var(--line-2),
      0 8px 20px rgba(0, 0, 0, 0.4);

    /* beside a deleted placeholder (lib/hoverBar): flat, in the page beside the bubble rather than floating over it,
       its 1px line ring alone (2026-11-20) */
    &.beside {
      box-shadow: inset 0 0 0 1px var(--line-2);
    }
  }

  /* a short note before the ⋯ (a revealed message's "Deleted"): muted, in the bar's own type */
  .note {
    padding: 0 var(--space-6) 0 var(--space-8);
    font: var(--weight-medium) var(--text-xs) / 1 var(--font-sans);
    color: var(--ink-3);
    white-space: nowrap;
    user-select: none;
  }

  .quick,
  .tool {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    @include flex-center;
    cursor: pointer;
  }

  .quick {
    font-size: 16px;
    line-height: 1;
    user-select: none;
    background: transparent;
    transition: transform 0.12s;

    &.on {
      background: var(--accent-soft);
    }

    &:hover {
      background: var(--overlay-2);
      transform: scale(1.14);
    }
  }

  .tool {
    background: transparent;
    color: var(--ink-2);

    &.active {
      background: var(--overlay-2);
    }

    &:hover {
      background: var(--overlay-2);
      color: var(--ink);
    }
  }

  .quick:focus-visible,
  .tool:focus-visible {
    @include focus-ring;
  }

  .tool-icon {
    width: 15px;
    height: 15px;
    background: currentColor;
  }

  .divider {
    width: 1px;
    height: 16px;
    margin: 0 3px;
    background: var(--line-2);
  }
</style>
