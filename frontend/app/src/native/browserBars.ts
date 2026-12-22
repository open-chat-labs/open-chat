import type { NativeLocation, StackStep } from "./router/locations";

// The colour of a phone browser's own bars (the status bar, and what else the browser tints): the
// background of the screen showing. The page's background takes that colour (browserBars.css), which
// is what Safari reads from iOS 26 on, and a `theme-color` meta says the same colour, which Chrome
// on Android, Safari before iOS 26 and installed web apps read. In a tab, Chrome keeps its own colour
// for one near white (as the light screens' are) and while the device is in dark mode. A sheet, a
// menu or the media viewer leaves the screen's colour. The apps have no browser bars, and theirs are
// the shell's (systemBars.ts).

/** The backgrounds a screen can have: a page's, a conversation's (off-white in light), a call's. */
export type ScreenBackground = "page" | "chat" | "call";

/** The background showing: the call screen's while it's up, else the top screen's. */
export function screenBackground(
    area: NativeLocation["area"],
    steps: readonly StackStep[],
    callScreenUp: boolean,
): ScreenBackground {
    if (callScreenUp) return "call";
    if (area !== "tabs") return "page";
    switch (steps[steps.length - 1]?.screen.kind) {
        // the screens with data-chat-surface
        case "conversation":
        case "thread":
        case "pinned_messages":
            return "chat";
        default:
            return "page";
    }
}

/** Colours the browser's bars until `stop`, which leaves the page as it was. */
export function browserBars(root: HTMLElement): {
    show: (background: ScreenBackground) => void;
    stop: () => void;
} {
    // before the page's own (index.html, which every tree shares), as the first one that applies wins
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    return {
        /** The colour of `background` in the theme on `root`: call it again when the theme changes. */
        show(background) {
            root.dataset.browserBars = background;
            meta.content = getComputedStyle(document.body).backgroundColor;
            if (!meta.isConnected) document.head.prepend(meta);
        },
        stop() {
            delete root.dataset.browserBars;
            meta.remove();
        },
    };
}
