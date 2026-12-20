import { getContext, setContext } from "svelte";

// A browser's back, for what has no URL: a screen pushed without one, an open sheet or menu, a step
// of the signed-out start. The browser only goes back through its history, so each of them gets an
// entry of its own there, at the URL of the page it's over, and Back closes the one on top rather
// than leaving the page. The old mobile app did this for its sliding pages (SlidingModals).
//
// Nothing that opens or closes touches the history itself. The shell says how many things are open
// and these entries are made to match: more are pushed as things open, and the ones left over once
// something has closed some other way (the header's arrow, Save) are gone back over. Each entry has
// its place over the page in its state, so a popstate, which says only where the browser landed,
// can be told apart: back, forward, or one this class caused.
//
// Only in a browser. The native apps' back never goes through the history (systemBack, edgeSwipe).

/** What's open over the page, as the shell has it. */
export type Layers = {
    /** How many things are open; undefined while the shell is still on its way to the URL's screen. */
    count: () => number | undefined;
    /** Closes the one on top. It may refuse (it's busy), or open something else (Discard changes?). */
    closeTop: () => void;
};

type Place = { url: string; depth: number };

// Longer than a browser takes to go back, short enough that a navigation waiting on it still goes
const TRAVEL_MS = 1000;

// How many entries over its page's own the current one is
function depthOf(state: unknown): number {
    if (state !== null && typeof state === "object" && "layer" in state) {
        return typeof state.layer === "number" ? state.layer : 0;
    }
    return 0;
}

function here(): Place {
    return { url: `${location.pathname}${location.search}`, depth: depthOf(history.state) };
}

export class BackEntries {
    #enabled: boolean;
    #layers: Layers | undefined;
    // where the browser was before the popstate being handled
    #at: Place = { url: "", depth: 0 };
    // going back over entries left over: the timer that gives up on it
    #travelling: ReturnType<typeof setTimeout> | undefined;
    // the navigation waiting to be on the page's own entry
    #waiting: (() => void) | undefined;
    // a navigation that's going back through the history itself: the timer that gives up on it
    #leaving: ReturnType<typeof setTimeout> | undefined;
    // the entries are about to be matched to what's open
    #matching: ReturnType<typeof setTimeout> | undefined;

    constructor(enabled: boolean) {
        this.#enabled = enabled;
    }

    /**
     * Follows the browser's back and forward until the returned call. Start it before the router,
     * which rewrites the current entry's state as it starts: a page reloaded with things open has
     * their entries still, and nothing open, so they're gone back over.
     */
    listen(): () => void {
        if (!this.#enabled) return () => {};
        this.#at = here();
        // capture: ahead of page.js, which mustn't take a step over the page for a new route
        const onPopstate = (e: PopStateEvent) => this.#onPopstate(e);
        window.addEventListener("popstate", onPopstate, { capture: true });
        if (this.#at.depth > 0) this.#travel(-this.#at.depth);
        return () => {
            window.removeEventListener("popstate", onPopstate, { capture: true });
            clearTimeout(this.#travelling);
            clearTimeout(this.#leaving);
            clearTimeout(this.#matching);
            this.#travelling = this.#leaving = this.#matching = undefined;
            this.#waiting = undefined;
        };
    }

    /** The shell's layers, which the entries match from now until the returned call. */
    follow(layers: Layers): () => void {
        this.#layers = layers;
        this.changed();
        return () => {
            if (this.#layers === layers) this.#layers = undefined;
        };
    }

    /** Something has opened or closed, or the URL has changed: the entries match it once it's settled. */
    changed(): void {
        if (!this.#enabled || this.#matching !== undefined) return;
        // a task, not a microtask. Svelte's effects have run by then (a sheet handing off to another
        // closes and opens in the same flush), and so has page.js's redirect, which takes the place
        // of the URL it's for in a task of its own
        this.#matching = setTimeout(() => {
            this.#matching = undefined;
            this.#match();
        });
    }

    /**
     * Runs a navigation on the page's own entry, going back over the ones on it first, so none is
     * left under the page it goes to. At once when there are none. Only the last one asked for
     * while it waits is run.
     */
    onPage(go: () => void): void {
        if (!this.#enabled) {
            go();
            return;
        }
        this.#waiting = go;
        if (this.#travelling !== undefined) return;
        const { depth } = here();
        if (depth > 0) this.#travel(-depth);
        else this.#goWaiting();
    }

    #match(): void {
        this.#at = here();
        // each of these gets here again once it has landed
        if (this.#travelling !== undefined || this.#leaving !== undefined) return;
        const open = this.#layers?.count();
        if (open === undefined) return;
        for (let layer = this.#at.depth + 1; layer <= open; layer++) {
            // the page's own state with it: page.js goes by its `path`
            history.pushState({ ...history.state, layer }, "");
        }
        if (this.#at.depth > open) this.#travel(open - this.#at.depth);
        this.#at = here();
    }

    #travel(by: number): void {
        this.#travelling = setTimeout(() => {
            // it never went: the navigation mustn't wait on it for ever
            this.#travelling = undefined;
            this.#goWaiting();
        }, TRAVEL_MS);
        history.go(by);
    }

    #onPopstate(e: PopStateEvent): void {
        const from = this.#at;
        const to = here();
        this.#at = to;
        const ours = this.#travelling !== undefined;
        clearTimeout(this.#travelling);
        clearTimeout(this.#leaving);
        this.#travelling = this.#leaving = undefined;

        const samePage = to.url === from.url;
        if (this.#waiting !== undefined || (samePage && (ours || to.depth !== from.depth))) {
            e.stopImmediatePropagation();
        }
        // one press closes one thing, however far the browser went (it may skip entries)
        if (!ours && samePage && to.depth < from.depth && (this.#layers?.count() ?? 0) > to.depth) {
            this.#layers?.closeTop();
        }
        if (this.#waiting !== undefined && to.depth > 0) this.#travel(-to.depth);
        else this.#goWaiting();
        this.changed();
    }

    #goWaiting(): void {
        const go = this.#waiting;
        if (go === undefined) return;
        this.#waiting = undefined;
        const before: unknown = history.state;
        go();
        // page.js writes the entry's state as it goes. Not written: it's on its way back through the
        // history, and an entry pushed now would be pushed on the page it's leaving
        if (history.state !== before) return;
        clearTimeout(this.#leaving);
        this.#leaving = setTimeout(() => {
            this.#leaving = undefined;
            this.changed();
        }, TRAVEL_MS);
    }
}

const KEY = "native.backEntries";

/** The router's, for the shell under it. */
export function provideBackEntries(entries: BackEntries): void {
    setContext(KEY, entries);
}

export function useBackEntries(): BackEntries {
    return getContext<BackEntries>(KEY);
}
