import type { MessageFormatter } from "@client";
import { interpolateNewUi } from "@src/i18n/i18n";
import type { PendingToastAction } from "@src/logic/moderation/pendingToast";
import type { AsyncUndo } from "@openchat/ui/src/native/toastQueue.svelte";
import type { ScreenContext } from "../app/screens";

// A platform moderator's action with no sheet of its own (unfreeze, un-suspend: logic/moderation's
// PendingToastAction) in the native toast: as a suspension's or a freeze's Undo, or run at once
// from a menu, saying "Unfreezing Book Club…" and then how it went.

/** The action as a toast's Undo: the toast says it's on its way, then how it went. */
export function undoWith(action: PendingToastAction, t: MessageFormatter): AsyncUndo {
    return {
        pending: interpolateNewUi(t, action.pending),
        run: async () => interpolateNewUi(t, (await action.run()).message),
    };
}

/** Runs the action now, in a pending toast; a failure says why in a toast of its own. */
export async function runInPendingToast(
    context: Pick<ScreenContext, "toast" | "pendingToast">,
    action: PendingToastAction,
    t: MessageFormatter,
): Promise<void> {
    const toast = context.pendingToast(interpolateNewUi(t, action.pending));
    const outcome = await action.run();
    if (outcome.kind === "success") {
        toast.done({ message: interpolateNewUi(t, outcome.message) });
    } else {
        toast.failed();
        context.toast(interpolateNewUi(t, outcome.message));
    }
}
