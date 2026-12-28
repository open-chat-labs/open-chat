import { describe, expect, test } from "vitest";
import { fallbackLocale, languageCode } from "./i18n";

describe("languageCode", () => {
    test.each([
        ["fr", "fr"],
        ["fr-CA", "fr"],
        ["zh-Hant-TW", "zh"],
        // our codes are taken as they are, "iw" being the deprecated code for Hebrew
        ["iw", "iw"],
        ["cn", "cn"],
        [null, "en"],
        [undefined, "en"],
        ["", "en"],
    ])("%s is a locale of the language %s", (locale, language) => {
        expect(languageCode(locale)).toBe(language);
    });
});

describe("fallbackLocale", () => {
    test.each([
        ["fr", "fr"],
        ["fr-CA", "fr"],
        ["iw", "iw"],
        ["en", "en"],
        ["en-GB", "en"],
        // languages there are no translations for
        ["sv-SE", "en"],
        ["zh-Hant-TW", "en"],
        // not a language at all, though it's a key of every object
        ["constructor", "en"],
    ])("%s falls back to %s", (locale, fallback) => {
        expect(fallbackLocale(locale)).toBe(fallback);
    });
});
