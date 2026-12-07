// Where a chat search's words are in a message's text, to highlight them in the match shown.
// It finds what the backend's search index matched (chat_events' search_index/tokenizer.rs):
// - the term is split into runs of word characters (letters and digits) and runs of characters
//   from scripts that don't separate words with spaces (Chinese, Japanese, Thai, ...);
// - a word matches the start of a word in the text ("hel" matches "Hello", not "shell");
// - an unspaced run matches anywhere;
// - case doesn't matter, accents do (the index doesn't fold them: "cafe" doesn't find "café").

/** A stretch of a text, as UTF-16 offsets (`end` exclusive), as a DOM `Range` takes them. */
export type TextSpan = { start: number; end: number };

type CharClass = "word" | "unspaced" | "separator";

// the backend's is_unspaced
const UNSPACED =
    /[฀-๿຀-໿က-႟ក-៿々-〇぀-ゟ゠-ヿㇰ-ㇿ㐀-䶿一-鿿豈-﫿ｦ-ﾟ\u{20000}-\u{323AF}]/u;
// Rust's char::is_alphanumeric
const WORD = /[\p{Alphabetic}\p{N}]/u;

function classify(char: string): CharClass {
    if (UNSPACED.test(char)) return "unspaced";
    if (WORD.test(char)) return "word";
    return "separator";
}

type Searched = { text: string; unspaced: boolean };

/** The term's runs of word characters and of unspaced characters, lower case, each once. */
function searchedRuns(term: string): Searched[] {
    const runs: Searched[] = [];
    let run = "";
    let runClass: CharClass = "separator";
    const end = () => {
        if (runClass !== "separator" && !runs.some((r) => r.text === run)) {
            runs.push({ text: run, unspaced: runClass === "unspaced" });
        }
    };
    for (const char of term.toLowerCase()) {
        const cls = classify(char);
        if (cls !== runClass) {
            end();
            run = "";
            runClass = cls;
        }
        run += char;
    }
    end();
    return runs;
}

/**
 * The text lower case, and for each of its UTF-16 units where the character it came from starts
 * and ends in the text (lower-casing can lengthen a character: "İ" is "i̇").
 */
function lowerCased(text: string): { lower: string; starts: number[]; ends: number[] } {
    let lower = "";
    const starts: number[] = [];
    const ends: number[] = [];
    let at = 0;
    for (const char of text) {
        const l = char.toLowerCase();
        for (let i = 0; i < l.length; i++) {
            starts.push(at);
            ends.push(at + char.length);
        }
        lower += l;
        at += char.length;
    }
    return { lower, starts, ends };
}

/** The character before UTF-16 offset `at`, if any. */
function charBefore(text: string, at: number): string | undefined {
    if (at <= 0) return undefined;
    const low = text.charCodeAt(at - 1);
    if (at >= 2 && low >= 0xdc00 && low <= 0xdfff) return text.slice(at - 2, at);
    return text[at - 1];
}

/**
 * Where the words of a search `term` (mentions already taken out) are in `text`, in order and
 * not overlapping (overlapping or touching stretches are joined).
 */
export function searchMatchSpans(text: string, term: string): TextSpan[] {
    const runs = searchedRuns(term);
    if (runs.length === 0 || text.length === 0) return [];
    const { lower, starts, ends } = lowerCased(text);
    const found: TextSpan[] = [];
    for (const run of runs) {
        let from = 0;
        for (;;) {
            const i = lower.indexOf(run.text, from);
            if (i < 0) break;
            from = i + 1;
            const start = starts[i];
            // a word only at the start of a word of the text
            if (!run.unspaced) {
                const before = charBefore(text, start);
                if (before !== undefined && classify(before) === "word") continue;
            }
            found.push({ start, end: ends[i + run.text.length - 1] });
        }
    }
    found.sort((a, b) => a.start - b.start);
    const spans: TextSpan[] = [];
    for (const span of found) {
        const last = spans[spans.length - 1];
        if (last !== undefined && span.start <= last.end) last.end = Math.max(last.end, span.end);
        else spans.push({ ...span });
    }
    return spans;
}
