// The account's recovery phrase, for every tree: linking a new one in place of the old, and when
// signing in again can be done with it.

import {
    AuthProvider,
    isRecoveryPhraseKey,
    type LinkedAuthenticationPrincipal,
    type OpenChat,
    type ResourceKey,
} from "@client";
import { i18nKey } from "@src/i18n/i18n";
import { IdentityLinking, type LinkingIdentity } from "./identityLinking.svelte";
import type { ReAuthSuccess } from "./reAuthentication.svelte";
import { unlinkSignInMethod } from "./unlinkSignInMethod";

const phrasesOf = (linked: LinkedAuthenticationPrincipal[]) =>
    linked.filter((p) => isRecoveryPhraseKey(p.webAuthnKey));

/**
 * What the account can do about its phrase: add one, or replace the one it has. Nothing in a
 * session the phrase itself signed in: this session's own sign-in can't be unlinked, so the old
 * phrase would go on working.
 */
export function recoveryPhraseAction(
    linked: LinkedAuthenticationPrincipal[],
): "add" | "replace" | undefined {
    const phrases = phrasesOf(linked);
    if (phrases.some((p) => p.isCurrentIdentity)) return undefined;
    return phrases.length === 0 ? "add" : "replace";
}

/**
 * Whether signing in again can be done with a phrase: if the account has one or, when it has to be
 * the way this session signed in (`sessionsOwn`), only if that was the phrase, and then no other.
 */
export async function recoveryPhraseOffer(
    client: Pick<OpenChat, "getAuthenticationPrincipals">,
    sessionsOwn: boolean,
): Promise<"none" | "offered" | "only"> {
    try {
        const phrases = phrasesOf(await client.getAuthenticationPrincipals());
        if (sessionsOwn) return phrases.some((p) => p.isCurrentIdentity) ? "only" : "none";
        return phrases.length > 0 ? "offered" : "none";
    } catch (err) {
        console.warn("Unable to find out if there's a recovery phrase", err);
        return "none";
    }
}

/**
 * Starts linking a new phrase. `confirm` takes the user's sign-in again and links it, and only once
 * it's linked are the phrases it replaces unlinked; it resolves with why that failed, if it did.
 */
export async function linkingRecoveryPhrase(
    client: OpenChat,
    phrase: string,
    replaced: LinkedAuthenticationPrincipal[],
): Promise<{
    initiator: LinkingIdentity;
    confirm: (approver: ReAuthSuccess) => Promise<ResourceKey | undefined>;
}> {
    const [key, delegation, webAuthnKey] = await client.recoveryPhraseForLinking(phrase);
    const initiator = { key, delegation, webAuthnKey, provider: AuthProvider.PASSKEY };
    const flow = new IdentityLinking(client);
    await flow.signedIn(initiator);
    const old = phrasesOf(replaced).map((p) => p.principal);
    let linked = false;
    return {
        initiator,
        async confirm(approver) {
            // linked by an earlier try, which then couldn't unlink the old one
            if (!linked) {
                await flow.signedIn(approver);
                if (flow.stage.kind !== "ready_to_link") {
                    return flow.error ?? i18nKey("identity.failure.principalMismatch");
                }
                const outcome = await flow.link();
                if (outcome.kind !== "linked") return outcome.reason;
                linked = true;
            }
            while (old.length > 0) {
                const failure = await unlinkSignInMethod(client, approver, old[0]);
                if (failure !== undefined) return failure;
                old.shift();
            }
        },
    };
}
