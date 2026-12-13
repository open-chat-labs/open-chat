import {
    type InterpolationValues,
    type Level,
    type MessageFormatter,
    type ResourceKey,
} from "@client";
import { _, getLocaleFromNavigator, init, locale, register, waitLocale } from "svelte-i18n";
import { get, writable } from "svelte/store";
import { configKeys } from "@shared";
import { withEnglishFallback } from "./localeFallback";
import { interpolateWith } from "./levelWords";

export const translationCodes: Record<string, string> = {
    cn: "zh-cn",
    de: "de",
    en: "en",
    es: "es",
    fr: "fr",
    hi: "hi",
    it: "it",
    iw: "iw",
    jp: "ja",
    ru: "ru",
    uk: "uk",
    vi: "vi",
    pl: "pl",
    fa: "fa",
    ar: "ar",
};

export const supportedLanguages = [
    {
        name: "English",
        code: "en",
    },
    {
        name: "Français",
        code: "fr",
    },
    {
        name: "Deutsch",
        code: "de",
    },
    {
        name: "Italiano",
        code: "it",
    },
    {
        name: "Español",
        code: "es",
    },
    {
        name: "Tiếng Việt",
        code: "vi",
    },
    {
        name: "中文",
        code: "cn",
    },
    {
        name: "日本",
        code: "jp",
    },
    {
        name: "русский",
        code: "ru",
    },
    {
        name: "עִברִית",
        code: "iw",
    },
    {
        name: "हिंदी",
        code: "hi",
    },
    {
        name: "Yкраїнська",
        code: "uk",
    },
    {
        name: "Polski",
        code: "pl",
    },
    {
        name: "فارسی",
        code: "fa",
    },
    {
        name: "عربي",
        code: "ar",
    },
];

export const supportedLanguagesByCode = supportedLanguages.reduce(
    (rec, lang) => {
        rec[lang.code] = lang;
        return rec;
    },
    {} as Record<string, { name: string; code: string }>,
);

// The language of a locale, eg. "fr" for "fr-CA". Translations are registered per language, but
// the locale is the browser's dialect when that is a dialect of the chosen language.
export function languageCode(locale: string | null | undefined): string {
    return (locale || "en").split("-")[0];
}

// Whether a svelte-i18n locale has translations a user could suggest corrections to. English is
// what the translations are made from, and a language we have no translations for (eg. "sv-SE",
// which a browser set to Swedish starts on) shows nothing but the English fallback.
export function hasEditableTranslations(locale: string | null | undefined): boolean {
    const code = languageCode(locale);
    return code !== "en" && supportedLanguagesByCode[code] !== undefined;
}

// this can't be done in a loop from supportedLanguages because rollup won't understand that
function registerLocaleLoaders() {
    register("en", () => import("./en.json"));
    register("cn", () => import("./cn.json"));
    register("de", () => import("./de.json"));
    register("es", () => import("./es.json"));
    register("fr", () => import("./fr.json"));
    register("hi", () => import("./hi.json"));
    register("it", () => import("./it.json"));
    register("iw", () => import("./iw.json"));
    register("jp", () => import("./jp.json"));
    register("ru", () => import("./ru.json"));
    register("uk", () => import("./uk.json"));
    register("vi", () => import("./vi.json"));
    register("pl", () => import("./pl.json"));
    register("fa", () => import("./fa.json"));
    register("ar", () => import("./ar.json"));
}

registerLocaleLoaders();

export function getStoredLocale(): string {
    const fromStorage = localStorage.getItem(configKeys.locale);

    if (fromStorage === null) {
        return getLocaleFromNavigator() || "en";
    }

    return setDialectIfMatchesBrowserLocale(fromStorage);
}

// the language last picked: one picked before it may still be loading
let picked: string | undefined = undefined;

export async function setLocale(code: string): Promise<void> {
    code = setDialectIfMatchesBrowserLocale(code);
    picked = code;

    localStorage.setItem(configKeys.locale, code);

    if (get(locale) !== code) {
        // Loaded before it's set: while `set` waits for a load, svelte-i18n says it's loading, which
        // takes the whole app down, and any dialog and form that was open with it
        await waitLocale(code);
        if (picked === code) await locale.set(code);
    }
}

/**
 * What a menu of the app's languages shows and does (the sign-in dialog's, the web profile's), for
 * the app in `current` (svelte-i18n's locale).
 */
export function languageMenu(current: string | null | undefined): {
    languages: { code: string; name: string }[];
    language: string;
    onLanguage: (code: string) => void;
} {
    return {
        languages: supportedLanguages,
        language: languageCode(current),
        onLanguage: (code) => void setLocale(code),
    };
}

export function i18nFormatter(str: string): string {
    return get(_)(str);
}

function setDialectIfMatchesBrowserLocale(code: string): string {
    const localeFromNavigator = getLocaleFromNavigator();

    // If the browser is set to a dialect of the chosen locale, use that dialect, else use the locale passed in.
    // Eg. if the user selects "en" and the browser is set to "en-US", then we use "en-US"
    if (localeFromNavigator !== null && localeFromNavigator.startsWith(code)) {
        return localeFromNavigator;
    }

    return code;
}

// Set when no locale could be loaded at all, so the app shows a plain reload prompt instead
export const localeLoadFailed = writable(false);

withEnglishFallback(
    init({
        fallbackLocale: "en",
        initialLocale: getStoredLocale(),
    }),
    registerLocaleLoaders,
).then((loaded) => localeLoadFailed.set(!loaded));

/** The old trees' (components/, components_mobile/) text for a resource key: {level} from `level.*`. */
export function interpolate(formatter: MessageFormatter, resourceKey: ResourceKey): string {
    return interpolateWith(formatter, resourceKey, "level");
}

/**
 * The new UIs' (src/web, src/native) text for a resource key: a key with a level is its whole
 * phrase for that level, `levelText.<key>.<level>`, correct in every language. The old trees keep
 * `interpolate`.
 */
export function interpolateNewUi(formatter: MessageFormatter, resourceKey: ResourceKey): string {
    return interpolateWith(formatter, resourceKey, "levelText");
}

export const editmode = writable<boolean>(false);
export const editingLabel = writable<ResourceKey | undefined>(undefined);
export const reviewingTranslations = writable<boolean>(false);

export function i18nKey(
    key: string,
    params?: InterpolationValues,
    level?: Level,
    lowercase = false,
): ResourceKey {
    return {
        kind: "resource_key",
        key,
        params,
        level,
        lowercase,
    };
}
