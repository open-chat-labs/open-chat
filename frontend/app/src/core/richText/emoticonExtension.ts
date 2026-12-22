// Text emoticons typed in the rich-text editor ("<3", ":)") turned into emoji as they're finished, by the library's
// rules (@openchat/ui's emoticons.ts: the table, a word of its own, not in code). A space or ". , ! ?" typed after one
// finishes it; Enter to send is the host's (`convertEmoticonAtCaret`). Typed text only: a paste never goes through
// `handleTextInput`. The emoji goes in as an undo step of its own, so Backspace or Ctrl/⌘+Z straight after takes it
// back to what was typed, and that one isn't turned again.

import { emoticonAt, endsEmoticon, undoesEmoticon } from "@openchat/ui/src/lib/emoticons";
import { Extension } from "@tiptap/core";
import { closeHistory, undo } from "@tiptap/pm/history";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

type Turned = {
    // where the emoticon was (and its emoji is)
    from: number;
    // the caret after it (and after what finished it)
    caret: number;
};

type EmoticonState = {
    // the one just turned into emoji, until anything else changes the text or moves the caret
    last: Turned | undefined;
    // where the ones taken back start (kept as typed)
    kept: number[];
};

type Meta = { kind: "turned"; turned: Turned } | { kind: "kept"; at: number };

const emoticonKey = new PluginKey<EmoticonState>("emoticons");

type Found = { from: number; to: number; emoji: string };

// the emoticon ending at the caret: its block's text up to it (a mention or custom emoji as one character, a line
// break as one), not in a code block or a code mark, nor one taken back
function emoticonBeforeCaret(state: EditorState): Found | undefined {
    const { selection } = state;
    const head = selection.$from;
    if (!selection.empty || !head.parent.isTextblock || head.parent.type.spec.code === true)
        return undefined;
    const before = head.parent.textBetween(0, head.parentOffset, undefined, (leaf) =>
        leaf.type.name === "hardBreak" ? "\n" : "￼",
    );
    const at = emoticonAt(before, before.length);
    if (at === undefined) return undefined;
    const from = head.start() + at.start;
    const to = head.pos;
    const code = state.schema.marks.code;
    if (code !== undefined && state.doc.rangeHasMark(from, to, code)) return undefined;
    if (emoticonKey.getState(state)?.kept.includes(from)) return undefined;
    return { from, to, emoji: at.emoji };
}

// the emoji in the emoticon's place, an undo step of its own
function turn(view: EditorView, found: Found) {
    const tr = view.state.tr.insertText(found.emoji, found.from, found.to);
    closeHistory(tr);
    const meta: Meta = { kind: "turned", turned: { from: found.from, caret: tr.selection.from } };
    view.dispatch(tr.setMeta(emoticonKey, meta).scrollIntoView());
}

/** Enter to send: the emoticon ending at the caret turned into its emoji first. */
export function convertEmoticonAtCaret(view: EditorView): void {
    const found = emoticonBeforeCaret(view.state);
    if (found !== undefined) turn(view, found);
}

export type EmoticonOptions = {
    // read as each character is typed, so the host can turn it on and off
    enabled: () => boolean;
};

export const EmoticonExtension = Extension.create<EmoticonOptions>({
    name: "emoticons",
    // before the keymaps (Backspace, undo) and the markdown shortcuts
    priority: 1000,

    addOptions() {
        return { enabled: () => false };
    },

    addProseMirrorPlugins() {
        const enabled = () => this.options.enabled();
        return [
            new Plugin<EmoticonState>({
                key: emoticonKey,
                state: {
                    init: () => ({ last: undefined, kept: [] }),
                    apply(tr, prev) {
                        const meta = tr.getMeta(emoticonKey) as Meta | undefined;
                        let kept = prev.kept.flatMap((pos) => {
                            const mapped = tr.mapping.mapResult(pos, 1);
                            return mapped.deleted ? [] : [mapped.pos];
                        });
                        // an emptied editor (sent, cleared) starts over
                        if (tr.docChanged && tr.doc.textContent === "") kept = [];
                        if (meta?.kind === "turned") return { last: meta.turned, kept };
                        if (meta?.kind === "kept") kept = [...kept, meta.at];
                        const last = tr.docChanged || tr.selectionSet ? undefined : prev.last;
                        return { last, kept };
                    },
                },
                props: {
                    // the character that finishes one goes in as typed, then the emoji in the emoticon's place
                    handleTextInput(view, from, to, text, deflt) {
                        if (!enabled() || from !== to || view.composing || !endsEmoticon(text))
                            return false;
                        const found = emoticonBeforeCaret(view.state);
                        if (found === undefined || found.to !== from) return false;
                        view.dispatch(deflt());
                        turn(view, found);
                        return true;
                    },
                    // Backspace or undo straight after: the emoticon back, as typed (its own undo step)
                    handleKeyDown(view, event) {
                        const last = emoticonKey.getState(view.state)?.last;
                        if (last === undefined || event.isComposing || !undoesEmoticon(event))
                            return false;
                        const { selection } = view.state;
                        if (!selection.empty || selection.from !== last.caret) return false;
                        const meta: Meta = { kind: "kept", at: last.from };
                        return undo(view.state, (tr) => view.dispatch(tr.setMeta(emoticonKey, meta)));
                    },
                },
            }),
        ];
    },
});
