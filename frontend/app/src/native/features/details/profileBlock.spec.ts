import type { BlockContext } from "@client";
import type { ToastAction, ToastUndo } from "@openchat/ui/src/native/toastQueue.svelte";
import { PendingRemovals } from "@src/logic/chats/pendingRemovals.svelte";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { blockFromProfile, memberRemovalKey, profileRemovalKey } from "./profileBlock";

const UNDO_MS = 4000;
const where: BlockContext = { kind: "group_chat", id: { kind: "group_chat", groupId: "g" } };

function setup() {
    const client = {
        blockUserInContext: vi.fn(async () => true),
        unblockUserInContext: vi.fn(async () => true),
    };
    let undo: ToastUndo | ToastAction | undefined;
    const context = {
        toast: vi.fn((_: string, u?: ToastUndo | ToastAction) => {
            undo = u;
            return () => {};
        }),
        removals: new PendingRemovals(UNDO_MS),
    };
    return { client, context, undo: () => typeof undo === "function" && undo() };
}

// Invariant 4 (#10837): a Block or Unblock from the profile sheet sends that call, for that user,
// in that chat, only after the Undo toast has gone; Undo sends nothing
describe("a block or unblock from the profile sheet", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    test("Block sends a block for that user in that chat, once the Undo has gone", () => {
        const { client, context } = setup();
        blockFromProfile(client, context, "k", "alice", true, where, "Blocked Alice");

        expect(context.toast).toHaveBeenCalledWith("Blocked Alice", expect.any(Function));
        expect(client.blockUserInContext).not.toHaveBeenCalled();
        vi.advanceTimersByTime(UNDO_MS);
        expect(client.blockUserInContext).toHaveBeenCalledExactlyOnceWith(where, "alice");
        expect(client.unblockUserInContext).not.toHaveBeenCalled();
    });

    test("Unblock sends an unblock for that user in that chat, once the Undo has gone", () => {
        const { client, context } = setup();
        blockFromProfile(client, context, "k", "alice", false, where, "Unblocked Alice");

        expect(client.unblockUserInContext).not.toHaveBeenCalled();
        vi.advanceTimersByTime(UNDO_MS);
        expect(client.unblockUserInContext).toHaveBeenCalledExactlyOnceWith(where, "alice");
        expect(client.blockUserInContext).not.toHaveBeenCalled();
    });

    // #11206: a mention in a community's details opens the sheet with no chat open
    test("a block offered with no chat open is for the community it's offered in", () => {
        const community: BlockContext = {
            kind: "community",
            id: { kind: "community", communityId: "c" },
        };
        expect(profileRemovalKey(undefined, community, "alice")).toBe(
            memberRemovalKey("community/c", "alice"),
        );
    });

    test("Undo sends nothing", () => {
        const { client, context, undo } = setup();
        blockFromProfile(client, context, "k", "alice", true, where, "Blocked Alice");

        undo();
        vi.advanceTimersByTime(UNDO_MS);
        expect(client.blockUserInContext).not.toHaveBeenCalled();
        expect(client.unblockUserInContext).not.toHaveBeenCalled();
    });
});
