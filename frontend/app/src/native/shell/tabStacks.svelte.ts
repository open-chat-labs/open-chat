import { routeForScope } from "@client";
import {
    localKey,
    type LocalScreen,
    type NativeTabId,
    type StackStep,
    type TabsLocation,
} from "../router/locations";

// The five tabs' push stacks (native design notes §1 Structure 2): each tab keeps its own, so a tab
// comes back as it was left. The URL names the screen showing (router/locations.ts); a stack is
// that screen and the ones under it, which Back goes through. A screen with no URL (New chat, a
// builder) is pushed over it locally (`push`), showing at the URL under it, and taken off by Back
// (`popLocal`) or by the URL moving on: going to another screen from it replaces it, as picking
// someone in New chat opens the chat in its place.

/**
 * How a tab's stack changed, for the push motion: `push` adds screens over the old top, `pop`
 * takes screens off it, `replace` swaps the top for another (the screens under it stay), `same`
 * changes nothing that shows (a URL's detail, or the screen showing restacked under it: no
 * motion), and `switch` is another tab.
 */
export type StackChange = "push" | "pop" | "replace" | "same" | "switch";

/**
 * A tab's stack after it arrives at `next` (a URL's stack: its screen over the screens it sits on).
 * The stack keeps what it had up to the deepest screen the two share, and takes the rest from
 * `next`: going deeper pushes onto what's there, going to a screen already in the stack pops back
 * to it, and going sideways (another conversation, another community) replaces what's above the
 * screen in common. Screens are matched by key, and a shared screen takes `next`'s URL. Another
 * root (another community, Favourites for the list) is another stack: it replaces the old one.
 */
export function mergeStack(
    current: StackStep[] | undefined,
    next: StackStep[],
): { steps: StackStep[]; change: StackChange } {
    if (current === undefined || current.length === 0 || current[0].key !== next[0]?.key) {
        return { steps: next, change: backToRoot(current, next) ? "pop" : "replace" };
    }
    for (let j = next.length - 1; j >= 0; j--) {
        const i = current.findIndex((s) => s.key === next[j].key);
        if (i >= 0) {
            const steps = [...current.slice(0, i), ...next.slice(j)];
            return { steps, change: changeOf(current, steps) };
        }
    }
    return { steps: next, change: "replace" };
}

/**
 * Whether another root is a screen the old stack had under its top (by URL): going back to it is
 * a pop, which slides the top off, though the stack starts again (a channel joined from its join
 * bar: Back is to the community's page, now the tab's root rather than its preview over Explore).
 */
function backToRoot(current: StackStep[] | undefined, next: StackStep[]): boolean {
    const top = next[next.length - 1];
    if (current === undefined || next.length !== 1 || top === undefined) return false;
    return current.slice(0, -1).some((s) => s.url === top.url);
}

/**
 * Whether two screens are the same screen showing: its URL and kind, whatever its key (a
 * community's page, previewed or joined, at the root or over Explore).
 */
function sameShowing(a: StackStep | undefined, b: StackStep | undefined): boolean {
    return a !== undefined && b !== undefined && a.url === b.url && a.screen.kind === b.screen.kind;
}

function changeOf(before: StackStep[], after: StackStep[]): StackChange {
    const shared = commonKeys(before, after);
    if (shared === before.length && shared === after.length) return "same";
    if (shared === before.length) return "push";
    if (shared === after.length) return "pop";
    return "replace";
}

// How many screens from the root the two have in common
function commonKeys(a: StackStep[], b: StackStep[]): number {
    let n = 0;
    while (n < a.length && n < b.length && a[n].key === b[n].key) n++;
    return n;
}

function topUrl(steps: StackStep[]): string | undefined {
    return steps[steps.length - 1]?.url;
}

/**
 * A stack without a finished screen (ScreenContext.finished) and anything over it: the screens
 * under it. The same stack when the screen isn't in it, or is its root (a tab keeps its root).
 */
export function withoutStep(steps: StackStep[], key: string): StackStep[] {
    const at = steps.findIndex((s) => s.key === key);
    return at > 0 ? steps.slice(0, at) : steps;
}

function sameSteps(a: StackStep[], b: StackStep[]): boolean {
    return a.length === b.length && a.every((s, i) => s.key === b[i].key && s.url === b[i].url);
}

/**
 * Whether a stack still shows the screen a URL names, the local screens pushed over it aside: the
 * same URL can name another screen once what it shows has changed (a community joined from its
 * preview: the preview pushed over Explore becomes the tab's root). The screens under it may
 * differ (Explore, once a community is joined, would go over it): those stay as they were.
 */
export function sameScreen(current: StackStep[], next: StackStep[]): boolean {
    const urlBacked = current.filter((s) => !s.local);
    return urlBacked[urlBacked.length - 1]?.key === next[next.length - 1]?.key;
}

/**
 * The stack after "/" goes on to the user's chat list (/chats or /favourite), once the chats are in
 * (RouteEffects), if it has screens with no URL over "/": they stay, over that list. "/" only
 * stands in for the list, so a screen opened from it meanwhile (New group, while the chats load)
 * isn't taken off. None for any other arrival.
 */
function fromHome(current: StackStep[], next: StackStep[]): StackStep[] | undefined {
    const urlBacked = current.filter((s) => !s.local);
    const root = next[0];
    if (
        urlBacked.length !== 1 ||
        urlBacked.length === current.length ||
        urlBacked[0].url.split("?")[0] !== "/" ||
        next.length !== 1 ||
        root.screen.kind !== "chats" ||
        root.url.split("?")[0] !== routeForScope(root.screen.scope)
    ) {
        return undefined;
    }
    return [root, ...current.filter((s) => s.local).map((s) => ({ ...s, url: root.url }))];
}

export class TabStacks {
    // replaced whole on every change, never mutated
    #stacks = $state.raw<Partial<Record<NativeTabId, StackStep[]>>>({});
    #tab = $state<NativeTabId>("chats");
    #change = $state<StackChange>("switch");
    // a screen whose task is done, taken off its tab's stack once that tab is left (`finish`)
    #finished: { tab: NativeTabId; key: string } | undefined;

    /** The tab showing. */
    get tab(): NativeTabId {
        return this.#tab;
    }

    /** How the stack showing last changed. */
    get change(): StackChange {
        return this.#change;
    }

    /** The stack showing, from the tab's root to the screen on top. */
    get steps(): StackStep[] {
        return this.#stacks[this.#tab] ?? [];
    }

    /** A tab's stack, or none for a tab not opened yet. */
    stackOf(tab: NativeTabId): StackStep[] | undefined {
        return this.#stacks[tab];
    }

    /**
     * Takes in the place the URL names: that tab shows, and its stack goes there. The URL showing
     * keeps the stack it was entered with: the same URL again (its place worked out afresh after the
     * user's communities changed, say) changes nothing, so nothing moves under the user, unless it
     * now names other screens (a community joined from its preview: the preview, pushed over
     * Explore, becomes the tab's root, with the tab bar; it stayed pushed, with no tab bar).
     */
    arrive(location: TabsLocation): void {
        const switched = location.tab !== this.#tab;
        if (switched) this.#dropFinished();
        const current = this.#stacks[location.tab];
        if (
            current !== undefined &&
            topUrl(current) === topUrl(location.steps) &&
            sameScreen(current, location.steps)
        ) {
            // back to a tab left as it was, local screens and all
            if (switched) {
                this.#change = "switch";
                this.#tab = location.tab;
            }
            return;
        }
        const kept =
            switched || current === undefined ? undefined : fromHome(current, location.steps);
        if (kept !== undefined) {
            this.#set(kept, "same");
            return;
        }
        const { steps, change } = mergeStack(current, location.steps);
        if (!switched && current !== undefined && sameSteps(current, steps)) return;
        this.#stacks = { ...this.#stacks, [location.tab]: steps };
        // the same screen showing, its stack worked out again (a cold link's community, known
        // to be a preview once the user's communities are in; one joined): no motion, it's there
        // already
        const unmoved =
            current !== undefined &&
            sameShowing(current[current.length - 1], steps[steps.length - 1]);
        this.#change = switched ? "switch" : unmoved ? "same" : change;
        // the tab showing moved on without being left: a mark on it was for a leave that didn't follow
        if (!switched) this.#finished = undefined;
        this.#tab = location.tab;
    }

    /**
     * Marks a screen of the tab showing, by its key, finished (ScreenContext.finished), for the
     * navigation that comes next: if it leaves the tab for another, the screen comes off, with
     * anything over it, so the tab opens on the screen under it. If the tab's stack changes first
     * without leaving it (a push, a pop, another screen on the same tab), the mark is dropped, so a
     * leave much later doesn't take off what's been pushed since.
     */
    finish(key: string): void {
        if (!this.steps.some((s) => s.key === key)) return;
        this.#finished = { tab: this.#tab, key };
    }

    // the tab being left: its finished screen comes off
    #dropFinished(): void {
        const finished = this.#finished;
        if (finished === undefined || finished.tab !== this.#tab) return;
        this.#finished = undefined;
        const steps = this.#stacks[finished.tab];
        if (steps === undefined) return;
        this.#stacks = { ...this.#stacks, [finished.tab]: withoutStep(steps, finished.key) };
    }

    /**
     * Pushes a screen with no URL over the one showing. It shows at that one's URL; one already in
     * the stack is popped back to instead.
     */
    push(screen: LocalScreen): void {
        const steps = this.steps;
        const top = steps[steps.length - 1];
        if (top === undefined) return;
        const key = `local:${localKey(screen)}`;
        const at = steps.findIndex((s) => s.key === key);
        if (at >= 0) {
            this.#set(steps.slice(0, at + 1), "pop");
            return;
        }
        this.#set([...steps, { key, screen, url: top.url, local: true }], "push");
    }

    /** Back from a screen with no URL: takes it off. Whether the top was one. */
    popLocal(): boolean {
        const steps = this.steps;
        if (steps.length < 2 || !steps[steps.length - 1].local) return false;
        this.#set(steps.slice(0, -1), "pop");
        return true;
    }

    /** Takes every screen with no URL off the top (the tab tapped again). Whether there were any. */
    popLocals(): boolean {
        let popped = false;
        while (this.popLocal()) popped = true;
        return popped;
    }

    /** Whether the screen showing has no URL of its own. */
    get localTop(): boolean {
        const steps = this.steps;
        return steps[steps.length - 1]?.local === true;
    }

    /** How many screens with no URL the stack showing has. */
    get localCount(): number {
        return this.steps.filter((s) => s.local).length;
    }

    #set(steps: StackStep[], change: StackChange): void {
        this.#stacks = { ...this.#stacks, [this.#tab]: steps };
        this.#change = change;
        // the tab showing moved on without being left: the mark doesn't last
        this.#finished = undefined;
    }

    /** Where Back goes: the screen under the top, or none at a tab's root. */
    backUrl(): string | undefined {
        const steps = this.steps;
        return steps.length > 1 ? steps[steps.length - 2].url : undefined;
    }

    /** Where a tab opens: the screen it was left on, or none for a tab not opened yet. */
    topUrl(tab: NativeTabId): string | undefined {
        const steps = this.#stacks[tab];
        return steps?.[steps.length - 1]?.url;
    }

    /**
     * Gives a tab not opened yet its root, without showing it: a swipe draws the tab it drags in.
     * A tab already opened keeps its stack.
     */
    prime(tab: NativeTabId, root: StackStep): void {
        if (this.#stacks[tab] !== undefined) return;
        this.#stacks = { ...this.#stacks, [tab]: [root] };
    }

    /** A tab's root, once it's been opened. */
    root(tab: NativeTabId): StackStep | undefined {
        return this.#stacks[tab]?.[0];
    }
}
