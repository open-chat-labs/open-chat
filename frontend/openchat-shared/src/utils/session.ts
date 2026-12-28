import type { Identity } from "@icp-sdk/core/agent";
import type { DelegationIdentity } from "@icp-sdk/core/identity";

/**
 * An identity that gets new delegations from a session (Internet Identity): what runs out is the
 * session, not whichever short-lived delegation it holds at the moment.
 */
export type HasSessionExpiry = {
    readonly sessionExpiresAtMs: number;
};

function hasSessionExpiry(identity: object): identity is HasSessionExpiry {
    return "sessionExpiresAtMs" in identity && typeof identity.sessionExpiresAtMs === "number";
}

export function getSessionExpiryMs(identity: Identity): number {
    if (hasSessionExpiry(identity)) {
        return identity.sessionExpiresAtMs;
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
