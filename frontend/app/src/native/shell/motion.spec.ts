import {
    cubicBezier,
    easeOut,
    edgeBackTransforms,
    edgeRelease,
    edgeSettleMs,
    POP_MS,
    PUSH_MS,
    UNDERNEATH_SHIFT,
    underneathMs,
} from "./motion";

describe("a cubic-bezier easing", () => {
    test("starts at 0 and ends at 1", () => {
        expect(easeOut(0)).toBe(0);
        expect(easeOut(1)).toBe(1);
        expect(easeOut(-0.5)).toBe(0);
        expect(easeOut(1.5)).toBe(1);
    });

    test("is the identity for a straight line", () => {
        const linear = cubicBezier(0.25, 0.25, 0.75, 0.75);
        for (const t of [0.1, 0.33, 0.5, 0.9]) {
            expect(linear(t)).toBeCloseTo(t, 5);
        }
    });

    test("is --ease-out's curve: most of the way early, and never back", () => {
        // cubic-bezier(.2,.8,.2,1) as a browser computes it
        expect(easeOut(0.1)).toBeCloseTo(0.4, 1);
        expect(easeOut(0.5)).toBeCloseTo(0.93, 1);
        let last = 0;
        for (let t = 0; t <= 1; t += 0.01) {
            expect(easeOut(t)).toBeGreaterThanOrEqual(last);
            last = easeOut(t);
        }
    });

    test("matches the curve's points", () => {
        // for a parameter s, the curve's point (x(s), y(s)): the easing of x(s) is y(s)
        const ease = cubicBezier(0.42, 0, 0.58, 1);
        const point = (s: number) => {
            const b = (a: number, c: number) =>
                3 * a * s * (1 - s) ** 2 + 3 * c * s ** 2 * (1 - s) + s ** 3;
            return [b(0.42, 0.58), b(0, 1)];
        };
        for (const s of [0.2, 0.5, 0.8]) {
            const [x, y] = point(s);
            expect(ease(x)).toBeCloseTo(y, 5);
        }
    });
});

describe("the screen under the top one", () => {
    test("moves with a push, and with a replace, which slides the new screen in", () => {
        expect(underneathMs("push")).toBe(PUSH_MS);
        expect(underneathMs("replace")).toBe(PUSH_MS);
    });

    test("comes back with Back, as quickly as the top one goes", () => {
        expect(underneathMs("pop")).toBe(POP_MS);
        expect(POP_MS).toBeLessThan(PUSH_MS);
    });

    test("doesn't move when nothing slides", () => {
        expect(underneathMs("switch")).toBe(0);
        expect(underneathMs("same")).toBe(0);
    });
});

describe("iOS's edge swipe back", () => {
    test("starts where a push leaves the screens and ends where a pop does", () => {
        expect(edgeBackTransforms(0, false)).toEqual({
            top: "translateX(0%)",
            under: `translateX(-${UNDERNEATH_SHIFT}%)`,
        });
        expect(edgeBackTransforms(1, false)).toEqual({
            top: "translateX(100%)",
            under: "translateX(0%)",
        });
        expect(edgeBackTransforms(0.5, false)).toEqual({
            top: "translateX(50%)",
            under: `translateX(-${UNDERNEATH_SHIFT / 2}%)`,
        });
    });

    test("is mirrored in RTL", () => {
        expect(edgeBackTransforms(0.5, true)).toEqual({
            top: "translateX(-50%)",
            under: `translateX(${UNDERNEATH_SHIFT / 2}%)`,
        });
    });

    test("letting go past half the width goes back; a cancelled touch never does", () => {
        const past = { dx: 300, width: 400, velocity: 0, rtl: false, overlayOpen: false };
        expect(edgeRelease({ ...past, released: true }, 0.75)).toEqual({
            kind: "settle",
            back: true,
            ms: POP_MS / 4,
        });
        expect(edgeRelease({ ...past, released: false }, 0.75)).toEqual({
            kind: "settle",
            back: false,
            ms: (POP_MS * 3) / 4,
        });
    });

    test("with reduced motion (nothing moved) it goes back at once, or does nothing", () => {
        const past = { dx: 300, width: 400, velocity: 0, rtl: false, overlayOpen: false };
        expect(edgeRelease({ ...past, released: true }, undefined)).toEqual({ kind: "back_now" });
        expect(edgeRelease({ ...past, released: false }, undefined)).toEqual({ kind: "stay" });
        expect(edgeRelease({ ...past, dx: 40, released: true }, undefined)).toEqual({
            kind: "stay",
        });
    });

    // #11170 invariant 12
    test("with something open over the screen it closes that, and the screen never goes", () => {
        const past = { dx: 300, width: 400, velocity: 0, rtl: false, overlayOpen: true };
        expect(edgeRelease({ ...past, released: true }, undefined)).toEqual({
            kind: "close_overlay",
        });
        expect(edgeRelease({ ...past, released: true }, 0.75)).toEqual({ kind: "close_overlay" });
        expect(edgeRelease({ ...past, released: false }, undefined)).toEqual({ kind: "stay" });
        expect(edgeRelease({ ...past, dx: 40, released: true }, undefined)).toEqual({
            kind: "stay",
        });
    });

    test("settles in what's left of a pop's time, either way", () => {
        expect(edgeSettleMs(0.75, true)).toBe(POP_MS / 4);
        expect(edgeSettleMs(0.75, false)).toBe((POP_MS * 3) / 4);
    });
});
