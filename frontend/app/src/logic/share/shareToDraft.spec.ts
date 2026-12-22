import { localUpdates, type AttachmentContent, type ChatIdentifier } from "@client";
import { afterEach, expect, test, vi } from "vitest";
import { putShareInDraft } from "./shareToDraft";

afterEach(() => vi.restoreAllMocks());

const picked: ChatIdentifier = { kind: "group_chat", groupId: "picked" };

/** Invariant (#10832): a share from another app goes only to the chat the user picks. */
test("invariant a share from another app goes into the picked chat's draft and no other", async () => {
    const text = vi
        .spyOn(localUpdates.draftMessages, "setTextContent")
        .mockImplementation(() => {});
    const attachment = vi
        .spyOn(localUpdates.draftMessages, "setAttachment")
        .mockImplementation(() => {});
    const content = { kind: "image_content" } as AttachmentContent;
    const client = { messageContentFromFile: vi.fn(async () => content) };
    const photo = new File(["x"], "photo.jpg", { type: "image/jpeg" });

    putShareInDraft(
        client,
        picked,
        { title: undefined, text: "look", url: "https://x.y", files: [photo] },
        vi.fn(),
    );

    await vi.waitFor(() => expect(attachment).toHaveBeenCalled());
    expect(text.mock.calls).toEqual([[{ chatId: picked }, "look\nhttps://x.y"]]);
    expect(client.messageContentFromFile).toHaveBeenCalledExactlyOnceWith(photo, {
        chatId: picked,
    });
    expect(attachment.mock.calls).toEqual([[{ chatId: picked }, content]]);
});
