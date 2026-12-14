import type { ChatSummary, EventWrapper, Message, ThreadPreview } from "@client";
import { describe, expect, test, vi } from "vitest";
import { senderColor } from "@src/logic/conversation/messageRow";
import {
    markListedThreadsRead,
    threadListGroups,
    threadRowMenu,
    threadSummaryProps,
    type ThreadListContext,
} from "./threadRows";

function message(messageIndex: number, sender: string, fields: Partial<Message> = {}) {
    return {
        index: messageIndex,
        timestamp: BigInt(messageIndex),
        event: {
            kind: "message",
            messageId: BigInt(messageIndex),
            messageIndex,
            sender,
            content: { kind: "text_content", text: `m${messageIndex}` },
            reactions: [],
            tips: {},
            edited: false,
            forwarded: false,
            deleted: false,
            blockLevelMarkdown: false,
            ogPreviews: [],
            messagePreviews: [],
            ...fields,
        },
    } as unknown as EventWrapper<Message>;
}

const words = {
    userName: (id: string) => ({ alice: "Alice Smith", bob: "Bob" })[id] ?? id,
    contentText: (content: Message["content"]) =>
        content.kind === "text_content" ? content.text : content.kind,
    mentionsAsTyped: (text: string) => text.replace(/@UserId\((\w+)\)/g, "@$1"),
    date: (timestamp: bigint) => `d${timestamp}`,
    // bob has a picture, alice doesn't
    avatar: (id: string) => (id === "bob" ? "https://pics/bob.png" : undefined),
};

const mentioning = (text: string) =>
    ({ content: { kind: "text_content", text } }) as Partial<Message>;

describe("threadSummaryProps", () => {
    test("the root's author, text and time, those in the thread and its replies", () => {
        const root = message(4, "alice", {
            thread: {
                participantIds: new Set(["alice", "bob"]),
                followedByMe: true,
                numberOfReplies: 3,
                latestEventIndex: 2,
                latestEventTimestamp: 9n,
            },
        });
        const props = threadSummaryProps(root, words);
        expect(props.root).toMatchObject({ author: "Alice Smith", text: "m4", time: "d4" });
        expect(props.faces).toHaveLength(2);
        expect(props.replyCount).toBe(3);
    });

    test("those in the thread show their pictures, and their colour without one", () => {
        const props = threadSummaryProps(
            message(4, "alice", {
                thread: {
                    participantIds: new Set(["alice", "bob"]),
                    followedByMe: true,
                    numberOfReplies: 3,
                    latestEventIndex: 2,
                    latestEventTimestamp: 9n,
                },
            }),
            words,
        );
        expect(props.faces).toEqual([senderColor("alice"), "https://pics/bob.png"]);
    });

    test("the root's card has its author's picture over their colour", () => {
        expect(threadSummaryProps(message(4, "bob"), words).root).toMatchObject({
            color: senderColor("bob"),
            avatar: "https://pics/bob.png",
        });
        expect(threadSummaryProps(message(4, "alice"), words).root.avatar).toBeUndefined();
    });

    test("the root's mentions are the @names typed", () => {
        const props = threadSummaryProps(
            message(4, "alice", mentioning("ask @UserId(bob)")),
            words,
        );
        expect(props.root.text).toBe("ask @bob");
    });

    test("a thread just started has no replies or faces yet", () => {
        const props = threadSummaryProps(message(4, "alice"), words);
        expect(props.faces).toEqual([]);
        expect(props.replyCount).toBe(0);
    });
});

describe("threadRowMenu", () => {
    test("marks read only a thread with unread replies", () => {
        expect(threadRowMenu(2)).toEqual(["mark_read", "unfollow"]);
        expect(threadRowMenu(0)).toEqual(["unfollow"]);
    });
});

describe("threadListGroups", () => {
    const g1 = { kind: "group_chat" as const, groupId: "g1" };
    const g2 = { kind: "group_chat" as const, groupId: "g2" };
    const group = (id: typeof g1, name: string, ...followedRoots: number[]) =>
        ({
            kind: "group_chat",
            id,
            name,
            membership: {
                latestThreads: followedRoots.map((threadRootMessageIndex) => ({
                    threadRootMessageIndex,
                })),
            },
        }) as unknown as ChatSummary;
    const chats = new Map([
        ["g1", group(g1, "Readers", 1, 3)],
        ["g2", group(g2, "Writers", 2)],
    ]);
    const preview = (chatId: typeof g1, root: number, totalReplies = 2): ThreadPreview => ({
        chatId,
        rootMessage: message(root, "alice"),
        latestReplies: [],
        totalReplies,
    });

    function context(fields: Partial<ThreadListContext> = {}): ThreadListContext {
        return {
            ...words,
            gradient: (swatch) => `gradient:${swatch}`,
            chat: (id) => chats.get(id.kind === "group_chat" ? id.groupId : ""),
            replies: (n) => `${n} replies`,
            unread: () => 0,
            selected: () => false,
            open: vi.fn(),
            ...fields,
        };
    }

    test("groups the threads by chat, in the order they come", () => {
        const groups = threadListGroups(
            [preview(g1, 1), preview(g2, 2), preview(g1, 3)],
            context(),
        );
        expect(groups.map((g) => [g.name, g.threads.map((t) => t.text)])).toEqual([
            ["Readers", ["m1", "m3"]],
            ["Writers", ["m2"]],
        ]);
    });

    test("each thread is its root, its replies and what's unread", () => {
        const [group] = threadListGroups(
            [preview(g1, 1, 5)],
            context({ unread: () => 2, selected: () => true }),
        );
        expect(group.threads[0]).toMatchObject({
            author: "Alice Smith",
            time: "d1",
            text: "m1",
            count: "5 replies",
            unread: 2,
            selected: true,
        });
        expect(group.threads[0].grad).toMatch(/^gradient:/);
    });

    test("a root's mentions are the @names typed", () => {
        const thread: ThreadPreview = {
            ...preview(g1, 1),
            rootMessage: message(1, "alice", mentioning("hi @UserId(bob)")),
        };
        const [group] = threadListGroups([thread], context());
        expect(group.threads[0].text).toBe("hi @bob");
    });

    test("a thread with nothing unread shows no count", () => {
        const [group] = threadListGroups([preview(g1, 1)], context());
        expect(group.threads[0].unread).toBeUndefined();
    });

    test("opening a thread opens that thread", () => {
        const open = vi.fn();
        const thread = preview(g1, 1);
        const [group] = threadListGroups([thread], context({ open }));
        group.threads[0].onOpen?.();
        expect(open).toHaveBeenCalledWith(thread);
    });

    test("leaves out a thread whose chat isn't in the list any more", () => {
        const gone = { kind: "group_chat" as const, groupId: "gone" };
        expect(threadListGroups([preview(gone, 1)], context())).toEqual([]);
    });

    // Invariant (#11045): an unfollowed thread leaves the list at once, though its preview is still
    // there, and only that thread: two chats' threads can share a root index.
    test("leaves out a thread that isn't followed any more", () => {
        const groups = threadListGroups(
            [preview(g1, 1), preview(g1, 2), preview(g2, 2)],
            context(),
        );
        expect(groups.map((g) => [g.name, g.threads.map((t) => t.text)])).toEqual([
            ["Readers", ["m1"]],
            ["Writers", ["m2"]],
        ]);
    });

    test("a chat's group shows its picture where it has one", () => {
        const groups = threadListGroups(
            [preview(g1, 1), preview(g2, 2)],
            context({
                chatAvatar: (chat) => (chat.id === g1 ? "https://pics/g1.png" : undefined),
            }),
        );
        expect(groups.map((g) => g.avatarUrl)).toEqual(["https://pics/g1.png", undefined]);
    });
});

describe("markListedThreadsRead", () => {
    const g1 = { kind: "group_chat" as const, groupId: "g1" };
    const g2 = { kind: "group_chat" as const, groupId: "g2" };
    const gone = { kind: "group_chat" as const, groupId: "gone" };
    const dm = { kind: "direct_chat" as const, userId: "bob" };
    const group = (id: typeof g1, latestThreads: [number, number][]) =>
        ({
            kind: "group_chat",
            id,
            name: id.groupId,
            membership: {
                latestThreads: latestThreads.map(
                    ([threadRootMessageIndex, latestMessageIndex]) => ({
                        threadRootMessageIndex,
                        latestMessageIndex,
                        lastUpdated: 0n,
                    }),
                ),
            },
        }) as unknown as ChatSummary;
    // g1 follows the threads at roots 1 and 7; g2 those at 2 and 9, and 9 isn't in the list
    const chats: Record<string, ChatSummary> = {
        g1: group(g1, [
            [1, 4],
            [7, 3],
        ]),
        g2: group(g2, [
            [2, 6],
            [9, 5],
        ]),
        bob: { kind: "direct_chat", id: dm, them: dm } as unknown as ChatSummary,
    };
    const chat = (id: ThreadPreview["chatId"]) =>
        chats[id.kind === "direct_chat" ? id.userId : id.kind === "group_chat" ? id.groupId : ""];
    const preview = (
        chatId: ThreadPreview["chatId"],
        root: number,
        latestReplies: EventWrapper<Message>[] = [],
    ): ThreadPreview => ({
        chatId,
        rootMessage: message(root, "alice"),
        latestReplies,
        totalReplies: 3,
    });

    // Invariant: "Mark all as read" marks exactly the threads listed, each up to its latest
    // message, and no others (not another followed thread, not a chat's own messages)
    test("Mark all as read marks exactly the threads listed and no others", () => {
        const markRead = vi.fn();
        markListedThreadsRead(
            // g1/1's preview has a reply at 2, older than the 4 the chat's sync says it reaches
            [
                preview(g1, 1, [message(2, "bob")]),
                preview(g2, 2),
                preview(g1, 7),
                preview(gone, 3),
                preview(dm, 5),
            ],
            chat,
            markRead,
        );
        expect(markRead.mock.calls).toEqual([
            [g1, 1, 4],
            [g2, 2, 6],
            [g1, 7, 3],
        ]);
    });

    test("a row's Mark as read marks that thread alone", () => {
        const markRead = vi.fn();
        markListedThreadsRead([preview(g2, 2)], chat, markRead);
        expect(markRead.mock.calls).toEqual([[g2, 2, 6]]);
    });
});
