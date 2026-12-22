<!-- The composer's "+" → Poll (5d): PollBuilderDialog, published at once as the old builders did
     (sendContent, replying to the draft's reply), its end stamped as it's sent. The dialog waits
     for the backend to take the poll, and keeps it with an error if it was refused (by the
     backend, the rules turned down, throttled, a send already on its way). -->
<script lang="ts">
    import { newPollContent, type OpenChat } from "@client";
    import PollBuilderDialog, {
        type PollDraft,
    } from "@openchat/ui/src/features/components/PollBuilderDialog.svelte";
    import { getContext } from "svelte";
    import type { DialogProps, LocalDialog } from "../app/dialogs";
    import { newPoll, pollLimits } from "@src/logic/builders/poll";

    let { dialog, onClose }: DialogProps<Extract<LocalDialog, { kind: "poll_builder" }>> = $props();

    const client = getContext<OpenChat>("client");

    async function publish(draft: PollDraft) {
        const outcome = await client.sendContent(
            dialog.context,
            newPollContent(newPoll(draft), Date.now()),
        );
        if (outcome.kind !== "posted") throw new Error(outcome.kind);
        onClose();
    }
</script>

<PollBuilderDialog limits={pollLimits} onPublish={publish} {onClose} />
