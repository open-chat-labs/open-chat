import { describe, expect, test, vi } from "vitest";
import { notificationSwitch, offersNotifications, setNotifications } from "./notifications";

function controls(ask: () => Promise<unknown> = async () => "granted") {
    return { ask: vi.fn(ask), softDisable: vi.fn() };
}

describe("the notifications switch", () => {
    test("is on only once the browser allows them", () => {
        expect(notificationSwitch("granted")).toEqual({ kind: "switch", on: true });
        expect(notificationSwitch("prompt")).toEqual({ kind: "switch", on: false });
        expect(notificationSwitch("soft-denied")).toEqual({ kind: "switch", on: false });
        expect(notificationSwitch("pending-init")).toEqual({ kind: "switch", on: false });
    });

    test("isn't offered where there's no web push, nor while the browser blocks them", () => {
        expect(notificationSwitch("unsupported")).toEqual({ kind: "unsupported" });
        expect(notificationSwitch("hard-denied")).toEqual({ kind: "blocked" });
    });

    test("turned on, asks the browser", async () => {
        const c = controls();
        await setNotifications(true, "soft-denied", c);
        expect(c.ask).toHaveBeenCalled();
        expect(c.softDisable).not.toHaveBeenCalled();
    });

    test("turned off, only stops offering them", async () => {
        const c = controls();
        await setNotifications(false, "granted", c);
        expect(c.softDisable).toHaveBeenCalledWith(true);
        expect(c.ask).not.toHaveBeenCalled();
    });

    test("doesn't ask where there are none, and a failed ask is no failure", async () => {
        const c = controls();
        await setNotifications(true, "unsupported", c);
        expect(c.ask).not.toHaveBeenCalled();
        const failing = controls(async () => {
            throw new Error("no");
        });
        await expect(setNotifications(true, "prompt", failing)).resolves.toBeUndefined();
    });

    /** #11203 invariant 2: a browser that has never been asked is asked, and one that said no,
     * to the app or to the browser, isn't asked again. Invariant 3: the native apps never offer
     * the browser's notifications, even if their WebView says it could ask. */
    test("are offered only to a browser that has never been asked", () => {
        expect(offersNotifications("prompt", false)).toBe(true);
        expect(offersNotifications("soft-denied", false)).toBe(false);
        expect(offersNotifications("hard-denied", false)).toBe(false);
        expect(offersNotifications("granted", false)).toBe(false);
        expect(offersNotifications("unsupported", false)).toBe(false);
        expect(offersNotifications("pending-init", false)).toBe(false);
        expect(offersNotifications("prompt", true)).toBe(false);
    });
});
