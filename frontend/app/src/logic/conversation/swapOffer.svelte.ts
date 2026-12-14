import {
    formatExactTokens,
    formatTokens,
    i18nKey,
    pinNumberFailureStore,
    swapActions,
    swapFailureMessage,
    swapTokens,
    type Message,
    type MessageContext,
    type OpenChat,
    type P2PSwapContent,
    type ResourceKey,
    type TokenInfo,
} from "@client";
import { pinNumberErrorMessage } from "@src/stores/pinNumber";
import { SwapAcceptCheck } from "./swapAccept.svelte";

// Accepting someone's swap offer, or cancelling your own, from its card, once confirmed: the web's
// conversation and the native one. The accept pays from the OpenChat wallet, checked against its
// balance fetched as the accept opens (SwapAcceptCheck); the client asks for the PIN.

type SwapOfferClient = Pick<OpenChat, "acceptP2PSwap" | "cancelP2PSwap" | "refreshAccountBalance">;

/** The accept or cancel being asked about, in the offer's tokens as the registry has them. */
export type SwapAsked = {
    context: MessageContext;
    messageId: bigint;
    content: P2PSwapContent;
    token0: TokenInfo;
} & (
    | {
          action: "accept";
          token1: TokenInfo;
          check: SwapAcceptCheck;
          /** All that accepting takes from the wallet, its fees too: "1.0006 ICP". */
          pays: string;
      }
    | { action: "cancel" }
);

/** What the confirmation says. `short`: the wallet can't cover the accept, so it can only be closed. */
export type SwapQuestion = {
    title: ResourceKey;
    message: ResourceKey;
    confirm: ResourceKey;
    /** The dismiss button's words, where Cancel would be unclear. */
    dismiss: ResourceKey | undefined;
    short: boolean;
    /** False while the wallet's balance is being read, and when it's short. */
    canConfirm: boolean;
};

export class SwapOfferFlow {
    #client: SwapOfferClient;
    #asked = $state.raw<SwapAsked>();

    constructor(client: SwapOfferClient) {
        this.#client = client;
    }

    get asked(): SwapAsked | undefined {
        return this.#asked;
    }

    /**
     * Asks about accepting or cancelling an offer. `upgrade`: only a Diamond member accepts one;
     * `unavailable`: the reader can't (any more): it's theirs or not, taken, run out or read-only
     * (`swapActions`).
     */
    start(
        context: MessageContext,
        msg: Pick<Message, "sender" | "messageId">,
        content: P2PSwapContent,
        action: "accept" | "cancel",
        reader: { me: string; diamond: boolean; readonly: boolean },
        registry: Parameters<typeof swapTokens>[1],
    ): "asked" | "upgrade" | "unavailable" {
        const tokens = swapTokens(content, registry);
        const { canAccept, canCancel } = swapActions(
            content,
            { mine: msg.sender === reader.me, now: Date.now(), readonly: reader.readonly },
            tokens,
        );
        if (action === "accept" ? !canAccept : !canCancel) return "unavailable";
        const { token0, token1 } = tokens;
        // the card is only drawn for an offer whose two ledgers the registry carries
        if (token0 === undefined || token1 === undefined) return "unavailable";
        const offer = { context, messageId: msg.messageId, content, token0 };
        if (action === "cancel") {
            this.#asked = { ...offer, action };
            return "asked";
        }
        if (!reader.diamond) return "upgrade";
        const check = new SwapAcceptCheck(
            this.#client,
            token1.ledger,
            content.token1Amount,
            token1.fee,
        );
        void check.fetch();
        const pays = formatExactTokens(check.cost.total, token1);
        this.#asked = { ...offer, action, token1, check, pays };
        return "asked";
    }

    /** The confirmation showing, if one is. */
    get question(): SwapQuestion | undefined {
        const asked = this.#asked;
        if (asked === undefined) return undefined;
        // what moves is said to the last figure (#11083)
        const exact = (units: bigint, token: TokenInfo) =>
            formatTokens(units, token.decimals, undefined, true);
        const offered = exact(asked.content.token0Amount, asked.token0);
        if (asked.action === "cancel") {
            return {
                title: i18nKey("p2pSwap.cancelOfferQuestion"),
                message: i18nKey("p2pSwap.confirmCancel", {
                    amount: offered,
                    token: asked.token0.symbol,
                }),
                confirm: i18nKey("p2pSwap.cancelOffer"),
                dismiss: i18nKey("p2pSwap.keepOffer"),
                short: false,
                canConfirm: true,
            };
        }
        const { check, token1 } = asked;
        const short = check.funds === "short";
        const cost = {
            amount: exact(check.cost.total, token1),
            token: token1.symbol,
            fees: check.cost.feeCount,
        };
        return {
            title: i18nKey("p2pSwap.accept"),
            message: short
                ? i18nKey("p2pSwap.insufficientBalanceMessage", cost)
                : i18nKey("p2pSwap.confirmAccept", {
                      ...cost,
                      amountOther: offered,
                      tokenOther: asked.token0.symbol,
                  }),
            confirm: i18nKey("p2pSwap.accept"),
            dismiss: undefined,
            short,
            canConfirm: check.canAccept,
        };
    }

    close(): void {
        this.#asked = undefined;
    }

    /**
     * Confirmed: accepts or cancels the offer, closing the question. Settles with the failure to
     * show, and with nothing once it's done or the PIN was given up.
     */
    async confirm(): Promise<ResourceKey | undefined> {
        const asked = this.#asked;
        if (asked === undefined || !this.question?.canConfirm) return undefined;
        this.#asked = undefined;
        const { context, messageId, content } = asked;
        if (asked.action === "cancel") {
            const resp = await this.#client.cancelP2PSwap(
                context.chatId,
                context.threadRootMessageIndex,
                messageId,
            );
            if (resp.kind !== "success") return swapFailureMessage(false, resp);
            // what was offered comes back
            void this.#client.refreshAccountBalance(content.token0.ledger);
            return undefined;
        }
        try {
            const resp = await this.#client.acceptP2PSwap(
                context.chatId,
                context.threadRootMessageIndex,
                messageId,
                content,
            );
            if (resp.kind !== "success") {
                return (
                    pinNumberErrorMessage(pinNumberFailureStore.value) ??
                    swapFailureMessage(true, resp)
                );
            }
            void this.#client.refreshAccountBalance(content.token1.ledger);
        } catch {
            // the client answers every failure of the call itself: it only throws when the PIN
            // prompt is closed
        }
        return undefined;
    }
}
