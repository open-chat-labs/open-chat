<!-- A platform moderator freezes a group or a community (#11014), from the conversation's or the
     community's menu, on the calls the web's freeze confirm makes (logic/moderation/freeze:
     freeze, then unfreeze for its Undo): what freezing stops, an optional reason (who sees it is
     freezeConfirmText's hint), and Freeze, which spins with nothing dismissing the sheet until the
     backend answers (PendingAction). A failure says so under the reason, kept for another try; a
     success closes it with a toast ("… has been frozen") whose Undo unfreezes.
     TODO(design): no freeze sheet in the design; a sheet (notes §1) as SuspendSheet's. -->
<script lang="ts" module>
    import type { FreezeTarget } from "@src/logic/moderation/freeze";

    export type FreezeRequest = { target: FreezeTarget; name: string };
</script>

<script lang="ts">
    import type { OpenChat } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import TextArea from "@openchat/ui/src/lib/components/TextArea.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import {
        freeze,
        FREEZE_REASON_MAX_LENGTH,
        freezeConfirmText,
        freezeReason,
        unfreeze,
    } from "@src/logic/moderation/freeze";
    import { PendingAction } from "@src/logic/moderation/pendingAction.svelte";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import { softKeyboard } from "../../aboveKeyboard.svelte";
    import type { ScreenContext } from "../app/screens";
    import { undoWith } from "./moderationToast";

    type Props = {
        /** What to freeze; none keeps the sheet closed. */
        request: FreezeRequest | undefined;
        context: ScreenContext;
        onClose: () => void;
    };

    let { request, context, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");

    // the last one shown stays while the sheet slides away
    let lastShown: FreezeRequest | undefined;
    const shown = $derived.by(() => {
        if (request !== undefined) lastShown = request;
        return lastShown;
    });
    const text = $derived(shown === undefined ? undefined : freezeConfirmText(shown.target, shown.name));

    let action = $state(new PendingAction());
    let typed = $state("");
    const reason = $derived(freezeReason(typed));

    // a new opening starts afresh
    $effect.pre(() => {
        if (request === undefined) return;
        typed = "";
        action = new PendingAction();
    });

    // nothing dismisses it while the freeze is on its way: its outcome has to be seen
    function close() {
        if (!action.busy) onClose();
    }

    async function confirm() {
        const req = request;
        if (req === undefined || reason.kind !== "ok") return;
        const given = reason.reason;
        const outcome = await action.run(() => freeze(client, req.target, req.name, given));
        if (outcome === undefined) return;
        onClose();
        context.toast(
            interpolateNewUi($_, outcome.message),
            undoWith(unfreeze(client, req.target, req.name), $_),
        );
    }
</script>

<BottomSheet
    open={request !== undefined}
    onClose={close}
    title={text === undefined ? "" : interpolateNewUi($_, text.title)}
    keyboard={softKeyboard.covering}>
    {#if text !== undefined}
        <div class="body">
            <p class="message">{interpolateNewUi($_, text.body)}</p>
            <div class="reason">
                <span class="label">{$_("freezeConfirm.reasonLabel")}</span>
                <TextArea
                    value={typed}
                    placeholder={interpolateNewUi($_, text.reasonHint)}
                    maxLength={FREEZE_REASON_MAX_LENGTH}
                    error={action.error !== undefined}
                    errorText={action.error === undefined ? "" : interpolateNewUi($_, action.error)}
                    onInput={(e) => (typed = e.currentTarget.value)} />
            </div>
        </div>
        <div class="foot">
            <Button
                label={$_("freezeConfirm.confirm")}
                variant="danger"
                size="lg"
                fullWidth
                disabled={reason.kind !== "ok"}
                busy={action.busy}
                onClick={() => void confirm()} />
        </div>
    {/if}
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .body {
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
        padding: var(--space-4) var(--space-16) var(--space-16);
    }

    .message {
        margin: 0;
        font: var(--weight-regular) text-size(15px) / 1.45 var(--font-sans);
        color: var(--ink-2);
    }

    .reason {
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
    }

    .label {
        padding: 0 var(--space-4);
        font: var(--weight-semibold) text-size(12px) / 1.2 var(--font-sans);
        color: var(--ink-4);
        text-transform: uppercase;
        letter-spacing: 0.04em;
    }

    .foot {
        padding: var(--space-10) var(--space-16) calc(var(--safe-bottom) + 12px);
        box-shadow: inset 0 1px 0 var(--line-1);
    }
</style>
