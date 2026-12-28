import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// What the apps' over-the-air updates do, whichever tree shows them (#11198 invariants 1 to 5).
// The shell is the Tauri plugin's commands, stood in for here: get_server_version,
// download_update and restart_app.

const tauri = vi.hoisted(() => ({ invoke: vi.fn(), listen: vi.fn() }));
vi.mock("@tauri-apps/api/core", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    invoke: tauri.invoke,
}));
vi.mock("@tauri-apps/api/event", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    listen: tauri.listen,
}));

const shared = vi.hoisted(() => ({
    isAndroidTauriApp: vi.fn(() => true),
    isIosTauriApp: vi.fn(() => false),
}));
vi.mock("@shared", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    ...shared,
}));

import { downloadedBundle } from "@src/logic/appUpdate/downloadedBundle";
import { VersionChecker, type DownloadedBundle } from "./version.svelte";

const SERVER = "plugin:oc|get_server_version";
const DOWNLOAD = "plugin:oc|download_update";
const RESTART = "plugin:oc|restart_app";

function shell(server: string, downloaded = true) {
    tauri.invoke.mockImplementation((command: string) => {
        if (command === SERVER) return Promise.resolve(server);
        if (command === DOWNLOAD) return Promise.resolve(downloaded);
        return Promise.resolve(undefined);
    });
}

function asked(command: string): number {
    return tauri.invoke.mock.calls.filter(([c]) => c === command).length;
}

let checker: VersionChecker | undefined;

// the app on 2.0.100, built with `strategy`, once its first check is back
async function checked(
    strategy: string,
    remembered?: DownloadedBundle,
    client = "2.0.100",
): Promise<VersionChecker> {
    checker?.stop();
    vi.stubEnv("OC_WEBSITE_VERSION", client);
    vi.stubEnv("OC_OTA_UPDATES", strategy);
    checker = new VersionChecker(remembered);
    await vi.advanceTimersByTimeAsync(0);
    return checker;
}

describe("VersionChecker", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        tauri.invoke.mockReset();
        tauri.listen.mockReset().mockResolvedValue(() => {});
        shared.isAndroidTauriApp.mockReturnValue(true);
    });

    afterEach(() => {
        checker?.stop();
        checker = undefined;
        vi.unstubAllEnvs();
        vi.useRealTimers();
    });

    it("#11198 invariant 1: downloads a version its strategy allows, then restarts when asked", async () => {
        shell("2.0.101");
        const c = await checked("patch");

        expect(asked(DOWNLOAD)).toBe(1);
        expect(c.versionState).toMatchObject({ kind: "out_of_date", downloadProgress: 100 });
        expect(asked(RESTART)).toBe(0);

        c.reload();
        expect(asked(RESTART)).toBe(1);
    });

    it("#11442: an update is downloaded once the shell has it on disk, not when its progress is 100", async () => {
        let progress: (percent: number) => void = () => {};
        tauri.listen.mockImplementation((_event, handler) => {
            progress = (percent) => handler({ payload: { progress: percent } });
            return Promise.resolve(() => {});
        });
        let unpacked: (ok: boolean) => void = () => {};
        tauri.invoke.mockImplementation((command: string) =>
            command === SERVER
                ? Promise.resolve("2.0.101")
                : new Promise<boolean>((resolve, reject) => {
                      unpacked = (ok) => (ok ? resolve(true) : reject("disk full"));
                  }),
        );
        const c = await checked("patch");

        for (let i = 0; i < 2; i++) {
            progress(100);
            expect(c.versionState).toMatchObject({ kind: "out_of_date", downloadProgress: 100 });
            expect(c.downloaded).toBe(false);
            unpacked(false);
            await vi.advanceTimersByTimeAsync(0);
            expect(c.versionState.kind).toBe("failed_update");
            expect(c.downloaded).toBe(false);
            await vi.advanceTimersByTimeAsync(60_000);
        }

        progress(100);
        unpacked(true);
        await vi.advanceTimersByTimeAsync(0);
        expect(c.versionState).toMatchObject({ kind: "out_of_date", downloadProgress: 100 });
        expect(c.downloaded).toBe(true);
    });

    it("#11198 invariant 2: a major bump is incompatible and is never downloaded", async () => {
        shell("3.0.0");
        const c = await checked("minor");

        expect(c.versionState.kind).toBe("incompatible");
        expect(asked(DOWNLOAD)).toBe(0);
    });

    it("#11198 invariant 3: a store build (patch) doesn't take a minor bump over the air", async () => {
        shell("2.1.0");
        const c = await checked("patch");

        expect(c.versionState.kind).toBe("store_update_available");
        expect(asked(DOWNLOAD)).toBe(0);
    });

    it("#11198 invariant 4: a failed download keeps the running bundle and is tried again", async () => {
        shell("2.0.101", false);
        const c = await checked("patch");

        expect(c.versionState.kind).toBe("failed_update");
        expect(asked(RESTART)).toBe(0);

        await vi.advanceTimersByTimeAsync(60_000);
        expect(asked(DOWNLOAD)).toBe(2);
    });

    it("#11198 invariant 4: a checker stopped while it asks for the server's version never downloads", async () => {
        let answer: (version: string) => void = () => {};
        tauri.invoke.mockImplementation((command: string) =>
            command === SERVER
                ? new Promise<string>((resolve) => (answer = resolve))
                : Promise.resolve(true),
        );
        const c = await checked("patch");

        c.stop();
        answer("2.0.101");
        await vi.advanceTimersByTimeAsync(60_000);

        expect(asked(DOWNLOAD)).toBe(0);
    });

    it("#11198 invariant 5: in a browser it never asks the shell for anything", async () => {
        shared.isAndroidTauriApp.mockReturnValue(false);
        shell("2.0.101");
        const c = await checked("patch");
        await vi.advanceTimersByTimeAsync(60_000);

        expect(c.versionState.kind).toBe("up_to_date");
        expect(tauri.invoke).not.toHaveBeenCalled();
    });

    // A new checker is a page that has reloaded. The shell answers false once the bundle on disk is
    // the server's.
    describe("#11441: after a page reload", () => {
        beforeEach(() => sessionStorage.clear());

        const reloaded = (client?: string) => checked("patch", downloadedBundle, client);

        it("an update that's downloaded is still ready, however often the page reloads", async () => {
            shell("2.0.101");
            await reloaded();

            shell("2.0.101", false);
            for (let i = 0; i < 2; i++) {
                const c = await reloaded();
                expect(c.versionState).toMatchObject({
                    kind: "out_of_date",
                    downloadProgress: 100,
                });
            }

            // and it stays: nothing is left to check
            tauri.invoke.mockClear();
            await vi.advanceTimersByTimeAsync(60_000);
            expect(tauri.invoke).not.toHaveBeenCalled();
        });

        it("a newer version than the downloaded one is fetched", async () => {
            shell("2.0.101");
            await reloaded();

            shell("2.0.102");
            tauri.invoke.mockClear();
            const c = await reloaded();
            expect(asked(DOWNLOAD)).toBe(1);
            expect(c.versionState).toMatchObject({ kind: "out_of_date", downloadProgress: 100 });
            expect(downloadedBundle.get()?.toText()).toBe("2.0.102");
        });

        it("a newer version that fails to download is a failure, and is tried again", async () => {
            shell("2.0.101");
            await reloaded();

            tauri.invoke.mockImplementation((command: string) =>
                command === SERVER ? Promise.resolve("2.0.102") : Promise.reject("no network"),
            );
            tauri.invoke.mockClear();
            const c = await reloaded();
            expect(c.versionState.kind).toBe("failed_update");
            await vi.advanceTimersByTimeAsync(60_000);
            expect(asked(DOWNLOAD)).toBe(2);
        });

        it("nothing is ready on the new bundle, nor from what's remembered of an older one", async () => {
            shell("2.0.101");
            await reloaded();

            shell("2.0.101", false);
            expect((await reloaded("2.0.101")).versionState.kind).toBe("up_to_date");
            shell("2.0.102", false);
            expect((await reloaded("2.0.101")).versionState.kind).toBe("failed_update");
        });

        it("a Reload that comes back on the old bundle isn't offered again", async () => {
            shell("2.0.101");
            (await reloaded()).reload();

            shell("2.0.101", false);
            expect((await reloaded()).versionState.kind).toBe("failed_update");
        });

        it("a checker that isn't given the memory reads the shell's answer as a failure, as it did", async () => {
            shell("2.0.101");
            await reloaded();

            shell("2.0.101", false);
            expect((await checked("patch")).versionState.kind).toBe("failed_update");
        });
    });
});
