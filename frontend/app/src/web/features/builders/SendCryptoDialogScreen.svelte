<!-- The composer's "+" → Send crypto (5d): SendCryptoDialog, whose transfer is attached to the
     chat's draft (the mobile app's way) and made when the message is sent, with the PIN asked for
     then. The token starts at the one last sent, else ICP, among those the wallet holds; the
     recipient is the DM's other user, or in a group the one being replied to (never the user,
     never a bot), to change from the chat's members. CryptoTransferForm (logic/cryptoTransfer,
     shared with both old builders) reads what was typed and checks it before it's attached.
     A transfer is confirmed first, with the old builders' warning that it can't be reversed: the
     confirmation takes the builder's place over the same backdrop, as Swap offer's does, its back
     arrow returning to the transfer as it was filled in. Someone who holds no tokens gets an empty
     state with a way to Receive instead. Opened again from the composer's chip, it edits the
     staged transfer. Pays from the OpenChat wallet only (#10978: no external wallet picker).
     TODO(design): the design has no confirmation for a transfer; DialogShell with the old one's
     words. -->
<script lang="ts">
    import {
        allUsersStore,
        chatIdentifiersEqual,
        currentUserIdStore,
        enhancedCryptoLookup,
        exchangeRatesLookupStore,
        i18nKey,
        lastCryptoSent,
        selectedChatMembersStore,
        selectedChatSummaryStore,
        walletTokensSorted,
        type OpenChat,
    } from "@client";
    import SendCryptoDialog from "@openchat/ui/src/features/components/SendCryptoDialog.svelte";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import type { Transfer } from "@openchat/ui/src/lib/types";
    import { BuilderBalances } from "@src/logic/builders/builderBalances.svelte";
    import { CryptoTransferForm } from "@src/logic/cryptoTransfer/cryptoTransferForm.svelte";
    import { offeredTokens } from "@src/logic/wallet/disabledTokens";
    import { toastStore } from "@src/stores/toast";
    import { navigate } from "@src/utils/navigation";
    import { getContext, onMount, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import type { DialogProps, LocalDialog } from "../app/dialogs";
    import { cryptoMember, payableMembers } from "@src/logic/builders/payment";
    import { composerTransfer, transferStart } from "@src/logic/builders/transfer";
    import { builderLedger, builderTokens } from "./builders.adapter";
    import NoTokensDialog from "./NoTokensDialog.svelte";

    let { dialog, onClose }: DialogProps<Extract<LocalDialog, { kind: "send_crypto" }>> =
        $props();

    const client = getContext<OpenChat>("client");

    const editing = untrack(() => dialog.editing);
    const editedLedger =
        editing?.transfer.kind === "pending" ? editing.transfer.ledger : undefined;
    const first = transferStart(editing, lastCryptoSent.value, undefined).ledger;

    const balances = new BuilderBalances(client);

    // the chat it was opened in (another chat being opened closes it)
    const chat = untrack(() => $selectedChatSummaryStore);
    const form = untrack(() =>
        chat === undefined || !chatIdentifiersEqual(chat.id, dialog.context.chatId)
            ? undefined
            : new CryptoTransferForm(client, first, chat, dialog.defaultReceiver, 0n, {
                  // the dialog keeps the token picked, and the form hears of it only at review:
                  // BuilderBalances reads the balances
                  refreshBalance: false,
              }),
    );
    $effect(() => {
        if (form === undefined) onClose();
    });

    // the tokens held (an edited transfer's too, to keep it)
    const tokens = $derived(
        builderTokens(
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

    const them = $derived(
        chat?.kind === "direct_chat" ? $allUsersStore.get(chat.them.userId) : undefined,
    );

    // whoever else in the chat can be paid: not the user, not a bot
    const members = $derived(
        chat?.kind === "direct_chat"
            ? []
            : payableMembers($selectedChatMembersStore.keys(), $allUsersStore, $currentUserIdStore),
    );

    const initial = $derived.by((): Transfer | null => {
        if (editing === undefined || editedLedger === undefined) return null;
        const token = $enhancedCryptoLookup.get(editedLedger);
        if (token === undefined) return null;
        const recipient =
            editing.transfer.kind === "pending"
                ? $allUsersStore.get(editing.transfer.recipient)
                : undefined;
        return (
            composerTransfer(
                editing,
                token,
                $exchangeRatesLookupStore.get(editedLedger)?.toUSD,
                recipient,
                (key, values) => $_(key, { values }),
            ) ?? null
        );
    });

    function review(transfer: Transfer) {
        if (form === undefined) return;
        const ledger = builderLedger(tokens, transfer.draft.tok);
        const outcome =
            ledger === undefined
                ? "invalid"
                : form.review(ledger, transfer.draft.amt, transfer.recipient.id);
        if (outcome === "invalid") {
            toastStore.showFailureToast(i18nKey("builders.paymentRefused"));
        }
    }

    function confirm() {
        if (form?.confirm(dialog.context)) onClose();
    }

    function receive() {
        onClose();
        navigate("/wallet/receive");
    }
</script>

{#if form !== undefined && tokens.length === 0}
    <NoTokensDialog
        title="ui.sendCryptoDialog.title"
        onReceive={receive}
        onRefresh={() => refresh(first)}
        refreshing={balances.refreshing}
        {onClose} />
{:else if form !== undefined}
    <!-- kept while the confirmation shows, so going back finds the transfer as it was filled in;
         kept laid out too (hidden, not taken out), so its veil and card don't play their entrance
         again -->
    <div class="transfer" class:hidden={form.stage.kind === "confirming"}>
        <SendCryptoDialog
            tokens={tokens.map((t) => t.token)}
            recipient={them === undefined ? null : cryptoMember(them)}
            {members}
            to={form.receiver?.userId ?? null}
            {initial}
            onRefresh={refresh}
            refreshing={balances.refreshing}
            onAttach={review}
            {onClose} />
    </div>
    {#if form.stage.kind === "confirming"}
        <!-- the backdrop is already showing: only the card comes in -->
        <div class="handoff">
            <DialogShell
                title={initial === null
                    ? "ui.sendCryptoDialog.title"
                    : "ui.sendCryptoDialog.editTitle"}
                width={440}
                height="auto"
                onBack={() => form.back()}
                {onClose}>
                <p class="message">
                    {$_("tokenTransfer.warning", { values: { token: form.stage.symbol } })}
                </p>
                <div class="actions">
                    <Button label={$_("tokenTransfer.confirm")} onClick={confirm} />
                </div>
            </DialogShell>
        </div>
    {/if}
{/if}

<style lang="scss">
    .transfer,
    .handoff {
        display: contents;
    }

    .transfer.hidden {
        visibility: hidden;
    }

    .handoff > :global(.layer > .scrim) {
        animation: none;
    }

    .message {
        margin: 0 0 var(--space-16);
        font: var(--weight-regular) var(--text-base) / 1.45 var(--font-sans);
        color: var(--ink-2);
    }

    .actions {
        display: flex;
        justify-content: flex-end;
        gap: var(--space-8);
    }
</style>
