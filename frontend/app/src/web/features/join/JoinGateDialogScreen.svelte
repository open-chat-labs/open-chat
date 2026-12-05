<!-- The requirements joining a group, channel or community has (8b #10128): JoinGateDialog over the gates' evaluation
     (logic/access/GateEvaluation), a level at a time: a gated channel in a gated community shows the community's
     requirements, then the channel's, in a dialog each, titled for its level ("Join community", "Join channel");
     nothing is approved or sent until the last is met. "Pay and join" records the user's choice (logic/join/joinGate:
     the gates' own amounts) and carries the join on through the client (the PIN, the approval, the join). The dialog
     leaves once joined; while the join doesn't go through (the PIN dismissed, the approval or the join failed) it
     stays, with a toast saying why, and "Pay and join" records the user's choice again. A gate the backend found
     unmet starts the requirements again, with the one it named not met (`refusal`) until "Check again" or Diamond.
     A credential is verified with its issuer from its row (logic/join verifyCredential). Closing drops the join.
     "Get Diamond" hands over to the Diamond dialog, whose back arrow hands back to this one, the evaluation as it
     was and the Diamond row re-evaluated. -->
<script lang="ts">
    import {
        currentUserIdStore,
        enhancedCryptoLookup,
        isDiamondStore,
        isLifetimeDiamondStore,
        PAYMENT_GATE_OWNER_PERCENT,
        i18nKey,
        type OpenChat,
        type ResourceKey,
    } from "@client";
    import JoinGateDialog, {
        type Gate,
    } from "@openchat/ui/src/features/components/JoinGateDialog.svelte";
    import { interpolateNewUi } from "@i18n/i18n";
    import {
        GateEvaluation,
        refusalNamesRequirement,
    } from "@src/logic/access/gateEvaluation.svelte";
    import { dropJoin, joinFailure, submitGates } from "@src/logic/join/joinFlow.svelte";
    import { toastStore } from "@src/stores/toast";
    import { recordGateChoice, verifyCredential } from "@src/logic/join/joinGate";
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
        neuronConfirmed: boolean;
    }): Promise<void> {
        const putBack = evaluation.checkpoint();
        const recorded = recordGateChoice(
            evaluation,
            { paid: paidLeaves(result.paid), neuronConfirmed: result.neuronConfirmed },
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
        const step = await submitGates(client, dialog.target, recorded.gateCheck);
        switch (step.kind) {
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
        const ledgers = new Set(
            evaluation.leaves.flatMap((l) =>
                l.kind === "payment_gate" || l.kind === "token_balance_gate"
                    ? [l.ledgerCanister]
                    : [],
            ),
        );
        const refreshed = await Promise.all(
            [...ledgers].map((ledger) => client.refreshAccountBalance(ledger)),
        );
        evaluation.clearRefusal();
        return refreshed;
    }

    // a credential's row: verified with its issuer, the row then met, or a toast saying why not
    async function verify(gate: Gate): Promise<void> {
        const leaf = evaluation.leaves.find((l) => String(l.originalIndex) === gate.id);
        if (leaf?.kind !== "credential_gate") return;
        const outcome = await verifyCredential(client, evaluation, leaf);
        if (outcome.kind === "no_internet_identity") {
            toastStore.showFailureToast(
                i18nKey("identity.credentialWarning", { name: leaf.credential.credentialName }),
            );
        } else if (outcome.kind === "failed") {
            toastStore.showFailureToast(
                i18nKey(
                    "access.credential.credentialCheckFailed",
                    { credential: leaf.credential.credentialName },
                    leaf.level,
                    true,
                ),
            );
        }
    }

    // Diamond in this dialog's place; its back arrow hands back to this evaluation
    function getDiamond() {
        dialogs.handOff(dialog, { kind: "join_diamond", back: { ...dialog, evaluation } }, "scrim");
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
            recheckDays={gateProps.recheckDays}
            ownerShare={PAYMENT_GATE_OWNER_PERCENT / 100}
            onGetDiamond={getDiamond}
            onAction={verify}
            onJoin={join}
            onRecheck={refreshBalances}
            onClose={() => close(shown)}
        />
    {/if}
{/snippet}

{#key level}
    {@render levelDialog(level)}
{/key}
