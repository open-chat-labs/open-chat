import { beforeEach, describe, expect, test, vi } from "vitest";
import { getCachedTokenDecimals } from "./registryDb";

const { openDB } = vi.hoisted(() => ({ openDB: vi.fn() }));
vi.mock("idb", () => ({ openDB }));

describe("getCachedTokenDecimals", () => {
    const close = vi.fn();
    const get = vi.fn();

    beforeEach(() => {
        close.mockReset();
        get.mockReset();
        openDB.mockReset().mockResolvedValue({ get, close });
    });

    test("finds the token by its ledger, and closes the database", async () => {
        get.mockResolvedValue({
            tokenDetails: [
                { ledger: "icp", decimals: 8 },
                { ledger: "ckusdc", decimals: 6 },
            ],
        });
        expect(await getCachedTokenDecimals("ckusdc")).toBe(6);
        expect(await getCachedTokenDecimals("other")).toBeUndefined();
        expect(close).toHaveBeenCalledTimes(2);
    });

    test("is undefined when no registry is cached", async () => {
        get.mockResolvedValue(undefined);
        expect(await getCachedTokenDecimals("icp")).toBeUndefined();
    });

    test("closes the database when reading fails", async () => {
        get.mockRejectedValue(new DOMException("broken", "UnknownError"));
        await expect(getCachedTokenDecimals("icp")).rejects.toThrow("broken");
        expect(close).toHaveBeenCalledTimes(1);
    });

    // Asking for a version would migrate or wipe the app's cache, or wait for its tabs to close
    test("asks for no version, and aborts rather than create the database", async () => {
        await getCachedTokenDecimals("icp");
        const [, version, { upgrade }] = openDB.mock.calls[0];
        expect(version).toBeUndefined();

        const abort = vi.fn();
        upgrade(undefined, 0, 1, { abort, done: Promise.reject(new Error("aborted")) });
        expect(abort).toHaveBeenCalled();
    });
});
