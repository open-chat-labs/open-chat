import { openOnWeb, type WebsiteOpener } from "./onWeb";

// #10718 invariant 1: outside the apps there's no Tauri to open a browser with, so the website's
// page loads in the tab (where selectLayout gives it to the desktop site)
describe("a page of the website", () => {
    function opener(nativeApp: boolean) {
        return {
            nativeApp,
            openInBrowser: vi.fn(async () => {}),
            load: vi.fn(),
        } satisfies WebsiteOpener;
    }

    test("loads in place in a browser, the app left for it", () => {
        const browser = opener(false);
        expect(openOnWeb("/home?auth=1", "https://oc.app", browser, true)).toBe("left");
        expect(browser.load).toHaveBeenCalledWith("https://oc.app/home?auth=1", true);
        expect(browser.openInBrowser).not.toHaveBeenCalled();

        openOnWeb("/terms", "https://oc.app", browser);
        expect(browser.load).toHaveBeenLastCalledWith("https://oc.app/terms", false);
    });

    test("opens in the default browser from the apps, which stay where they are", () => {
        const app = opener(true);
        expect(openOnWeb("/privacy", "https://oc.app", app)).toBe("stayed");
        expect(app.openInBrowser).toHaveBeenCalledWith("https://oc.app/privacy");
        expect(app.load).not.toHaveBeenCalled();
    });
});
