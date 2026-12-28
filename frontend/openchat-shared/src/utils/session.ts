import type { Identity } from "@icp-sdk/core/agent";
import type { DelegationIdentity } from "@icp-sdk/core/identity";

/**
 * An identity that gets new delegations from a session (Internet Identity): what runs out is the
 * session, not whichever short-lived delegation it holds at the moment.
 */
export type RenewingIdentity = {
    readonly sessionExpiresAtMs: number;
    /** The session is over (it ran out, or was ended at its provider): only a new sign-in helps. */
    readonly sessionGone: boolean;
    /** A replica refused the delegation it last signed with: the next request gets a new one. */
    delegationRefused(): void;
};

export function asRenewingIdentity(identity: object): RenewingIdentity | undefined {
    return "sessionExpiresAtMs" in identity &&
        typeof identity.sessionExpiresAtMs === "number" &&
        "sessionGone" in identity &&
        "delegationRefused" in identity
        ? (identity as RenewingIdentity)
        : undefined;
}

export function getSessionExpiryMs(identity: Identity): number {
    const renewing = asRenewingIdentity(identity);
    if (renewing !== undefined) {
        return renewing.sessionExpiresAtMs;
    }

    if (!("getDelegation" in identity)) {
        return 0;
    }

    const expirations = (identity as DelegationIdentity)
        .getDelegation()
        .delegations.map((d) => d.delegation.expiration);
    if (expirations.length === 0) {
        return 0;
    }

    return Number(
        expirations.reduce((current, next) => (next < current ? next : current)) /
            BigInt(1_000_000),
    );
}
