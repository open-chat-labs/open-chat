/** Text as a quoted CSS string: quotes, backslashes and line breaks in it would end the string early. */
export function cssString(text: string): string {
    return `"${text.replace(/["\\]/g, "\\$&").replace(/\r\n|[\n\r\f]/g, "\\a ")}"`;
}
