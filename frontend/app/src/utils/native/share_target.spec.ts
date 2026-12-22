import { localUpdates, routeStore } from "@client";
import { resolve } from "@src/utils/routeTable.testing";
import { pendingShareStore } from "@stores/pendingShare";
import { afterEach, expect, test, vi } from "vitest";
import type { Share } from "../share";

vi.mock("@tauri-apps/api/core", () => ({
    addPluginListener: vi.fn(),
    convertFileSrc: (path: string) => `asset://${path}`,
}));
const nav = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("@utils/navigation", () => nav);

import { handleShareTarget } from "./share_target";

afterEach(() => {
    vi.restoreAllMocks();
    pendingShareStore.set(undefined);
});

function pending(): Share | undefined {
    let share: Share | undefined;
    pendingShareStore.subscribe((s) => (share = s))();
    return share;
}

/** Invariant (#10832): a share from another app goes only to the chat the user picks: one that
 * names no chat (or one the app doesn't know) waits for the picker and goes into no draft. */
test("invariant a share for no chat in particular waits for the picker, in no chat's draft", () => {
    const text = vi
        .spyOn(localUpdates.draftMessages, "setTextContent")
        .mockImplementation(() => {});
    const client = { messageContentFromFile: vi.fn() };
    const share = { mimeType: "text/plain", text: "look", files: [] };
    // a chat open, which is not one the user picked
    routeStore.set(resolve("/group/open"));

    // Android's shape: JSObject.put drops a null shortcutId, so the key isn't there
    handleShareTarget(client, share);
    expect(pending()?.text).toBe("look");
    pendingShareStore.set(undefined);
    handleShareTarget(client, { ...share, shortcutId: null });
    expect(pending()?.text).toBe("look");
    pendingShareStore.set(undefined);
    handleShareTarget(client, { ...share, shortcutId: "x:unknown" });
    expect(pending()?.text).toBe("look");

    expect(text).not.toHaveBeenCalled();
    expect(nav.navigate).not.toHaveBeenCalled();

    // a Direct Share names its chat, which the user picked in the system's share sheet
    handleShareTarget(client, { ...share, shortcutId: "g:g1" });
    expect(text).toHaveBeenCalledExactlyOnceWith(
        { chatId: { kind: "group_chat", groupId: "g1" } },
        "look",
    );
});
