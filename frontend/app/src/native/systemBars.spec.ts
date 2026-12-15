import type { WindowInsetChange } from "@utils/native/notification_channels";
import { softKeyboard } from "./aboveKeyboard.svelte";
import { followSystemInsets, reportsKeyboard } from "./systemBars";

let report: ((data: WindowInsetChange) => void) | undefined;

vi.mock("@utils/native/notification_channels", () => ({
    followWindowInsets: async (handler: (data: WindowInsetChange) => void) => {
        report = handler;
        return { unregister: async () => {} };
    },
}));
vi.mock("@utils/native/systemBarsStyle", () => ({ followThemeInSystemBars: () => () => {} }));
vi.mock("@stores/androidInterfaceSizes", () => ({
    setStatusAndNavBarSizesForNativeApp: () => {},
    updateAndroidInterfaceSizes: () => {},
}));
vi.mock("@stores/keyboard.svelte", () => ({
    keyboard: { height: 300, currentHeight: 0, viewportResizeEnabled: false },
}));

const insets = (keyboardHeightDp: number): WindowInsetChange => ({
    isKeyboardOpen: keyboardHeightDp > 0,
    isGestureNavigation: true,
    navHeightDp: 34,
    statusBarHeightDp: 59,
    keyboardHeightDp,
    apiLevel: 26,
    osVersion: "26.0.0",
});

function follow(app: "ios" | "android" | undefined): { root: HTMLElement; stop: () => void } {
    report = undefined;
    softKeyboard.follow(false, 0);
    const root = document.createElement("div");
    const stop = followSystemInsets(root, app);
    return { root, stop };
}

describe("the keyboard's reports", () => {
    test("both apps report the keyboard (the conversation's slot follows it); a browser doesn't", () => {
        expect(reportsKeyboard("ios")).toBe(true);
        expect(reportsKeyboard("android")).toBe(true);
        expect(reportsKeyboard(undefined)).toBe(false);
    });

    test("the iOS app's keyboard frame is followed, its safe areas left to env()", async () => {
        const { root, stop } = follow("ios");
        await vi.waitFor(() => expect(report).toBeDefined());
        report!(insets(336));
        expect(softKeyboard.height).toBe(336);
        report!(insets(0));
        expect(softKeyboard.height).toBe(0);
        expect(root.style.getPropertyValue("--safe-top")).toBe("");
        stop();
    });

    test("the Android app's keyboard and system bars are followed", async () => {
        const { root, stop } = follow("android");
        await vi.waitFor(() => expect(report).toBeDefined());
        report!(insets(280));
        expect(softKeyboard.height).toBe(280);
        expect(root.style.getPropertyValue("--safe-top")).not.toBe("");
        stop();
        expect(root.style.getPropertyValue("--safe-top")).toBe("");
    });

    test("a browser follows nothing", async () => {
        follow(undefined);
        await Promise.resolve();
        expect(report).toBeUndefined();
    });
});
