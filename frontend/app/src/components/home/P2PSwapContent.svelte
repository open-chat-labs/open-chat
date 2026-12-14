<script lang="ts">
    import type {
        MessageContext,
        OpenChat,
        P2PSwapContent,
        ResourceKey,
    } from "@client";
    import {
        calculateDollarAmount,
        cryptoLookup,
        currentUserIdStore,
        exchangeRatesLookupStore as exchangeRatesLookup,
        isDiamondStore,
        publish,
        swapFailureMessage,
        swapLeg,
        swapTakenBy,
        swapTokens,
    } from "@client";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import Clock from "svelte-material-icons/Clock.svelte";
    import SwapIcon from "svelte-material-icons/SwapHorizontal.svelte";
    import { i18nKey } from "../../i18n/i18n";
    import { pinNumberErrorMessageStore } from "../../stores/pinNumber";
    import { rtlStore } from "../../stores/rtl";
    import { now500 } from "../../stores/time";
    import { toastStore } from "../../stores/toast";
    import AreYouSure from "../AreYouSure.svelte";
    import Button from "../Button.svelte";
    import ButtonGroup from "../ButtonGroup.svelte";
    import SpinningToken from "@shared_components/icons/SpinningToken.svelte";
    import Translatable from "@shared_components/Translatable.svelte";
    import AcceptP2PSwapModal from "./AcceptP2PSwapModal.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import P2PSwapProgress from "./P2PSwapProgress.svelte";

    const client = getContext<OpenChat>("client");

    interface Props {
        senderId: string;
        content: P2PSwapContent;
        messageContext: MessageContext;
        messageId: bigint;
        me: boolean;
        reply: boolean;
        pinned: boolean;
    }

    let { senderId, content, messageContext, messageId, me, reply, pinned }: Props = $props();

    let confirming = $state(false);
    let showDetails = $state(false);

    let fromDetails = $derived($cryptoLookup.get(content.token0.ledger));
    let toDetails = $derived($cryptoLookup.get(content.token1.ledger));
    let finished = $derived($now500 >= Number(content.expiresAt));
    let timeRemaining = $derived(
        finished
            ? $_("p2pSwap.expired")
            : client.formatTimeRemaining($now500, Number(content.expiresAt)),
    );
    let acceptedByYou = $derived(swapTakenBy(content.status) === $currentUserIdStore);

    // the offer's tokens as the registry has them: what it shows and what accepting it costs come
    // from these, and an offer whose tokens aren't the registry's can't be accepted
    let tokens = $derived(swapTokens(content, $cryptoLookup));
    let from = $derived(swapLeg(tokens.token0, content.token0Amount, $_("unknown")));
    let to = $derived(swapLeg(tokens.token1, content.token1Amount, $_("unknown")));
    let fromAmount = $derived(from.amount);
    let toAmount = $derived(to.amount);
    let unavailable = $derived(!me && !tokens.acceptable);
    let buttonDisabled = $derived(
        content.status.kind !== "p2p_swap_open" || reply || pinned || unavailable,
    );
    let fromAmountInUsd = $derived(
        fromDetails
            ? calculateDollarAmount(
                  content.token0Amount,
                  $exchangeRatesLookup.get(fromDetails.ledger)?.toUSD,
                  fromDetails.decimals,
              )
            : "0",
    );
    let toAmountInUsd = $derived(
        toDetails
            ? calculateDollarAmount(
                  content.token1Amount,
                  $exchangeRatesLookup.get(toDetails.ledger)?.toUSD,
                  toDetails.decimals,
              )
            : "0",
    );

    type Labels = {
        instructionText?: string;
        buttonText: ResourceKey;
        summaryText: ResourceKey;
    };

    let labels = $derived.by<Labels>(() => {
        let instructionText: string | undefined = undefined;
        let buttonText: ResourceKey = i18nKey("");

        if (content.status.kind === "p2p_swap_open") {
            if (me) {
                instructionText = undefined;
                buttonText = i18nKey("p2pSwap.cancel");
            } else {
                instructionText = undefined;
                buttonText = i18nKey(unavailable ? "p2pSwap.notAvailable" : "p2pSwap.accept");
            }
        } else if (content.status.kind === "p2p_swap_cancelled") {
            instructionText = undefined;
            buttonText = i18nKey("p2pSwap.cancelled");
        } else if (content.status.kind === "p2p_swap_expired") {
            instructionText = undefined;
            buttonText = i18nKey("p2pSwap.expired");
        } else if (content.status.kind === "p2p_swap_reserved") {
            if (acceptedByYou) {
                instructionText = $_("p2pSwap.youReserved");
            } else {
                instructionText = $_("p2pSwap.reservedBy", {
                    values: { user: `@UserId(${content.status.reservedBy})` },
                });
            }
            buttonText = i18nKey("p2pSwap.reserved");
        } else if (content.status.kind === "p2p_swap_accepted") {
            if (acceptedByYou) {
                instructionText = $_("p2pSwap.youAccepted");
            } else {
                instructionText = $_("p2pSwap.acceptedBy", {
                    values: { user: `@UserId(${content.status.acceptedBy})` },
                });
            }
            buttonText = i18nKey("p2pSwap.accepted");
        } else if (content.status.kind === "p2p_swap_completed") {
            if (acceptedByYou) {
                instructionText = $_("p2pSwap.youCompleted");
            } else {
                instructionText = $_("p2pSwap.completed", {
                    values: { user: `@UserId(${content.status.acceptedBy})` },
                });
            }
            buttonText = i18nKey("p2pSwap.accepted");
        }

        return {
            instructionText,
            buttonText,
            summaryText: i18nKey("p2pSwap.summary", {
                fromAmount,
                toAmount,
                fromToken: from.symbol,
                toToken: to.symbol,
            }),
        };
    });

    function onAcceptOrCancel(e: MouseEvent) {
        if (e.isTrusted && !buttonDisabled) {
            if (!me && !$isDiamondStore) {
                publish("upgrade");
            } else {
                confirming = true;
            }
        }
    }

    function cancel(yes: boolean): Promise<void> {
        confirming = false;

        if (yes && me) {
            client
                .cancelP2PSwap(
                    messageContext.chatId,
                    messageContext.threadRootMessageIndex,
                    messageId,
                )
                .then((resp) => {
                    if (resp.kind !== "success") {
                        showFailureToast(false, resp);
                    }
                });
        }

        return Promise.resolve();
    }

    function accept(fromAccount?: string) {
        confirming = false;

        if (!me && tokens.acceptable && tokens.token1 !== undefined) {
            client
                .acceptP2PSwap(
                    messageContext.chatId,
                    messageContext.threadRootMessageIndex,
                    messageId,
                    content,
                    fromAccount,
                )
                .then((resp) => {
                    if (resp.kind !== "success") {
                        showFailureToast(true, resp);
                    }
                });
        }
    }

    function showFailureToast(
        accepting: boolean,
        resp: Parameters<typeof swapFailureMessage>[1],
    ) {
        if ($pinNumberErrorMessageStore !== undefined) {
            toastStore.showFailureToast(pinNumberErrorMessageStore);
            return;
        }

        toastStore.showFailureToast(swapFailureMessage(accepting, resp));
    }

    function onSwapClick() {
        if (!confirming) {
            showDetails = true;
        }
    }
</script>

{#if confirming}
    {#if me}
        <AreYouSure
            message={i18nKey("p2pSwap.confirmCancel", {
                amount: fromAmount,
                token: from.symbol,
            })}
            action={cancel} />
    {:else if tokens.acceptable && tokens.token0 !== undefined && tokens.token1 !== undefined}
        <AcceptP2PSwapModal
            token0={tokens.token0}
            token1={tokens.token1}
            amount0={content.token0Amount}
            amount1={content.token1Amount}
            onAccept={accept}
            onClose={() => (confirming = false)} />
    {/if}
{:else if showDetails}
    <P2PSwapProgress {senderId} {content} onClose={() => (showDetails = false)} />
{/if}

<div class="swap">
    <div class="top">
        {#if content.status.kind === "p2p_swap_open"}
            <div class="countdown" class:rtl={$rtlStore}>
                <Clock size={"1em"} color={"#ffffff"} />
                <span>{timeRemaining}</span>
            </div>
        {/if}
        <div class="coins" onclick={onSwapClick}>
            <div class="coin">
                <SpinningToken
                    logo={fromDetails?.logo ?? "/assets/not_found.svg"}
                    spin={false}
                    size="medium" />
                <div class="amount">
                    <div>{fromAmount} {from.symbol}</div>
                    <div class="dollar">({fromAmountInUsd} USD)</div>
                </div>
            </div>

            <div class="swap-icon">
                <SwapIcon size={"2.5em"} />
            </div>

            <div class="coin">
                <SpinningToken
                    logo={toDetails?.logo ?? "/assets/not_found.svg"}
                    spin={false}
                    size="medium" />
                <div class="amount">
                    <div>{toAmount} {to.symbol}</div>
                    <div class="dollar">({toAmountInUsd} USD)</div>
                </div>
            </div>
        </div>
    </div>
    <div class="bottom">
        {#if content.caption !== undefined}
            <div class="caption">
                {content.caption}
            </div>
        {/if}
        <div class="summary"><Translatable resourceKey={labels.summaryText} /></div>
        {#if labels.instructionText !== undefined}
            <div class="instructions">
                <Markdown text={labels.instructionText} />
            </div>
        {/if}
        <div class="accept">
            <ButtonGroup align="fill">
                <Button
                    loading={content.status.kind === "p2p_swap_reserved" ||
                        content.status.kind === "p2p_swap_accepted"}
                    disabled={buttonDisabled}
                    hollow
                    onClick={onAcceptOrCancel}>
                    <Translatable resourceKey={labels.buttonText} />
                </Button>
            </ButtonGroup>
        </div>
    </div>
</div>

<style lang="scss">
    $accent: var(--prize);

    .swap .bottom .accept {
        :global(button:not(.disabled)) {
            border: 1px solid $accent !important;
        }

        :global(button:not(.disabled):hover) {
            background-color: $accent;
            color: var(--button-txt);
        }

        :global(button.loading) {
            background-color: $accent;
            color: var(--button-txt);
        }

        min-height: 45px !important;
        min-width: unset !important;
    }

    .swap {
        max-width: 400px;
        padding: 0 $sp3 $sp3 $sp3;
    }

    .top {
        position: relative;
        margin-bottom: $sp4;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
    }

    .countdown {
        @include font-size(fs-60);
        font-weight: 700;
        display: flex;
        gap: $sp2;
        align-items: center;
        border-radius: var(--rd);
        color: white;
        background-color: rgba(0, 0, 0, 0.3);
        padding: $sp2 $sp3;
        text-transform: lowercase;

        &.rtl {
            left: unset;
            right: 10px;
        }
    }

    .summary,
    .instructions,
    .caption {
        @include font(book, normal, fs-80);
        margin-bottom: $sp4;
    }

    .coins {
        display: flex;
        flex-direction: row;
        justify-content: space-between;
        margin-top: $sp3;
        width: 100%;
        cursor: pointer;
    }

    .amount {
        @include font(bold, normal, fs-80);
        text-align: center;

        .dollar {
            @include font(light, normal, fs-60);
        }
    }

    .swap-icon {
        height: 2.5em;
        position: relative;
        top: calc(2.5rem - 12px);
    }

    .coin {
        display: flex;
        flex-direction: column;
        gap: $sp2;
        align-items: center;
        flex: 1;
    }
</style>
