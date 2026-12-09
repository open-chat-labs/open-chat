import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import css from "highlight.js/lib/languages/css";
import rust from "highlight.js/lib/languages/rust";
import typescript from "highlight.js/lib/languages/typescript";

import { marked, type RendererObject, type Token, type Tokens } from "marked";
import { isAbsoluteUrl, synonymousUrlRegex } from "./urls";

// let's just have a selection of the most common / relevant languages to minimise the bundle size.
hljs.registerLanguage("typescript", typescript);
hljs.registerLanguage("rust", rust);
hljs.registerLanguage("bash", bash);
hljs.registerLanguage("css", css);

const htmlEscapes: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
};

// Escapes for use in both text and double/single-quoted attribute positions.
export function escapeHtml(text: string): string {
    return text.replace(/[&<>"']/g, (c) => htmlEscapes[c]);
}

const renderer: RendererObject = {
    code({ text, lang }: Tokens.Code) {
        // the info string's first word, when it is a plain language name
        const language = lang?.match(/^[\w-]+(?=\s|$)/)?.[0];
        const highlighted =
            language && hljs.getLanguage(language)
                ? hljs.highlight(text, { language }).value
                : hljs.highlightAuto(text).value;
        const languageClass = language ? ` language-${language}` : "";
        return `<pre><code class="hljs${languageClass}">${highlighted}</code></pre>`;
    },
    link({ href, title, tokens }: Tokens.Link) {
        let target = "";
        // a url holds no unencoded double quote, so one found beside a pasted url isn't part of it
        href = href.split('"')[0];
        const abs = isAbsoluteUrl(href);
        // Check if the link is to a synonymous url (eg. https://oc.app), if so, convert it to a relative link
        if (synonymousUrlRegex.test(href)) {
            href = href.replace(synonymousUrlRegex, "");
            href = href.replace("/#/", "/");
        } else if (abs) {
            target = ' target="_blank"';
        } else {
            // if it's a relative url replace hash routes with normal ones
            href = href.replace("/#/", "/");
        }

        const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
        // the link's text is rendered as inline markdown, never taken from the source as it is
        return `<a href="${escapeHtml(href)}"${titleAttr}${target}>${this.parser.parseInline(
            tokens,
        )}</a>`;
    },
};

const walkTokens = (token: Token) => {
    if (token.type === "escape") {
        // This ensures each instance of \\ is rendered correctly rather than being modified to \
        token.text = token.raw;
    }

    // text after a code or pre tag in the source is escaped like any other
    if (token.type === "text" && token.escaped) {
        token.escaped = false;
    }

    if (token.type === "html") {
        token.type = "text";
        token.raw = token.raw.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }
};

marked.use({ renderer, walkTokens });
