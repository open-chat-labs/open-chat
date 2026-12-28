import { p256 } from "@noble/curves/nist.js";
import { sha256 } from "@noble/hashes/sha2";
import borc from "borc";
import {
    generateRecoveryPhrase,
    isRecoveryPhrase,
    isRecoveryPhraseKey,
    RecoveryPhraseIdentity,
} from "./recoveryPhrase";

const PHRASE = "legal winner thank year wave sausage worth useful legal winner thank yellow";
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex");
const from = (phrase: string) => RecoveryPhraseIdentity.fromPhrase(phrase, "oc.app");

describe("recovery phrase (#11407)", () => {
    /**
     * Invariant 1: the same words always derive the same key and credential ID. If this fails, do
     * not update the values: everyone with a phrase would be locked out.
     */
    test("a phrase's key and credential ID never change", () => {
        const identity = from(PHRASE)!;
        expect(hex(new Uint8Array(identity.getPublicKey().toDer()))).toBe(
            "305e300c060a2b0601040183b8430101034e00a501020326200121582086b56a33e0542e3eefabcd684dd0b767b8296f8b0e0fe3bae8365ee4180c14492258205d3965ba816673b77bc3f4c318dd907f6c7bf5ed03f76667359df51260060c43",
        );
        expect(hex(identity.rawId)).toBe(
            "b8c2018ab0e5e17df475c5c1f09d86356396dac8e79a557846c6a8ee587f6bea",
        );
        expect(new TextDecoder().decode(identity.webAuthnKey().aaguid)).toBe("oc-recovery-phra");
        expect(isRecoveryPhraseKey(identity.webAuthnKey())).toBe(true);
    });

    test("typed in capitals, over lines and with spare spaces, it's the same phrase", () => {
        const typed = `  ${PHRASE.toUpperCase().replaceAll(" ", " \n")} `;
        expect(from(typed)!.rawId).toEqual(from(PHRASE)!.rawId);
    });

    test("words that aren't a phrase are refused", () => {
        const words = PHRASE.split(" ");
        expect(isRecoveryPhrase(words.slice(1).join(" "))).toBe(false);
        expect(isRecoveryPhrase([...words.slice(0, 11), "zoo"].join(" "))).toBe(false);
        expect(isRecoveryPhrase([...words.slice(0, 11), "openchat"].join(" "))).toBe(false);
        expect(from("")).toBeUndefined();
    });

    test("a generated phrase is one, and never the same twice", () => {
        const phrases = Array.from({ length: 50 }, generateRecoveryPhrase);
        expect(phrases.every(isRecoveryPhrase)).toBe(true);
        expect(new Set(phrases).size).toBe(50);
    });

    test("signs as a passkey does: the challenge, with the key it was linked as", async () => {
        const identity = from(PHRASE)!;
        const challenge = new Uint8Array([1, 2, 250, 251, 252]);
        const signed = borc.decode(Buffer.from(await identity.sign(challenge))).value;
        const clientData = JSON.parse(signed.client_data_json);
        expect(clientData.type).toBe("webauthn.get");
        expect(new Uint8Array(Buffer.from(clientData.challenge, "base64url"))).toEqual(challenge);

        const message = new Uint8Array([
            ...signed.authenticator_data,
            ...sha256(signed.client_data_json),
        ]);
        const der = new Uint8Array(identity.getPublicKey().toDer());
        // COSE ends with -2: x, -3: y, 32 bytes each after a 3 byte head
        const x = der.slice(-67, -35);
        const y = der.slice(-32);
        const publicKey = new Uint8Array([4, ...x, ...y]);
        const signature = new Uint8Array(signed.signature);
        expect(p256.verify(signature, sha256(message), publicKey, { format: "der" })).toBe(true);
    });
});
