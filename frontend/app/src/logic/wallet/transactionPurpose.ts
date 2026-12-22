import type { AccountTransaction, ResourceKey } from "@client";
import { transactionMemoKey } from "./accountTransactions";

/**
 * What a history row says of its transaction besides who and how much: what it was for, where
 * OpenChat's own memo says (a tip, a prize, a message ...), and its id on the token's ledger.
 */
export function transactionPurpose(
    { id, memo }: Pick<AccountTransaction, "id" | "memo">,
    text: (key: ResourceKey) => string,
): string {
    const purpose = transactionMemoKey(memo);
    return purpose.key === UNKNOWN ? `#${id}` : `${text(purpose)} · #${id}`;
}

const UNKNOWN = transactionMemoKey(undefined).key;
