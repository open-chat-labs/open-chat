<!-- The daily CHIT (?chit), ChitDialog over the page (8d, #10130): the streak, today's claim, the
     balance, and the ways to the CHIT settings (the profile's CHIT section), the leaderboard
     (?hof), the ways to earn (?chit=earn), buying streak insurance (?chit=insurance) and the
     streak hero's Streak years (?chit=years), each opened in its place over the same backdrop, as
     is today's puzzle (?chit=puzzle). Claiming is
     as the old CHIT modal's: an already claimed day just moves the countdown on (the client does
     it); a claim made bursts confetti (ChitDialog's own). -->
<script lang="ts">
    import {
        achievementList,
        achievements,
        achievementsStore,
        chitStateStore,
        dailyPuzzleStore,
        latestSuccessfulUpdatesLoop,
        offlineStore,
        streakInsuranceStore,
        type ExternalAchievement,
        type OpenChat,
        type ResourceKey,
    } from "@client";
    import ChitDialog, {
        type ChitAction,
    } from "@openchat/ui/src/features/components/ChitDialog.svelte";
    import { disableChit } from "@src/stores/settings";
    import { now500 } from "@src/stores/time";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import EmptyState from "@openchat/ui/src/lib/components/EmptyState.svelte";
    import { chitView } from "./chitLoading";
    import { getContext, onMount } from "svelte";
    import type { DialogProps, LinkedDialog } from "../app/dialogs";
    import { canGoBack, goBack, openFromDialog } from "../app/linkedDialogs.svelte";
    import { achievementsCount } from "@src/logic/chit/achievements";
    import { chitDialogProps } from "./chit.adapter";
    import { puzzleCardProps } from "@src/logic/dailyPuzzle/puzzleCard";
    import { playableDailyPuzzleRows } from "@src/core/dailyPuzzle/playable";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { _ } from "svelte-i18n";
    import { loadExternalAchievements, type Loaded } from "@src/logic/chit/externalAchievements";

    let { onClose }: DialogProps<Extract<LinkedDialog, { kind: "chit" }>> = $props();

    const client = getContext<OpenChat>("client");

    // the "Ways to earn" count: the partners' achievements are loaded as it opens
    // (and passed on to the ways to earn, which needn't load them again); which are still open is
    // worked out when they're loaded
    let external = $state<Loaded<ExternalAchievement[]>>();
    onMount(async () => {
        external = await loadExternalAchievements(client);
    });
    const earn = $derived(
        achievementsCount(
            achievementList(
                achievements,
                $achievementsStore,
                external?.value ?? [],
                external?.at ?? Date.now(),
            ),
        ),
    );

    const chit = $derived(
        chitDialogProps(
            {
                chit: $chitStateStore,
                lastSync: $latestSuccessfulUpdatesLoop,
                disabled: $disableChit,
                now: $now500,
            },
            $streakInsuranceStore,
        ),
    );
    const view = $derived(chitView(chit !== undefined, $offlineStore));

    // the dialog shows the claim once this settles, and an error if it throws; claimed already
    // (on another device, or before the dialog knew) is nothing claimed: no claim plays, and the
    // client moves the countdown on
    async function claim(): Promise<boolean> {
        const resp = await client.claimDailyChit();
        return resp.kind === "success";
    }

    // today's puzzle card: the first not solved, or the last solved once all are (which opens on
    // its result), or that there's none today
    const puzzle = $derived(
        puzzleCardProps(playableDailyPuzzleRows($dailyPuzzleStore), $now500, (key: ResourceKey) =>
            interpolateNewUi($_, key),
        ),
    );

    // opened from another dialog (the profile's CHIT section): its back arrow returns to it
    const back = $derived(canGoBack() ? goBack : undefined);

    function act(action: ChitAction) {
        switch (action) {
            case "settings":
                openFromDialog({ kind: "profile", section: "chit" });
                return;
            case "leaderboard":
                openFromDialog({ kind: "leaderboard" });
                return;
            case "earn":
                openFromDialog({ kind: "achievements" });
                return;
            case "insurance":
                openFromDialog({ kind: "streak_insurance" });
                return;
            case "calendar":
                openFromDialog({ kind: "claim_history" });
                return;
            case "streakYears":
                openFromDialog({ kind: "streak_years" });
                return;
            case "puzzle":
                if (puzzle.gameId !== undefined) {
                    openFromDialog({ kind: "puzzle", gameId: puzzle.gameId });
                }
                return;
            case "puzzleHow":
                openFromDialog({ kind: "puzzle", gameId: puzzle.gameId, how: true });
                return;
            // a reminder and hiding the puzzle: not offered (puzzleMenu), the app has neither
        }
    }
</script>

{#if view === "offline"}
    <!-- offline before the first sync: it can't load till the app's back online (#10705) -->
    <DialogShell title="ui.chitDialog.title" width={560} height="auto" onBack={back} {onClose}>
        <EmptyState preset="offline" actionLabel="" />
    </DialogShell>
{:else}
    <!-- one dialog throughout: till the first sync it's loading, its data as skeleton shapes,
         and the data comes into the same dialog (no second entrance, focus kept) (#10705) -->
    <ChitDialog
        loading={chit === undefined}
        streak={chit?.streak ?? 0}
        balance={chit?.balance ?? 0}
        earned={chit?.earned ?? 0}
        daily={chit?.daily ?? 0}
        claimable={chit?.claimable}
        claimedToday={chit?.claimedToday}
        milestones={chit?.milestones}
        progress={chit?.progress}
        countdown={chit?.countdown}
        insured={chit?.insured}
        used={chit?.used}
        achievements={earn}
        puzzleState={puzzle.puzzleState}
        puzzleSub={puzzle.puzzleSub}
        puzzleTitle={puzzle.puzzleTitle}
        puzzleCountdown={puzzle.puzzleCountdown}
        puzzleMenu={[]}
        puzzleHow={puzzle.howToPlay ?? false}
        streakYears={chit !== undefined}
        onClaim={chit === undefined ? undefined : claim}
        onAction={act}
        onBack={back}
        {onClose} />
{/if}
