import type { TransitionConfig } from "svelte/transition";
import { backRelease } from "@openchat/ui/src/lib/edgeSwipe";
import type { StackChange } from "./tabStacks.svelte";

// The push stack's motion, iOS's (decided 2026-11-07, in place of 2026-11-06's "nothing under it
// moves"): going deeper, the new screen slides in from the inline end over the one under it, which
// moves 28% of the way out to the other side as it's covered (a tab's root with its tab bar, as
// one; the tab bar doesn't go down); going back, the top one slides off again and the one under it
// comes back. A push takes .34s and Back .24s (decided 2026-11-07: Back is a quick exit), both
// screens together on tokens.css's --ease-out, so they move fastest at the start either way. The
// top screen's is a transition here (pushIn, popOut); the one under it's is CSS (Shell's
// `.covered`, SignedOutStart's `.below`), timed by `underneathMs`. Mirrored in RTL. None with
// reduced motion.

/** A push: the screen coming in. */
export const PUSH_MS = 340;
/** A pop (Back): the screen sliding off. */
export const POP_MS = 240;

/**
 * The tab bar sliding down off the window as a tab's root hides it (the Chats tab's search), and
 * back up: on --ease-out, with the search's field lifting and settling (ChatSearch's
 * SEARCH_LEAVE_MS). None with reduced motion.
 */
export const TAB_BAR_HIDE_MS = 320;

/**
 * How long the screen under the top one takes to move out or back as the stack changes: with the
 * top one's push or pop; at once when nothing slides (another tab's stack, or nothing that shows).
 */
export function underneathMs(change: StackChange): number {
    switch (change) {
        case "pop":
            return POP_MS;
        case "push":
        case "replace":
            return PUSH_MS;
        case "same":
        case "switch":
            return 0;
    }
}

/** How far the screen under the top one sits out to the start side while covered (Shell's `.covered`). */
export const UNDERNEATH_SHIFT = 28;

/**
 * Where the top screen and the one under it sit while iOS's edge swipe drags the top one off
 * (`progress` 0–1 of the way back, edgeSwipe): the push motion run by the finger, the top one off
 * towards the inline end and the one under it back from UNDERNEATH_SHIFT% out. Mirrored in RTL.
 */
export function edgeBackTransforms(progress: number, rtl: boolean): { top: string; under: string } {
    const side = rtl ? -1 : 1;
    return {
        top: `translateX(${progress * 100 * side}%)`,
        under: `translateX(${-UNDERNEATH_SHIFT * (1 - progress) * side}%)`,
    };
}

/** How long the rest of an edge swipe takes once let go: the rest of POP_MS's way, back or not. */
export function edgeSettleMs(progress: number, back: boolean): number {
    return Math.round(POP_MS * (back ? 1 - progress : progress));
}

/** CSS's cubic-bezier(x1, y1, x2, y2) as an easing function: progress (0–1) to how far along. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
    const bezier = (a: number, b: number, s: number) =>
        3 * a * s * (1 - s) ** 2 + 3 * b * s ** 2 * (1 - s) + s ** 3;
    const slope = (a: number, b: number, s: number) =>
        3 * a * (1 - s) ** 2 + 6 * (b - a) * s * (1 - s) + 3 * (1 - b) * s ** 2;
    return (t) => {
        if (t <= 0) return 0;
        if (t >= 1) return 1;
        // the curve's parameter s at which x is t: Newton's method, then halving if it stalls
        let s = t;
        for (let i = 0; i < 8; i++) {
            const error = bezier(x1, x2, s) - t;
            if (Math.abs(error) < 1e-6) return bezier(y1, y2, s);
            const d = slope(x1, x2, s);
            if (Math.abs(d) < 1e-6) break;
            s -= error / d;
        }
        let low = 0;
        let high = 1;
        s = t;
        for (let i = 0; i < 30; i++) {
            const x = bezier(x1, x2, s);
            if (Math.abs(x - t) < 1e-6) break;
            if (x < t) low = s;
            else high = s;
            s = (low + high) / 2;
        }
        return bezier(y1, y2, s);
    };
}

/** tokens.css's --ease-out. */
export const easeOut = cubicBezier(0.2, 0.8, 0.2, 1);

function reducedMotion(): boolean {
    return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

function slide(
    node: Element,
    play: boolean,
    ms: number,
    easing: (t: number) => number,
): TransitionConfig {
    // from the inline end: the right in LTR, the left in RTL
    const side = getComputedStyle(node).direction === "rtl" ? -1 : 1;
    return {
        duration: play && !reducedMotion() ? ms : 0,
        easing,
        css: (t) => `transform: translateX(${(1 - t) * 100 * side}%)`,
    };
}

/** A screen pushed: in from the inline end, if `play`. */
export function pushIn(node: Element, { play }: { play: () => boolean }): TransitionConfig {
    return slide(node, play(), PUSH_MS, easeOut);
}

/**
 * A screen popped: out to the inline end in POP_MS, if `play`; otherwise it goes at once (one
 * replaced goes under the screen taking its place). An outro's value is 1 less the eased time, so
 * on --ease-out the screen is off fastest at first and slows as it goes, as a push comes in (the
 * curve turned round, as it was before 2026-11-07, started it slowly and sped it off at the end).
 */
export function popOut(node: Element, { play }: { play: () => boolean }): TransitionConfig {
    return slide(node, play(), POP_MS, easeOut);
}

export type EdgeRelease =
    | { kind: "back_now" }
    | { kind: "stay" }
    /** Something's open over the top screen: it closes and the screen stays. */
    | { kind: "close_overlay" }
    | { kind: "settle"; back: boolean; ms: number };

/**
 * What letting go of an edge swipe does (edgeSwipe's backRelease): `released` false for a
 * cancelled touch, which never goes back; `shown` the progress the screens were drawn at, or
 * undefined where nothing moved (reduced motion), where it goes back at once or does nothing.
 * Otherwise the screens settle the rest of the way, back or not (edgeSettleMs).
 *
 * With something open over the top screen (`overlayOpen`: a sheet, a menu, a photo full screen) a
 * swipe that would go back closes that and no screen moves, as Android's back has it (back.ts).
 */
export function edgeRelease(
    drag: {
        released: boolean;
        dx: number;
        width: number;
        velocity: number;
        rtl: boolean;
        overlayOpen: boolean;
    },
    shown: number | undefined,
): EdgeRelease {
    const back = drag.released && backRelease(drag.dx, drag.width, drag.velocity, drag.rtl);
    if (drag.overlayOpen) return back ? { kind: "close_overlay" } : { kind: "stay" };
    if (shown === undefined) return back ? { kind: "back_now" } : { kind: "stay" };
    return { kind: "settle", back, ms: edgeSettleMs(shown, back) };
}
