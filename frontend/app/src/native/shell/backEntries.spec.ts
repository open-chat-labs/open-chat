import { routerReadyStore, routeStore, subscribe } from "@client";
import {
    flushPendingNavigation,
    initNavigationHistoryTracking,
    navigate,
} from "@src/utils/navigation";
import { redirectTable, routeTable } from "@src/utils/routeTable";
import page from "page";
import type { MockInstance } from "vitest";
import { StartStack } from "../features/start/startStack.svelte";
import { BackEntries, type Layers } from "./backEntries";

// The invariants of #11170, against jsdom's own history with the router and navigate() as
// Router.svelte sets them up. What's open is a list of names here (the shell's count and closeTop),
// kept per URL as the stacks keep theirs per tab.

const SETTLE_MS = 40;
// for the history to have gone where it was sent, the entries with it
const settled = () => new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

const url = () => location.pathname;

const cleanups: (() => void)[] = [];
let nextPage = 0;

// page.js's routes are the module's, so they're registered once; the shell sees the route change
let onRoute: () => void = () => {};
for (const { path, to } of redirectTable) page(path, (ctx) => page.redirect(to(ctx.params)));
for (const { path, parse } of routeTable) {
    page(path, (ctx) => {
        routeStore.set(parse(ctx));
        onRoute();
    });
}

class App {
    entries: BackEntries;
    #open = new Map<string, string[]>();
    // what a press closes the top with; the default lets it go
    refuses: (top: string) => boolean = () => false;

    constructor(entries: BackEntries) {
        this.entries = entries;
    }

    get open(): string[] {
        return this.#open.get(url()) ?? [];
    }

    set open(names: string[]) {
        this.#open.set(url(), names);
        this.entries.changed();
    }

    layers: Layers = {
        count: () => this.open.length,
        closeTop: () => {
            const top = this.open[this.open.length - 1];
            if (!this.refuses(top)) this.open = this.open.slice(0, -1);
        },
    };
}

// The router and the app over it, on the entry the browser is at
function start(native = false): App {
    const entries = new BackEntries(!native);
    onRoute = () => entries.changed();
    const stopEntries = entries.listen();
    page.start({ click: false });
    const stopTracking = initNavigationHistoryTracking();
    const unsubscribe = subscribe("closeModalStack", () => entries.onPage(flushPendingNavigation));
    routerReadyStore.set(true);
    const app = new App(entries);
    const unfollow = entries.follow(app.layers);
    cleanups.push(() => {
        unfollow();
        unsubscribe();
        stopTracking();
        stopEntries();
        page.stop();
    });
    return app;
}

// A start on /chats with a conversation opened from it, whose entries no earlier test's are under
async function inConversation(native = false): Promise<{ app: App; chat: string }> {
    history.pushState(null, "", "/chats");
    const app = start(native);
    const chat = `/chats/user/u${nextPage++}`;
    navigate(chat);
    await settled();
    expect(url()).toBe(chat);
    return { app, chat };
}

// Closes something the app's way, and waits until its entry is being gone back over. Returns the
// history's `go`, watched from then on
async function goingBack(close: () => void): Promise<MockInstance<History["go"]>> {
    const go = vi.spyOn(history, "go");
    cleanups.push(() => go.mockRestore());
    close();
    while (go.mock.calls.length === 0) await new Promise((resolve) => setTimeout(resolve));
    return go;
}

async function press(direction: "back" | "forward" = "back"): Promise<void> {
    history[direction]();
    await settled();
}

afterEach(() => {
    while (cleanups.length > 0) cleanups.pop()?.();
});

describe("a browser's back", () => {
    test("invariant 1: closes only what was opened last, the page and the rest staying", async () => {
        const { app, chat } = await inConversation();
        app.open = ["details"];
        await settled();
        app.open = ["details", "sheet"];
        await settled();

        await press();
        expect(app.open).toEqual(["details"]);
        expect(url()).toBe(chat);
        await press();
        expect(app.open).toEqual([]);
        expect(url()).toBe(chat);
        await press();
        expect(url()).toBe("/chats");
    });

    test("invariant 1: closes one thing when the browser skips entries", async () => {
        const { app, chat } = await inConversation();
        app.open = ["details", "members", "sheet"];
        await settled();

        history.go(-3);
        await settled();
        expect(app.open).toEqual(["details", "members"]);
        await press();
        expect(app.open).toEqual(["details"]);
        expect(url()).toBe(chat);
    });

    test("invariant 2: has nothing left over from what closed some other way", async () => {
        const { app, chat } = await inConversation();
        app.open = ["details", "sheet"];
        await settled();
        // one after the other, the second while the first's entry is being gone back over
        await goingBack(() => (app.open = ["details"]));
        app.open = [];
        await settled();
        expect(url()).toBe(chat);

        await press();
        expect(url()).toBe("/chats");
    });

    test("invariant 2: a sheet handing off to another keeps the one entry", async () => {
        const { app, chat } = await inConversation();
        app.open = ["sheet"];
        await settled();
        const length = history.length;
        app.open = [];
        app.open = ["another"];
        await settled();

        expect(history.length).toBe(length);
        await press();
        expect(app.open).toEqual([]);
        expect(url()).toBe(chat);
    });

    test("invariant 3: a page gone to from what's open has the page under it, not what was open", async () => {
        const { app, chat } = await inConversation();
        app.open = ["details", "sheet"];
        await settled();
        navigate("/chats/user/another");
        await settled();
        expect(url()).toBe("/chats/user/another");

        app.open = [];
        await press();
        expect(url()).toBe(chat);
    });

    test("invariant 3: going back to a page from what's open lands on it", async () => {
        const { app } = await inConversation();
        const before = history.length;
        app.open = ["details", "sheet"];
        await settled();
        navigate("/chats");
        await settled();
        expect(url()).toBe("/chats");

        // nothing was pushed on the way: the chat and what was over it are all ahead
        expect(history.length).toBe(before + 2);
        await press("forward");
        expect(url()).not.toBe("/chats");
    });

    test("invariant 3: a page that takes this one's place from what's open leaves none of it", async () => {
        const { app } = await inConversation();
        app.open = ["details"];
        await settled();
        navigate("/wallet");
        await settled();
        expect(url()).toBe("/wallet");

        await press();
        expect(url()).toBe("/chats");
    });

    test("invariant 3: a page gone to as something closes is the one landed on", async () => {
        const { app, chat } = await inConversation();
        app.open = ["sheet"];
        await settled();
        const go = await goingBack(() => (app.open = []));
        navigate("/chats/user/another");
        await settled();
        expect(url()).toBe("/chats/user/another");
        // the one entry is gone back over once (jsdom drops a second go, a browser wouldn't)
        expect(go).toHaveBeenCalledTimes(1);
        await press();
        expect(url()).toBe(chat);
    });

    test("invariant 3: a link that redirects leaves nothing under the page it ends on", async () => {
        const { app } = await inConversation();
        // as the shell has it: what's open is the old page's until the route changes
        let open = 1;
        app.entries.follow({ count: () => open, closeTop: () => {} });
        const follow = onRoute;
        onRoute = () => {
            open = 0;
            follow();
        };
        app.entries.changed();
        await settled();
        navigate("/favourite/threads");
        app.entries.changed();
        await settled();
        expect(url()).toBe("/favourite");
        // it took the chat's place (navigationMode), so the chats are under it
        await press();
        expect(url()).toBe("/chats");
    });

    test("invariant 3: the last of two navigations is the one that happens", async () => {
        const { app } = await inConversation();
        app.open = ["sheet"];
        await settled();
        navigate("/notifications");
        navigate("/wallet");
        await settled();
        expect(url()).toBe("/wallet");
    });

    test("invariant 4: closes what's still open on a tab returned to", async () => {
        const { app, chat } = await inConversation();
        app.open = ["details", "members"];
        await settled();
        navigate("/wallet");
        await settled();
        expect(app.open).toEqual([]);
        navigate(chat);
        await settled();
        expect(app.open).toEqual(["details", "members"]);

        await press();
        expect(app.open).toEqual(["details"]);
        expect(url()).toBe(chat);
    });

    test("invariant 5: leaves open what refuses, and is there for the next press", async () => {
        const { app, chat } = await inConversation();
        app.open = ["details", "busy"];
        await settled();
        app.refuses = (top) => top === "busy";
        await press();
        await press();
        expect(app.open).toEqual(["details", "busy"]);
        expect(url()).toBe(chat);

        app.refuses = () => false;
        await press();
        expect(app.open).toEqual(["details"]);
    });

    test("invariant 5: asking about unsaved changes is one more thing open", async () => {
        const { app, chat } = await inConversation();
        app.open = ["edit"];
        await settled();
        app.refuses = (top) => {
            if (top === "edit") app.open = ["edit", "discard?"];
            return top === "edit";
        };
        await press();
        expect(app.open).toEqual(["edit", "discard?"]);
        await press();
        expect(app.open).toEqual(["edit"]);
        expect(url()).toBe(chat);
    });

    test("invariant 6: forward opens and closes nothing, and back works after it", async () => {
        const { app, chat } = await inConversation();
        app.open = ["details", "sheet"];
        await settled();
        await press();
        await press("forward");
        expect(app.open).toEqual(["details"]);
        expect(url()).toBe(chat);

        await press();
        expect(app.open).toEqual([]);
        await press();
        expect(url()).toBe("/chats");
    });

    test("invariant 7: goes to the page before after a reload with things open", async () => {
        const { app } = await inConversation();
        app.open = ["details", "sheet"];
        await settled();
        // the page again, with the history as it was and nothing open
        cleanups.pop()?.();
        start();
        await settled();

        await press();
        expect(url()).toBe("/chats");
    });

    test("invariant 8: goes back a step of the signed-out start, then off it", async () => {
        history.pushState(null, "", "/chats");
        history.pushState(null, "", "/wallet");
        const app = start();
        const steps = new StartStack();
        app.entries.follow({ count: () => steps.steps.length - 1, closeTop: () => steps.back() });
        steps.go("link");
        app.entries.changed();
        await settled();

        await press();
        expect(steps.top).toBe("welcome_back");
        await press();
        expect(steps.top).toBe("welcome");
        expect(url()).toBe("/wallet");
        await press();
        expect(url()).toBe("/chats");
    });

    test("invariant 9: a native app's history has no entries for what's open", async () => {
        const { app, chat } = await inConversation(true);
        const length = history.length;
        app.open = ["details", "sheet"];
        await settled();
        expect(history.length).toBe(length);
        navigate("/wallet");
        expect(url()).toBe("/wallet");
        expect(chat).not.toBe(url());
    });
});
