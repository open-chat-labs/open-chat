// Which ways to sign in the native tree's signed-out start offers. The apps have a passkey, a
// linking code and a recovery phrase, and nothing else (#11015). A phone's browser also has the
// methods the website offers there, narrowed by `?auth=` as on the website.

import { AuthProvider, signInOptions } from "@client";
import { OPTIONS, type AuthOption } from "./signInMethods";

/** A way to sign in other than a passkey. */
export type OtherWay = Exclude<AuthOption, "passkey">;

export type SignInWays = {
    /** A passkey, which a linking code and signing up with the form alone make too. */
    passkey: boolean;
    recoveryPhrase: boolean;
    /** Shown above the passkey: the way last signed in with, when it's one of the others. */
    first: OtherWay | undefined;
    /** The rest of the others, in the website's order. */
    others: OtherWay[];
};

export type SignInWaysInputs = {
    /** In one of the apps. */
    native: boolean;
    /** The browser has WebAuthn. */
    webAuthn: boolean;
    /** The methods `?auth=` names. */
    restrictTo: string[];
    /** The method last signed in with. */
    last: AuthProvider;
};

export function signInWays({ native, webAuthn, restrictTo, last }: SignInWaysInputs): SignInWays {
    if (native) return { passkey: true, recoveryPhrase: true, first: undefined, others: [] };
    const offered = signInOptions(restrictTo, { webAuthn, native }, last).map((p) => OPTIONS[p]);
    const others = offered.filter((way) => way !== "passkey");
    const first = others.find((way) => way === OPTIONS[last]);
    return {
        passkey: offered.includes("passkey"),
        // it needs no WebAuthn; to the backend it's a passkey, so a link that leaves those out
        // leaves it out
        recoveryPhrase: signInOptions(restrictTo, { webAuthn: true, native }).includes(
            AuthProvider.PASSKEY,
        ),
        first,
        others: others.filter((way) => way !== first),
    };
}

/** Whether a way is picked on the start's own screen of them: it has a wallet or an address to ask for. */
export function asksFirst(way: OtherWay): boolean {
    return way === "eth" || way === "sol" || way === "email";
}
