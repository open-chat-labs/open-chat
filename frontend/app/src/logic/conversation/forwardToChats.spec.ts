import type { ChatIdentifier, Message } from "@client";
import { describe, expect, test, vi } from "vitest";
import { forwardOnce } from "./forwardToChats";

describe("forwarding from the picker", () => {
    // #10798 invariant 2: one Forward press sends once, however often Send fires
    test("forwards on the first Send only", async () => {
        const forwardMessageToChats = vi.fn(async () => ({ kind: "forwarded" as const }));
        const forward = forwardOnce({ forwardMessageToChats });
        const chats: ChatIdentifier[] = [{ kind: "group_chat", groupId: "g" }];
        const message = {} as Message;

        for (const action of [forward(chats, message, "fyi"), forward(chats, message, "fyi")]) {
            await action?.run();
        }

        expect(forwardMessageToChats).toHaveBeenCalledTimes(1);
    });
});
