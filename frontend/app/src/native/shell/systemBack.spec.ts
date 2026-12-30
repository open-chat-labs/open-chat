import { vi } from "vitest";

type Handler = () => void;

const registered = vi.hoisted(() => ({
    tauri: [] as (() => void)[],
    oc: [] as (() => void)[],
    unregistered: [] as string[],
    ocFails: false,
}));

function listener(name: string) {
    return { unregister: vi.fn(async () => void registered.unregistered.push(name)) };
}

vi.mock("@tauri-apps/api/app", () => ({
    onBackButtonPress: vi.fn(async (handler: Handler) => {
        registered.tauri.push(handler);
        return listener("tauri");
    }),
}));

vi.mock("@utils/native/notification_channels", () => ({
    expectBackPress: vi.fn(async (handler: Handler) => {
        if (registered.ocFails) throw new Error("no plugin");
        registered.oc.push(handler);
        return listener("oc");
    }),
}));

const { listenForSystemBack, releaseSystemBack } = await import("./systemBack");

beforeEach(() => {
    registered.tauri = [];
    registered.oc = [];
    registered.unregistered = [];
    registered.ocFails = false;
});

describe("Android's system back", () => {
    // Tauri's back callback takes the WebView back through its history unless something listens
    // for its event: a settings page pushed without a URL went back to the URL before it (Chats)
    test("listens for Tauri's back button, so the WebView doesn't go back by itself", async () => {
        const handler = vi.fn();
        await listenForSystemBack("android", handler);
        expect(registered.tauri).toHaveLength(1);
        registered.tauri[0]();
        expect(handler).toHaveBeenCalledTimes(1);
    });

    test("and for MainActivity's, whichever of the two takes the press", async () => {
        const handler = vi.fn();
        await listenForSystemBack("android", handler);
        expect(registered.oc).toHaveLength(1);
        registered.oc[0]();
        expect(handler).toHaveBeenCalledTimes(1);
    });

    test("stops listening to both", async () => {
        const stop = await listenForSystemBack("android", vi.fn());
        stop();
        await Promise.resolve();
        expect(registered.unregistered.sort()).toEqual(["oc", "tauri"]);
    });

    // #11530: Android's shell keeps a listener when the page goes, and the old mobile UI has none
    // for Tauri's back button, so its Back would do nothing
    test("lets go of both before another UI loads", async () => {
        await listenForSystemBack("android", vi.fn());
        await releaseSystemBack();
        expect(registered.unregistered.sort()).toEqual(["oc", "tauri"]);
    });

    // #11202 invariant 1: the iOS app's shell has no back button command, so asking it failed and
    // logged an error on every launch
    test("the iOS app asks the shell for no listener, and neither does a browser", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        const stopIos = await listenForSystemBack("ios", vi.fn());
        const stopBrowser = await listenForSystemBack(undefined, vi.fn());
        expect(registered.tauri).toHaveLength(0);
        expect(registered.oc).toHaveLength(0);
        stopIos();
        stopBrowser();
        expect(error).not.toHaveBeenCalled();
        error.mockRestore();
    });

    test("still listens to one when the other can't be listened to", async () => {
        registered.ocFails = true;
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        const handler = vi.fn();
        const stop = await listenForSystemBack("android", handler);
        registered.tauri[0]();
        expect(handler).toHaveBeenCalledTimes(1);
        stop();
        await Promise.resolve();
        expect(registered.unregistered).toEqual(["tauri"]);
        error.mockRestore();
    });
});
