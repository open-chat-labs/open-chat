/**
 * A game's rules (one paragraph in every language, `rules`) as the separate rules the web's puzzle
 * dialog numbers: its sentences, split as `locale` splits them. The whole paragraph as one rule
 * where the browser can't split it.
 */
export function ruleSentences(rules: string, locale: string): string[] {
    let sentences: string[];
    try {
        const segmenter = new Intl.Segmenter(locale, { granularity: "sentence" });
        sentences = [...segmenter.segment(rules)].map((s) => s.segment);
    } catch {
        sentences = [rules];
    }
    return sentences.map((s) => s.trim()).filter((s) => s.length > 0);
}
