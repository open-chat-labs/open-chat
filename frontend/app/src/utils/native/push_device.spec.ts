import type { OpenChat } from "@client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// The first import inside a test counts against its timeout, which a loaded CI runner can pass
vi.setConfig({ testTimeout: 20_000 });

const tauri = vi.hoisted(() => ({
    invoke: vi.fn(),
    addPluginListener: vi.fn(),
}));
vi.mock("@tauri-apps/api/core", () => tauri);

// an iPhone unless a test says otherwise
const platform = vi.hoisted(() => ({ ios: true }));
vi.mock("@shared", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    isIosTauriApp: () => platform.ios,
}));

const device = { alertToken: "alert", voipToken: "voip" };

describe("registering an iPhone", () => {
    const client = { addApnsDevice: vi.fn(async () => undefined) } as unknown as OpenChat;

    beforeEach(() => {
        vi.mocked(client.addApnsDevice).mockClear();
        tauri.invoke.mockResolvedValue(device);
    });

    test("invariant 6 (#10398) login registers the alert and VoIP tokens as one device", async () => {
        const { registerPushDevice } = await import("./push_device");
        registerPushDevice(client);
        await vi.waitFor(() => expect(client.addApnsDevice).toHaveBeenCalledWith(device));
    });

    test("invariant 6 (#10398) a new token registers the whole device again", async () => {
        let refreshed: () => void = () => undefined;
        tauri.addPluginListener.mockImplementation(async (_p, _e, cb: () => void) => {
            refreshed = cb;
            return { unregister: () => undefined };
        });
        const { expectPushDeviceRefresh } = await import("./push_device");
        await expectPushDeviceRefresh(client, () => true);

        refreshed();
        await vi.waitFor(() => expect(client.addApnsDevice).toHaveBeenCalledWith(device));
    });
});

describe("this device's push switch", () => {
    const client = {
        addApnsDevice: vi.fn(async () => undefined),
        removeApnsDevice: vi.fn(async () => undefined),
    } as unknown as OpenChat;

    beforeEach(() => {
        vi.mocked(client.addApnsDevice).mockClear();
        tauri.invoke.mockResolvedValue(device);
    });
    afterEach(() => localStorage.clear());

    test("invariant 1 (#10834) switched off, this device is unregistered, and a new token doesn't register it again", async () => {
        let refreshed: () => void = () => undefined;
        tauri.addPluginListener.mockImplementation(async (_p, _e, cb: () => void) => {
            refreshed = cb;
            return { unregister: () => undefined };
        });
        const { expectPushDeviceRefresh, pushOn, switchPush } = await import("./push_device");
        await expectPushDeviceRefresh(client, pushOn);

        await switchPush(client, false);
        expect(client.removeApnsDevice).toHaveBeenCalledWith(device);
        refreshed();
        await new Promise((resolve) => setTimeout(resolve));
        expect(client.addApnsDevice).not.toHaveBeenCalled();

        await switchPush(client, true);
        await vi.waitFor(() => expect(client.addApnsDevice).toHaveBeenCalledWith(device));
    });

    test("invariant 1 (#10834) on Android, switched off, a new FCM token doesn't register this device again", async () => {
        platform.ios = false;
        const android = {
            addFcmToken: vi.fn(async () => undefined),
            removeFcmToken: vi.fn(async () => undefined),
        } as unknown as OpenChat;
        tauri.invoke.mockResolvedValue({ fcmToken: "old-token" });
        let newToken: (data: { fcmToken?: string }) => void = () => undefined;
        tauri.addPluginListener.mockImplementation(
            async (_p, event: string, cb: (data: { fcmToken?: string }) => void) => {
                if (event === "fcm-token-refresh") newToken = cb;
                return { unregister: () => undefined };
            },
        );
        try {
            const { expectPushDeviceRefresh, pushOn, switchPush } = await import("./push_device");
            await expectPushDeviceRefresh(android, pushOn);

            await switchPush(android, false);
            expect(android.removeFcmToken).toHaveBeenCalledWith("old-token");
            newToken({ fcmToken: "new-token" });
            await new Promise((resolve) => setTimeout(resolve));
            expect(android.addFcmToken).not.toHaveBeenCalled();
        } finally {
            platform.ios = true;
        }
    });
});
