import { i18nKey, type ResourceKey } from "@client";

/**
 * Why a send address that is a user's id is refused: anything sent there would be lost, so send in a
 * chat or ask for their wallet's address. Undefined for any other address.
 */
export function userIdAddressRefusal(
    address: string,
    isUserIdAccount: (address: string) => boolean,
): ResourceKey | undefined {
    return isUserIdAccount(address) ? i18nKey("cryptoAccount.sendToUserId") : undefined;
}
