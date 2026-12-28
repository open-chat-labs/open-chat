import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { scrollToTop, TO_TOP_MS, TO_TOP_SCREENS, toTopAt } from "./scrollToTop";

const HEIGHT = 600;
const FRAME = 16;

let now = 0;
let frames: Map<number, FrameRequestCallback>;

beforeEach(() => {
    now = 1000;
    frames = new Map();
    let id = 0;
    vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
        frames.set(++id, fn);
        return id;
    });
    vi.stubGlobal("cancelAnimationFrame", (n: number) => frames.delete(n));
});
afterEach(() => vi.unstubAllGlobals());

function list(top: number) {
    const el = Object.assign(new EventTarget(), {
        scrollTop: top,
        clientHeight: HEIGHT,
        isConnected: true,
        scrollTo: ({ top }: { top: number }) => {
            el.scrollTop = top;
        },
    });
    return el;
}
type List = ReturnType<typeof list>;
const start = (el: List, reducedMotion = false) =>
    scrollToTop(el as unknown as HTMLElement, reducedMotion);

/** Runs frames for `ms`, `between` after each, as a list's own scroll handling would. */
function run(ms: number, between: () => void = () => {}) {
    for (const end = now + ms; now < end; now += FRAME) {
        const due = [...frames.values()];
        frames.clear();
        for (const fn of due) fn(now);
        between();
    }
}

describe("a list scrolled to its top", () => {
    test("moves up all the way, never back down", () => {
        let last = 900;
        for (let t = 0; t <= TO_TOP_MS; t += FRAME) {
            const at = toTopAt(900, t, TO_TOP_MS);
            expect(at).toBeLessThanOrEqual(last);
            last = at;
        }
        expect(toTopAt(900, 0, TO_TOP_MS)).toBe(900);
        expect(toTopAt(900, TO_TOP_MS, TO_TOP_MS)).toBe(0);
    });

    test("gets there, and then leaves the list alone", () => {
        const el = list(900);
        start(el);
        run(TO_TOP_MS + 200);
        expect(el.scrollTop).toBe(0);
        expect(frames.size).toBe(0);
    });

    // the bug: VirtualList's scrollTo, as each row above came into view, stopped a smooth scroll
    test("gets there though the list moves itself on the way, and once more at the top", () => {
        const el = list(900);
        start(el);
        let corrected = false;
        run(TO_TOP_MS + 200, () => {
            if (el.scrollTop > 0) el.scrollTo({ top: el.scrollTop + 9 });
            else if (!corrected) {
                corrected = true;
                el.scrollTo({ top: 30 });
            }
        });
        expect(corrected).toBe(true);
        expect(el.scrollTop).toBe(0);
        expect(frames.size).toBe(0);
    });

    test("from far down starts a few screens from the top", () => {
        const el = list(50_000);
        start(el);
        run(FRAME);
        expect(el.scrollTop).toBe(HEIGHT * TO_TOP_SCREENS);
    });

    test("is there at once with reduced motion", () => {
        const el = list(900);
        start(el, true);
        run(FRAME);
        expect(el.scrollTop).toBe(0);
    });

    test.each(["pointerdown", "wheel"])("stops for the user's %s on it", (type) => {
        const el = list(900);
        start(el);
        run(100);
        el.dispatchEvent(new Event(type));
        const at = el.scrollTop;
        expect(at).toBeGreaterThan(0);
        run(1000);
        expect(el.scrollTop).toBe(at);
    });

    test("doesn't hold on to a list that keeps moving", () => {
        const el = list(900);
        start(el);
        run(3000, () => (el.scrollTop += 5));
        expect(frames.size).toBe(0);
    });

    test("still gets there if the frames stopped meanwhile (the app in the background)", () => {
        const el = list(900);
        start(el);
        run(100);
        now += 60_000;
        run(100);
        expect(el.scrollTop).toBe(0);
    });
});
