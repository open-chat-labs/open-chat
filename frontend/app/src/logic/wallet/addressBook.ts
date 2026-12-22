// The address book's rules, for every tree's: which addresses can be saved, and which names. The
// client's save and delete keep `namedAccountsStore` as the canister has it.
import {
    ErrorCode,
    SAVED_ACCOUNT_NAME_MAX,
    savedAccountName,
    type NamedAccount,
    type OpenChat,
    type ResourceKey,
} from "@client";
import { i18nKey } from "@src/i18n/i18n";
import { addressNetwork, type AddressNetwork } from "@src/utils/cryptoAddress";
import { isRecipientNameTaken } from "@src/utils/savedRecipient";

/** The canister truncates longer names to this length. */
export const RECIPIENT_NAME_MAX = SAVED_ACCOUNT_NAME_MAX;

/** Whether an address can be saved, and if not, why. */
export type RecipientAddressCheck =
    | { kind: "empty" }
    | { kind: "valid"; network: AddressNetwork }
    // not an address `addressNetwork` recognises: it would save, then fail when sent to
    | { kind: "unsupported" }
    // an account of a MultiUser user id: no one can sign for it
    | { kind: "user_id" }
    // already saved under `name`: saving it again would rename that one
    | { kind: "saved"; name: string };

/**
 * Whether `address` can be saved (6d invariant 1): only an address `addressNetwork` recognises, and
 * never an account of a MultiUser user id, nor one already saved (other than `editingAccount`, the
 * one being renamed).
 */
export function checkRecipientAddress(
    address: string,
    saved: NamedAccount[],
    isUserIdAccount: (address: string) => boolean,
    editingAccount?: string,
): RecipientAddressCheck {
    const text = address.trim();
    if (text.length === 0) return { kind: "empty" };
    if (isUserIdAccount(text)) return { kind: "user_id" };
    const network = addressNetwork(text);
    if (network === undefined) return { kind: "unsupported" };
    const existing = saved.find((a) => a.account === text && a.account !== editingAccount);
    if (existing !== undefined) return { kind: "saved", name: existing.name };
    return { kind: "valid", network };
}

/**
 * The recipient to add from the add form (also how Send saves an address it has just sent to):
 * the address exactly as given, only trimmed, never respelled (#10825 invariant 3: a saved address
 * is the one sent to), under the name given. Nothing when either can't be saved.
 */
export function recipientToAdd(
    draft: { name: string; address: string },
    saved: NamedAccount[],
    isUserIdAccount: (address: string) => boolean,
): NamedAccount | undefined {
    const account = draft.address.trim();
    const name = draft.name.trim();
    const ok =
        checkRecipientAddress(account, saved, isUserIdAccount).kind === "valid" &&
        checkRecipientName(name, saved).kind === "valid";
    return ok ? { name, account } : undefined;
}

/** How adding a recipient went, with why when it didn't. */
export type AddRecipientOutcome =
    | { kind: "saved"; account: NamedAccount }
    | { kind: "failed"; reason: ResourceKey };

/**
 * Adds a recipient (recipientToAdd) to the address book: Recipients' add form, and Save address
 * after a send. Nothing is sent for one that can't be saved, and a failed save can be tried again.
 * The address book is loaded again first, and nothing is saved if that fails: the canister renames
 * an address it already has, which this device may not know of.
 */
export async function addRecipient(
    client: Pick<
        OpenChat,
        "loadSavedCryptoAccounts" | "saveCryptoAccount" | "isAccountOfMultiUserCanisterUserId"
    >,
    draft: { name: string; address: string },
): Promise<AddRecipientOutcome> {
    const isUserIdAccount = (a: string) => client.isAccountOfMultiUserCanisterUserId(a);
    const nameTaken = i18nKey("addressBook.nameTaken");
    const saveFailed = i18nKey("addressBook.saveFailed");
    const saved = await client.loadSavedCryptoAccounts();
    if (saved === undefined) return { kind: "failed", reason: saveFailed };
    const account = recipientToAdd(draft, saved, isUserIdAccount);
    if (account === undefined) {
        const refused = recipientAddressError(
            checkRecipientAddress(draft.address, saved, isUserIdAccount),
        );
        const taken = checkRecipientName(draft.name, saved).kind === "taken";
        return { kind: "failed", reason: refused ?? (taken ? nameTaken : saveFailed) };
    }
    const resp = await client.saveCryptoAccount(account);
    if (resp.kind === "success") return { kind: "saved", account };
    // a name saved since, on another device
    const taken = resp.kind === "error" && resp.code === ErrorCode.NameTaken;
    return { kind: "failed", reason: taken ? nameTaken : saveFailed };
}

/** What to say about an address that can't be saved, as the old address book words it. */
export function recipientAddressError(check: RecipientAddressCheck): ResourceKey | undefined {
    switch (check.kind) {
        case "user_id":
            return i18nKey("cryptoAccount.sendToUserId");
        case "unsupported":
            return i18nKey("addressBook.invalidAddress");
        case "saved":
            return i18nKey("addressBook.alreadySaved", { name: check.name });
        default:
            return undefined;
    }
}

/**
 * Whether a name can be saved: not empty, and not another recipient's, ignoring case, once it's cut
 * to what the canister keeps.
 */
export type RecipientNameCheck = { kind: "valid" } | { kind: "empty" } | { kind: "taken" };

export function checkRecipientName(
    name: string,
    saved: NamedAccount[],
    exceptAccount?: string,
): RecipientNameCheck {
    const text = savedAccountName(name);
    if (text.length === 0) return { kind: "empty" };
    if (isRecipientNameTaken(saved, text, exceptAccount)) return { kind: "taken" };
    return { kind: "valid" };
}
