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
import { IdentityLinking, linkedAs, type LinkingIdentity } from "./identityLinking.svelte";
import type { ReAuthSuccess } from "./reAuthentication.svelte";
import { unlinkSignInMethod } from "./unlinkSignInMethod";

const phrasesOf = (linked: LinkedAuthenticationPrincipal[]) =>
    linked.filter((p) => isRecoveryPhraseKey(p.webAuthnKey));

/**
 * What the account can do about its phrase: add one, or replace the one it has. Nothing in a
 * session the phrase itself signed in: this session's own sign-in can't be unlinked, so the old
 * phrase would go on working. Nor before the account's methods are known (none loaded).
 */
export function recoveryPhraseAction(
    linked: LinkedAuthenticationPrincipal[],
): "add" | "replace" | undefined {
    const phrases = phrasesOf(linked);
    if (linked.length === 0 || phrases.some((p) => p.isCurrentIdentity)) return undefined;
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
 * A new phrase to link. `confirm` takes the user's sign-in again and links it, then unlinks every
 * other phrase the account has. It resolves with why that failed, if it did, never rejects, and can
 * be tried again: what's already done isn't repeated. `givenUp` says the user has walked away, so
 * nothing more is started.
 */
export async function linkingRecoveryPhrase(
    client: OpenChat,
    phrase: string,
): Promise<{
    initiator: LinkingIdentity;
    confirm: (approver: ReAuthSuccess, givenUp?: () => boolean) => Promise<ResourceKey | undefined>;
}> {
    const [key, delegation, webAuthnKey] = await client.recoveryPhraseForLinking(phrase);
    const initiator = { key, delegation, webAuthnKey, provider: AuthProvider.PASSKEY };

    async function link(
        approver: ReAuthSuccess,
        givenUp: () => boolean,
    ): Promise<ResourceKey | undefined> {
        // a flow for each try, as a link that fails starts its flow over
        const flow = new IdentityLinking(client);
        await flow.signedIn(initiator);
        await flow.signedIn(approver);
        if (flow.stage.kind !== "ready_to_link") {
            return flow.error ?? i18nKey("identity.failure.principalMismatch");
        }
        if (givenUp()) return i18nKey("identity.failure.link");
        const outcome = await flow.link();
        return outcome.kind === "linked" ? undefined : outcome.reason;
    }

    return {
        initiator,
        async confirm(approver, givenUp = () => false) {
            const isNew = (p: LinkedAuthenticationPrincipal) =>
                linkedAs([p], initiator) !== undefined;
            let linked = false;
            try {
                // the account's methods as they are now, not as a page loaded them: an earlier try
                // may have linked it without the reply getting here
                const before = await client.getAuthenticationPrincipals();
                linked = before.some(isNew);
                if (!linked) {
                    const failure = await link(approver, givenUp);
                    if (failure !== undefined) return failure;
                    linked = true;
                }
                // a list that can't be loaded, or doesn't have the new one yet, is no newer
                const after = await client.getAuthenticationPrincipals().catch(() => before);
                const methods = after.some(isNew) ? after : before;
                for (const { principal } of phrasesOf(methods).filter((p) => !isNew(p))) {
                    if ((await unlinkSignInMethod(client, approver, principal)) !== undefined) {
                        return i18nKey("identity.recoveryPhrase.oldStillLinked");
                    }
                }
            } catch (err) {
                console.warn("Unable to finish linking a recovery phrase", err);
                return i18nKey(
                    linked ? "identity.recoveryPhrase.oldStillLinked" : "identity.failure.link",
                );
            }
        },
    };
}
