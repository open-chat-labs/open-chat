import { searchMatchSpans } from "@src/logic/conversation/searchHighlight";

/**
 * The CSS custom highlight a chat search's words are drawn with in the match shown; its look is
 * the library's `::highlight(oc-search)` rule (openchat-ui global.css).
 */
const HIGHLIGHT = "oc-search";

function registry(): HighlightRegistry | undefined {
    return typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight === "function"
        ? CSS.highlights
        : undefined;
}

/** Ranges over the text inside `root` covering the search `term`'s words. */
function rangesFor(root: Node, term: string): Range[] {
    const nodes: Text[] = [];
    const starts: number[] = [];
    let text = "";
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        // a separator between text nodes, so the end of one paragraph doesn't run into the start
        // of the next (a word split by inline formatting, rarely, isn't found)
        if (nodes.length > 0) text += "\n";
        nodes.push(node as Text);
        starts.push(text.length);
        text += node.nodeValue ?? "";
    }
    // the text node an offset is in, and where in it
    const at = (offset: number): [Text, number] => {
        let i = nodes.length - 1;
        while (i > 0 && starts[i] > offset) i--;
        return [nodes[i], offset - starts[i]];
    };
    return searchMatchSpans(text, term).map(({ start, end }) => {
        const range = document.createRange();
        range.setStart(...at(start));
        range.setEnd(...at(end));
        return range;
    });
}

/**
 * Highlights a chat search's words (`term`, mentions taken out) in the text inside the node, the
 * text of the match shown, or nothing while `term` is undefined or empty. A Svelte action. It
 * follows the text as it's rendered again (a mention's name arriving, an edit), and does nothing
 * in a browser without the CSS Custom Highlight API.
 */
export function searchHighlight(node: HTMLElement, term: string | undefined) {
    let ranges: Range[] = [];
    let current = term;
    let observer: MutationObserver | undefined;

    function clear() {
        const highlight = registry()?.get(HIGHLIGHT);
        for (const range of ranges) highlight?.delete(range);
        ranges = [];
    }

    function draw() {
        clear();
        const highlights = registry();
        if (highlights === undefined || !current) return;
        let highlight = highlights.get(HIGHLIGHT);
        if (highlight === undefined) {
            highlight = new Highlight();
            highlights.set(HIGHLIGHT, highlight);
        }
        ranges = rangesFor(node, current);
        for (const range of ranges) highlight.add(range);
    }

    function watch() {
        observer?.disconnect();
        observer = undefined;
        if (!current || registry() === undefined) return;
        observer = new MutationObserver(draw);
        observer.observe(node, { childList: true, characterData: true, subtree: true });
    }

    draw();
    watch();
    return {
        update(next: string | undefined) {
            if (next === current) return;
            current = next;
            draw();
            watch();
        },
        destroy() {
            observer?.disconnect();
            clear();
        },
    };
}
