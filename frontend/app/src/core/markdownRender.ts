import {
    formatUsdPrice,
    userGroupMentionRegex,
    userIdMentionRegex,
    type CashtagCoin,
    type CryptocurrencyDetails,
    type PriceSubject,
    type ReadonlyMap,
    type TokenExchangeRates,
} from "@client";
import { marked } from "marked";
import { DOMPurifyDefault, sanitizeOneLine } from "@src/utils/domPurify";
// marked's renderer as OpenChat needs it (links to OpenChat itself as in-app paths, raw HTML as
// text), registered here so every tree that renders markdown gets it
import { escapeHtml } from "@src/utils/markdown";

export { escapeHtml };

export type MentionedUser = { id: string; userId: string; username: string };
export type MentionedUserGroup = { id: number; groupId: number; name: string };
// The token or coin a cashtag stands for: `symbol` as found in the text, in lower case; the token's
// own symbol; what it is; its price as shown (eg. "$0.0281"), if it's known; and the credit that
// price needs, if any (eg. "Price data by CoinGecko"). The price as shown, not as a number, so a
// message re-renders only when the price it shows changes, not with every poll
export type MentionedToken = {
    symbol: string;
    tokenSymbol: string;
    subject: PriceSubject;
    price: string | undefined;
    credit: string | undefined;
};

export type RenderMarkdownInput = {
    text: string;
    inline: boolean;
    oneLine: boolean;
    suppressLinks: boolean;
    users: MentionedUser[];
    userGroups: MentionedUserGroup[];
    tokens: MentionedToken[];
};

/**
 * Text to show as it is inside markdown (a name put before a message's text): its ASCII
 * punctuation as character references, so no `*`, `_`, `[`, `<`, `||`, `@everyone`, `$TOKEN` or
 * `!emoji(...)` in it is read as formatting, a mention, a cashtag or HTML.
 */
export function escapeMarkdown(text: string): string {
    return text.replace(/[!-/:-@[-`{-~]/g, (c) => `&#${c.charCodeAt(0)};`);
}

function uniqueMatches(text: string, regex: RegExp): string[] {
    const ids: string[] = [];
    for (const m of text.matchAll(regex)) {
        if (!ids.includes(m[1])) ids.push(m[1]);
    }
    return ids;
}

export function extractMentionedUserIds(text: string): string[] {
    return uniqueMatches(text, userIdMentionRegex);
}

export function extractMentionedUserGroupIds(text: string): number[] {
    return uniqueMatches(text, userGroupMentionRegex).map(Number);
}

// A cashtag: $ and a token's symbol, which starts with a letter, so an amount like $5 isn't one, and
// may have dots in it (RICH.OT). Not inside a word or straight after another $, nor followed by more
// of a word. The character before it is captured rather than looked behind at, which older Safaris
// can't parse
const cashtagRegex =
    /(^|[^\p{L}\p{N}_$])\$([A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)*)(?![\p{L}\p{N}_$])/gu;

// Anything that could be a cashtag in the raw text, before markdown: the text around it isn't
// checked here, since markdown can change it (`_$CHAT_` is <em>$CHAT</em>). replaceCashtags checks
const candidateRegex = /\$([A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)*)/g;

// The symbols the text's cashtags could stand for, in lower case: each cashtag's symbol and, for one
// with dots in it, each shorter one up to a dot, so "$CHAT.Nice" can still be CHAT
export function extractCashtagSymbols(text: string): string[] {
    if (!text.includes("$")) return [];
    const symbols: string[] = [];
    for (const m of text.matchAll(candidateRegex)) {
        for (const symbol of cashtagSymbols(m[1].toLowerCase())) {
            if (!symbols.includes(symbol)) symbols.push(symbol);
        }
    }
    return symbols;
}

// longest first
function cashtagSymbols(symbol: string): string[] {
    const symbols = [symbol];
    for (let dot = symbol.lastIndexOf("."); dot > 0; dot = symbol.lastIndexOf(".", dot - 1)) {
        symbols.push(symbol.slice(0, dot));
    }
    return symbols;
}

/**
 * What the text's cashtag symbols stand for: a token OpenChat lists first (`tokensBySymbol`, keyed by
 * symbol in lower case), else one of the largest coins it doesn't (eg. $ADA), else nothing. `credit`
 * gives the credit a price from the given source needs, if any.
 */
export function mentionedTokens(
    symbols: string[],
    tokensBySymbol: ReadonlyMap<string, Pick<CryptocurrencyDetails, "symbol" | "ledger">>,
    exchangeRates: ReadonlyMap<string, TokenExchangeRates>,
    coins: ReadonlyMap<string, CashtagCoin>,
    credit: (source: string | undefined) => string | undefined,
): MentionedToken[] {
    const tokens: MentionedToken[] = [];
    for (const symbol of symbols) {
        const token = tokensBySymbol.get(symbol);
        if (token !== undefined) {
            const rate = exchangeRates.get(token.ledger);
            tokens.push({
                symbol,
                tokenSymbol: token.symbol,
                subject: { kind: "token", ledger: token.ledger },
                price: rate?.toUSD !== undefined ? formatUsdPrice(rate.toUSD) : undefined,
                credit: credit(rate?.source),
            });
            continue;
        }
        const coin = coins.get(symbol);
        if (coin !== undefined) {
            tokens.push({
                symbol,
                tokenSymbol: coin.symbol,
                subject: { kind: "coin", id: coin.id },
                price: formatUsdPrice(coin.usd),
                credit: credit(coin.source),
            });
        }
    }
    return tokens;
}

export function sameMentionedTokens(a: MentionedToken[], b: MentionedToken[]): boolean {
    return (
        a.length === b.length &&
        a.every(
            (t, i) =>
                t.symbol === b[i].symbol &&
                t.tokenSymbol === b[i].tokenSymbol &&
                subjectKey(t.subject) === subjectKey(b[i].subject) &&
                t.price === b[i].price &&
                t.credit === b[i].credit,
        )
    );
}

// The elements whose text cashtags are left alone in: code; links, whose text is the link's own; and
// spoilers, which render their contents in a shadow root, out of reach of the chip's styles
const noCashtagsIn = new Set(["a", "code", "pre", "spoiler-span"]);

// Replaces the cashtags of known tokens in rendered HTML with <cash-tag>s, leaving any in code,
// links or spoilers as they are. Unknown symbols stay as text
export function replaceCashtags(
    html: string,
    tokens: MentionedToken[],
    suppressLinks: boolean,
): string {
    if (tokens.length === 0) return html;
    // how many code or link elements the text is inside
    let skipping = 0;
    return html.replace(/<(\/?)([a-zA-Z][\w-]*)[^>]*>|[^<]+/g, (part, closing, tag) => {
        if (tag !== undefined) {
            if (noCashtagsIn.has(tag.toLowerCase())) {
                skipping = Math.max(0, skipping + (closing === "/" ? -1 : 1));
            }
            return part;
        }
        if (skipping > 0) return part;
        return part.replace(cashtagRegex, (match, before: string, symbol: string) => {
            for (const s of cashtagSymbols(symbol)) {
                const token = tokens.find((t) => t.symbol === s.toLowerCase());
                if (token !== undefined) {
                    return `${before}${cashtagElement(token, suppressLinks)}${symbol.slice(s.length)}`;
                }
            }
            return match;
        });
    });
}

function subjectKey(subject: PriceSubject): string {
    return subject.kind === "token" ? `token:${subject.ledger}` : `coin:${subject.id}`;
}

function cashtagElement(token: MentionedToken, suppressLinks: boolean): string {
    const subject =
        token.subject.kind === "token"
            ? `data-ledger="${escapeHtml(token.subject.ledger)}"`
            : `data-coin="${escapeHtml(token.subject.id)}"`;
    const price = token.price !== undefined ? ` data-price="${escapeHtml(token.price)}"` : "";
    const credit = token.credit !== undefined ? ` data-credit="${escapeHtml(token.credit)}"` : "";
    return `<cash-tag ${subject}${price}${credit} suppress-links="${suppressLinks}">$${escapeHtml(
        token.tokenSymbol,
    )}</cash-tag>`;
}

export function sameMentionedUsers(a: MentionedUser[], b: MentionedUser[]): boolean {
    return (
        a.length === b.length &&
        a.every(
            (u, i) => u.id === b[i].id && u.userId === b[i].userId && u.username === b[i].username,
        )
    );
}

export function sameMentionedUserGroups(a: MentionedUserGroup[], b: MentionedUserGroup[]): boolean {
    return (
        a.length === b.length &&
        a.every((g, i) => g.id === b[i].id && g.groupId === b[i].groupId && g.name === b[i].name)
    );
}

// A spoiler starts and ends in text, never within a tag, though it can span whole tags
export function replaceSpoilers(input: string): string {
    return input.replace(/<[^>]*>|\|\|((?:[^|<]|<[^>]*>)+?)\|\|/g, (match, spoiler) =>
        spoiler === undefined ? match : `<spoiler-span>${spoiler}</spoiler-span>`,
    );
}

// Applies `replace` to the text of rendered html, leaving its tags, and so their attributes, as
// they are
function replaceInText(html: string, replace: (text: string) => string): string {
    return html.replace(/<[^>]*>|[^<]+/g, (part) => (part.startsWith("<") ? part : replace(part)));
}

export function replaceCustomEmojis(html: string): string {
    return replaceInText(html, (text) =>
        text.replace(/!emoji\(([^)"]+)\)/g, (_, code) => {
            return `<custom-emoji data-id="${code}"></custom-emoji>`;
        }),
    );
}

export function replaceUserIds(
    text: string,
    users: MentionedUser[],
    suppressLinks: boolean,
): string {
    return replaceInText(text, (text) =>
        text.replace(userIdMentionRegex, (match, p1) => {
            const u = users.find((u) => u.id === p1);
            if (u !== undefined) {
                return `<profile-link text="${escapeHtml(u.username)}" user-id="${
                    u.userId
                }" suppress-links="${suppressLinks}"></profile-link>`;
            }
            return match;
        }),
    );
}

export function replaceUserGroupIds(text: string, userGroups: MentionedUserGroup[]): string {
    return text.replace(userGroupMentionRegex, (match, p1) => {
        const id = Number(p1);
        const u = userGroups.find((g) => g.id === id);
        if (u !== undefined) {
            return `**[@${escapeMarkdown(u.name)}](?usergroup=${u.groupId})**`;
        } else {
            console.warn("Unable to find user group: ", match);
            return `**@unknown_user_group**`;
        }
    });
}

export function replaceEveryone(text: string): string {
    if (!text.includes("@everyone")) return text;
    return text.replace(/(^|\W)(@everyone)($|\W)/gm, "$1**[$2](?everyone)**$3");
}

// The html of text rendered before, least recently used first. The same text is rendered again
// each time its row is mounted, on scrolling back to it or on coming back to its chat, and each
// render runs marked and then DOMPurify, which builds a DOM.
const rendered = new Map<string, string>();
let renderedChars = 0;
// Of keys and html together: a few megabytes of strings at most, and room for thousands of
// messages of the usual length
const MAX_RENDERED_CHARS = 1_000_000;

// What the html of this input is kept under, if it is kept. Text rendered with a user, a user
// group or a token to fill in isn't: its html changes with a name or a price, and Markdown.svelte
// already re-renders it only when one does. Text that mentions someone the app hasn't got yet is
// kept as it is rendered then, with nobody to fill in; once they've come it's rendered with them,
// and so not from here.
function renderedKey(input: RenderMarkdownInput): string | undefined {
    if (input.users.length + input.userGroups.length + input.tokens.length > 0) return undefined;
    // One digit, so a key can't be read as another's text. suppressLinks only changes the html of
    // a mention or a cashtag today, which kept text hasn't got; it's in the key all the same, so
    // that html it comes to change is never given for the other setting.
    const flags = (input.inline ? 1 : 0) + (input.oneLine ? 2 : 0) + (input.suppressLinks ? 4 : 0);
    return `${flags}${input.text}`;
}

function keepRendered(key: string, html: string): void {
    rendered.set(key, html);
    renderedChars += key.length + html.length;
    for (const [oldestKey, oldestHtml] of rendered) {
        if (renderedChars <= MAX_RENDERED_CHARS) break;
        rendered.delete(oldestKey);
        renderedChars -= oldestKey.length + oldestHtml.length;
    }
}

// The sanitised html of markdown. `text` must already have had datetimes and the link-disabled
// marker handled by the caller.
export function renderMarkdown(
    input: RenderMarkdownInput,
    logError: (msg: string, err: unknown) => void,
): string {
    const key = renderedKey(input);
    const kept = key !== undefined ? rendered.get(key) : undefined;
    if (key !== undefined && kept !== undefined) {
        // now the most recently used
        rendered.delete(key);
        rendered.set(key, kept);
        return kept;
    }

    let failed = false;
    const html = parseAndSanitise(input, (msg, err) => {
        failed = true;
        logError(msg, err);
    });
    // a failure isn't kept, so the text is tried again, and logged again, the next time
    if (key !== undefined && !failed) keepRendered(key, html);
    return html;
}

// Builds the pre-sanitise string and sanitises it
function parseAndSanitise(
    { text, inline, oneLine, suppressLinks, users, userGroups, tokens }: RenderMarkdownInput,
    logError: (msg: string, err: unknown) => void,
): string {
    let parsed = replaceEveryone(
        // Don't replace UserIds yet - just mark them
        replaceUserGroupIds(text, userGroups),
    );
    try {
        const options = { breaks: !oneLine };
        if (inline) {
            parsed = marked.parseInline(parsed, options) as string;
        } else {
            parsed = marked.parse(parsed, options) as string;
        }

        // replace userIds & emojis *after* markdown parsing so that we can fully disallow html in the markdown source
        parsed = replaceUserIds(parsed, users, suppressLinks);
        parsed = replaceCustomEmojis(parsed);
        parsed = replaceSpoilers(parsed);
        parsed = replaceCashtags(parsed, tokens, suppressLinks);
    } catch (err) {
        logError("Error parsing markdown: ", err);
    }

    try {
        return oneLine ? sanitizeOneLine(parsed) : DOMPurifyDefault.sanitize(parsed);
    } catch (err) {
        logError("Error sanitizing message content: ", err);
        return "unsafe";
    }
}
