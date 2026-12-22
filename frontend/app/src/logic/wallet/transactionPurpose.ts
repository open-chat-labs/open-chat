import type { AccountTransaction, ResourceKey } from "@client";
import { transactionMemoKey } from "./accountTransactions";

const UNKNOWN = transactionMemoKey(undefined).key;

/**
 * What a transaction was for (a message, a tip, a prize), from the memo OpenChat gives its own
 * transfers. Nothing for any other: there's nothing to say of a memo OpenChat didn't write.
 */
export function purposeOf(memo: string | undefined): ResourceKey | undefined {
    const purpose = transactionMemoKey(memo);
    return purpose.key === UNKNOWN ? undefined : purpose;
}

/**
 * What a history row says of its transaction besides who and how much: what it was for, where
 * OpenChat's own memo says (a tip, a prize, a message ...), and its id on the token's ledger.
 */
export function transactionPurpose(
    { id, memo }: Pick<AccountTransaction, "id" | "memo">,
    text: (key: ResourceKey) => string,
): string {
    const purpose = purposeOf(memo);
    return purpose === undefined ? `#${id}` : `${text(purpose)} · #${id}`;
}
