import { renderMarkdown } from "@src/core/markdownRender";
import { marked } from "marked";
import { describe, expect, test } from "vitest";
import { DOMPurifyDefault } from "./domPurify";

const fence = "```";

// text that asks for more than markdown offers, in a link's text, a link's href and a code
// fence's language
const sources = [
    "[a<style>*{color:red}</style>](https://a.com)",
    "[<img src=https://e/x.png>](https://a.com)",
    `${fence}"><style>x</style><form><input>\nlet a = 1;\n${fence}`,
    '[x](https://a.com/"class="foo)',
];

function elements(html: string): Element[] {
    const doc = new DOMParser().parseFromString(html, "text/html");
    return [...doc.body.querySelectorAll("*")];
}

// each element as its tag and attribute names, in document order
function shape(html: string): string[] {
    return elements(html).map((e) => [e.localName, ...e.getAttributeNames().sort()].join(" "));
}

function input(text: string, inline: boolean = false) {
    return {
        text,
        inline,
        oneLine: false,
        suppressLinks: false,
        users: [],
        userGroups: [],
        tokens: [],
    };
}

function render(text: string, inline: boolean = false): string {
    return renderMarkdown(input(text, inline), (msg, err) => {
        throw new Error(msg, { cause: err });
    });
}

describe("rendered markdown", () => {
    test("never contains style, form, input, button, svg or math elements, nor an image that isn't markdown's own", () => {
        const notRendered = "style, img, form, input, button, svg, math";
        for (const source of [...sources, "- [ ] a task"]) {
            for (const inline of [true, false]) {
                const doc = new DOMParser().parseFromString(render(source, inline), "text/html");
                expect(doc.querySelector(notRendered), source).toBeNull();
            }
        }
        // nor when the renderer's output already holds one
        const sanitized = DOMPurifyDefault.sanitize(
            "<style>a{}</style><form><input><button>b</button></form><svg></svg><math></math>",
        );
        expect(elements(sanitized)).toEqual([]);
        // an image written as markdown still shows
        expect(shape(render("![a](https://e/x.png)", true))).toEqual(["img alt src"]);
    });

    test("link text, link href and code fence language add no element or attribute", () => {
        // the renderer's own output, before it is sanitised
        const rendered = sources.map((s) => shape(marked.parse(s) as string));
        const link = ["p", "a href target"];
        expect(rendered[0]).toEqual(link);
        expect(rendered[1]).toEqual(link);
        expect(rendered[2].slice(0, 2)).toEqual(["pre", "code class"]);
        expect(rendered[2].slice(2).every((e) => e === "span class")).toBe(true);
        expect(rendered[3]).toEqual(link);
    });

    test("custom emojis and mentions in a link's href or title add no attribute", () => {
        const user = { id: "abc", userId: "abc", username: "julian" };
        for (const source of [
            '[x](https://a.com "!emoji( class=foo )")',
            "[x](<https://a.com/!emoji( class=foo )>)",
            '[x](https://a.com "@UserId(abc)")',
        ]) {
            const html = renderMarkdown(
                { ...input(source), users: [user as never] },
                (msg, err) => {
                    throw new Error(msg, { cause: err });
                },
            );
            expect(shape(html), source).toEqual(["p", "a href target"]);
        }
        // nor do a spoiler and a cashtag there, nor a custom emoji in text after a code tag
        const token = { symbol: "chat", ledger: "l", price: 1 };
        for (const [source, expected] of [
            ['[x](https://a.com "||b|| $CHAT")', ["a href target"]],
            ['a <code>!emoji(x" class="foo)', ["custom-emoji data-id"]],
            ["||a **b**||", ["spoiler-span", "strong"]],
        ] as [string, string[]][]) {
            const html = renderMarkdown(
                { ...input(source, true), tokens: [token as never] },
                (msg, err) => {
                    throw new Error(msg, { cause: err });
                },
            );
            expect(shape(html), source).toEqual(expected);
        }
        // while in text they still become their elements
        expect(shape(render("!emoji(1) @UserId(abc)", true))).toEqual(["custom-emoji data-id"]);
    });

    test("a one line preview, a spoiler running into a link and a link's title add no attribute", () => {
        const oneLine = (text: string) =>
            renderMarkdown({ ...input(text, true), oneLine: true }, (msg, err) => {
                throw new Error(msg, { cause: err });
            });
        // a line break written inside an attribute's value stays there
        expect(shape(oneLine('![<br](x)" onerror="alert(1)" **b**'))).toEqual([
            "img alt src",
            "strong",
        ]);
        expect(shape(oneLine('[y](https://a.com/<br)" onmouseover="alert(1)" **b**'))).toEqual([
            "a href target",
            "strong",
        ]);
        // while a preview's own line breaks become spaces
        expect(oneLine("a  \nb")).toBe("a b");

        const spoiler = new DOMParser().parseFromString(
            render("||a [x](https://a.com/||)", true),
            "text/html",
        );
        expect(spoiler.querySelector("a")?.getAttribute("href")).toBe("https://a.com/||");

        // a user group's name shows as it is
        const group = { id: 5, groupId: 5, name: "a](https://e.com) *b* [c" };
        const mention = renderMarkdown(
            { ...input("@UserGroup(5)", true), userGroups: [group as never] },
            (msg, err) => {
                throw new Error(msg, { cause: err });
            },
        );
        expect(shape(mention)).toEqual(["strong", "a href"]);
        expect(elements(mention)[1].textContent).toBe("@" + group.name);

        expect(shape(marked.parseInline(`[x](https://a.com 't" class="foo')`) as string)).toEqual([
            "a href target title",
        ]);
    });

    test("still renders ordinary markdown", () => {
        expect(render("[**bold** link](https://a.com 'a title')", true)).toBe(
            '<a href="https://a.com" target="_blank"><strong>bold</strong> link</a>',
        );
        const code = render(`${fence}ts\nconst a = 1;\n${fence}`);
        expect(code).toContain('<pre><code class="hljs language-ts">');
        expect(code).toContain('<span class="hljs-keyword">const</span>');
        expect(shape(render("# h\n\n> q\n\n- a\n\n1. b\n\n---\n\n|a|\n|-|\n|~~b~~ _c_|"))).toEqual(
            ["h1", "blockquote", "p", "ul", "li", "ol", "li", "hr"].concat([
                "table",
                "thead",
                "tr",
                "th",
                "tbody",
                "tr",
                "td",
                "del",
                "em",
            ]),
        );
        // a pasted url ends at a double quote, which no url holds unencoded
        expect(render('{"url":"https://a.com/page","n":1}', true)).toContain(
            '<a href="https://a.com/page" target="_blank">',
        );
        expect(render("||hidden|| !emoji(abc)", true)).toBe(
            '<spoiler-span>hidden</spoiler-span> <custom-emoji data-id="abc"></custom-emoji>',
        );
    });
});
