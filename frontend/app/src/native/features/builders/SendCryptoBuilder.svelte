<!-- The composer's "+" → Send crypto (native plan 08, design notes §3.4), pushed over the chat or
     thread: To (the other person in a DM; in a group or channel the member sheet, starting from the
     one the draft replies to), the token (its sheet: the tokens held), the amount with its value and
     25 / 50 / 75 / Max, and the fee and total. The pinned button says what's missing, then what it
     attaches ("Attach 0.5 ICP for Lucy"). Attaching asks first, as the web's does (#10813: a
     transfer can't be reversed), then the transfer goes into the draft and the screen goes back to
     the chat, where the composer's chip shows it and Send makes it (asking for the PIN). From the
     chip's Edit it opens with what the transfer holds. The rules are the web's
     (logic/cryptoTransfer): amounts in the ledger's units exactly, within the balance less the
     transfer's and approval's fees. Someone who holds no tokens gets a way to Receive instead. -->
<script lang="ts">
    import {
        allUsersStore,
        chatIdentifiersEqual,
        conversionLedgers,
        currentUserIdStore,
        exchangeRatesLookupStore,
        formatTokens,
        lastCryptoSent,
        LEDGER_CANISTER_ICP,
        selectedChatMembersStore,
        selectedChatSummaryStore,
        validateTokenInput,
        walletConfigStore,
        walletTokensSorted,
        type AttachmentContent,
        type MessageContext,
        type OpenChat,
    } from "@client";
    import Avatar from "@openchat/ui/src/lib/components/Avatar.svelte";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import ListSectionLabel from "@openchat/ui/src/lib/components/ListSectionLabel.svelte";
    import TokenAvatar from "@openchat/ui/src/lib/components/TokenAvatar.svelte";
    import NativeAlert from "@openchat/ui/src/native/NativeAlert.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import { cryptoMember, typedAmount } from "@src/logic/builders/payment";
    import { CryptoTransferForm } from "@src/logic/cryptoTransfer/cryptoTransferForm.svelte";
    import { swatchFor } from "@src/logic/swatch";
    import { walletCatalogue } from "@src/logic/wallet/walletCatalogue.svelte";
    import { panelSettings } from "@src/logic/wallet/walletTokens";
    import { walletCurrency } from "@src/stores/settings";
    import { navigate } from "@src/utils/navigation";
    import { getContext, untrack } from "svelte";
    import { _, locale } from "svelte-i18n";
    import { aboveKeyboard } from "../../aboveKeyboard.svelte";
    import { useOverlay } from "../../shell/overlays.svelte";
    import type { ScreenContext } from "../app/screens";
    import AmountCard from "../wallet/AmountCard.svelte";
    import FlowPicker from "../wallet/FlowPicker.svelte";
    import {
        cleanAmount,
        decimalPoint,
        displayValue,
        quickAmount,
        tokenFace,
        type QuickPick,
    } from "../wallet/flows.adapter";
    import RecipientSheet from "../wallet/RecipientSheet.svelte";
    import SummaryRows, { type SummaryRow } from "../wallet/SummaryRows.svelte";
    import SupportedTokensSheet from "../wallet/SupportedTokensSheet.svelte";
    import { walletFigures } from "../wallet/wallet.adapter";
    import { builderHost } from "./builderHost";

    type Props = {
        messageContext: MessageContext;
        context: ScreenContext;
        /** The staged transfer the chip's Edit opened it with. */
        editing?: AttachmentContent;
        /** Who it goes to unless the user picks someone else (the one the draft replies to). */
        defaultReceiver?: string;
    };

    let { messageContext, context, editing, defaultReceiver }: Props = $props();

    const client = getContext<OpenChat>("client");
    const overlays = untrack(() => context.overlays);
    // the composer that opened it, told once the transfer is attached (its attach panel goes too)
    const host = builderHost();

    // the transfer being edited, as it was staged
    const edited = untrack(() =>
        editing?.kind === "crypto_content" && editing.transfer.kind === "pending"
            ? editing.transfer
            : undefined,
    );

    // the chat it was opened over; another chat being opened takes it away
    const chat = untrack(() =>
        $selectedChatSummaryStore !== undefined &&
        chatIdentifiersEqual($selectedChatSummaryStore.id, messageContext.chatId)
            ? $selectedChatSummaryStore
            : undefined,
    );
    $effect(() => {
        if (chat === undefined) untrack(() => context.back?.());
    });

    const form =
        chat === undefined
            ? undefined
            : untrack(
                  () =>
                      new CryptoTransferForm(
                          client,
                          edited?.ledger ?? lastCryptoSent.value ?? LEDGER_CANISTER_ICP,
                          chat,
                          edited?.recipient ?? defaultReceiver,
                          edited?.amountE8s ?? 0n,
                      ),
              );

    let amountText = $state(
        untrack(() =>
            edited === undefined || form === undefined
                ? ""
                : typedAmount(edited.amountE8s, form.tokenState.decimals),
        ),
    );

    // amounts here are never veiled: they're being typed and checked
    const figures = $derived(
        walletFigures(
            walletCatalogue.tokens,
            panelSettings($walletConfigStore),
            conversionLedgers,
            $exchangeRatesLookupStore,
            { currency: $walletCurrency, veiled: false, locale: $locale ?? "en" },
        ),
    );

    // the tokens held (the edited transfer's too, to keep it)
    const held = $derived(
        new Set(
            $walletTokensSorted
                .filter((t) => t.balance > 0n || t.ledger === edited?.ledger)
                .map((t) => t.ledger),
        ),
    );

    const ledger = $derived(form?.ledger);
    const face = $derived(tokenFace(figures, ledger));
    const decimals = $derived(form?.tokenState.decimals ?? 8);
    const symbol = $derived(form?.tokenState.symbol ?? "");
    const block = $derived(form?.block);
    const receiver = $derived(form?.receiver);
    const direct = chat?.kind === "direct_chat";

    const amountOf = (units: bigint) => `${formatTokens(units, decimals)} ${symbol}`;

    function amountTyped(text: string) {
        amountText = text;
        if (form !== undefined) form.tokenState.draftAmount = validateTokenInput(text, decimals).amount;
    }

    function typed(e: Event & { currentTarget: HTMLInputElement }) {
        const clean = cleanAmount(e.currentTarget.value, decimals, decimalPoint(figures.locale));
        if (e.currentTarget.value !== clean) e.currentTarget.value = clean;
        amountTyped(clean);
    }

    function quick(pick: QuickPick) {
        if (form === undefined) return;
        const available = form.tokenState.maxAmount;
        amountTyped(quickAmount(available > 0n ? available : 0n, pick, decimals));
    }

    // the amount's line: its value, or what's wrong with it
    const note = $derived.by((): { text: string; warn: boolean } => {
        if (form === undefined) return { text: "", warn: false };
        if (block === "balance") return { text: $_("native.walletFlows.overBalance"), warn: true };
        if (block === "minimum") {
            return {
                text: $_("native.walletFlows.atLeast", {
                    values: { amount: amountOf(form.tokenState.minAmount) },
                }),
                warn: true,
            };
        }
        const units = form.tokenState.draftAmount;
        const value = (Number(units) / 10 ** decimals) * (face?.price ?? 0);
        return { text: `≈ ${displayValue(figures, value)}`, warn: false };
    });

    const firstName = $derived(
        receiver === undefined ? "" : (receiver.displayName ?? receiver.username).split(" ")[0],
    );

    const cta = $derived.by((): string => {
        if (form === undefined) return "";
        switch (block) {
            case "recipient":
                return $_("native.builders.crypto.chooseMember");
            case "amount":
                return $_("native.builders.crypto.enterAmount");
            case "balance":
                return $_("native.builders.crypto.notEnough", { values: { symbol } });
            case "minimum":
                return $_("native.builders.crypto.atLeast", {
                    values: { amount: amountOf(form.tokenState.minAmount) },
                });
            default:
                return $_("native.builders.crypto.attach", {
                    values: { amount: amountOf(form.tokenState.draftAmount), name: firstName },
                });
        }
    });

    const rows = $derived.by((): SummaryRow[] => {
        if (form === undefined) return [];
        const fees = form.tokenState.transferFees;
        return [
            { label: $_("native.walletFlows.networkFee"), value: amountOf(fees) },
            {
                label: $_("native.walletFlows.total"),
                value: amountOf(form.tokenState.draftAmount + fees),
                warn: block === "balance",
            },
        ];
    });

    // ---- the sheets: the token, and who it goes to (in a group or channel)

    let sheet = $state<"token" | "member" | undefined>();
    useOverlay(
        overlays,
        () => sheet !== undefined,
        () => (sheet = undefined),
    );

    // whoever else in the chat can be paid: not the user, not a bot
    const payable = $derived(
        direct
            ? []
            : [...$selectedChatMembersStore.keys()].flatMap((userId) => {
                  const user = $allUsersStore.get(userId);
                  if (user === undefined || user.kind === "bot" || userId === $currentUserIdStore) {
                      return [];
                  }
                  const m = cryptoMember(user);
                  return [{ userId: m.id, name: m.name, handle: m.handle }];
              }),
    );

    function pickToken(id: string) {
        sheet = undefined;
        if (form === undefined || id === form.ledger) return;
        form.ledger = id;
        amountText = "";
    }

    function pickMember(userId: string) {
        sheet = undefined;
        if (form !== undefined) form.receiver = $allUsersStore.get(userId);
    }

    // ---- attaching: asked first, as a transfer can't be reversed

    let confirming = $state(false);
    useOverlay(
        overlays,
        () => confirming,
        () => (confirming = false),
    );

    function attach() {
        if (block === undefined) confirming = true;
    }

    function confirm() {
        confirming = false;
        if (form === undefined || receiver === undefined) return;
        const attached =
            form.review(form.ledger, amountText, receiver.userId) === "confirm" &&
            form.confirm(messageContext);
        if (!attached) {
            context.toast($_("builders.paymentRefused"));
            return;
        }
        host?.done();
        context.back?.();
    }

    function receive() {
        navigate("/wallet/receive");
    }
</script>

<div class="builder" role="region" aria-label={$_("native.builders.crypto.title")}>
    <NativePageHeader title={$_("native.builders.crypto.title")} onBack={context.back} />

    {#if form !== undefined && held.size === 0}
        <div class="empty">
            <span class="empty-icon"></span>
            <span class="empty-title">{$_("native.builders.crypto.noTokens")}</span>
            <span class="empty-sub">{$_("native.builders.crypto.noTokensSub")}</span>
        </div>
        <div class="foot">
            <Button label={$_("native.builders.crypto.receive")} size="lg" fullWidth onClick={receive} />
        </div>
    {:else if form !== undefined}
        <div class="scroll" {@attach aboveKeyboard()}>
            <section>
                <div class="label"><ListSectionLabel label={$_("native.builders.crypto.to")} /></div>
                {#if direct}
                    <!-- a DM's transfer goes to the other person: nothing to choose -->
                    <div class="fixed">
                        {@render person()}
                    </div>
                {:else}
                    <FlowPicker
                        placeholder={$_("native.builders.crypto.chooseMember")}
                        icon="user"
                        chosen={receiver !== undefined}
                        onClick={() => (sheet = "member")}>
                        {@render person()}
                    </FlowPicker>
                {/if}
            </section>

            <section>
                <div class="label"><ListSectionLabel label={$_("native.walletFlows.token")} /></div>
                <FlowPicker
                    placeholder={$_("native.walletFlows.chooseToken")}
                    icon="wallet"
                    chosen={face !== undefined}
                    onClick={() => (sheet = "token")}>
                    {#if face !== undefined}
                        <TokenAvatar
                            size={40}
                            symbol={face.symbol}
                            mark={face.mark}
                            gradient={face.grad}
                            logo={face.logo} />
                        <span class="names">
                            <span class="name">{face.symbol}</span>
                            <span class="meta">
                                {$_("native.walletFlows.balance", {
                                    values: {
                                        amount: formatTokens(form.tokenState.cryptoBalance, decimals),
                                    },
                                })}
                            </span>
                        </span>
                    {/if}
                </FlowPicker>
            </section>

            <section>
                <div class="label"><ListSectionLabel label={$_("native.walletFlows.amount")} /></div>
                <AmountCard
                    value={amountText}
                    {symbol}
                    label={$_("native.walletFlows.amount")}
                    {note}
                    onInput={typed}
                    onPick={quick} />
            </section>

            <SummaryRows {rows} />
        </div>
        <div class="foot">
            <Button
                label={cta}
                icon="plus"
                size="lg"
                fullWidth
                busy={block === "loading"}
                disabled={block !== undefined}
                onClick={attach} />
        </div>
    {/if}
</div>

{#snippet person()}
    {#if receiver !== undefined}
        <Avatar
            size={40}
            color={swatchFor(receiver.userId)}
            url={$allUsersStore.get(receiver.userId)?.blobUrl} />
        <span class="names">
            <span class="name">{receiver.displayName ?? receiver.username}</span>
            <span class="meta">
                {chat === undefined || chat.kind === "direct_chat"
                    ? $_("native.builders.crypto.thisChat")
                    : $_("native.builders.crypto.memberOf", { values: { name: chat.name } })}
            </span>
        </span>
    {/if}
{/snippet}

{#if form !== undefined}
    <SupportedTokensSheet
        open={sheet === "token"}
        {figures}
        title={$_("native.walletFlows.chooseToken")}
        offered={(id) => held.has(id)}
        selected={form.ledger}
        onPick={pickToken}
        onClose={() => (sheet = undefined)} />
    {#if !direct}
        <RecipientSheet
            open={sheet === "member"}
            members
            {symbol}
            contacts={payable}
            saved={[]}
            takesAddress={() => false}
            selected={receiver === undefined
                ? undefined
                : { kind: "person", userId: receiver.userId, name: "", handle: "" }}
            onPick={(to) => {
                if (to.kind === "person") pickMember(to.userId);
            }}
            onRefused={() => {}}
            onClose={() => (sheet = undefined)} />
    {/if}
{/if}

<NativeAlert
    open={confirming}
    title={$_("native.builders.crypto.confirmTitle", {
        values: { amount: amountOf(form?.tokenState.draftAmount ?? 0n), name: firstName },
    })}
    message={$_("tokenTransfer.warning", { values: { token: symbol } })}
    confirmLabel={$_("tokenTransfer.confirm")}
    onConfirm={confirm}
    onClose={() => (confirming = false)} />

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .builder {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    .scroll {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-22);
        padding: var(--space-8) var(--space-16) var(--space-16);
    }

    section {
        flex: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
    }

    .label {
        padding-inline-start: var(--space-4);
    }

    // FlowPicker's row, without its chevron: a DM's recipient can't be changed
    .fixed {
        display: flex;
        align-items: center;
        gap: var(--space-12);
        min-height: 64px;
        padding: 10px 14px 10px 12px;
        box-sizing: border-box;
        border-radius: var(--radius-lg);
        background: var(--overlay-1);
    }

    .names {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 5px;
    }

    .name {
        font: var(--weight-bold) text-size(15.5px) / 1.1 var(--font-sans);
        @include truncate;
    }

    .meta {
        font: var(--weight-medium) text-size(12.5px) / 1 var(--font-sans);
        color: var(--ink-3);
        @include truncate;
    }

    .empty {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: var(--space-8);
        padding: 0 var(--space-32);
        text-align: center;
    }

    .empty-icon {
        width: 40px;
        height: 40px;
        margin-bottom: var(--space-8);
        background: var(--ink-3);
        mask: var(--icon-wallet) center / contain no-repeat;
    }

    .empty-title {
        font: var(--weight-bold) text-size(17px) / 1.3 var(--font-sans);
    }

    .empty-sub {
        font: var(--weight-regular) text-size(14px) / 1.45 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;
    }

    .foot {
        flex: none;
        padding: var(--space-12) var(--space-16) calc(var(--safe-bottom) + var(--space-16));
    }
</style>
