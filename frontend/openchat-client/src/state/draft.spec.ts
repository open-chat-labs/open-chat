import type { EnhancedReplyContext, EventWrapper, Message } from "@shared";
import { createDraftMessagesStore, draftAfter, type DraftMessage } from "./draft";

const context = { chatId: { kind: "group_chat" as const, groupId: "g" } };

function message(messageId: bigint, text: string): EventWrapper<Message> {
    return {
        index: 1,
        timestamp: 0n,
        event: {
            kind: "message",
            messageId,
            messageIndex: 1,
            sender: "me",
            content: { kind: "text_content", text },
            reactions: [],
            tips: {},
            edited: false,
            forwarded: false,
            deleted: false,
            blockLevelMarkdown: false,
            ogPreviews: [],
            messagePreviews: [],
        },
    };
}

const replyingTo: EnhancedReplyContext = {
    kind: "rehydrated_reply_context",
    senderId: "them",
    eventIndex: 0,
    content: { kind: "text_content", text: "quoted" },
    messageId: 9n,
    messageIndex: 0,
    edited: false,
    isThreadRoot: false,
    sourceContext: context,
};

const other: EnhancedReplyContext = { ...replyingTo, messageId: 10n, messageIndex: 2 };
const users = new Map();
const reply = (r: EnhancedReplyContext) => ({ kind: "reply" as const, replyingTo: r });
const edit = (m: EventWrapper<Message>) => ({
    kind: "edit" as const,
    editingEvent: m,
    userLookup: users,
});
const editEnded = { kind: "edit_ended" as const };

describe("the composer's state after a change (draftAfter)", () => {
    test("reply, then edit, then the edit saved: empty, the reply not back", () => {
        let draft = draftAfter({ textContent: "hello" }, reply(replyingTo));
        draft = draftAfter(draft, edit(message(1n, "old text")));
        expect(draft?.editingEvent?.event.messageId).toBe(1n);
        expect(draft?.textContent).toBe("old text");
        expect(draft?.replyingTo).toBeUndefined();

        expect(draftAfter(draft, editEnded)).toBeUndefined();
    });

    test("edit, then cancel: empty, not the reply or text the edit replaced", () => {
        const before: DraftMessage = { textContent: "hello", replyingTo };
        const editing = draftAfter(before, edit(message(1n, "old text")));
        expect(draftAfter(editing, editEnded)).toBeUndefined();
    });

    test("edit, then reply: the edit ends, its text dropped, the new reply alone", () => {
        let draft = draftAfter({ textContent: "hello", replyingTo }, edit(message(1n, "old")));
        draft = { ...draft, textContent: "old, changed" };
        const after = draftAfter(draft, reply(other));
        expect(after).toEqual({ replyingTo: other });
    });

    test("a reply replaces the reply there was, keeping what's being written", () => {
        const after = draftAfter({ textContent: "hello", replyingTo }, reply(other));
        expect(after).toEqual({ textContent: "hello", replyingTo: other });
    });

    test("an edit replaces another edit", () => {
        let draft = draftAfter(undefined, edit(message(1n, "first")));
        draft = draftAfter(draft, edit(message(2n, "second")));
        expect(draft?.editingEvent?.event.messageId).toBe(2n);
        expect(draft?.textContent).toBe("second");
        expect(draftAfter(draft, editEnded)).toBeUndefined();
    });

    test("an edit holds the edited message's own reply", () => {
        const m = message(1n, "old");
        m.event.repliesTo = replyingTo;
        const draft = draftAfter({ replyingTo: other }, edit(m));
        expect(draft?.replyingTo?.messageId).toBe(replyingTo.messageId);
    });
});

describe("the drafts store", () => {
    test("reply, then edit, then the edit saved or cancelled: no draft", () => {
        const drafts = createDraftMessagesStore();
        drafts.setTextContent(context, "hello");
        drafts.replyTo(context, replyingTo);
        drafts.setEditing(context, message(1n, "old text"), users);
        expect(drafts.value.get(context)?.textContent).toBe("old text");

        drafts.endEditing(context);
        expect(drafts.value.get(context)).toBeUndefined();
    });

    test("reply, then send: no draft", () => {
        const drafts = createDraftMessagesStore();
        drafts.setTextContent(context, "hello");
        drafts.replyTo(context, replyingTo);
        // what the client's sendMessage does once the message is sent ("clear")
        drafts.delete(context);
        expect(drafts.value.get(context)).toBeUndefined();
    });

    test("editing, then replying: the edit ends with its text dropped", () => {
        const drafts = createDraftMessagesStore();
        drafts.setTextContent(context, "hello");
        drafts.setEditing(context, message(1n, "old text"), users);
        drafts.setTextContent(context, "old text, changed");

        drafts.replyTo(context, other);
        expect(drafts.value.get(context)).toEqual({ replyingTo: other });
    });

    test("a thread's draft changes alone", () => {
        const thread = { ...context, threadRootMessageIndex: 4 };
        const drafts = createDraftMessagesStore();
        drafts.replyTo(context, replyingTo);
        drafts.replyTo(thread, other);
        drafts.setEditing(thread, message(1n, "old text"), users);

        drafts.endEditing(thread);
        expect(drafts.value.get(thread)).toBeUndefined();
        expect(drafts.value.get(context)?.replyingTo).toEqual(replyingTo);
    });
});
