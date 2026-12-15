// Unlinking a way to sign in to the account: only once the user has signed in again (a
// ReAuthSuccess, from ReAuthentication or the client's reAuthenticate), never the way this session
// signed in, and never the account's last way in.

import {
    unlinkIdentityFailure,
    type LinkedAuthenticationPrincipal,
    type OpenChat,
    type ResourceKey,
} from "@client";
import { i18nKey } from "@src/i18n/i18n";
import type { ReAuthSuccess } from "./reAuthentication.svelte";

/** Whether `method` can be unlinked: not this session's, and not the account's last. */
export function canUnlink(
    method: LinkedAuthenticationPrincipal,
    linked: LinkedAuthenticationPrincipal[],
): boolean {
    return (
        !method.isCurrentIdentity &&
        linked.length > 1 &&
        linked.some((p) => p.principal === method.principal)
    );
}

/**
 * Unlinks the method with `principal`, checked against the account's methods as they are now (one
 * may have gone on another device meanwhile). Undefined once it's gone, else why not.
 */
export async function unlinkSignInMethod(
    client: Pick<OpenChat, "getAuthenticationPrincipals" | "removeIdentityLink">,
    _signedInAgain: ReAuthSuccess,
    principal: string,
): Promise<ResourceKey | undefined> {
    const linked = await client.getAuthenticationPrincipals();
    const method = linked.find((p) => p.principal === principal);
    if (method === undefined) return i18nKey("identity.failure.identityNotFound");
    if (!canUnlink(method, linked)) return i18nKey("identity.failure.unlinkActivePrincipal");
    return unlinkIdentityFailure(await client.removeIdentityLink(principal));
}
