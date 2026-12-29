<!-- The requirements joining a group, channel or community has (8b #10128): JoinGateDialog over the gates' evaluation
     (logic/access/GateEvaluation), a level at a time: a gated channel in a gated community shows the community's
     requirements, then the channel's, in a dialog each, titled for its level ("Join community", "Join channel");
     nothing is approved or sent until the last is met. "Pay and join" records the user's choice (logic/join/joinGate:
     the gates' own amounts) and carries the join on through the client (the PIN, the approval, the join). The dialog
     leaves once joined; while the join doesn't go through (the PIN dismissed, the approval or the join failed) it
     stays, with a toast saying why, and "Pay and join" records the user's choice again. A gate the backend found
     unmet starts the requirements again, with the one it named not met (`refusal`) until "Check again" or Diamond.
     Closing drops the join.
     A channel whose community the user isn't in is two joins, the community's then the channel's, each paying what was
     chosen at its own level (submitGatesByLevel, #11454). If only the first goes through, the dialog stays on the
     channel's requirements with a notice that they're in the community, and "Pay and join" joins only the channel; with
     nothing left to meet it leaves, and the toast says so.
     "Get Diamond" hands over to the Diamond dialog, whose back arrow hands back to this one, the evaluation as it
     was and the Diamond row re-evaluated. For a join that asks for lifetime Diamond it offers the lifetime plan only;
     in an "any" gate that also takes any Diamond, the row pressed decides. Where the channel after it takes lifetime
     Diamond or something else, it offers every plan, with a note saying so. -->
<script lang="ts">
    import {
        currentUserIdStore,
        enhancedCryptoLookup,
        isDiamondStore,
        isLifetimeDiamondStore,
        nervousSystemLookup,
        PAYMENT_GATE_OWNER_PERCENT,
        i18nKey,
        type OpenChat,
        type ResourceKey,
    } from "@client";
    import JoinGateDialog from "@openchat/ui/src/features/components/JoinGateDialog.svelte";
    import { interpolateNewUi } from "@i18n/i18n";
    import {
        GateEvaluation,
        refusalNamesRequirement,
    } from "@src/logic/access/gateEvaluation.svelte";
    import {
        dropJoin,
        joinFailure,
        joinTargetName,
        submitGatesByLevel,
    } from "@src/logic/join/joinFlow.svelte";
    import { toastStore } from "@src/stores/toast";
    import { recordGateChoice } from "@src/logic/join/joinGate";
    import { userWalletAddress } from "@src/logic/wallet/receiveAddress";
    import { getContext, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import type { DialogProps, JoinGateDialog as JoinGateDialogKind } from "../app/dialogs";
    import { showJoinStep } from "./join";
    import { joinGateProps, paidLeaves, type JoinGateProps } from "./joinGate.adapter";

    let { dialog, onClose, dialogs }: DialogProps<JoinGateDialogKind> = $props();

    const client = getContext<OpenChat>("client");

    // the gates as the dialog was opened with them, walked a level at a time: the one under way
    // when the Diamond dialog hands back (a membership bought re-evaluates it, and the refusal no
    // longer stands), else a new one
    let evaluation = $state.raw(
        untrack(() => {
            if (dialog.evaluation === undefined) {
                return new GateEvaluation(client, dialog.gates, dialog.refusal);
            }
            dialog.evaluation.clearRefusal();
            return dialog.evaluation;
        }),
    );
    // the level showing: each has a dialog of its own
    let level = $state(0);
    // the user is in the channel's community now, but not the channel
    let notice = $state.raw(untrack(() => dialog.notice));

    const text = (key: ResourceKey) => interpolateNewUi($_, key);
    // the last level's, kept while its join is on its way: the evaluation has moved past it then,
    // and the dialog stays to show how the join went
    let held: JoinGateProps | undefined;
    const gateProps = $derived.by(() => {
        if (evaluation.gate === undefined) return held;
        held = joinGateProps(
            evaluation.gate,
            evaluation.leaves,
            $enhancedCryptoLookup,
            $nervousSystemLookup,
            text,
            evaluation.shortfalls,
        );
        return held;
    });
    const depositAddress = $derived(
        userWalletAddress($currentUserIdStore, () => client.OcIdentityPrincipal),
    );

    // a level's dialog leaving once its requirements are met hands over to the next level's
    function close(from: number) {
        if (from !== level) return;
        dropJoin(dialog.target);
        onClose();
    }

    // resolves once this level is met (the dialog leaves, for the next level's or for good); a
    // choice that doesn't meet it, or a join that doesn't go through, rejects, and the dialog stays
    // and says it couldn't join. A join that doesn't go through puts the last level back as it was
    // before this choice, so "Pay and join" records the user's choice again, changed or not (the
    // client doesn't approve, or charge the fee for, a payment it approved moments ago again). A
    // gate the backend found unmet starts again from the first level, the requirement it named not
    // met; one it named that isn't shown leaves the dialog as it was, with a toast
    async function join(result: {
        paid: { id?: string }[];
        neurons?: string[];
    }): Promise<void> {
        const putBack = evaluation.checkpoint();
        const recorded = recordGateChoice(
            evaluation,
            { paid: paidLeaves(result.paid), neurons: (result.neurons ?? []).map(Number) },
            (ledger) => $enhancedCryptoLookup.get(ledger)?.transferFee,
        );
        switch (recorded.kind) {
            case "incomplete":
                if (recorded.balanceShort) {
                    toastStore.showFailureToast(i18nKey("access.paymentLeavesBalanceShort"));
                }
                if (recorded.paymentsShort) {
                    toastStore.showFailureToast(i18nKey("access.paymentsExceedBalance"));
                }
                throw new Error("the requirements aren't met");
            case "next_level":
                level += 1;
                return;
        }
        const step = await submitGatesByLevel(
            client,
            dialog.target,
            recorded.gateCheck,
            evaluation.checksByLevel,
        );
        switch (step.kind) {
            case "joined_community_only": {
                // the community's level is done with: what's left is the channel's alone
                const { failure } = step;
                const joined = i18nKey("access.joinedCommunityNotChannel", {
                    community: step.community,
                    channel: joinTargetName(dialog.target),
                });
                const channelOnly = new GateEvaluation(
                    client,
                    step.gates,
                    failure.kind === "gate_check_failed" ? failure.reason : undefined,
                );
                if (channelOnly.gate === undefined) {
                    toastStore.showFailureToast(joined);
                    return;
                }
                evaluation = channelOnly;
                notice = joined;
                level += 1;
                if (failure.kind === "failed") toastStore.showFailureToast(failure.message);
                // the community's payment has come out of them
                void refreshLedgers();
                throw new Error("the channel's join didn't go through");
            }
            case "cancelled":
                putBack();
                throw new Error("the PIN prompt was dismissed");
            case "gate_check_failed":
                putBack();
                if (refusalNamesRequirement(step.gates, step.reason)) {
                    evaluation = new GateEvaluation(client, step.gates, step.reason);
                    level += 1;
                } else {
                    toastStore.showFailureToast(joinFailure(step));
                }
                throw new Error("the join didn't go through");
            case "failed":
                putBack();
                toastStore.showFailureToast(joinFailure(step));
                throw new Error("the join didn't go through");
            default:
                showJoinStep(step, dialog.target, dialogs, dialog.name);
        }
    }

    // fresh balances: a refusal no longer stands
    async function refreshBalances(): Promise<unknown> {
        const refreshed = await refreshLedgers();
        evaluation.clearRefusal();
        return refreshed;
    }

    function refreshLedgers(): Promise<unknown> {
        const ledgers = new Set(
            evaluation.leaves.flatMap((l) =>
                l.kind === "payment_gate" || l.kind === "token_balance_gate"
                    ? [l.ledgerCanister]
                    : [],
            ),
        );
        return Promise.all([...ledgers].map((ledger) => client.refreshAccountBalance(ledger)));
    }

    // Diamond in this dialog's place, for the requirement `row`; its back arrow hands back to this
    // evaluation. It offers the plans that suit the join (#11226, #11264)
    function getDiamond(row: { id?: string }) {
        dialogs.handOff(
            dialog,
            {
                kind: "join_diamond",
                back: { ...dialog, evaluation, notice },
                offer: evaluation.diamondOffer(Number(row.id)),
            },
            "scrim",
        );
    }
</script>

{#snippet levelDialog(shown: number)}
    {#if gateProps !== undefined}
        <JoinGateDialog
            community={gateProps.community}
            title={gateProps.title}
            rule={gateProps.rule}
            gates={gateProps.gates}
            tokens={gateProps.tokens}
            {depositAddress}
            isDiamond={$isDiamondStore}
            isLifetime={$isLifetimeDiamondStore}
            recheckNotice={gateProps.recheckNotice}
            recurring={gateProps.recurring}
            notice={notice && text(notice)}
            ownerShare={PAYMENT_GATE_OWNER_PERCENT / 100}
            onGetDiamond={getDiamond}
            onJoin={join}
            onRecheck={refreshBalances}
            onClose={() => close(shown)}
        />
    {/if}
{/snippet}

{#key level}
    {@render levelDialog(level)}
{/key}
