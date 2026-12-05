<!-- A platform moderator suspends someone, from their profile sheet, on the calls the web's suspend
     dialog makes (logic/moderation/chatModeration: suspendUser, then unsuspend for its Undo): who
     it is, the reason, and Suspend, which spins with nothing dismissing the sheet until the backend
     answers (PendingAction). A failure says so under the reason, kept for another try; a success
     closes it with a toast ("… has been suspended") whose Undo lifts it again.
     TODO(design): no suspend sheet in the design; a sheet (notes §1) with the web dialog's parts. -->
<script lang="ts">
    import { allUsersStore, type OpenChat } from "@client";
    import Avatar from "@openchat/ui/src/lib/components/Avatar.svelte";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import TextArea from "@openchat/ui/src/lib/components/TextArea.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { suspendee, suspendUser, unsuspend } from "@src/logic/moderation/chatModeration";
    import { PendingAction } from "@src/logic/moderation/pendingAction.svelte";
    import { swatchFor } from "@src/logic/swatch";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import { softKeyboard } from "../../aboveKeyboard.svelte";
    import type { ScreenContext } from "../app/screens";

    type Props = {
        /** Whom to suspend; none keeps the sheet closed. */
        userId: string | undefined;
        context: ScreenContext;
        onClose: () => void;
    };

    let { userId, context, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");

    // the last one shown stays while the sheet slides away
    let lastShown: string | undefined;
    const shownId = $derived.by(() => {
        if (userId !== undefined) lastShown = userId;
        return lastShown;
    });
    const who = $derived(shownId === undefined ? undefined : suspendee(shownId, $allUsersStore));

    let action = $state(new PendingAction());
    let reason = $state("");

    // a new opening starts afresh
    $effect.pre(() => {
        if (userId === undefined) return;
        reason = "";
        action = new PendingAction();
    });

    // nothing dismisses it while the suspension is on its way: its outcome has to be seen
    function close() {
        if (!action.busy) onClose();
    }

    async function suspend() {
        const target = userId;
        if (target === undefined) return;
        const outcome = await action.run(() =>
            suspendUser(client, target, reason, allUsersStore.value),
        );
        if (outcome === undefined) return;
        onClose();
        const lift = unsuspend(client, target, allUsersStore.value);
        context.toast(interpolateNewUi($_, outcome.message), {
            pending: interpolateNewUi($_, lift.pending),
            run: async () => interpolateNewUi($_, (await lift.run()).message),
        });
    }
</script>

<BottomSheet
    open={userId !== undefined}
    onClose={close}
    title={$_("suspendUser")}
    keyboard={softKeyboard.covering}>
    {#if shownId !== undefined && who !== undefined}
        <div class="body">
            <div class="who">
                <Avatar size={40} url={who.avatarUrl} color={swatchFor(shownId)} />
                <span class="names">
                    <span class="name">{who.name}</span>
                    {#if who.handle !== undefined}<span class="handle">{who.handle}</span>{/if}
                </span>
            </div>
            <TextArea
                value={reason}
                placeholder={$_("reasonForSuspension")}
                maxLength={512}
                error={action.error !== undefined}
                errorText={action.error === undefined ? "" : interpolateNewUi($_, action.error)}
                onInput={(e) => (reason = e.currentTarget.value)} />
        </div>
        <div class="foot">
            <Button
                label={$_("suspend")}
                variant="danger"
                size="lg"
                fullWidth
                busy={action.busy}
                onClick={() => void suspend()} />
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

    .who {
        display: flex;
        align-items: center;
        gap: var(--space-12);
    }

    .names {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .name {
        font: var(--weight-semibold) text-size(15px) / 1.2 var(--font-sans);
        @include truncate;
    }

    .handle {
        font: var(--weight-medium) text-size(13px) / 1.2 var(--font-mono);
        color: var(--ink-4);
        @include truncate;
    }

    .foot {
        padding: var(--space-10) var(--space-16) calc(var(--safe-bottom) + 12px);
        box-shadow: inset 0 1px 0 var(--line-1);
    }
</style>
