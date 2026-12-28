// What's open over the screens (a bottom sheet, an anchored or long-press menu), newest last, so
// Android's system back, and a browser's (backEntries.ts), closes it before it pops a screen (native
// design notes §2). The kit's sheets and menus take `open` / `onClose`; the screen that opens one
// registers its close here while it's open (`useOverlay`).

import { untrack } from "svelte";

// `busy`: while it's true the overlay can't close (something's on its way, as an account being
// deleted), so back leaves it open, and is used up.
// `shown`: whether the screen it's on is the one showing (ScreenOverlays); none for the shell's own.
type Entry = { id: number; close: () => void; busy?: () => boolean; shown?: () => boolean };

// one left open on a screen that something else has come over isn't there to close
function showing(entry: Entry): boolean {
    return entry.shown?.() ?? true;
}

export class Overlays {
    // what's open, and the same list for what shows it. Only the first is read to change it: one
    // thing closing as another opens unregisters in an effect's teardown, where Svelte gives the
    // state as it was before, without the other
    #entries: Entry[] = [];
    #open = $state.raw<Entry[]>([]);
    #nextId = 1;

    /** Whether anything is open, on the screen showing or over it. */
    get any(): boolean {
        return this.#open.some(showing);
    }

    /** How many are open. */
    get count(): number {
        return this.#open.filter(showing).length;
    }

    /**
     * Registers something open, with how to close it. Returns the call that unregisters it. Neither
     * tracks what's open, so an effect can register. While `busy()`, it can't be closed. While not
     * `shown()`, it's passed over, as if it weren't open.
     */
    add(close: () => void, busy?: () => boolean, shown?: () => boolean): () => void {
        const id = this.#nextId++;
        this.#set([...this.#entries, { id, close, busy, shown }]);
        return () => this.#set(this.#entries.filter((entry) => entry.id !== id));
    }

    /** Closes what was opened last, unless it's busy; whether there was anything to close. */
    closeTop(): boolean {
        const top = this.#entries.findLast(showing);
        if (top === undefined) return false;
        if (top.busy?.()) return true;
        this.#set(this.#entries.filter((entry) => entry !== top));
        top.close();
        return true;
    }

    #set(entries: Entry[]): void {
        this.#entries = entries;
        this.#open = entries;
    }
}

/**
 * One screen's place in the shell's overlays (ScreenHost): what it opens counts only while the
 * screen is `shown`. A sheet left open on it as something from outside comes over it (a
 * notification tap, a deep link, an answered ring) doesn't take the next back, unseen; it's there
 * to close again once the screen is.
 */
export class ScreenOverlays extends Overlays {
    #all: Overlays;
    #shown: () => boolean;

    constructor(all: Overlays, shown: () => boolean) {
        super();
        this.#all = all;
        this.#shown = shown;
    }

    override get any(): boolean {
        return this.#all.any;
    }

    override get count(): number {
        return this.#all.count;
    }

    override add(close: () => void, busy?: () => boolean): () => void {
        return this.#all.add(close, busy, this.#shown);
    }

    override closeTop(): boolean {
        return this.#all.closeTop();
    }
}

/**
 * Keeps an overlay registered while `isOpen()`: call it while a component initialises, with the
 * close its sheet or menu's `onClose` does, and while it can't close, `busy`. Unregistered when it
 * closes or the component goes.
 */
export function useOverlay(
    overlays: Overlays,
    isOpen: () => boolean,
    close: () => void,
    busy?: () => boolean,
): void {
    $effect(() => {
        if (isOpen()) return overlays.add(close, busy);
    });
}

/**
 * As `useOverlay`, for a prompt that can't be dismissed (the terms to accept, #11196): while
 * `isOpen()` every back (Android's, a browser's, iOS's edge swipe) is used up on it and closes
 * nothing, neither the prompt nor what's under it.
 */
export function useBlockingOverlay(overlays: Overlays, isOpen: () => boolean): void {
    useOverlay(
        overlays,
        isOpen,
        () => {},
        () => true,
    );
}

/**
 * As `useOverlay`, for a sheet in a part of the screen that can go while it's open (the composer,
 * when the chat is blocked): it closes as that part goes, so it can't take a back press unseen, nor
 * come back with that part.
 */
export function useOverlayIn(
    overlays: Overlays,
    partShown: () => boolean,
    isOpen: () => boolean,
    close: () => void,
): void {
    useOverlay(overlays, isOpen, close);
    $effect(() => {
        if (isOpen() && !partShown()) untrack(close);
    });
}

/**
 * For kit rows that keep their menu inside (SettingsValue's `onMenuChange`): the callback to hand
 * them, which keeps the open menu's close registered while it's open. One for a page's rows, as
 * only one menu is open at a time. Call it while a component initialises.
 */
export function useMenuOverlay(overlays: Overlays): (close: (() => void) | undefined) => void {
    let closeMenu = $state<() => void>();
    useOverlay(
        overlays,
        () => closeMenu !== undefined,
        () => closeMenu?.(),
    );
    return (close) => (closeMenu = close);
}
