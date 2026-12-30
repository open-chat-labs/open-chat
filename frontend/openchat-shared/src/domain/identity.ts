import {
    Delegation,
    type DelegationChain,
    type ECDSAKeyIdentity,
    type JsonnableDelegationChain,
} from "@icp-sdk/core/identity";
import type { Signature, SignIdentity } from "@icp-sdk/core/agent";
import type { Address } from "@agent/services/signInWithSolana/candid/types";
import type { AuthProvider } from "./auth";
import type { OCError } from "./error";
import type { Success } from "./response";
import type { GetOpenChatIdentitySuccess } from "./worker";

export type HasIdentity = {
    id: string;
};

export type GetOpenChatIdentityResponse =
    | { kind: "success"; identity: SignIdentity }
    | GetOpenChatIdentityError;

export type GetOpenChatIdentityError =
    | { kind: "auth_identity_not_found" }
    | { kind: "oc_identity_not_found" };

export type CreateIdentityResponse =
    | PrepareDelegationSuccess
    | { kind: "already_registered" }
    | { kind: "public_key_invalid" }
    | { kind: "originating_canister_invalid" };

export type CheckAuthPrincipalResponse =
    | {
          kind: "success";
          userId: string | undefined;
          originatingCanister: string;
          webAuthnKey: WebAuthnKeyFull | undefined;
          isIIPrincipal: boolean;
      }
    | { kind: "not_found" };

export type PrepareDelegationResponse =
    | PrepareDelegationSuccess
    | { kind: "not_found" }
    | { kind: "error"; error: string };

export type PrepareDelegationWithProofResponse =
    | PrepareDelegationWithProofSuccess
    | { kind: "not_found" }
    | { kind: "error"; error: string };

export type PrepareDelegationSuccess = {
    kind: "success";
    userKey: Uint8Array;
    expiration: bigint;
};

export type PrepareDelegationWithProofSuccess = {
    kind: "success";
    userKey: Uint8Array;
    expiration: bigint;
    proofJwt: string;
};

export type GetDelegationResponse =
    | {
          kind: "success";
          delegation: Delegation;
          signature: Signature;
      }
    | { kind: "not_found" }
    | { kind: "error"; error: string };

export type SiwePrepareLoginResponse =
    | { kind: "success"; siweMessage: string }
    | { kind: "error"; error: string };

export type SiwsPrepareLoginResponse =
    | { kind: "success"; siwsMessage: SiwsMessage }
    | { kind: "error"; error: string };

export type SiwsMessage = {
    uri: string;
    issuedAt: bigint;
    domain: string;
    statement: string;
    version: number;
    chainId: string;
    address: Address;
    nonce: string;
    expirationTime: bigint;
};

export type CreateOpenChatIdentityError =
    | "already_registered"
    | "public_key_invalid"
    | "originating_canister_invalid";

export type CreateOpenChatIdentityResponse =
    | GetOpenChatIdentitySuccess
    | CreateOpenChatIdentityError;

export type InitiateIdentityLinkResponse =
    | "success"
    | "already_registered"
    | "already_linked_to_principal"
    | "target_user_not_found"
    | "public_key_invalid"
    | "originating_canister_invalid"
    | "linked_identities_limit_reached";

export type ApproveIdentityLinkResponse = Success | OCError;

export type LinkIdentitiesResponse =
    | InitiateIdentityLinkResponse
    | ApproveIdentityLinkResponse
    | "principal_mismatch"
    // one of the two sign-ins made for the link ran out before it was used
    | "sign_in_ran_out";

export type AuthenticationPrincipal = {
    principal: string;
    originatingCanister: string;
    isIIPrincipal: boolean;
    isCurrentIdentity: boolean;
    webAuthnKey: WebAuthnKeyFull | undefined;
    // when it was last used to sign in, or linked, if the identity canister has a record of it
    lastUsed: bigint | undefined;
};

export type AuthenticationPrincipalsResponse = AuthenticationPrincipal[];

export type LinkedAuthenticationPrincipal = AuthenticationPrincipal & {
    provider: AuthProvider;
    passkeyProvider?: string;
};

export type RemoveIdentityLinkResponse =
    | "success"
    | "cannot_unlink_active_principal"
    | "identity_link_not_found"
    | "user_not_found";

export type WebAuthnKey = {
    publicKey: Uint8Array;
    credentialId: Uint8Array;
};

export type WebAuthnKeyFull = WebAuthnKey & {
    origin: string;
    crossPlatform: boolean;
    aaguid: Uint8Array;
};

export type AccountLinkingCode = {
    value: string;
    expiresAt: bigint;
};

export type VerifyAccountLinkingCodeResponse = { kind: "success"; username: string } | OCError;

export type FinaliseAccountLinkingResponse = { kind: "success" } | OCError;

export type IdentityKeyAndChain = {
    key: ECDSAKeyIdentity;
    delegation: DelegationChain;
    // An Internet Identity sign-in only: its delegations last minutes, and this gets the next one
    session?: IdentitySession;
};

/**
 * An Internet Identity session: a key and the delegation Internet Identity gave it at sign-in.
 * It can call nothing but Internet Identity, to ask for a short-lived delegation for the account
 * (the one OpenChat's canisters see), for as long as the session lasts.
 */
export type IdentitySession = {
    key: ECDSAKeyIdentity;
    delegation: DelegationChain;
};

export type JsonnableIdentityKeyAndChain = {
    key: CryptoKeyPair;
    delegation: JsonnableDelegationChain;
    session?: JsonnableIdentitySession;
};

export type JsonnableIdentitySession = {
    key: CryptoKeyPair;
    delegation: JsonnableDelegationChain;
};
