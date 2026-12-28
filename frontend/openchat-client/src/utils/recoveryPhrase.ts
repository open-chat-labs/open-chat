// A recovery phrase: 12 generated words that are a sign-in of their own. A P-256 key is derived from
// them and signs as a passkey does (a WebAuthn assertion, made here rather than by an authenticator),
// so the identity canister and the IC take it as they take any passkey, and it's linked to an
// account, listed and unlinked as one. Everything about it comes from the words: nothing has to be
// looked up to sign in with them.
//
// The words are never stored, sent or logged. Errors thrown here never quote them.

import {
    DER_COSE_OID,
    SignIdentity,
    wrapDER,
    type PublicKey,
    type Signature,
} from "@icp-sdk/core/agent";
import { p256 } from "@noble/curves/nist.js";
import { mapHashToField } from "@noble/curves/abstract/modular.js";
import { hkdf } from "@noble/hashes/hkdf";
import { sha256 } from "@noble/hashes/sha2";
import { generateMnemonic, mnemonicToEntropy } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english";
import type { WebAuthnKeyFull } from "@shared";
import borc from "borc";

const WORDS = 12;
const ENTROPY_BITS = 128;

// Separates these keys from anything else ever derived from the same words. Changing it, or either
// label, would lock out everyone with a phrase.
const SALT = "openchat-recovery-phrase-v1";

/** Marks a linked key as a recovery phrase's: the ASCII of "oc-recovery-phra". */
export const RECOVERY_PHRASE_AAGUID = new TextEncoder().encode("oc-recovery-phra");

export function isRecoveryPhraseKey(key: Pick<WebAuthnKeyFull, "aaguid"> | undefined): boolean {
    return (
        key !== undefined &&
        key.aaguid.length === RECOVERY_PHRASE_AAGUID.length &&
        RECOVERY_PHRASE_AAGUID.every((b, i) => key.aaguid[i] === b)
    );
}

/** A new phrase, from the platform's secure random source. */
export function generateRecoveryPhrase(): string {
    return generateMnemonic(wordlist, ENTROPY_BITS);
}

export function normaliseRecoveryPhrase(typed: string): string {
    return typed.normalize("NFKD").trim().toLowerCase().split(/\s+/).join(" ");
}

/** Whether what's typed is a phrase at all: 12 words from the list whose checksum adds up. */
export function isRecoveryPhrase(typed: string): boolean {
    return entropyOf(typed) !== undefined;
}

function entropyOf(typed: string): Uint8Array | undefined {
    const phrase = normaliseRecoveryPhrase(typed);
    if (phrase.split(" ").length !== WORDS) return undefined;
    try {
        return mnemonicToEntropy(phrase, wordlist);
    } catch {
        // its message can quote a word
        return undefined;
    }
}

export class RecoveryPhraseIdentity extends SignIdentity {
    #privateKey: Uint8Array;
    #publicKeyDer: Uint8Array;
    readonly #origin: string;
    readonly rawId: Uint8Array<ArrayBuffer>;

    private constructor(entropy: Uint8Array, origin: string) {
        super();
        this.#origin = origin;
        this.#privateKey = mapHashToField(
            hkdf(sha256, entropy, SALT, "p256-key", 48),
            p256.CURVE.n,
        );
        // random to anyone without the words, so it can't be looked up or claimed first
        this.rawId = Uint8Array.from(hkdf(sha256, entropy, SALT, "credential-id", 32));

        const point = p256.getPublicKey(this.#privateKey, false);
        // CBOR: {1: 2 (EC2), 3: -7 (ES256), -1: 1 (P-256), -2: x, -3: y}
        const cose = new Uint8Array([
            ...[0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01],
            ...[0x21, 0x58, 0x20, ...point.slice(1, 33)],
            ...[0x22, 0x58, 0x20, ...point.slice(33, 65)],
        ]);
        this.#publicKeyDer = wrapDER(cose, DER_COSE_OID);
    }

    /** Undefined when it isn't a phrase (`isRecoveryPhrase`). */
    static fromPhrase(typed: string, origin: string): RecoveryPhraseIdentity | undefined {
        const entropy = entropyOf(typed);
        return entropy && new RecoveryPhraseIdentity(entropy, origin);
    }

    getPublicKey(): PublicKey {
        const der = this.#publicKeyDer;
        return { toDer: () => der } as PublicKey;
    }

    webAuthnKey(): WebAuthnKeyFull {
        return {
            publicKey: this.#publicKeyDer,
            credentialId: this.rawId,
            origin: this.#origin,
            crossPlatform: true,
            aaguid: RECOVERY_PHRASE_AAGUID,
        };
    }

    async sign(blob: Uint8Array): Promise<Signature> {
        const clientData = JSON.stringify({
            type: "webauthn.get",
            challenge: base64Url(blob),
            origin: `https://${this.#origin}`,
            crossOrigin: false,
        });
        // rpIdHash | flags (user present) | signCount
        const authenticatorData = new Uint8Array(37);
        authenticatorData.set(sha256(this.#origin), 0);
        authenticatorData[32] = 0x01;

        const signed = new Uint8Array(37 + 32);
        signed.set(authenticatorData, 0);
        signed.set(sha256(clientData), 37);
        const signature = p256.sign(sha256(signed), this.#privateKey).toBytes("der");

        return new Uint8Array(
            borc.encode(
                new borc.Tagged(55799, {
                    authenticator_data: authenticatorData,
                    client_data_json: clientData,
                    signature: signature,
                }),
            ),
        ) as Signature;
    }
}

function base64Url(bytes: Uint8Array): string {
    return btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
}
