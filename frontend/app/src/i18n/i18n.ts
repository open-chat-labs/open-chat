import type { InterpolationValues, Level, MessageFormatter, ResourceKey } from "@client";
import { _, getLocaleFromNavigator, init, locale, register, waitLocale } from "svelte-i18n";
import { derived, get, writable } from "svelte/store";
import { configKeys } from "@shared";
import { toastStore } from "../stores/toast";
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
    for (const [code, load] of addedLoaders) register(code, load);
}

// More of each locale's strings, which a UI adds for itself (openchatUi.ts)
const addedLoaders: [string, () => Promise<object>][] = [];

/**
 * Registers loaders for more of each locale's strings, loaded with the app's own from now on. The
 * current locale's load now: svelte-i18n loads a locale only as it's set.
 */
export function addLocaleLoaders(loaders: Record<string, () => Promise<object>>): void {
    for (const [code, load] of Object.entries(loaders)) {
        addedLoaders.push([code, load]);
        register(code, load);
    }
    waitLocale().catch((err) => console.error("Locale failed to load", err));
}

registerLocaleLoaders();

export function getStoredLocale(): string {
    const fromStorage = localStorage.getItem(configKeys.locale);

    if (fromStorage === null) {
        return getLocaleFromNavigator() || "en";
    }

    return setDialectIfMatchesBrowserLocale(fromStorage);
}

// the language last picked, until it's loaded: one picked before it may still be loading
const picked = writable<string | undefined>(undefined);

/**
 * The locale a language menu shows: the one picked while it loads, then the app's. A menu that
 * kept a pick that failed to load couldn't have it picked again.
 */
export const menuLocale = derived([picked, locale], ([$picked, $locale]) => $picked ?? $locale);

/** Switches the app's language. If it can't be loaded the app stays as it was, and says so. */
export async function setLocale(code: string): Promise<void> {
    code = setDialectIfMatchesBrowserLocale(code);
    picked.set(code);
    try {
        // Loaded before it's set: while `set` waits for a load, svelte-i18n says it's loading, which
        // takes the whole app down, and any dialog and form that was open with it.
        // The language first: its load may already be under way (loadEnglish), which a wait for
        // one of its dialects doesn't join. Set before its strings came, the dialect would show,
        // and keep, the fallback's.
        await waitLocale(languageCode(code));
        await waitLocale(code);
    } catch (err) {
        console.error("Locale failed to load", code, err);
        // svelte-i18n drops the loaders it tried
        registerLocaleLoaders();
        if (get(picked) === code) {
            picked.set(undefined);
            toastStore.showFailureToast(i18nKey("bots.miniApp.refusals.unavailable"));
        }
        return;
    }
    if (get(picked) !== code) return;
    localStorage.setItem(configKeys.locale, code);
    await locale.set(code);
    picked.set(undefined);
}

/**
 * What a menu of the app's languages shows and does (the sign-in dialog's, the web profile's), for
 * the app in `current` (menuLocale).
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

/**
 * What svelte-i18n falls back to for a string the app's language hasn't got, when the page starts
 * in `code`. It loads a locale's fallback along with the locale, and every language has every
 * string (locales.spec.ts), so a language with translations is its own fallback and doesn't
 * download English as well. Only a language with none (eg. "sv-SE", which a browser set to
 * Swedish starts on) falls back to English.
 */
export function fallbackLocale(code: string): string {
    const language = languageCode(code);
    return supportedLanguages.some((l) => l.code === language) ? language : "en";
}

/**
 * Loads English beside the app's language, for a screen that shows a string's English with its
 * translation: nothing else loads it for a page that started in a language with translations.
 * Until it's loaded, the English of a string is what the app's language has for it. Rejects if it
 * can't be loaded, and can then be tried again.
 */
export async function loadEnglish(): Promise<void> {
    try {
        await waitLocale("en");
    } catch (err) {
        // svelte-i18n drops the loaders it tried, and until there is one to try it answers every
        // later wait for the locale with this failure
        registerLocaleLoaders();
        throw err;
    }
}

const initialLocale = getStoredLocale();

withEnglishFallback(
    init({ fallbackLocale: fallbackLocale(initialLocale), initialLocale }),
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
// a correction is suggested beside the string's English (EditLabel)
editmode.subscribe((on) => {
    if (on) void loadEnglishForEditing();
});

async function loadEnglishForEditing(): Promise<void> {
    try {
        await loadEnglish();
    } catch (err) {
        console.error("English failed to load", err);
    }
}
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
