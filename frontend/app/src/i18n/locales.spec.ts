import uiEn from "@openchat/ui/src/lib/i18n/en.json";
import { loadMessages } from "@openchat/ui/src/lib/i18n/locales";
import { IntlMessageFormat } from "intl-messageformat";
import { describe, expect, test } from "vitest";
import en from "./en.json";

type Tree = { [key: string]: string | Tree };

const appLocales = Object.fromEntries(
    Object.entries(import.meta.glob<Tree>("./*.json", { eager: true, import: "default" }))
        .map(([path, tree]) => [path.slice(2, -5), tree] as const)
        .filter(([code]) => code !== "en"),
);

function flatten(tree: Tree, prefix = ""): Map<string, string> {
    const out = new Map<string, string>();
    for (const [k, v] of Object.entries(tree)) {
        const key = prefix === "" ? k : `${prefix}.${k}`;
        if (typeof v === "string") out.set(key, v);
        else for (const [ik, iv] of flatten(v, key)) out.set(ik, iv);
    }
    return out;
}

type Element = {
    type: number;
    value?: string;
    pluralType?: string;
    options?: Record<string, { value: Element[] }>;
};

/**
 * What a message's ICU arguments are: each argument's name and kind, a select's options and a
 * plural's exact (=N) options. A plural's other options are the locale's plural categories, so
 * they're checked against those instead (into `problems`), with `other` always there.
 */
function shape(message: string, locale: string, problems: string[]): string[] {
    const out = new Set<string>();
    const walk = (elements: Element[]) => {
        for (const el of elements) {
            if (el.options === undefined) {
                if (el.value !== undefined && el.type !== 0) out.add(`${el.value}:${el.type}`);
                continue;
            }
            const keys = Object.keys(el.options);
            if (el.pluralType === undefined) {
                out.add(`${el.value}:select:${keys.sort().join()}`);
            } else {
                const exact = keys.filter((k) => k.startsWith("="));
                out.add(`${el.value}:${el.pluralType}:${exact.sort().join()}`);
                const type = el.pluralType as Intl.PluralRuleType;
                const allowed: string[] = new Intl.PluralRules(locale, { type }).resolvedOptions()
                    .pluralCategories;
                const wrong = keys.filter((k) => !k.startsWith("=") && !allowed.includes(k));
                if (wrong.length > 0) problems.push(`plural ${el.value} has ${wrong.join()}`);
                if (!keys.includes("other")) problems.push(`plural ${el.value} has no other`);
            }
            for (const option of Object.values(el.options)) walk(option.value);
        }
    };
    // As the app formats them (openchatUi.ts, svelte-i18n): no tags
    walk(
        new IntlMessageFormat(message, locale, undefined, {
            ignoreTag: true,
        }).getAst() as Element[],
    );
    return [...out].sort();
}

// The app's locale codes that aren't BCP 47 language codes, for their plural categories
const languages: Record<string, string> = { cn: "zh", jp: "ja" };

/** Keys missing from `local` or not in `english`, and translations whose ICU arguments differ. */
function problems(
    code: string,
    english: Map<string, string>,
    local: Map<string, string>,
): string[] {
    const found: string[] = [];
    for (const [key, message] of english) {
        const translated = local.get(key);
        if (translated === undefined) {
            found.push(`${code}: ${key} is missing`);
            continue;
        }
        const issues: string[] = [];
        try {
            const want = shape(message, "en", []).join(" ");
            const got = shape(translated, languages[code] ?? code, issues).join(" ");
            if (want !== got) issues.push(`has {${got}} for {${want}}`);
        } catch (err) {
            issues.push(`doesn't parse: ${(err as Error).message}`);
        }
        // A space at either end joins the string to what's beside it (a full-width mark needs none)
        const spaceAfter = /\s$/.test(message)
            ? /[\s\u3000-\u303f\uff00-\uffef]$/.test(translated)
            : !/\s$/.test(translated);
        if (/^\s/.test(message) !== /^\s/.test(translated) || !spaceAfter) {
            issues.push("doesn't keep the spaces at its ends");
        }
        found.push(...issues.map((issue) => `${code}: ${key} ${issue}`));
    }
    for (const key of local.keys()) {
        if (!english.has(key)) found.push(`${code}: ${key} isn't in en.json`);
    }
    return found;
}

describe("translations", () => {
    // @openchat/ui's locales are the app's
    test("@openchat/ui has a file for every locale the app has", () => {
        expect(Object.keys(loadMessages).sort()).toEqual(Object.keys(appLocales).sort());
    });

    // #10797: every locale has a value for every ui.* key in the library's en.json, with the same
    // placeholders and plural/select structure, and nothing else
    test("every locale has every @openchat/ui string, with its placeholders", async () => {
        const english = flatten(uiEn);
        const found: string[] = [];
        for (const [code, load] of Object.entries(loadMessages)) {
            found.push(...problems(code, english, flatten(await load())));
        }
        expect(found).toEqual([]);
    });

    // #10797: every locale has every key of the app's en.json, and nothing else
    test("every locale has every app string", () => {
        const english = flatten(en);
        const found = Object.entries(appLocales).flatMap(([code, tree]) => {
            const local = flatten(tree);
            return [
                ...[...english.keys()]
                    .filter((k) => !local.has(k))
                    .map((k) => `${code}: ${k} is missing`),
                ...[...local.keys()]
                    .filter((k) => !english.has(k))
                    .map((k) => `${code}: ${k} isn't in en.json`),
            ];
        });
        expect(found).toEqual([]);
    });

    // #11230 invariant 6: a string that doesn't format shows as it is, and its link goes nowhere
    test("#11230 invariant 6: every locale's words for a message the moderators removed link to the rules", () => {
        const rules = "/guidelines?section=3";
        const wrong = Object.entries({ en, ...appLocales }).filter(([code, tree]) => {
            const message = flatten(tree).get("messageDeletedByOpenChatBot") ?? "";
            const said = new IntlMessageFormat(message, languages[code] ?? code).format({
                username: "OpenChat",
                timestamp: "today",
                rules,
            }) as string;
            return !said.includes(`](${rules})`);
        });
        expect(wrong.map(([code]) => code)).toEqual([]);
    });

    // #11227 invariant 1: the notice gives the period that is charged. A plural form that leaves
    // the count out reads "daily" for 31 days in a language whose "one" form also covers 21, 31…
    // #11265 invariant 2: the same for the period a gate is checked again after, which the join
    // dialog's lead ends with, and a count of one reads without "1 days".
    test("#11227 invariant 1, #11265 invariant 2: every locale's recurring-payment and re-check notices give a count over one", () => {
        const wrong: string[] = [];
        for (const [code, tree] of Object.entries({ en, ...appLocales })) {
            const locale = languages[code] ?? code;
            const strings = flatten(tree);
            for (const notice of ["access.recurringPayment", "native.community.preview.recheck"]) {
                for (const unit of ["minute", "hour", "day", "week"]) {
                    const message = strings.get(`${notice}.${unit}`) ?? "";
                    // a count with no plural forms can't read right for one
                    if (!/\{count,\s*plural,/.test(message)) {
                        wrong.push(`${code}: ${notice}.${unit} has no plural forms`);
                    }
                    for (const count of [21, 31]) {
                        const said = new IntlMessageFormat(message, locale, undefined, {
                            ignoreTag: true,
                        }).format({ count }) as string;
                        if (!said.includes(new Intl.NumberFormat(locale).format(count))) {
                            wrong.push(`${code}: ${notice}.${unit} ${count} reads "${said}"`);
                        }
                    }
                }
            }
        }
        expect(wrong).toEqual([]);
        const day = flatten(en).get("native.community.preview.recheck.day") ?? "";
        expect(new IntlMessageFormat(day, "en").format({ count: 1 })).toBe(
            "Members are re-checked every day.",
        );
        // Ukrainian keeps its word for "daily" at exactly one, and the count at 21
        const ukDay = flatten(appLocales.uk).get("native.community.preview.recheck.day") ?? "";
        expect(new IntlMessageFormat(ukDay, "uk").format({ count: 1 })).toBe(
            "Учасників перевіряють щодня.",
        );
    });
});
