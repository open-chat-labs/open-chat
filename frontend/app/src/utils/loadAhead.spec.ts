import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { loadAhead } from "./loadAhead";

describe("loading screens ahead", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    test("waits for the chats, and then for what they go on to load", () => {
        const load = vi.fn();
        expect(loadAhead(false, load)).toBeUndefined();
        vi.runAllTimers();
        expect(load).not.toHaveBeenCalled();

        loadAhead(true, load);
        expect(load).not.toHaveBeenCalled();
        vi.runAllTimers();
        expect(load).toHaveBeenCalledOnce();
    });
});
