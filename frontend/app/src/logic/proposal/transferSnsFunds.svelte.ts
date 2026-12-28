// The fields of a proposal to transfer funds out of an SNS's treasury, for every tree's form

import {
    formatExactTokens,
    formatTokens,
    i18nKey,
    isAccountOfMultiUserCanisterUserId,
    isPrincipalValid,
    isSubAccountValid,
    type NervousSystemDetails,
    type ResourceKey,
    type TransferSnsFunds,
    type Treasury,
} from "@client";
import { amountUnits } from "@src/logic/wallet/walletSend";

type TreasuryToken = { symbol: string; decimals: number; transferFee: bigint };

const ICP: TreasuryToken = { symbol: "ICP", decimals: 8, transferFee: 10_000n };

// Digits and one decimal point. A comma is refused, since "1,000" could be read as 1 or as 1000
const AMOUNT_REGEX = /^\d*(?:\.(\d*))?$/;

// The governance canister takes the amount as a 64 bit number
const MAX_AMOUNT = 2n ** 64n - 1n;

export class TransferSnsFundsForm {
    readonly #snsToken: TreasuryToken;

    treasury = $state<Treasury>("SNS");
    recipientOwner = $state("");
    recipientSubaccount = $state("");
    amountText = $state("");

    #token = $derived.by<TreasuryToken>(() => (this.treasury === "SNS" ? this.#snsToken : ICP));
    #amount = $derived.by<bigint | undefined>(() => {
        const text = this.amountText.trim();
        const match = AMOUNT_REGEX.exec(text);
        if (match === null || (match[1]?.length ?? 0) > this.#token.decimals) return undefined;
        const amount = amountUnits(text, this.#token.decimals);
        return amount > 0n && amount >= this.#token.transferFee && amount <= MAX_AMOUNT
            ? amount
            : undefined;
    });
    // a user's id is a principal that nobody can sign for, so what's sent to it is lost
    #recipientIsUserId = $derived(isAccountOfMultiUserCanisterUserId(this.recipientOwner));
    #recipientOwnerValid = $derived(
        isPrincipalValid(this.recipientOwner) && !this.#recipientIsUserId,
    );
    #recipientSubaccountValid = $derived(
        this.recipientSubaccount.length === 0 || isSubAccountValid(this.recipientSubaccount),
    );

    constructor(token: NervousSystemDetails["token"]) {
        this.#snsToken = token;
    }

    // The symbol of the token the treasury chosen holds
    get token(): string {
        return this.#token.symbol;
    }

    // The treasuries there are to choose from, each by its token's symbol
    get treasuries(): { value: Treasury; symbol: string }[] {
        return [
            { value: "SNS", symbol: this.#snsToken.symbol },
            { value: "ICP", symbol: ICP.symbol },
        ];
    }

    get amountValid(): boolean {
        return this.#amount !== undefined;
    }

    // All the figures of the amount that will be sent, once there is one: "1,000.00 CHAT"
    get amountSent(): string | undefined {
        return this.#amount === undefined
            ? undefined
            : formatExactTokens(this.#amount, this.#token);
    }

    // What an amount has to be
    get amountRule(): ResourceKey {
        const { symbol, decimals, transferFee } = this.#token;
        return i18nKey("proposal.maker.invalidAmount", {
            min: formatTokens(transferFee, decimals, ".", true),
            token: symbol,
            decimals,
        });
    }

    get recipientOwnerValid(): boolean {
        return this.#recipientOwnerValid;
    }

    // Why the recipient typed can't be used
    get recipientOwnerError(): ResourceKey | undefined {
        if (this.recipientOwner.length === 0 || this.#recipientOwnerValid) return undefined;
        return i18nKey(
            this.#recipientIsUserId
                ? "cryptoAccount.sendToUserId"
                : "proposal.maker.invalidPrincipal",
        );
    }

    get recipientSubaccountValid(): boolean {
        return this.#recipientSubaccountValid;
    }

    get valid(): boolean {
        return this.amountValid && this.#recipientOwnerValid && this.#recipientSubaccountValid;
    }

    action(): TransferSnsFunds | undefined {
        if (this.#amount === undefined || !this.valid) return undefined;
        return {
            kind: "transfer_sns_funds",
            recipient: {
                owner: this.recipientOwner,
                subaccount:
                    this.recipientSubaccount.length > 0
                        ? this.recipientSubaccount.padStart(64, "0")
                        : undefined,
            },
            amount: this.#amount,
            treasury: this.treasury,
        };
    }
}
