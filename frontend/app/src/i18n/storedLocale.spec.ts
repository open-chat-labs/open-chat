import { get } from "svelte/store";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { configKeys } from "@shared";

// A page load: fresh module state, so i18n.ts initialises the real svelte-i18n from localStorage
// and the browser's language, and loads the real translations. The default browser language is
// one there are no translations for, so that it never supplies a dialect of the stored locale.
async function loadPage(browserLanguage = "sv-SE") {
    vi.resetModules();
    vi.spyOn(navigator, "language", "get").mockReturnValue(browserLanguage);
    const { _, dictionary, isLoading, json, locale, register } = await import("svelte-i18n");
    const { editmode, hasEditableTranslations, loadEnglish, menuLocale, setLocale } =
        await import("./i18n");
    const { toastStore } = await import("../stores/toast");
    const { rtlStore } = await import("../stores/rtl");
    await vi.waitFor(() => expect(get(locale)).toBeTruthy());
    return {
        setLocale,
        editmode,
        loadEnglish,
        close: () => get(_)("close"),
        closeInEnglish: () => get(_)("close", { locale: "en" }),
        // whether a language's file has been loaded (a language is registered with no strings)
        loaded: (code: string) => get(dictionary)[code]?.close !== undefined,
        json: (key: string) => get(json)(key),
        locale: () => get(locale),
        menuLocale: () => get(menuLocale),
        toast: () => get(toastStore)?.kind,
        isLoading,
        register,
        canEditTranslations: () => hasEditableTranslations(get(locale)),
        rtl: () => get(rtlStore),
    };
}

// Each language's translations are in the file named after its code
const translations = import.meta.glob<{ close: string }>("./*.json", { import: "default" });

async function translationOfClose(code: string): Promise<string> {
    return (await translations[`./${code}.json`]()).close;
}

// Our language codes are not all current language tags ("iw" is the deprecated code for Hebrew),
// and svelte-i18n has to take them as they are: up to 3.7.2 its init() canonicalised the initial
// locale, so a stored "iw" became "he", which has no translations, and Hebrew was lost on reload.
beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
});

describe("the stored locale", () => {
    test("Hebrew chosen in the language selector survives a reload", async () => {
        const page = await loadPage();
        expect(page.close()).toBe("Close");

        await page.setLocale("iw");

        expect(localStorage.getItem(configKeys.locale)).toBe("iw");
        expect(page.close()).toBe("סגור");
        expect(page.rtl()).toBe(true);

        const reloaded = await loadPage();

        expect(localStorage.getItem(configKeys.locale)).toBe("iw");
        expect(reloaded.close()).toBe("סגור");
        expect(reloaded.rtl()).toBe(true);
    });

    test("a dialect of the chosen language is kept", async () => {
        const page = await loadPage("fr-CA");
        await page.setLocale("fr");

        expect(localStorage.getItem(configKeys.locale)).toBe("fr-CA");

        const reloaded = await loadPage("fr-CA");

        expect(reloaded.locale()).toBe("fr-CA");
        expect(reloaded.close()).toBe("Fermer");
    });

    test("the browser's language is used when nothing is stored", async () => {
        const page = await loadPage("fr-CA");

        expect(page.locale()).toBe("fr-CA");
        expect(page.close()).toBe("Fermer");
    });

    test("falls back to English for a language there are no translations for", async () => {
        const page = await loadPage("sv-SE");

        expect(page.close()).toBe("Close");
    });

    test("falls back to English for a stored locale which is not a valid language tag", async () => {
        localStorage.setItem(configKeys.locale, "fr_CA");

        const page = await loadPage();

        expect(page.locale()).toBe("en");
        expect(page.close()).toBe("Close");
    });
});

// English was every language's fallback, and svelte-i18n loads a locale's fallback with it, so
// every other language downloaded English's strings as well as its own. Every language has every
// string (locales.spec.ts), so only a language with no translations needs English.
describe("English is loaded only when it's shown", () => {
    test("a language with translations doesn't load English as well", async () => {
        localStorage.setItem(configKeys.locale, "fr");
        const page = await loadPage();

        expect(page.close()).toBe("Fermer");
        expect(page.loaded("fr")).toBe(true);
        expect(page.loaded("en")).toBe(false);
    });

    test("nor does a dialect of one, or the language switched to", async () => {
        const page = await loadPage("fr-CA");
        expect(page.close()).toBe("Fermer");

        await page.setLocale("de");

        expect(page.close()).toBe(await translationOfClose("de"));
        expect(page.loaded("en")).toBe(false);
    });

    test("English is loaded when it's the language switched to", async () => {
        localStorage.setItem(configKeys.locale, "fr");
        const page = await loadPage();

        await page.setLocale("en");

        expect(page.close()).toBe("Close");
    });

    test("a language switched to from one with no translations is shown in full", async () => {
        const page = await loadPage("sv-SE");
        expect(page.close()).toBe("Close");

        await page.setLocale("fr");

        expect(page.close()).toBe("Fermer");
    });

    // EditLabel shows a string's English beside the correction being suggested, and checks the
    // suggestion has the English's placeholders
    test("turning translation edit mode on loads English beside the language in use", async () => {
        localStorage.setItem(configKeys.locale, "fr");
        const page = await loadPage();
        expect(page.closeInEnglish()).toBe("Fermer");

        page.editmode.set(true);

        await vi.waitFor(() => expect(page.closeInEnglish()).toBe("Close"));
        expect(page.close()).toBe("Fermer");
    });

    // svelte-i18n drops a loader it has tried, and answers every later wait for a locale whose
    // load failed with that failure, so the corrections console's Retry could never succeed
    test("English that fails to load can be loaded at the next time of asking", async () => {
        localStorage.setItem(configKeys.locale, "fr");
        const page = await loadPage();
        // fails with the app's own loader for English, once
        page.register("en", () => Promise.reject(new Error("offline")));

        await expect(page.loadEnglish()).rejects.toThrow("offline");
        expect(page.loaded("en")).toBe(false);

        await page.loadEnglish();

        expect(page.closeInEnglish()).toBe("Close");
    });

    // The wait for "en-US" doesn't join a load of "en" that's under way. Set before English came,
    // "en-US" showed the fallback's French, and svelte-i18n kept showing it: strings it has
    // looked up are kept per locale, and English arriving only clears those of "en".
    test("English picked while it's still loading for edit mode waits for it", async () => {
        localStorage.setItem(configKeys.locale, "fr");
        const page = await loadPage("en-US");
        expect(page.close()).toBe("Fermer");
        page.register("en", async () => {
            await new Promise((resolve) => setTimeout(resolve, 50));
            return {};
        });
        page.editmode.set(true);

        await page.setLocale("en");

        expect(page.locale()).toBe("en-US");
        expect(page.close()).toBe("Close");
    });
});

// @openchat/ui's word for Cancel in a locale
async function libraryCancel(code: string): Promise<string> {
    const { loadMessages } = await import("@openchat/ui/src/lib/i18n/locales");
    return ((await loadMessages[code]()) as { ui: { common: { cancel: string } } }).ui.common
        .cancel;
}

// #10797: only the v3 trees use @openchat/ui, and call addUiMessages as they mount, after the
// locale is set. A legacy UI never downloads the library's strings
test("the library's strings load only once a UI that uses them asks, in the language already set", async () => {
    localStorage.setItem(configKeys.locale, "de");
    const page = await loadPage();
    expect(page.close()).toBe(await translationOfClose("de"));
    expect(page.json("ui.common.cancel")).toBeUndefined();

    const { addUiMessages } = await import("./openchatUi");
    addUiMessages();

    const cancel = await libraryCancel("de");
    expect(cancel).not.toBe("Cancel");
    await vi.waitFor(() => expect(page.json("ui.common.cancel")).toBe(cancel));
});

// #11036 invariant 1: the app is taken down while svelte-i18n says it's loading (App.svelte), so a
// slow language would close the sign-in dialog it was picked in, and lose what was typed there
test("the app stays up while a language that's slow to load is on its way", async () => {
    const page = await loadPage();
    const loading: boolean[] = [];
    const stop = page.isLoading.subscribe((value) => loading.push(value));
    // a language of its own: longer than svelte-i18n's 200ms before it says it's loading
    page.register("slow", async () => {
        await new Promise((resolve) => setTimeout(resolve, 300));
        return { close: "slowly" };
    });

    await page.setLocale("slow");

    expect(page.close()).toBe("slowly");
    expect(loading).not.toContain(true);
    stop();
});

// #11036 invariant 2: the menu stays up while a language loads, so another can be picked meanwhile
test("the last language picked is the app's, whichever loads first", async () => {
    const page = await loadPage();
    for (const slow of ["slow", "slower"]) {
        page.register(slow, async () => {
            await new Promise((resolve) => setTimeout(resolve, 50));
            return { close: "slowly" };
        });
    }
    page.register("quick", async () => ({ close: "quickly" }));

    await Promise.all([page.setLocale("slow"), page.setLocale("quick")]);

    expect(page.close()).toBe("quickly");

    // and back to the one in use, before the other has loaded
    await Promise.all([page.setLocale("slower"), page.setLocale("quick")]);

    expect(page.close()).toBe("quickly");
    expect(localStorage.getItem(configKeys.locale)).toBe("quick");
});

describe("a language that fails to load", () => {
    // French, its first load failing as on a dropped connection
    async function failToLoadFrench() {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const page = await loadPage();
        await page.setLocale("de");
        page.register("fr", () => Promise.reject(new TypeError("Failed to fetch")));
        const picking = page.setLocale("fr");
        expect(page.menuLocale()).toBe("fr");
        await picking;
        return page;
    }

    test("#11063 invariant 1: it can be picked again without a reload", async () => {
        const page = await failToLoadFrench();
        // the menus are back on the app's language: one still on French has no French to pick
        expect(page.menuLocale()).toBe("de");

        await page.setLocale("fr");

        expect(page.close()).toBe("Fermer");
        expect(localStorage.getItem(configKeys.locale)).toBe("fr");
    });

    // #10797: svelte-i18n drops every loader it tried, the library's too
    test("picked again, it comes with the library's strings", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const page = await loadPage();
        (await import("./openchatUi")).addUiMessages();
        page.register("fr", () => Promise.reject(new TypeError("Failed to fetch")));
        await page.setLocale("fr");

        await page.setLocale("fr");

        expect(page.json("ui.common.cancel")).toBe(await libraryCancel("fr"));
    });

    test("#11063 invariant 2: it isn't the one to start in, and the user is told", async () => {
        const page = await failToLoadFrench();

        expect(page.locale()).toBe("de");
        expect(localStorage.getItem(configKeys.locale)).toBe("de");
        expect(page.toast()).toBe("failure");
    });
});

// Whether the user's profile offers the toggle for suggesting corrections to the translations
describe("editing translations", () => {
    test("is not offered to a browser set to en-GB", async () => {
        const page = await loadPage("en-GB");

        expect(page.canEditTranslations()).toBe(false);
    });

    test("is offered to a browser set to fr-CA", async () => {
        const page = await loadPage("fr-CA");

        expect(page.close()).not.toBe("Close");
        expect(page.canEditTranslations()).toBe(true);
    });

    // The locale is the browser's, but all there is to show is the English fallback
    test("is not offered to a browser set to pt-BR, which there are no translations for", async () => {
        const page = await loadPage("pt-BR");

        expect(page.locale()).toBe("pt-BR");
        expect(page.close()).toBe("Close");
        expect(page.canEditTranslations()).toBe(false);
    });

    // Hebrew, Chinese and Japanese are "iw", "cn" and "jp" to OpenChat, which no browser's
    // language matches, so these users are in English until they pick their language
    test("is offered to a browser set to he-IL only once iw is chosen", async () => {
        const page = await loadPage("he-IL");

        expect(page.close()).toBe("Close");
        expect(page.canEditTranslations()).toBe(false);

        await page.setLocale("iw");

        expect(page.close()).toBe(await translationOfClose("iw"));
        expect(page.canEditTranslations()).toBe(true);

        const reloaded = await loadPage("he-IL");

        expect(reloaded.canEditTranslations()).toBe(true);
    });

    test("is withdrawn on switching to English", async () => {
        const page = await loadPage("fr-FR");
        expect(page.canEditTranslations()).toBe(true);

        await page.setLocale("en");

        expect(page.canEditTranslations()).toBe(false);
    });
});
