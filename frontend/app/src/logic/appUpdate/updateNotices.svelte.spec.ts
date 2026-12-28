import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

import { LegacyInstall, UpdateNotice } from "./updateNotices.svelte";

describe("UpdateNotice", () => {
    afterEach(() => vi.unstubAllGlobals());

    // the app, launched with `version` the latest release, whose native code is its own
    async function launched(version: string): Promise<string | undefined> {
        vi.stubGlobal("fetch", async () =>
            Response.json({
                tag_name: `v${version}-android`,
                body: `<!-- native-version: ${version} -->`,
            }),
        );
        notice = new UpdateNotice(false);
        await notice.load();
        return notice.version({ kind: "up_to_date" });
    }
    let notice: UpdateNotice;

    it("dismissed, stays away on later launches, until there's a newer app than that one", async () => {
        localStorage.clear();
        shared.isAndroidTauriApp.mockReturnValue(true);
        plugin.getShellVersion.mockResolvedValue("2.0.100");
        expect(await launched("2.0.200")).toBe("2.0.200");
        notice.dismiss("2.0.200");
        expect(notice.version({ kind: "up_to_date" })).toBeUndefined();
        expect(await launched("2.0.200")).toBeUndefined();
        expect(await launched("2.0.300")).toBe("2.0.300");
    });
});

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
