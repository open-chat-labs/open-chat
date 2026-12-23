import { describe, expect, it } from "vitest";
import { afterSend } from "./afterSend";

describe("your own message", () => {
    it("is gone to at once, whether near the bottom or far up", () => {
        const own = { loaded: true, atLiveBottom: false };
        expect(afterSend(own, true, false)).toBe("jump_to_bottom");
        expect(afterSend(own, false, false)).toBe("jump_to_bottom");
    });

    it("is gone to when the thread's summary already counts it, so more seems to be available", () => {
        expect(afterSend({ loaded: true, atLiveBottom: false }, true, true)).toBe("jump_to_bottom");
        expect(afterSend({ loaded: true, atLiveBottom: true }, true, true)).toBe("ease_to_bottom");
    });

    it("eases when the list was at the bottom already", () => {
        expect(afterSend({ loaded: true, atLiveBottom: true }, true, false)).toBe("ease_to_bottom");
    });

    it("loads the latest messages when an older window is loaded", () => {
        expect(afterSend({ loaded: false, atLiveBottom: false }, false, true)).toBe("load_latest");
        expect(afterSend({ loaded: false, atLiveBottom: false }, true, true)).toBe("load_latest");
    });
});

describe("anyone else's message, or a list that doesn't follow your own", () => {
    it("eases down only near the bottom, with nothing newer to load", () => {
        expect(afterSend(undefined, true, false)).toBe("ease_to_bottom");
        expect(afterSend(undefined, false, false)).toBe("stay");
        expect(afterSend(undefined, true, true)).toBe("stay");
        expect(afterSend(undefined, false, true)).toBe("stay");
    });
});
