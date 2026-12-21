import { beforeEach, describe, expect, it, vi } from "vitest";

const plugin = vi.hoisted(() => ({ getShellVersion: vi.fn() }));
vi.mock("tauri-plugin-oc-api", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    ...plugin,
}));

const shared = vi.hoisted(() => ({ isAndroidTauriApp: vi.fn(() => true) }));
vi.mock("@shared", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    ...shared,
}));

import { LegacyInstall } from "./updateNotices.svelte";

describe("LegacyInstall", () => {
    beforeEach(() => {
        localStorage.clear();
        plugin.getShellVersion.mockReset();
        shared.isAndroidTauriApp.mockReturnValue(true);
    });

    it("#11198 invariant 6: only an Android shell from before the rename, which has no get_shell_version, is told to reinstall", async () => {
        plugin.getShellVersion.mockRejectedValue(new Error("command not found"));
        const old = new LegacyInstall();
        await old.check();
        expect(old.show).toBe(true);

        plugin.getShellVersion.mockResolvedValue("2.0.2271");
        const current = new LegacyInstall();
        await current.check();
        expect(current.show).toBe(false);
    });

    it("#11198 invariant 5: in a browser, where the command also fails, it never asks", async () => {
        shared.isAndroidTauriApp.mockReturnValue(false);
        plugin.getShellVersion.mockRejectedValue(new Error("no shell"));
        const legacy = new LegacyInstall();
        await legacy.check();
        expect(legacy.show).toBe(false);
        expect(plugin.getShellVersion).not.toHaveBeenCalled();
    });
});
