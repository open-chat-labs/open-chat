import { type DirectChatIdentifier, type RouteParams, type UserSummary } from "@client";
import { languageFlag } from "@openchat/ui/src/lib/languages";
import type { UsernameStatus } from "@src/logic/profile/usernameCheck.svelte";
import type { WalletChain } from "@src/logic/auth/signInMethods";
import type { OtherWay } from "@src/logic/auth/signInWays";
import type { FormReferrer } from "@src/logic/auth/signUpForm.svelte";

// The signed-out start's words and rows from the shared state (logic/auth, the app's languages):
// what a screen shows, as i18n keys with their values, so the screens only lay them out.

/**
 * The chat the app opens on after a sign-up: the referrer's, as an invite does. Not over something
 * shared to the app while signed out, which is offered instead (#11207).
 */
export function chatAfterSignUp(
    route: RouteParams["kind"],
    referrer: Pick<UserSummary, "userId"> | undefined,
): DirectChatIdentifier | undefined {
    if (referrer === undefined || route === "share_route") return undefined;
    return { kind: "direct_chat", userId: referrer.userId };
}

/** A line under a field: its i18n key and values, and its tone (a hint, good, or a problem). */
export type FieldNote = {
    key: string;
    values?: Record<string, string>;
    tone: "hint" | "ok" | "warn";
};

/** The line under the username: the rules, then whether the name is free. */
export function usernameNote(status: UsernameStatus, username: string): FieldNote {
    switch (status) {
        case "available":
            return { key: "native.start.signUp.available", values: { username }, tone: "ok" };
        case "taken":
            return { key: "native.start.signUp.taken", values: { username }, tone: "warn" };
        case "checking":
            return { key: "native.start.signUp.checking", tone: "hint" };
        case "check_failed":
            return { key: "native.start.signUp.checkFailed", tone: "warn" };
        case "invalid":
            return { key: "native.start.signUp.rules", tone: "warn" };
        case "unchanged":
            return { key: "native.start.signUp.rules", tone: "hint" };
    }
}

/** The line under the recovery email: what it's for, or why it can't be used. */
export function emailNote(email: string, valid: boolean): FieldNote {
    if (!valid) return { key: "native.start.signUp.emailInvalid", tone: "warn" };
    return email.trim().length > 0
        ? { key: "native.start.signUp.emailUsed", tone: "hint" }
        : { key: "native.start.signUp.emailNote", tone: "hint" };
}

/** Link this phone's button: it counts down the characters left, then links. */
export function linkButton(
    code: string,
    length: number,
    busy: boolean,
): { key: string; values?: Record<string, string>; disabled: boolean } {
    if (busy) return { key: "native.start.link.linking", disabled: true };
    if (code.length < length) {
        return {
            key: "native.start.link.more",
            values: { count: String(length - code.length) },
            disabled: true,
        };
    }
    return { key: "native.start.link.linkPhone", disabled: false };
}

/** A person's name as the start shows it: their display name, else their username. */
export function personName(user: Pick<UserSummary, "displayName" | "username">): string {
    return user.displayName ?? user.username;
}

/** The first word of a person's name ("Lucy" for "Lucy Park"). */
export function firstName(user: Pick<UserSummary, "displayName" | "username">): string {
    return personName(user).trim().split(/\s+/)[0] ?? user.username;
}

/**
 * The referrer's card on Pick a username: who invited you (the link you came in on) or referred
 * you (your pick, which you can take back), and the chat you'll start in.
 */
export function referrerCard(referrer: FormReferrer): {
    title: FieldNote;
    sub: FieldNote;
    removable: boolean;
} {
    const name = personName(referrer.user);
    const byLink = referrer.source === "link";
    return {
        title: {
            key: byLink ? "native.start.signUp.invitedBy" : "native.start.signUp.referredBy",
            values: { name },
            tone: "hint",
        },
        sub: {
            key: "native.start.signUp.firstChat",
            values: { name: firstName(referrer.user) },
            tone: "hint",
        },
        removable: !byLink,
    };
}

/** A piece of a message with links in it: text, or the link named by a placeholder. */
export type MessagePart = { kind: "text"; text: string } | { kind: "link"; name: string };

/**
 * A translated message cut around the links it places ("By continuing you agree to the {terms}
 * and {privacy}"), so each link can be one wherever the translation puts it. `translate` gets the
 * values to put in: a marker per link, which the message is cut at.
 */
export function messageParts(
    translate: (values: Record<string, string>) => string,
    links: readonly string[],
): MessagePart[] {
    const marker = (name: string) => `\u0000${name}\u0000`;
    const text = translate(Object.fromEntries(links.map((name) => [name, marker(name)])));
    return text
        .split("\u0000")
        .map(
            (piece, i): MessagePart =>
                i % 2 === 1 && links.includes(piece)
                    ? { kind: "link", name: piece }
                    : { kind: "text", text: piece },
        )
        .filter((part) => part.kind === "link" || part.text.length > 0);
}

/** A row of the language sheet. */
export type LanguageRow = {
    code: string;
    flag: string;
    /** The language's own name. */
    name: string;
    /** Its English name, when that says something the own name doesn't. */
    english: string | undefined;
    selected: boolean;
};

// the app's older codes for a language (cn, jp, iw) as the standard ones, for the English name
const STANDARD_CODES: Record<string, string> = { cn: "zh", jp: "ja", iw: "he" };

/**
 * The app's languages (i18n's `supportedLanguages`) as the language sheet lists them, those
 * matching `query` (their own name, English name or code), those `selected` ticked (Welcome's: the
 * one in use; Explore's: those picked).
 */
export function languageRows(
    languages: readonly { name: string; code: string }[],
    selected: (code: string) => boolean,
    query: string,
    englishName: (code: string) => string | undefined,
): LanguageRow[] {
    const q = query.trim().toLowerCase();
    return languages
        .map((language) => {
            const english = englishName(STANDARD_CODES[language.code] ?? language.code);
            return {
                code: language.code,
                flag: languageFlag(language.code),
                name: language.name,
                english:
                    english !== undefined && english.toLowerCase() !== language.name.toLowerCase()
                        ? english
                        : undefined,
                selected: selected(language.code),
            };
        })
        .filter(
            (row) =>
                q.length === 0 ||
                row.name.toLowerCase().includes(q) ||
                (row.english?.toLowerCase().includes(q) ?? false) ||
                row.code.toLowerCase() === q,
        );
}

/** A wallet's chain by its product name, as AuthDialog names it. */
export function walletChainName(chain: WalletChain): string {
    return chain === "eth" ? "Ethereum" : "Solana";
}

/** The card for one of the website's other ways to sign in: its label and its icon. */
export function otherWayCard(
    way: OtherWay,
    translate: (key: string) => string,
): { key: string; values?: Record<string, string>; icon: string } {
    const signInWith = (name: string) => ({
        key: "ui.authDialog.signInWith",
        values: { name },
        icon: way,
    });
    switch (way) {
        case "email":
            return { key: "ui.authDialog.emailPlaceholder", icon: "mail" };
        case "ii":
            return signInWith("Internet Identity");
        case "nfid":
            return signInWith(translate("ui.authDialog.nfidLegacy"));
        case "eth":
        case "sol":
            return signInWith(walletChainName(way));
    }
}

/** What to do meanwhile, for a sign-in that's finished somewhere else. */
export function otherWayWait(way: OtherWay, walletPicked: boolean): string | undefined {
    switch (way) {
        case "ii":
            return "ui.authDialog.waitIi";
        case "nfid":
            return "ui.authDialog.waitNfid";
        case "eth":
        case "sol":
            return walletPicked ? "ui.authDialog.waitWallet" : undefined;
        case "email":
            return undefined;
    }
}
