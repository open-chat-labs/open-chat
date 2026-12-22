// The state and logic for sending tokens to a user in a chat, so that the components in both trees
// can be as purely presentational as possible. It returns outcomes; each tree shows them.

import {
    allUsersStore,
    currentUserIdStore,
    localUpdates,
    nowNanos,
    validateTokenInput,
    type ChatSummary,
    type CryptocurrencyContent,
    type CryptoTransferOutcome,
    type MessageContext,
    type OpenChat,
    type PendingCryptocurrencyTransfer,
    type UserSummary,
} from "@client";
import { TransferForm, type TransferFormOptions } from "../wallet/transferForm.svelte";

// Who the tokens go to unless the user picks someone else: the other user in a direct chat, or
// the user being replied to, but never the user themselves, nor a bot (see `canBePaid`)
function defaultRecipient(
    chat: ChatSummary,
    defaultReceiver: string | undefined,
): UserSummary | undefined {
    const userId =
        chat.kind === "direct_chat"
            ? chat.them.userId
            : defaultReceiver !== currentUserIdStore.value
              ? defaultReceiver
              : undefined;
    const user = userId === undefined ? undefined : allUsersStore.value.get(userId);
    return user !== undefined && canBePaid(user) ? user : undefined;
}

// A bot, or a webhook, has no wallet: its id isn't an account anyone controls, so tokens sent to
// it would be lost
function canBePaid(user: UserSummary): boolean {
    return user.kind !== "bot";
}

/** The token a transfer is in, as its ledger has it: the fee is always the ledger's. */
export type TransferToken = { ledger: string; symbol: string; transferFee: bigint };

/**
 * A transfer of `amount` to `recipient`, paying the ledger's fee. `fromAccount` is an external
 * wallet which has approved us taking it, `fromWallet` the one a draft will ask; without either the
 * funds come from the user's own OpenChat account.
 */
export function pendingTransfer(
    token: TransferToken,
    recipient: string,
    amount: bigint,
    from: { fromAccount?: string; fromWallet?: string } = {},
): PendingCryptocurrencyTransfer {
    return {
        kind: "pending",
        ledger: token.ledger,
        token: token.symbol,
        recipient,
        amountE8s: amount,
        feeE8s: token.transferFee,
        createdAtNanos: nowNanos(),
        ...from,
    };
}

/**
 * Sends `amount` to a user in a message in the direct chat with them, from the user's own
 * OpenChat account (the wallets' Send to a user, which only offers users already DM'd).
 */
export function sendInDirectChat(
    client: Pick<OpenChat, "sendCryptoTransfer">,
    token: TransferToken,
    userId: string,
    amount: bigint,
    caption: string,
): Promise<CryptoTransferOutcome> {
    return client.sendCryptoTransfer(
        { chatId: { kind: "direct_chat", userId } },
        pendingTransfer(token, userId, amount),
        caption,
    );
}

/**
 * Where a builder that keeps its own form is: filling in the transfer, or asked to confirm it
 * (`symbol` is its token's, for the warning).
 */
export type TransferStage =
    | { kind: "editing" }
    | { kind: "confirming"; content: CryptocurrencyContent; symbol: string };

/**
 * Why a transfer can't be attached yet: no one to pay, no amount, more than the balance less the
 * fees, less than the least a transfer can be, or the token's balance still being checked.
 */
export type TransferBlock = "recipient" | "amount" | "balance" | "minimum" | "loading";

export class CryptoTransferForm extends TransferForm {
    #chat: ChatSummary;
    receiver = $state<UserSummary>();
    stage = $state<TransferStage>({ kind: "editing" });

    /**
     * `defaultReceiver` is who the tokens go to if the user doesn't choose, and `amount` is the
     * amount to start from, eg. from a /crypto command.
     */
    constructor(
        client: OpenChat,
        ledger: string,
        chat: ChatSummary,
        defaultReceiver: string | undefined,
        amount: bigint,
        options: TransferFormOptions = {},
    ) {
        super(client, ledger, options);
        this.#chat = chat;
        this.tokenState.draftAmount = amount;
        this.receiver = defaultRecipient(chat, defaultReceiver);
    }

    // Only a chat with more than one other user needs the recipient chosen
    get multiUserChat(): boolean {
        return this.#chat.kind === "group_chat" || this.#chat.kind === "channel";
    }

    // At least the minimum, and no more than the OpenChat account can pay with the fees
    get validAmount(): boolean {
        const amount = this.tokenState.draftAmount;
        const limit = this.spendingLimit;
        return (
            amount > 0n &&
            amount >= this.tokenState.minAmount &&
            (limit === undefined || amount <= limit)
        );
    }

    /**
     * What keeps the transfer from being attached, the first that applies (what a builder's button
     * says); none once it can be. Only the other person in a direct chat can be paid there.
     */
    get block(): TransferBlock | undefined {
        const receiver = this.receiver;
        if (receiver === undefined || !this.#mayReceive(receiver)) return "recipient";
        const amount = this.tokenState.draftAmount;
        if (amount <= 0n) return "amount";
        const limit = this.spendingLimit;
        if (limit !== undefined && amount > limit) return "balance";
        if (amount < this.tokenState.minAmount) return "minimum";
        if (this.tokenChanging) return "loading";
        return undefined;
    }

    get valid(): boolean {
        return this.block === undefined;
    }

    #mayReceive(user: UserSummary): boolean {
        return (
            canBePaid(user) &&
            (this.#chat.kind !== "direct_chat" || user.userId === this.#chat.them.userId)
        );
    }

    /**
     * Attaches the transfer to the message being written; it is made when the message is sent. An
     * external wallet's approval is not asked for here: it would spend a tap on an allowance the
     * user may abandon without sending. Instead the draft carries the chosen wallet as
     * `fromWallet`, and the send itself asks for the approval, from the tap which consumes it.
     */
    attach(messageContext: MessageContext) {
        const content = this.#content();
        if (content === undefined) return;
        localUpdates.draftMessages.setAttachment(messageContext, content);
    }

    #content(): CryptocurrencyContent | undefined {
        const recipient = this.receiver;
        if (recipient === undefined) return undefined;
        return {
            kind: "crypto_content",
            transfer: pendingTransfer(
                this.tokenState,
                recipient.userId,
                this.tokenState.draftAmount,
                { fromWallet: this.sourceWallet?.id },
            ),
        };
    }

    /**
     * Reads the transfer a builder that keeps its own form asks for (the new UI's
     * `SendCryptoDialog`): `amountText` as typed, in `ledger`'s token (read with
     * `validateTokenInput`, so it's exactly what was typed in the token's smallest unit), to
     * `recipientId`. Where it's valid here (in a token the registry carries, at least the minimum
     * and within what the OpenChat account can pay with the fees, to someone other than the user
     * who can be paid) it's to be confirmed: a transfer can't be reversed, so nothing is attached
     * until `confirm`.
     */
    review(ledger: string, amountText: string, recipientId: string): "confirm" | "invalid" {
        this.back();
        this.ledger = ledger;
        // an unknown ledger falls back to ICP: never send ICP for what was typed in another token
        if (this.ledger !== ledger) return "invalid";
        this.balanceChecked();
        this.tokenState.draftAmount = validateTokenInput(
            amountText,
            this.tokenState.decimals,
        ).amount;
        this.receiver =
            recipientId === currentUserIdStore.value
                ? undefined
                : allUsersStore.value.get(recipientId);
        const content = this.valid ? this.#content() : undefined;
        if (content === undefined) return "invalid";
        this.stage = { kind: "confirming", content, symbol: this.tokenState.symbol };
        return "confirm";
    }

    /** Back to the transfer as it was filled in, with nothing attached. */
    back(): void {
        this.stage = { kind: "editing" };
    }

    /**
     * Attaches the confirmed transfer to the message being written; it is made when the message
     * is sent. False when there's nothing confirmed.
     */
    confirm(messageContext: MessageContext): boolean {
        if (this.stage.kind !== "confirming") return false;
        localUpdates.draftMessages.setAttachment(messageContext, this.stage.content);
        return true;
    }

    /**
     * Sends the transfer in a message now. `fromAccount` is an external wallet which has just
     * approved us taking the transfer; without it the funds come from the user's own OpenChat
     * account.
     */
    send(
        messageContext: MessageContext,
        caption: string,
        fromAccount?: string,
    ): Promise<CryptoTransferOutcome> {
        const recipient = this.receiver;
        if (recipient === undefined) return Promise.resolve({ kind: "cancelled" });
        return this.client.sendCryptoTransfer(
            messageContext,
            pendingTransfer(this.tokenState, recipient.userId, this.tokenState.draftAmount, {
                fromAccount,
            }),
            caption,
        );
    }
}
