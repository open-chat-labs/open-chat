<!-- A dialog's first frame while its code loads (#10705, dialogFrame), in place of DialogScreen's
     spinner, from the eager chunk. Nothing in it is a copy of a screen's layout:
     - the daily puzzle and sharing a result: the screens' own loading states, from the same
       components (PuzzleLoading in its shell; ChatPicker with its item and chats loading), so the
       screen takes their place unchanged;
     - the CHIT dialog and the claim history: only a shell (their title, width, Back named as the
       screen names it, close), announced once as "Loading…". Their library dialogs would add some
       19 KB gzipped to the eager chunk, so instead their code is loaded right after startup
       (DialogHost), and this shell shows only when one is opened before that's in.
     Back, close, the backdrop and Esc work as the screen's will. -->
<script lang="ts">
    import ChatPicker from "@openchat/ui/src/lib/components/ChatPicker.svelte";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import { _ } from "svelte-i18n";
    import PuzzleLoading from "../chit/PuzzleLoading.svelte";
    import { claimHistoryBackLabel } from "../chit/chitLoading";
    import type { DialogFrameKind } from "./dialogFrame";
    import { behindDialog, canGoBack, goBack } from "./linkedDialogs.svelte";
    import SkeletonStatus from "./SkeletonStatus.svelte";

    let { kind, onClose }: { kind: DialogFrameKind; onClose: () => void } = $props();

    // opened from another dialog: its back arrow, as the screen's
    const back = canGoBack() ? goBack : undefined;
</script>

{#if kind === "chit" || kind === "claim_history"}
    <!-- the dialogs' veil, as the CHIT dialog and the claim history draw theirs (not DialogShell's
         lighter scrim), so the backdrop doesn't change at the hand-off -->
    <div class="veiled">
    <DialogShell
        title={kind === "chit" ? "ui.chitDialog.title" : "ui.claimHistoryDialog.title"}
        width={kind === "chit" ? 560 : 600}
        height="auto"
        onBack={back}
        backLabel={kind === "chit" ? undefined : claimHistoryBackLabel(behindDialog()?.kind)}
        {onClose}>
        <div class="shell-only" aria-busy="true"><SkeletonStatus /></div>
    </DialogShell>
    </div>
{:else if kind === "puzzle"}
    <DialogShell title={$_("dailyPuzzle.title")} width={560} height="auto" onBack={back} {onClose}>
        <PuzzleLoading />
    </DialogShell>
{:else}
    <ChatPicker
        title={$_("dailyPuzzle.share")}
        itemLoading
        chatsLoading
        chats={[]}
        onBack={back}
        {onClose} />
{/if}

<style lang="scss">
    // lays nothing out: only gives the shell's scrim the dialogs' veil (DialogScreen's keep-veil)
    .veiled {
        display: contents;

        > :global(.layer > .scrim) {
            background: var(--oc-veil, rgba(3, 3, 6, 0.72));
            backdrop-filter: var(--oc-veil-blur, blur(4px));
            -webkit-backdrop-filter: var(--oc-veil-blur, blur(4px));
        }
    }

    .shell-only {
        min-height: 320px;
    }
</style>
