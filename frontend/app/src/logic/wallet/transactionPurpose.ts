import type { ResourceKey } from "@client";
import { transactionMemoKey } from "./accountTransactions";

const UNKNOWN = transactionMemoKey(undefined).key;

/**
 * What a transaction was for (a message, a tip, a prize), from the memo OpenChat gives its own
 * transfers. Nothing for any other: there's nothing to say of a memo OpenChat didn't write.
 */
export function transactionPurpose(memo: string | undefined): ResourceKey | undefined {
    const purpose = transactionMemoKey(memo);
    return purpose.key === UNKNOWN ? undefined : purpose;
}
