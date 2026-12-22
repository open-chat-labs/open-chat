// The state and logic for tipping a message, so that the components in both trees can be as purely
// presentational as possible. It returns outcomes; each tree shows them.

import {
    exchangeRatesLookupStore,
    formatTokens,
    lastCryptoSent,
    validateTokenInput,
    type Message,
    type MessageContext,
    type MessageFormatter,
    type TipOutcome,
} from "@client";
import { reactiveValue } from "@src/utils/reactiveValue";
import { TransferForm } from "../wallet/transferForm.svelte";

export type TipIncrement = 1 | 10 | 100;
export const TIP_INCREMENTS: TipIncrement[] = [1, 10, 100];

const rates = reactiveValue(exchangeRatesLookupStore);

function to2SigFigs(num: number): number {
    return parseFloat(num.toPrecision(2));
}

export class TipForm extends TransferForm {
    #exchangeRate = $derived.by(() => to2SigFigs(rates().get(this.ledger)?.toUSD ?? 0));
    #sending = $state(false);
    #toppingUp = $state(false);

    // The deposit view shows in the amount's place, and no tip is offered: the account is empty, or
    // the user asked where to deposit (`toggleTopUp`)
    get depositing(): boolean {
        return this.#toppingUp || this.zero;
    }

    toggleTopUp() {
        this.#toppingUp = !this.#toppingUp;
    }

    /** Checks the balance again (Refresh), which ends a top up. The amount picked stays. */
    async refreshBalance(): Promise<void> {
        await super.refreshBalance();
        this.#toppingUp = false;
    }

    // A tip is on its way (its PIN included)
    get sending(): boolean {
        return this.#sending;
    }

    // Dollars per token, to 2 significant figures, or 0 when there is no rate
    get exchangeRate(): number {
        return this.#exchangeRate;
    }

    // The tip in cents
    get centAmount(): number {
        const tokens = Number(this.tokenState.draftAmount) / Math.pow(10, this.tokenState.decimals);
        return Math.round(tokens * this.#exchangeRate * 100);
    }

    get displayDraftAmount(): string {
        return formatTokens(this.tokenState.draftAmount, this.tokenState.decimals);
    }

    get displayFee(): string {
        return formatTokens(this.tokenState.transferFees, this.tokenState.decimals);
    }

    get valid(): boolean {
        return (
            this.tokenState.draftAmount > 0n &&
            (this.payFromWallet || this.tokenState.remainingBalance >= 0n) &&
            !this.tokenChanging
        );
    }

    // More than the OpenChat account holds, the fees included (an external wallet's balance is its
    // own business)
    get insufficient(): boolean {
        return (
            !this.payFromWallet &&
            this.tokenState.draftAmount > 0n &&
            this.tokenState.remainingBalance < 0n
        );
    }

    /**
     * A custom amount, as typed in the token's units (the old trees' `TokenInput`): the tip becomes
     * exactly that, or nothing for what isn't an amount. Returns the text to show in its place when
     * it has more decimals than the token has, else undefined.
     */
    typeAmount(text: string): string | undefined {
        const { replacementText, amount } = validateTokenInput(text, this.tokenState.decimals);
        this.tokenState.draftAmount = amount;
        return replacementText;
    }

    // Whether adding `increment` cents would go over what the user can spend
    canAdd(increment: TipIncrement): boolean {
        if (this.#exchangeRate === 0) return false;
        const limit = this.spendingLimit;
        return limit === undefined || this.#amountFor(this.centAmount + increment) <= limit;
    }

    add(increment: TipIncrement) {
        if (this.#exchangeRate === 0) return;
        this.tokenState.draftAmount = this.#amountFor(this.centAmount + increment);
    }

    /**
     * Tips the message, paying `recipient`: its sender, or for a relayed message whoever linked the
     * account it came from (see `tipRecipient`). `fromAccount` is an external wallet which has just
     * approved us taking the tip; without it the tip comes from the user's own OpenChat account.
     * While one is on its way another sends nothing (a second tap on Send) and is `cancelled`.
     */
    async tip(
        messageContext: MessageContext,
        message: Message,
        recipient: string,
        fromAccount?: string,
    ): Promise<TipOutcome> {
        if (this.#sending) return { kind: "cancelled" };
        this.#sending = true;
        try {
            const token = this.tokenState.token;
            lastCryptoSent.set(token.ledger);
            return await this.client.tipMessage(messageContext, message, {
                kind: "pending",
                ledger: token.ledger,
                token: token.symbol,
                recipient,
                amountE8s: this.tokenState.draftAmount,
                feeE8s: token.transferFee,
                createdAtNanos: BigInt(Date.now()) * 1_000_000n,
                fromAccount,
            });
        } finally {
            this.#sending = false;
        }
    }

    #amountFor(cents: number): bigint {
        const e8s = ((cents / 100) * Math.pow(10, this.tokenState.decimals)) / this.#exchangeRate;
        return BigInt(Math.round(e8s));
    }
}

/**
 * What the new UIs say under a tip's amount: nothing for an empty account (which says so itself),
 * that it's more than the account holds, else what it is in dollars and the fee, that the token has
 * no price, or how to make the tip up.
 */
export function tipNote(form: TipForm, t: MessageFormatter): string {
    const token = form.tokenState.symbol;
    if (form.zero) return "";
    if (form.insufficient) return t("tip.insufficient", { values: { token } });
    const fee = t("tip.plusFee", { values: { fee: form.displayFee, token } });
    if (form.exchangeRate <= 0) {
        const noRate = t("tip.noExchangeRate", { values: { token } });
        return form.tokenState.draftAmount > 0n ? `${noRate} · ${fee}` : noRate;
    }
    if (form.tokenState.draftAmount === 0n) return t("tip.advice");
    return `$${(form.centAmount / 100).toFixed(2)} · ${fee}`;
}
