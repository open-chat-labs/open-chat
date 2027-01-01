import { offline } from "@shared";
import { vi } from "vitest";
import { connectionUnusableChanged, offlineStore } from "./network";

describe("offline detection", () => {
    let seen: boolean[];
    let unsubscribe: () => void;

    beforeEach(() => {
        seen = [];
        unsubscribe = offlineStore.subscribe((v) => seen.push(v));
    });

    afterEach(() => {
        unsubscribe();
        connectionUnusableChanged(false);
        vi.restoreAllMocks();
        Reflect.deleteProperty(navigator, "connection");
    });

    test("follows the connection health the worker reports", () => {
        connectionUnusableChanged(true);
        expect(offline()).toBe(true);
        connectionUnusableChanged(false);
        expect(offline()).toBe(false);
        expect(seen).toEqual([false, true, false]);
    });

    // The browser's own reports can be stuck while the network is fine, so they never decide
    test("the browser reporting no network, or a dire one, doesn't make the app offline", () => {
        vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
        Object.defineProperty(navigator, "connection", {
            configurable: true,
            value: { downlink: 0, rtt: 3000, effectiveType: "slow-2g", saveData: false },
        });
        window.dispatchEvent(new Event("offline"));

        expect(offline()).toBe(false);
        expect(seen).toEqual([false]);
    });
});
