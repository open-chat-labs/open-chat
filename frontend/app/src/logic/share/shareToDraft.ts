import { localUpdates, sharedDraftText, type ChatIdentifier, type OpenChat } from "@client";
import type { Share } from "@src/utils/share";

/**
 * Puts what another app shared into the draft of the chat it's for, and no other chat's: the chat
 * the user picked, or the one a Direct Share named. Its text, where it has some (a file alone
 * leaves the draft's text as it was), and its first file as the attachment, since the composer holds
 * one. The file's conversion carries on after this returns (the draft is reactive); a failure goes
 * to `onFileFailed`.
 */
export function putShareInDraft(
    client: Pick<OpenChat, "messageContentFromFile">,
    chatId: ChatIdentifier,
    share: Share,
    onFileFailed: (err: unknown) => void,
): void {
    const context = { chatId };
    const text = sharedDraftText(share);
    if (text !== "") localUpdates.draftMessages.setTextContent(context, text);
    const first = share.files[0];
    if (first !== undefined) void attach(first);

    async function attach(file: File): Promise<void> {
        try {
            const content = await client.messageContentFromFile(file, context);
            localUpdates.draftMessages.setAttachment(context, content);
        } catch (err) {
            onFileFailed(err);
        }
    }
}
