import { blockOutcome, type BlockContext, type OpenChat } from "@client";
import { toastStore } from "@src/stores/toast";
import type { ScreenContext } from "../app/screens";
import { sendAfterUndo } from "../chats/removeWithUndo";

// The profile sheet's Block and Unblock, for every screen that opens the sheet (the members list,
// the conversation).

/**
 * Where someone removed, blocked or unblocked is hidden while its Undo shows (the shell's
 * PendingRemovals): the members list of `target` (a chat's or community's key) leaves them out.
 */
export function memberRemovalKey(target: string, userId: string): string {
    return `member:${target}:${userId}`;
}

/**
 * A block or unblock from someone's profile sheet, where it was opened (`where`: the group, or a
 * channel's community), with Undo, as the members list's ⋯: it's sent once the toast (`message`)
 * has gone, and Undo sends nothing. A refusal says so.
 */
export function blockFromProfile(
    client: Pick<OpenChat, "blockUserInContext" | "unblockUserInContext">,
    context: Pick<ScreenContext, "toast" | "removals">,
    key: string,
    userId: string,
    blocking: boolean,
    where: BlockContext,
    message: string,
): void {
    sendAfterUndo(context, key, message, async () => {
        const done = blocking
            ? client.blockUserInContext(where, userId)
            : client.unblockUserInContext(where, userId);
        const outcome = blockOutcome(blocking, await done);
        if (outcome.kind === "failed") toastStore.showOutcome(outcome);
    });
}
