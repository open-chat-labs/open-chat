import type { ChitEvent, OpenChat } from "@client";
import { modal } from "@openchat/ui/src/lib/behaviours/modal";
import { chitPopup, disableChit } from "@src/stores/settings";
import { flushSync } from "svelte";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AchievementToasts } from "./achievementToasts.svelte";

// utils/devices.ts asks for matchMedia as it's imported, and jsdom has none
vi.hoisted(() => {
    window.matchMedia = (query: string) => ({ matches: false, media: query }) as MediaQueryList;
});

const earned = (type: string): ChitEvent =>
    ({
        amount: 1000,
        timestamp: 0n,
        reason: { kind: "achievement_unlocked", type },
    }) as ChitEvent;

let toasts: AchievementToasts;
let stop: () => void;

function host(ignore?: (dialog: Element) => boolean) {
    toasts = new AchievementToasts(
        { markAchievementsSeen: vi.fn() } as Pick<OpenChat, "markAchievementsSeen">,
        (key) => key,
    );
    stop = $effect.root(() => {
        $effect(() => toasts.playBetweenDialogs(ignore));
    });
    flushSync();
}

function earn(type: string) {
    toasts.earned([earned(type)]);
    flushSync();
}

/** What a mutation of the page leads to has run. */
async function settled() {
    await Promise.resolve();
    flushSync();
}

/** A dialog on the kit's stack (a DialogShell, a native sheet or menu). */
async function openDialog(): Promise<() => Promise<void>> {
    const el = document.createElement("div");
    document.body.append(el);
    const { destroy } = modal(el, () => {});
    await settled();
    return async () => {
        destroy();
        el.remove();
        await settled();
    };
}

/** One that isn't on the stack, as the composer's builders (Create swap offer). */
async function openBuilder(inside?: Element): Promise<() => Promise<void>> {
    const el = document.createElement("div");
    el.setAttribute("aria-modal", "true");
    if (inside !== undefined) el.append(inside);
    document.body.append(el);
    await settled();
    return async () => {
        el.remove();
        await settled();
    };
}

/** One that's always on the page, and a dialog only while it's open, as native's community switcher. */
async function openInPlace(): Promise<() => Promise<void>> {
    const el = document.body.appendChild(document.createElement("div"));
    await settled();
    el.setAttribute("aria-modal", "true");
    await settled();
    return async () => {
        el.removeAttribute("aria-modal");
        await settled();
    };
}

beforeEach(() => {
    chitPopup.set(true);
    disableChit.set(false);
});

afterEach(() => {
    stop();
    document.body.replaceChildren();
});

describe("achievement toasts and dialogs (#11393)", () => {
    test.each([
        ["a dialog", openDialog],
        ["a builder", openBuilder],
        ["a dialog that was already on the page", openInPlace],
    ])("invariant 1: one that's playing goes as %s opens", async (_, open) => {
        host();
        earn("received_direct_message");
        expect(toasts.current?.highlight).toBe("received_direct_message");
        const close = await open();
        expect(toasts.current).toBeUndefined();
        await close();
        expect(toasts.current?.highlight).toBe("received_direct_message");
    });

    test("invariants 1 and 2: those earned while dialogs are open wait for the last to close, then play in turn", async () => {
        host();
        const closeFirst = await openDialog();
        const closeSecond = await openBuilder();
        earn("received_direct_message");
        earn("sent_poll");
        expect(toasts.current).toBeUndefined();
        await closeSecond();
        expect(toasts.current).toBeUndefined();
        await closeFirst();
        expect(toasts.current?.highlight).toBe("received_direct_message");
        toasts.next();
        flushSync();
        expect(toasts.current?.highlight).toBe("sent_poll");
    });

    test("one plays over a dialog its host leaves out (the web's thread sheet)", async () => {
        const composer = document.createElement("div");
        host((dialog) => dialog.contains(composer));
        await openBuilder(composer);
        earn("received_direct_message");
        expect(toasts.current).toBeDefined();
        await openDialog();
        expect(toasts.current).toBeUndefined();
    });
});
