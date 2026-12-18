<!-- Streak years (?chit=years), StreakYearsDialog in the CHIT dialog's place over the same backdrop,
     from its streak hero, its back arrow returning to it: the streak year by year. An earned year's
     Replay plays that year's celebration over the app (YearCelebration, logic/chit) and closes the
     dialogs, as the design prototype does. The streak is the CHIT dialog's (dailyClaim). -->
<script lang="ts">
    import { chitStateStore, latestSuccessfulUpdatesLoop, offlineStore } from "@client";
    import StreakYearsDialog from "@openchat/ui/src/features/components/StreakYearsDialog.svelte";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import EmptyState from "@openchat/ui/src/lib/components/EmptyState.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import { disableChit } from "@src/stores/settings";
    import { now500 } from "@src/stores/time";
    import type { DialogProps, LinkedDialog } from "../app/dialogs";
    import { canGoBack, goBack } from "../app/linkedDialogs.svelte";
    import { dailyClaim } from "@src/logic/chit/dailyClaim";
    import type { CelebrationTier } from "@openchat/ui/src/lib/yearCelebration";
    import { chitView } from "./chitLoading";
    import { yearCelebration } from "./yearCelebrationContext";

    let { onClose }: DialogProps<Extract<LinkedDialog, { kind: "streak_years" }>> = $props();

    // unknown till the first sync, as the CHIT dialog's
    const streak = $derived(
        dailyClaim({
            chit: $chitStateStore,
            lastSync: $latestSuccessfulUpdatesLoop,
            disabled: $disableChit,
            now: $now500,
        })?.streak,
    );
    const view = $derived(chitView(streak !== undefined, $offlineStore));

    // opened from the CHIT dialog: its back arrow returns to it
    const back = $derived(canGoBack() ? goBack : undefined);

    const celebration = yearCelebration();

    // the dialog makes way for the celebration; a year it can't play (not reached, or the streak
    // not known yet) leaves it as it is
    function replay(tier: CelebrationTier) {
        if (celebration.replay(tier, streak).kind === "playing") onClose();
    }
</script>

{#if view === "ready" && streak !== undefined}
    <StreakYearsDialog
        {streak}
        onBack={back}
        {onClose}
        onReplayYear={replay} />
{:else}
    <!-- the user's CHIT isn't known till the first sync; offline, it can't load till the app's
         back online (#10705) -->
    <DialogShell
        title="ui.streakYearsDialog.title"
        width={560}
        height="auto"
        onBack={back}
        backLabel="ui.streakYearsDialog.backToChit"
        {onClose}>
        {#if view === "offline"}
            <EmptyState preset="offline" actionLabel="" />
        {:else}
            <div class="loading"><Spinner /></div>
        {/if}
    </DialogShell>
{/if}

<style lang="scss">
    // as a dialog that's still loading (DialogScreen)
    .loading {
        display: grid;
        place-items: center;
        min-height: 200px;
    }
</style>
