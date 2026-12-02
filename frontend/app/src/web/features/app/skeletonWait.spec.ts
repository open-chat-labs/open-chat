import { describe, expect, test } from "vitest";
import { skeletonWaitStyle } from "./skeletonWait";

describe("skeletonWaitStyle", () => {
    test("nothing waited yet: the whole delay and the fade", () => {
        expect(skeletonWaitStyle(0)).toBe("--skeleton-delay-from: 300ms; --skeleton-fade: 220ms");
    });

    test("partway: what's left of the delay", () => {
        expect(skeletonWaitStyle(120)).toBe(
            "--skeleton-delay-from: 180ms; --skeleton-fade: 220ms",
        );
    });

    test("waited past it: at once, no fade (the one before was showing)", () => {
        expect(skeletonWaitStyle(300)).toBe("--skeleton-delay-from: 0ms; --skeleton-fade: 1ms");
        expect(skeletonWaitStyle(2500)).toBe("--skeleton-delay-from: 0ms; --skeleton-fade: 1ms");
    });
});
