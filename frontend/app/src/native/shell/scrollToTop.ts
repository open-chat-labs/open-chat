import { easeOut } from "./motion";

// A list scrolled back to its top, by a tap on the tab that's showing (Shell's selectTab). It moves
// a frame at a time rather than with scrollTo's "smooth", which any other scrollTo on the element
// stops: the library's VirtualList makes one each time a row above comes into view (it puts right a
// height it had guessed), so a smooth scroll ended after a row or so.

/** How long the way to the top takes. */
export const TO_TOP_MS = 400;
/**
 * The most of the way that's shown moving, in heights of the list: from further down it starts
 * here, or each frame would pass more rows than a virtual list has drawn, and show none.
 */
export const TO_TOP_SCREENS = 2;
// How long it may take to come to rest at the top after that: the list can still put a height
// right there, and a fling can still be moving it
const SETTLE_MS = 1000;
// it's at rest once it was still at the top this many frames in a row
const RESTED_FRAMES = 3;

/** Where the list is `elapsed` ms into the way up from `from`. */
export function toTopAt(from: number, elapsed: number, duration: number): number {
    return duration <= 0 ? 0 : from * (1 - easeOut(elapsed / duration));
}

/**
 * Scrolls `el` to its top, at once with reduced motion. A touch, a click or the wheel on it stops
 * that, as does the function returned.
 */
export function scrollToTop(el: HTMLElement, reducedMotion: boolean): () => void {
    const duration = reducedMotion ? 0 : TO_TOP_MS;
    const from = Math.min(el.scrollTop, el.clientHeight * TO_TOP_SCREENS);
    let start: number | undefined;
    let rested = 0;
    let frame = requestAnimationFrame(step);
    el.addEventListener("pointerdown", stop, { passive: true });
    el.addEventListener("wheel", stop, { passive: true });
    return stop;

    function step(now: number) {
        start ??= now;
        const elapsed = now - start;
        const to = toTopAt(from, elapsed, duration);
        // counted before it's put back there, so it's what the list or a fling left it at
        rested = to === 0 && el.scrollTop <= 0 ? rested + 1 : 0;
        if (rested === RESTED_FRAMES || !el.isConnected) {
            stop();
            return;
        }
        el.scrollTo({ top: to, behavior: "instant" });
        if (elapsed > duration + SETTLE_MS) {
            stop();
            return;
        }
        frame = requestAnimationFrame(step);
    }

    function stop() {
        cancelAnimationFrame(frame);
        el.removeEventListener("pointerdown", stop);
        el.removeEventListener("wheel", stop);
    }
}
