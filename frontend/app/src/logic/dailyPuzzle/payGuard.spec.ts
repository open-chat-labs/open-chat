import { describe, expect, test } from "vitest";
import { PayGuard, SETTLE_MS } from "./payGuard";

const HERE = { x: 900, y: 730 };
const BOARD = { x: 300, y: 300 };

/** Whether a press at `at` pays. */
function pays(guard: PayGuard, at: number, place: { x: number; y: number } | undefined = HERE) {
    guard.press(at, place);
    return guard.allows();
}

describe("PayGuard", () => {
    test("a single press on an offer that has been showing pays", () => {
        const guard = new PayGuard();
        guard.offer("start", 1000);
        expect(pays(guard, 1000 + SETTLE_MS)).toBe(true);
    });

    test("the second press of a double click that brought the offer doesn't pay", () => {
        const guard = new PayGuard();
        guard.press(1000, HERE);
        guard.offer("start", 1080);
        expect(pays(guard, 1200)).toBe(false);
        // a press of its own does, once the price has been there to see
        expect(pays(guard, 2000)).toBe(true);
    });

    test("a run of presses under way as the offer comes never pays, however long it goes on", () => {
        const guard = new PayGuard();
        guard.press(1000, HERE);
        guard.offer("hint", 1300);
        for (let at = 1100; at < 6000; at += 110) expect(pays(guard, at)).toBe(false);
    });

    test("nor does one whose earlier presses weren't seen, begun just after the offer came", () => {
        const guard = new PayGuard();
        guard.offer("hint", 1000);
        for (let at = 1050; at < 4000; at += 110) expect(pays(guard, at)).toBe(false);
    });

    test("a held key's repeats never pay for an offer that came meanwhile", () => {
        const guard = new PayGuard();
        guard.press(1000);
        guard.offer("start", 1010);
        for (let at = 1500; at < 5000; at += 33) {
            guard.press(at);
            expect(guard.allows()).toBe(false);
        }
    });

    test("each charge is a new offer: a run on the hint buys one", () => {
        const guard = new PayGuard();
        guard.offer("hint 0", 0);
        expect(pays(guard, 1000)).toBe(true);
        guard.offer(undefined, 1000);
        guard.offer("hint 1", 1050);
        for (let at = 1100; at < 4000; at += 110) expect(pays(guard, at)).toBe(false);
    });

    test("the same offer told again doesn't start the wait again", () => {
        const guard = new PayGuard();
        guard.offer("hint", 0);
        guard.offer("hint", 990);
        expect(pays(guard, 1000)).toBe(true);
    });

    test("quick moves on the board don't hold up a hint asked for right after", () => {
        const guard = new PayGuard();
        guard.offer("hint", 1000);
        for (let at = 1100; at < 1900; at += 150) guard.press(at, BOARD);
        expect(pays(guard, 2000)).toBe(true);
    });

    test("with nothing on offer nothing pays", () => {
        expect(pays(new PayGuard(), 5000)).toBe(false);
    });
});
