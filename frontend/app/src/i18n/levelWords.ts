import type { InterpolationValues, Level, MessageFormatter, ResourceKey } from "@client";

/**
 * How a message names its group, channel or community:
 * - "level": the old trees put `level.*` in its {level}. They are capitalised and lower-cased in
 *   code, which is wrong for some languages (German nouns keep their capital; French
 *   `level.channel` is a verb), but the old trees keep showing exactly what they always have.
 * - "levelText": the new UIs use the message's whole phrase for that level,
 *   `levelText.<key>.<level>`, so every language can make the sentence agree with the noun
 *   (gender, case, plural). A key with no phrases doesn't name the level and is shown as it is.
 */
export type LevelWords = "level" | "levelText";

/** The old trees' word for a level, as a message's {level} wants it: lower-cased mid-sentence or capitalised. */
export function levelWord(formatter: MessageFormatter, level: Level, lowercase: boolean): string {
    const text = formatter(`level.${level}`);
    return lowercase ? text.toLowerCase() : text;
}

/** A message's whole phrase for one level, in the new UIs. */
export function levelTextKey(key: string, level: Level): string {
    return `levelText.${key}.${level}`;
}

/** A message for a group, channel or community, naming it in the given words. */
export function formatWithLevel(
    formatter: MessageFormatter,
    key: string,
    values: InterpolationValues,
    level: Level,
    lowercase: boolean,
    words: LevelWords,
): string {
    if (words === "level") {
        return formatter(key, {
            values: { ...(values ?? {}), level: levelWord(formatter, level, lowercase) },
        });
    }
    const phrase = levelTextKey(key, level);
    const text = formatter(phrase, { values: values ?? {} });
    // svelte-i18n gives back the id of a message it doesn't have: this one doesn't name the level
    return text === phrase ? formatter(key, { values: values ?? {} }) : text;
}

/** A resource key's text, its level (if it has one) named in the given words. */
export function interpolateWith(
    formatter: MessageFormatter,
    { key, params, level, lowercase }: ResourceKey,
    words: LevelWords,
): string {
    if (level !== undefined) {
        return formatWithLevel(formatter, key, params, level, lowercase, words);
    }
    const result = formatter(key, { values: params });
    if (typeof result !== "string") {
        return key;
    }
    return result;
}
