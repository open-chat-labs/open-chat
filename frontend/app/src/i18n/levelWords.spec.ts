import type { Level, MessageFormatter } from "@client";
import { IntlMessageFormat } from "intl-messageformat";
import { describe, expect, test } from "vitest";
import { i18nKey, interpolate, interpolateNewUi } from "./i18n";

type Messages = { [key: string]: string | Messages };

const locales = import.meta.glob<Messages>("./*.json", { import: "default", eager: true });
const codes = Object.keys(locales).map((path) => path.slice(2, -5));

function messages(code: string): Messages {
    return locales[`./${code}.json`];
}

// svelte-i18n's lookup and formatting, over one locale's real translations: a key it doesn't
// have comes back as the key
function formatter(code: string): MessageFormatter {
    return (id, options) => {
        let message: string | Messages | undefined = messages(code);
        for (const part of id.split(".")) {
            message = typeof message === "object" ? message[part] : undefined;
        }
        if (typeof message !== "string") return id;
        return String(new IntlMessageFormat(message, code).format(options?.values));
    };
}

const levels: Level[] = ["group", "channel", "community"];

// every message key under levelText, eg. "access.lockedGateInfo", with its phrase per level
function phrased(node: Messages, path: string[] = []): [string, Messages][] {
    const isPhrases = levels.every((level) => typeof node[level] === "string");
    if (isPhrases) return [[path.join("."), node]];
    return Object.entries(node).flatMap(([key, child]) =>
        typeof child === "object" ? phrased(child, [...path, key]) : [],
    );
}

function placeholders(text: string): string[] {
    return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

const english = new Map(phrased(messages("en").levelText as Messages));

/**
 * Invariant: every locale has each of the new UIs' whole phrases for every level, with the
 * English phrase's placeholders and no {level} to fill.
 */
describe("levelText", () => {
    test("English has phrases", () => {
        expect(english.size).toBeGreaterThan(0);
    });

    test.each(codes)("%s has every phrase for every level", (code) => {
        const phrases = new Map(phrased(messages(code).levelText as Messages));
        expect([...phrases.keys()].sort()).toEqual([...english.keys()].sort());
        for (const [key, byLevel] of english) {
            for (const level of levels) {
                const text = phrases.get(key)?.[level];
                expect(typeof text, `${code} levelText.${key}.${level}`).toBe("string");
                expect((text as string).trim()).not.toBe("");
                expect(placeholders(text as string), `${code} levelText.${key}.${level}`).toEqual(
                    placeholders(byLevel[level] as string),
                );
            }
        }
    });
});

/** Invariant: the new UIs name the level with a whole phrase per level; the old trees with level.*, as before. */
describe("a resource key's level", () => {
    const fr = formatter("fr");
    const de = formatter("de");
    const en = formatter("en");

    test("the new UIs use the phrase for the key's level", () => {
        expect(interpolateNewUi(fr, i18nKey("joinGroup", undefined, "community", true))).toBe(
            "Rejoindre la communauté",
        );
        expect(interpolateNewUi(fr, i18nKey("deleteGroupSuccess", undefined, "channel"))).toBe(
            "Canal supprimé avec succès",
        );
        expect(interpolateNewUi(de, i18nKey("joinGroup", undefined, "channel", true))).toBe(
            "Kanal beitreten",
        );
    });

    test("a phrase keeps the key's other params", () => {
        expect(
            interpolateNewUi(fr, i18nKey("publicGroupWithN", { number: 5 }, "community", true)),
        ).toBe("Communauté publique avec 5 membres");
    });

    test("a key with a level but no phrases is shown as it is", () => {
        expect(interpolateNewUi(fr, i18nKey("access.lockedGate", undefined, "group", true))).toBe(
            fr("access.lockedGate"),
        );
    });

    test("the old trees still show what they did", () => {
        expect(interpolate(fr, i18nKey("joinGroup", undefined, "channel", true))).toBe(
            "Rejoindre canaliser",
        );
        expect(interpolate(fr, i18nKey("deleteGroupSuccess", undefined, "channel"))).toBe(
            "Canaliser supprimé avec succès",
        );
        expect(interpolate(de, i18nKey("joinGroup", undefined, "group", true))).toBe(
            "gruppe Beitreten",
        );
        expect(interpolate(en, i18nKey("deleteGroup", undefined, "community"))).toBe(
            "Delete Community",
        );
    });

    test("a key without a level is the same in both", () => {
        const key = i18nKey("leaveGroup", { level: "x" });
        expect(interpolateNewUi(fr, key)).toBe(interpolate(fr, key));
    });
});
