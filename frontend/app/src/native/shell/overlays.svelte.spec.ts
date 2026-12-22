import { flushSync } from "svelte";
import {
    Overlays,
    ScreenOverlays,
    useBlockingOverlay,
    useOverlay,
    useOverlayIn,
} from "./overlays.svelte";

describe("what's open over the screens", () => {
    test("closes the one opened last first", () => {
        const overlays = new Overlays();
        const closed: string[] = [];
        overlays.add(() => closed.push("sheet"));
        overlays.add(() => closed.push("menu"));
        expect(overlays.any).toBe(true);
        expect(overlays.closeTop()).toBe(true);
        expect(closed).toEqual(["menu"]);
        expect(overlays.closeTop()).toBe(true);
        expect(closed).toEqual(["menu", "sheet"]);
        expect(overlays.any).toBe(false);
    });

    test("has nothing to close when nothing's open", () => {
        expect(new Overlays().closeTop()).toBe(false);
    });

    test("forgets one that closed by itself", () => {
        const overlays = new Overlays();
        const closed: string[] = [];
        overlays.add(() => closed.push("sheet"));
        const unregister = overlays.add(() => closed.push("menu"));
        unregister();
        overlays.closeTop();
        expect(closed).toEqual(["sheet"]);
    });

    test("leaves one open while it's busy, and back is used up", () => {
        const overlays = new Overlays();
        const closed: string[] = [];
        let busy = true;
        overlays.add(() => closed.push("screen's sheet"));
        overlays.add(
            () => closed.push("deleting"),
            () => busy,
        );
        expect(overlays.closeTop()).toBe(true);
        expect(closed).toEqual([]);
        expect(overlays.closeTop()).toBe(true);
        expect(closed).toEqual([]);
        busy = false;
        expect(overlays.closeTop()).toBe(true);
        expect(closed).toEqual(["deleting"]);
        expect(overlays.closeTop()).toBe(true);
        expect(closed).toEqual(["deleting", "screen's sheet"]);
    });

    test("keeps a component's overlay registered while it's open", () => {
        const overlays = new Overlays();
        const sheet = $state({ open: false });
        const cleanup = $effect.root(() => {
            useOverlay(
                overlays,
                () => sheet.open,
                () => (sheet.open = false),
            );
        });
        flushSync();
        expect(overlays.any).toBe(false);
        sheet.open = true;
        flushSync();
        expect(overlays.any).toBe(true);
        // system back closes it, through its own close
        overlays.closeTop();
        flushSync();
        expect(sheet.open).toBe(false);
        expect(overlays.any).toBe(false);
        // and it goes with the component
        sheet.open = true;
        flushSync();
        cleanup();
        expect(overlays.any).toBe(false);
    });

    // #11196 invariant 3: back can't dismiss the terms prompt, nor reach what's under it
    test("leaves a prompt that can't be dismissed open, and back is used up", () => {
        const overlays = new Overlays();
        const closed: string[] = [];
        overlays.add(() => closed.push("screen's sheet"));
        const prompt = $state({ open: true });
        const cleanup = $effect.root(() => {
            useBlockingOverlay(overlays, () => prompt.open);
        });
        flushSync();
        expect(overlays.closeTop()).toBe(true);
        expect(overlays.count).toBe(2);
        expect(closed).toEqual([]);
        // once it's accepted, back is the screen's again
        prompt.open = false;
        flushSync();
        expect(overlays.closeTop()).toBe(true);
        expect(closed).toEqual(["screen's sheet"]);
        cleanup();
    });

    // Invariant 4 (#11047): nothing that isn't on screen takes a back press
    test("closes one as the part of the screen it's in goes, and back isn't used up", () => {
        const overlays = new Overlays();
        const sheet = $state({ open: true, composer: true });
        const cleanup = $effect.root(() => {
            useOverlayIn(
                overlays,
                () => sheet.composer,
                () => sheet.open,
                () => (sheet.open = false),
            );
        });
        flushSync();
        expect(overlays.any).toBe(true);
        sheet.composer = false;
        flushSync();
        expect(overlays.closeTop()).toBe(false);
        // the composer back, the sheet stays closed
        sheet.composer = true;
        flushSync();
        expect(sheet.open).toBe(false);
        cleanup();
    });

    // #11206 invariant 8: a sheet left open under a screen that came from outside takes no back
    test("passes over what's open on a screen that isn't showing, until it is again", () => {
        const overlays = new Overlays();
        const closed: string[] = [];
        let top = "list";
        const list = new ScreenOverlays(overlays, () => top === "list");
        const chat = new ScreenOverlays(overlays, () => top === "chat");
        list.add(() => closed.push("list's menu"));
        expect(overlays.count).toBe(1);
        // a notification tap opens a chat over the list
        top = "chat";
        expect(overlays.any).toBe(false);
        expect(overlays.count).toBe(0);
        expect(overlays.closeTop()).toBe(false);
        chat.add(() => closed.push("chat's sheet"));
        expect(overlays.closeTop()).toBe(true);
        expect(closed).toEqual(["chat's sheet"]);
        // back on the list
        top = "list";
        expect(overlays.closeTop()).toBe(true);
        expect(closed).toEqual(["chat's sheet", "list's menu"]);
    });

    // #11170 invariant 5: every back asks, not only the first (SettingsEditorFrame's guard)
    test("keeps what registers again as what was over it closes", () => {
        const overlays = new Overlays();
        const editor = $state({ discarding: false });
        const cleanup = $effect.root(() => {
            useOverlay(
                overlays,
                () => !editor.discarding,
                () => (editor.discarding = true),
            );
            useOverlay(
                overlays,
                () => editor.discarding,
                () => (editor.discarding = false),
            );
        });
        flushSync();
        for (const asked of [true, false, true, false]) {
            overlays.closeTop();
            flushSync();
            expect(editor.discarding).toBe(asked);
            expect(overlays.count).toBe(1);
        }
        cleanup();
    });
});
