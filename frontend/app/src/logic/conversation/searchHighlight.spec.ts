import { describe, expect, test } from "vitest";
import { searchMatchSpans } from "./searchHighlight";

// what the spans cover, for readable expectations
function marked(text: string, term: string): string[] {
    return searchMatchSpans(text, term).map(({ start, end }) => text.slice(start, end));
}

describe("searchMatchSpans", () => {
    test("finds every occurrence, whatever its case", () => {
        const text = "Hello there, hello again. HELLO!";
        expect(searchMatchSpans(text, "hello")).toEqual([
            { start: 0, end: 5 },
            { start: 13, end: 18 },
            { start: 26, end: 31 },
        ]);
    });

    test("a word matches the start of a word, as the search does", () => {
        expect(marked("Helsinki, shell and help", "hel")).toEqual(["Hel", "hel"]);
        expect(marked("a_hello", "hello")).toEqual(["hello"]);
        expect(marked("x2hello 2hello", "hello")).toEqual([]);
    });

    test("each word of the term is found on its own", () => {
        expect(marked("the quick brown fox, quickly", "fox quick")).toEqual([
            "quick",
            "fox",
            "quick",
        ]);
    });

    test("punctuation in the term separates words, as the search does", () => {
        expect(marked("version 1.5 and 5 apples", "1.5")).toEqual(["1", "5", "5"]);
        expect(marked("don't stop", "don't")).toEqual(["don", "t"]);
    });

    test("overlapping and touching matches are joined", () => {
        expect(searchMatchSpans("hello", "hell hello")).toEqual([{ start: 0, end: 5 }]);
    });

    test("accents matter, as they do to the search", () => {
        expect(marked("Café and cafe", "café")).toEqual(["Café"]);
        expect(marked("Café and cafe", "cafe")).toEqual(["cafe"]);
    });

    test("letters in other scripts", () => {
        expect(marked("Привет, мир", "мир")).toEqual(["мир"]);
        expect(marked("안녕하세요 세계", "세계")).toEqual(["세계"]);
    });

    test("a word ending in a capital sigma, lower case as the search has it", () => {
        // "ΟΔΟΣ" lower-cases to "οδος", with a final sigma, as a whole; "οδοσ" a letter at a time
        expect(marked("ΟΔΟΣ ΚΑΙ ΟΔΟΣΗΜΑΝΣΗ", "οδος")).toEqual(["ΟΔΟΣ"]);
        expect(marked("ΟΔΟΣΗΜΑΝΣΗ", "οδοσ")).toEqual(["ΟΔΟΣ"]);
        expect(searchMatchSpans("ΟΔΟΣ", "ΟΔΟΣ")).toEqual([{ start: 0, end: 4 }]);
    });

    test("an unspaced script matches anywhere", () => {
        expect(marked("東京都に行く", "京都")).toEqual(["京都"]);
        expect(marked("iPhoneを買った", "買")).toEqual(["買"]);
        // the ranges' ends: compatibility ideographs and Thai are unspaced, Hangul between isn't
        expect(marked("x\u{F900}y", "\u{F900}")).toEqual(["\u{F900}"]);
        expect(marked("x\u{0E01}y", "\u{0E01}")).toEqual(["\u{0E01}"]);
        expect(marked("가나다", "나다")).toEqual([]);
    });

    test("offsets are in the original text when lower-casing changes its length", () => {
        // "İ" lower-cases to two units ("i" and a combining dot)
        const text = "İstanbul and istanbul";
        expect(searchMatchSpans(text, "istanbul")).toEqual([{ start: 13, end: 21 }]);
        expect(marked(text, "and")).toEqual(["and"]);
    });

    test("characters outside the BMP keep their offsets", () => {
        expect(marked("😀 hello 😀hello", "hello")).toEqual(["hello", "hello"]);
        expect(searchMatchSpans("😀 hello", "hello")).toEqual([{ start: 3, end: 8 }]);
    });

    test("nothing to find", () => {
        expect(searchMatchSpans("hello", "")).toEqual([]);
        expect(searchMatchSpans("hello", "  ...  ")).toEqual([]);
        expect(searchMatchSpans("", "hello")).toEqual([]);
        expect(searchMatchSpans("hello", "world")).toEqual([]);
    });
});
