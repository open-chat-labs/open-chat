import {
    getContentAsText,
    isAttachmentContent,
    MessageContextMap,
    type AttachmentContent,
    type EnhancedReplyContext,
    type EventWrapper,
    type Message,
    type MessageContext,
    type UserLookup,
} from "@shared";
import { writable, type Subscriber } from "../utils/stores";
import { notEq } from "./utils";

export class DraftMessage {
    textContent?: string;
    attachment?: AttachmentContent;
    editingEvent?: EventWrapper<Message>;
    replyingTo?: EnhancedReplyContext;
}

/**
 * What moves a draft from one state of the composer to the next: a reply started, an edit started,
 * or the edit ended (saved or cancelled).
 */
export type DraftChange =
    | { kind: "reply"; replyingTo: EnhancedReplyContext }
    | { kind: "edit"; editingEvent: EventWrapper<Message>; userLookup: UserLookup }
    | { kind: "edit_ended" };

/**
 * The draft after `change` (undefined: none, an empty composer). Each state of the composer takes
 * the place of the one before it, and nothing comes back once it ends:
 * - a reply replaces the reply there was; mid-edit it ends the edit, the edited text dropped;
 *   otherwise what's being written stays;
 * - an edit replaces what was being written (text, attachment, reply) with the edited message;
 * - an edit saved or cancelled leaves the draft empty, not what was there before it.
 * A message sent empties the draft too (the client's `sendMessage`).
 */
export function draftAfter(
    draft: DraftMessage | undefined,
    change: DraftChange,
): DraftMessage | undefined {
    switch (change.kind) {
        case "reply":
            return draft?.editingEvent !== undefined
                ? { replyingTo: change.replyingTo }
                : { ...draft, replyingTo: change.replyingTo };
        case "edit": {
            const { editingEvent, userLookup } = change;
            const msg = editingEvent.event;
            return {
                textContent: getContentAsText(msg.content),
                editingEvent,
                attachment: isAttachmentContent(msg.content) ? msg.content : undefined,
                replyingTo:
                    msg.repliesTo && msg.repliesTo.kind === "rehydrated_reply_context"
                        ? {
                              ...msg.repliesTo,
                              content: msg.content,
                              sender: userLookup.get(msg.sender),
                          }
                        : undefined,
            };
        }
        case "edit_ended":
            return undefined;
    }
}

export function createDraftMessagesStore() {
    const store = writable<MessageContextMap<DraftMessage>>(
        new MessageContextMap(),
        undefined,
        notEq,
    );

    function updateDraft(key: MessageContext, fn: (d: DraftMessage) => DraftMessage) {
        store.update((s) => {
            let draft = s.get(key);
            if (draft === undefined) {
                draft = new DraftMessage();
            }
            s.set(key, fn(draft));
            return s;
        });
    }

    function change(key: MessageContext, c: DraftChange) {
        store.update((map) => {
            const after = draftAfter(map.get(key), c);
            if (after === undefined) {
                map.delete(key);
            } else {
                map.set(key, after);
            }
            return map;
        });
    }

    return {
        subscribe: (sub: Subscriber<MessageContextMap<DraftMessage>>, invalidate?: () => void) =>
            store.subscribe(sub, invalidate),
        get value() {
            return store.value;
        },
        setTextContent(key: MessageContext, textContent?: string) {
            updateDraft(key, (d) => ({ ...d, textContent }));
        },
        setAttachment(key: MessageContext, attachment?: AttachmentContent) {
            updateDraft(key, (d) => ({ ...d, attachment }));
        },
        setReplyingTo(key: MessageContext, replyingTo?: EnhancedReplyContext) {
            updateDraft(key, (d) => ({ ...d, replyingTo }));
        },
        /**
         * Replies to a message: replaces the reply there was, and ends an edit going on, its text
         * dropped (`draftAfter`).
         */
        replyTo(key: MessageContext, replyingTo: EnhancedReplyContext) {
            change(key, { kind: "reply", replyingTo });
        },
        delete(key: MessageContext) {
            store.update((map) => {
                map.delete(key);
                return map;
            });
        },
        /** Ends an edit, saved or cancelled: the draft is emptied (`draftAfter`). */
        endEditing(key: MessageContext) {
            change(key, { kind: "edit_ended" });
        },
        /**
         * Starts editing a message: the draft holds its text, attachment and reply, in place of
         * what was being written (`draftAfter`).
         */
        setEditing(
            key: MessageContext,
            editingEvent: EventWrapper<Message>,
            userLookup: UserLookup,
        ) {
            change(key, { kind: "edit", editingEvent, userLookup });
        },
    };
}
