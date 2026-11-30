import { openUrl } from "tauri-plugin-oc-api";

/** How a page of the website opens: in the default browser from the apps, else in this tab. */
export type WebsiteOpener = {
    /** In one of the native apps (`client.isNativeApp()`). */
    nativeApp: boolean;
    openInBrowser: (url: string) => Promise<void>;
    /** Loads `url` in this tab, in the current history entry's place with `replace`. */
    load: (url: string, replace: boolean) => void;
};

export function websiteOpener(nativeApp: boolean): WebsiteOpener {
    return {
        nativeApp,
        openInBrowser: async (url) => {
            await openUrl({ url });
        },
        load: (url, replace) =>
            replace ? window.location.replace(url) : window.location.assign(url),
    };
}

/**
 * A page of the website the native tree has no screen for (the marketing pages: Landing, Learn,
 * the terms and privacy policy, the emailed sign-in link's page …). The apps open it in the default
 * browser, as the old native app's About does and as a deep link to one is, and stay where they
 * are: "stayed". A browser loads it in this tab, where the desktop site shows it (`selectLayout`),
 * leaving the native tree: "left". `replace` when the URL is already the page's (the router went
 * there), so the load takes that history entry rather than adding one.
 */
export function openOnWeb(
    path: string,
    origin: string,
    opener: WebsiteOpener,
    replace = false,
): "stayed" | "left" {
    const url = new URL(path, origin).toString();
    if (!opener.nativeApp) {
        opener.load(url, replace);
        return "left";
    }
    opener
        .openInBrowser(url)
        .catch((e) => console.error("Couldn't open the page in the browser", e));
    return "stayed";
}
