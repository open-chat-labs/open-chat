<!-- The composer's "+" → Prize (5d): PrizeBuilderDialog, whose prize is attached to the chat's
     draft (the mobile app's way) and funded when the message is sent, with the PIN asked for then.
     Not in a DM (the chat's permissions leave it out). The token starts at the one last sent, else
     ICP, among those the wallet holds; the split, duration and restrictions start from the last
     prize's (PrizeForm, logic/prize, shared with both old builders). What it costs is
     `prizeCosts`' (the fund's transfer and its approval, a transfer fee per winner and OpenChat's
     5%), shown through the dialog's `pricing`; the fund is split by `newPrizeContent`. Opened
     again from the composer's chip, it edits the staged prize. Someone who holds no tokens gets an
     empty state with a way to Receive instead. Pays from the OpenChat wallet only (#10978: no
     external wallet picker). -->
<script lang="ts">
    import {
        allUsersStore,
        cryptoBalanceStore,
        cryptoLookup,
        exchangeRatesLookupStore,
        i18nKey,
        lastCryptoSent,
        LEDGER_CANISTER_ICP,
        MAX_PRIZE_EXCLUDED_USERS,
        type OpenChat,
        walletTokensSorted,
    } from "@client";
    import PrizeBuilderDialog, {
        type PrizeToken,
    } from "@openchat/ui/src/features/components/PrizeBuilderDialog.svelte";
    import type { Prize, PrizeGateKind } from "@openchat/ui/src/lib/types";
    import { BuilderBalances } from "@src/logic/builders/builderBalances.svelte";
    import { PrizeForm } from "@src/logic/prize/prizeForm.svelte";
    import { offeredTokens } from "@src/logic/wallet/disabledTokens";
    import { toastStore } from "@src/stores/toast";
    import { navigate } from "@src/utils/navigation";
    import { getContext, onMount, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import type { DialogProps, LocalDialog } from "../app/dialogs";
    import NoTokensDialog from "./NoTokensDialog.svelte";
    import {
        composerPrize,
        prizeChoices,
        prizeDefaults,
        prizeFundMaximum,
        prizePricing,
    } from "@src/logic/builders/prize";
    import { builderLedger, prizeTokens } from "./builders.adapter";

    let { dialog, onClose }: DialogProps<Extract<LocalDialog, { kind: "prize_builder" }>> =
        $props();

    // a prize can't require signing in again any more (#10425): the dialog's "Authenticated" isn't
    // offered
    const RESTRICTIONS: PrizeGateKind[] = ["diamond", "lifetime", "chit", "streak", "age"];

    const client = getContext<OpenChat>("client");
    const form = new PrizeForm();
    const balances = new BuilderBalances(client);
    // the users remembered as excluded from the last prize (or the staged one's) are loaded to show
    // who they are
    client.getMissingUsers([
        ...form.excludedUsers,
        ...(untrack(() => dialog.editing)?.excludedUsers ?? []),
    ]);
    const exclusions = {
        search: async (query: string) =>
            (await client.searchUsers(query, 20)).map((u) => ({ id: u.userId, name: u.username })),
        nameOf: (id: string) => $allUsersStore.get(id)?.username ?? id,
        max: MAX_PRIZE_EXCLUDED_USERS,
    };
    const editing = untrack(() => dialog.editing);
    const editedLedger =
        editing?.transfer.kind === "pending" ? editing.transfer.ledger : undefined;
    const first = editedLedger ?? lastCryptoSent.value ?? LEDGER_CANISTER_ICP;

    // the tokens held (an edited prize's too, to keep it)
    const tokens = $derived(
        prizeTokens(
            balances.held(
                offeredTokens($walletTokensSorted, [editedLedger]),
                editedLedger,
            ),
            $exchangeRatesLookupStore,
            first,
        ),
    );

    // read again as it opens, and on Refresh
    async function refresh(ledger: string) {
        const failure = await balances.refresh(ledger);
        if (failure !== undefined) toastStore.showFailureToast(failure);
    }
    onMount(() => void refresh(tokens[0]?.ledger ?? first));

    const initial = $derived.by((): Prize | null => {
        const token = editedLedger === undefined ? undefined : $cryptoLookup.get(editedLedger);
        if (editing === undefined || token === undefined) return null;
        const t = (key: string, values?: Record<string, string | number>) => $_(key, { values });
        // a prize of one winner doesn't show its split: the one remembered
        return composerPrize(editing, token, t, form.distribution) ?? null;
    });

    // what the prize costs, in the token picked
    function pricing(token: PrizeToken, amount: bigint, winners: number) {
        const ledger = builderLedger(tokens, token.id ?? token.symbol);
        const details = ledger === undefined ? undefined : $cryptoLookup.get(ledger);
        if (details === undefined) return { fees: 0n, min: 0n, max: 0n };
        return {
            ...prizePricing(details, amount, winners),
            max: prizeFundMaximum(token.bal, winners, details.transferFee),
        };
    }

    function attach(prize: Prize) {
        const ledger = builderLedger(tokens, prize.draft.tok);
        const token = ledger === undefined ? undefined : $cryptoLookup.get(ledger);
        if (ledger !== undefined && token !== undefined) {
            form.choose(prizeChoices(prize));
            const outcome = form.attachTyped(
                dialog.context,
                token,
                $cryptoBalanceStore.get(ledger) ?? 0n,
                prize.draft.amt,
            );
            if (outcome === "attached") {
                onClose();
                return;
            }
        }
        toastStore.showFailureToast(i18nKey("builders.paymentRefused"));
    }

    function receive() {
        onClose();
        navigate("/wallet/receive");
    }
</script>

{#if tokens.length > 0}
    <PrizeBuilderDialog
        tokens={tokens.map((t) => t.token)}
        {initial}
        defaults={prizeDefaults(form)}
        restrictions={RESTRICTIONS}
        {exclusions}
        {pricing}
        onRefresh={refresh}
        refreshing={balances.refreshing}
        onAttach={attach}
        {onClose} />
{:else}
    <!-- nothing held to fund a prize with -->
    <NoTokensDialog
        title="ui.prizeBuilderDialog.title"
        onReceive={receive}
        onRefresh={() => refresh(first)}
        refreshing={balances.refreshing}
        {onClose} />
{/if}
