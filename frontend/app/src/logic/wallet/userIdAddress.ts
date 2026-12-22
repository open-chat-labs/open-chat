import type { ResourceKey } from "@client";
import { recipientAddressError } from "./addressBook";

/**
 * Why Send refuses an OpenChat user's id as an address, in the address book's words: no one can
 * sign for its account, so anything sent there would be lost. Nothing for any other address, which
 * may still not be one the token can be sent to (`walletAddressCheck`). `isUserIdAccount` is the
 * client's isAccountOfMultiUserCanisterUserId.
 */
export function userIdAddressRefusal(
    address: string,
    isUserIdAccount: (address: string) => boolean,
): ResourceKey | undefined {
    return isUserIdAccount(address.trim()) ? recipientAddressError({ kind: "user_id" }) : undefined;
}
