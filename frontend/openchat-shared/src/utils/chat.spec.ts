import { describe, expect, test } from "vitest";
import type { ChatEvent, EventWrapper } from "../domain";
import { userIdsFromEvents } from "./chat";

describe("userIdsFromEvents", () => {
    // a swap offer's details name who took it, who may not be a member the chat holds (#11046)
    test("loads who took a completed swap offer", () => {
        const offer = {
            event: {
                kind: "message",
                sender: "alice",
                content: {
                    kind: "p2p_swap_content",
                    status: { kind: "p2p_swap_completed", acceptedBy: "bob" },
                },
                reactions: [],
            },
        } as unknown as EventWrapper<ChatEvent>;

        expect(userIdsFromEvents([offer]).userIds).toEqual(new Set(["alice", "bob"]));
    });

    // a bot's reply names who ran its command ("@alice used /poll"), who may not be a member the
    // chat holds (a big group, or someone who has left), so they're loaded with the events
    test("loads who ran the command a bot's message replies to", () => {
        const reply: EventWrapper<ChatEvent> = {
            event: {
                kind: "message",
                messageId: 1n,
                messageIndex: 0,
                sender: "bot",
                content: { kind: "text_content", text: "done" },
                reactions: [],
                tips: {},
                edited: false,
                forwarded: false,
                deleted: false,
                blockLevelMarkdown: false,
                senderContext: {
                    kind: "bot",
                    finalised: true,
                    command: { name: "poll", args: [], initiator: "alice" },
                },
                ogPreviews: [],
                messagePreviews: [],
            },
            timestamp: 0n,
            index: 0,
        };

        expect(userIdsFromEvents([reply]).userIds).toEqual(new Set(["bot", "alice"]));
    });
});
