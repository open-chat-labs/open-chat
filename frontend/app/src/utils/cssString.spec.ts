import { expect, test } from "vitest";
import { cssString } from "./cssString";

test("text with quotes, backslashes or line breaks stays one CSS string", () => {
    expect(cssString("Message Ada")).toBe('"Message Ada"');
    expect(cssString('Enter "/" to select a command ...')).toBe(
        '"Enter \\"/\\" to select a command ..."',
    );
    expect(cssString('a\\"b')).toBe('"a\\\\\\"b"');
    expect(cssString("one\r\ntwo\nthree")).toBe('"one\\a two\\a three"');
});
