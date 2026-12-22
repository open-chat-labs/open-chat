import { describe, expect, test } from "vitest";
import { carriedWait, skeletonWaitStyle } from "./skeletonWait";

describe("carriedWait", () => {
    test("a screen that came after a wait carries it", () => {
        expect(carriedWait(2000)).toBe("--skeleton-delay-from: 0ms; --skeleton-fade: 1ms");
        expect(carriedWait(100)).toBe("--skeleton-delay-from: 200ms; --skeleton-fade: 220ms");
    });

    test("one already loaded as its region came carries nothing: an earlier carry is cleared", () => {
        // the wallet's first visit waited (a zero delay carried), then straight back to the
        // chats, whose screen is loaded: the column goes back to the usual delay
        expect(carriedWait(2000)).not.toBe("");
        expect(carriedWait(0)).toBe("");
        expect(carriedWait(49)).toBe("");
    });
});

describe("skeletonWaitStyle", () => {
    test("nothing waited yet: the whole delay and the fade", () => {
        expect(skeletonWaitStyle(0)).toBe("--skeleton-delay-from: 300ms; --skeleton-fade: 220ms");
    });

    test("partway: what's left of the delay", () => {
        expect(skeletonWaitStyle(120)).toBe("--skeleton-delay-from: 180ms; --skeleton-fade: 220ms");
    });

    test("waited past it: at once, no fade (the one before was showing)", () => {
        expect(skeletonWaitStyle(300)).toBe("--skeleton-delay-from: 0ms; --skeleton-fade: 1ms");
        expect(skeletonWaitStyle(2500)).toBe("--skeleton-delay-from: 0ms; --skeleton-fade: 1ms");
    });
});
