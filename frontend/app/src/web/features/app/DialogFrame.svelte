<!-- A dialog's first frame while its code loads (#10705, dialogFrame), in place of DialogScreen's
     spinner. Nothing in it is a copy of a screen's layout:
     - the daily puzzle and sharing a result: the screens' own loading states, from the same
       components (PuzzleLoading in PuzzleFrame; ChatPicker with its item and chats loading), from the
       eager chunk, so the screen takes their place unchanged;
     - the CHIT dialog: the library dialog's own loading state (ChitDialog `loading`), from the
       eager chunk (a `?chit` link opens it as the app starts);
     - the claim history: its library dialog's loading state too (ClaimHistoryDialog `loading`),
       but that and its calendar are too big for the eager chunk, so it's loaded as the dialog
       opens, ahead of the screen (dialogFrameLoaders, screenMayLoad). Till it's in, a shell with
       its title, Back and close on the dialogs' veil; the library dialog then takes its place
       carrying on its entrance (no second one).
     Back (named as the screen names it), close, the backdrop and Esc work as the screen's will. -->
<script lang="ts">
    import { currentUserStore } from "@client";
    import ChatPicker from "@openchat/ui/src/lib/components/ChatPicker.svelte";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import { calendarDay } from "@src/logic/chit/claimDays";
    import { utcMode } from "@src/stores/settings";
    import { untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import PuzzleFrame from "../chit/PuzzleFrame.svelte";
    import PuzzleLoading from "../chit/PuzzleLoading.svelte";
    import { claimHistoryBackLabel } from "../chit/chitLoading";
    import type { DialogFrameKind } from "./dialogFrame";
    import ChitDialog from "@openchat/ui/src/features/components/ChitDialog.svelte";
    import { claimHistoryFrameLoader } from "./dialogFrameLoaders";
    import { behindDialog, canGoBack, goBack } from "./linkedDialogs.svelte";
    import SkeletonBlock from "./SkeletonBlock.svelte";
    import SkeletonStatus from "./SkeletonStatus.svelte";

    let { kind, onClose }: { kind: DialogFrameKind; onClose: () => void } = $props();

    // opened from another dialog: its back arrow, as the screen's
    const back = canGoBack() ? goBack : undefined;
    const claimBackLabel = claimHistoryBackLabel(behindDialog()?.kind);

    // the library dialog for the CHIT kinds, loading as the frame opens (wanted at once)
    const library = untrack(() => kind) === "claim_history" ? claimHistoryFrameLoader() : undefined;
    library?.want();
    // how long the shell has shown when the library dialog takes its place: it carries on from there
    const opened = performance.now();
    const shownFor = $derived(library?.module !== undefined ? Math.round(performance.now() - opened) : 0);
</script>

{#if kind === "chit"}
    <ChitDialog loading streak={0} balance={0} earned={0} daily={0} onBack={back} {onClose} />
{:else if library !== undefined && library.module === undefined}
    <!-- the dialogs' veil, as the CHIT dialog and the claim history draw theirs (not DialogShell's
         lighter scrim), so the backdrop doesn't change as the dialog comes -->
    <div class="veiled">
        <DialogShell
            title="ui.claimHistoryDialog.title"
            width={600}
            height="auto"
            onBack={back}
            backLabel={claimBackLabel}
            {onClose}>
            <!-- not a copy of the calendar: one shape where it goes, one where the cover row goes,
                 till the dialog's own loading state is in -->
            <div class="shell-only" aria-busy="true">
                <SkeletonStatus />
                <SkeletonBlock shape="block" height="440px" />
                <SkeletonBlock shape="block" height="62px" />
            </div>
        </DialogShell>
    </div>
{:else if library?.module !== undefined}
    <!-- the library dialog's loading state; announced by the shell already if it showed -->
    <div class="continue" class:announced={shownFor > 50} style:--frame-shown-for="{shownFor}ms">
        {#if library.module !== undefined}
            {@const ClaimHistoryDialog = library.module.default}
            <ClaimHistoryDialog
                loading
                streak={0}
                today={calendarDay(Date.now())}
                joined={calendarDay(Number($currentUserStore.dateCreated))}
                utc={$utcMode}
                backLabel={claimBackLabel}
                onBack={back}
                {onClose} />
        {/if}
    </div>
{:else if kind === "puzzle"}
    <PuzzleFrame title={$_("dailyPuzzle.title")} onBack={back} {onClose}>
        <PuzzleLoading />
    </PuzzleFrame>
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
        display: flex;
        flex-direction: column;
        gap: 28px;
    }

    // lays nothing out: the library dialog carries on the shell's entrance from where it was, and
    // isn't announced a second time
    .continue {
        display: contents;

        > :global(.layer > :is(.oc-veil, .card)) {
            animation-delay: calc(-1 * var(--frame-shown-for, 0ms));
        }

        &.announced :global(.status[role="status"]) {
            display: none;
        }
    }
</style>
