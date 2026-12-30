import {
    type ChatSummary,
    type EventWrapper,
    type GroupChatIdentifier,
    type MarkReadRequest,
    type MarkReadResponse,
    type MessageContext,
    type Message,
} from "@shared";
import { SvelteMap } from "svelte/reactivity";
import { vi } from "vitest";
import { withPausedStores } from "../../utils/stores";
import { localUpdates } from "../localUpdates";
import { MessageReadTracker, MessagesRead } from "./markRead";

const abcId: GroupChatIdentifier = { kind: "group_chat", groupId: "abc" };

describe("mark messages read", () => {
    const markRead = new MessageReadTracker();

    function createDummyMessage(messageId: bigint): EventWrapper<Message> {
        return {
            event: {
                kind: "message",
                messageId,
                messageIndex: 0,
                sender: "",
                content: {
                    kind: "text_content",
                    text: "",
                },
                reactions: [],
                tips: {},
                edited: false,
                forwarded: false,
                deleted: false,
                blockLevelMarkdown: false,
                ogPreviews: [],
                messagePreviews: [],
            },
            index: 0,
            timestamp: BigInt(0),
        };
    }

    beforeEach(() => {
        vi.useFakeTimers();
        localUpdates.clearUnconfirmed();
        if (markRead.value.waiting.get({ chatId: abcId }) !== undefined) {
            markRead.value.waiting.get({ chatId: abcId })?.clear();
        }
        markRead.value.state.set(abcId, new MessagesRead());
        markRead.value.serverState.set(abcId, new MessagesRead());
    });

    test("mark unconfirmed message as read", () => {
        localUpdates.addUnconfirmed({ chatId: abcId }, createDummyMessage(BigInt(100)));
        markRead.markMessageRead({ chatId: abcId }, 200, BigInt(100));
        expect(markRead.value.waiting.get({ chatId: abcId })?.has(BigInt(100))).toBe(true);
    });

    test("mark confirmed message as read", () => {
        const mr = new MessagesRead();
        mr.readUpTo = 199;
        markRead.value.state.set(abcId, mr);
        markRead.markMessageRead({ chatId: abcId }, 200, BigInt(500));
        expect(markRead.value.waiting.get({ chatId: abcId })?.has(BigInt(500))).toBe(false);
        expect(markRead.value.state.get(abcId)?.readUpTo).toBe(200);
    });

    test("confirm message", () => {
        markRead.value.waiting.get({ chatId: abcId })?.set(BigInt(100), 100);
        markRead.markMessageRead({ chatId: abcId }, 200, BigInt(100));
        markRead.confirmMessage({ chatId: abcId }, 200, BigInt(100), true);
        expect(markRead.value.waiting.get({ chatId: abcId })?.has(BigInt(100))).toBe(false);
        expect(markRead.value.state.get(abcId)?.readUpTo).toBe(200);
    });

    describe("thread stuff", () => {
        const threadSyncs = [
            {
                threadRootMessageIndex: 1,
                lastUpdated: BigInt(0),
                latestEventIndex: 0,
                latestMessageIndex: 3,
            },
            {
                threadRootMessageIndex: 2,
                lastUpdated: BigInt(0),
                latestEventIndex: 0,
                latestMessageIndex: 5,
            },
        ];
        beforeEach(() => {
            markRead.value.state.set(abcId, new MessagesRead());
            markRead.value.serverState.set(abcId, new MessagesRead());
        });

        describe("unread message count", () => {
            test("no messages read", () => {
                const unread = markRead.unreadThreadMessageCount(abcId, 1, 1);
                expect(unread).toEqual(2);
            });
            test("synced up with unread", () => {
                markRead.syncWithServer(
                    abcId,
                    undefined,
                    [{ threadRootMessageIndex: 1, readUpTo: 3 }],
                    undefined,
                );
                const unread = markRead.unreadThreadMessageCount(abcId, 1, 5);
                expect(unread).toEqual(2);
            });
            test("synced up with no unread", () => {
                markRead.syncWithServer(
                    abcId,
                    undefined,
                    [{ threadRootMessageIndex: 1, readUpTo: 3 }],
                    undefined,
                );
                const unread = markRead.unreadThreadMessageCount(abcId, 1, 3);
                expect(unread).toEqual(0);
            });
            test("up to date only locally", () => {
                markRead.syncWithServer(
                    abcId,
                    undefined,
                    [{ threadRootMessageIndex: 1, readUpTo: 3 }],
                    undefined,
                );
                markRead.markReadUpTo({ chatId: abcId, threadRootMessageIndex: 1 }, 5);
                const unread = markRead.unreadThreadMessageCount(abcId, 1, 5);
                expect(unread).toEqual(0);
            });
            test("local ahead of server, still not up to date", () => {
                markRead.syncWithServer(
                    abcId,
                    undefined,
                    [{ threadRootMessageIndex: 1, readUpTo: 3 }],
                    undefined,
                );
                markRead.markReadUpTo({ chatId: abcId, threadRootMessageIndex: 1 }, 5);
                const unread = markRead.unreadThreadMessageCount(abcId, 1, 7);
                expect(unread).toEqual(2);
            });
        });

        describe("stale thread count for chat", () => {
            test("up to date - no local", () => {
                markRead.syncWithServer(
                    abcId,
                    undefined,
                    [
                        { threadRootMessageIndex: 1, readUpTo: 3 },
                        { threadRootMessageIndex: 2, readUpTo: 5 },
                    ],
                    undefined,
                );
                const count = markRead.staleThreadCountForChat(abcId, threadSyncs);
                expect(count).toEqual(0);
            });
            test("with unread", () => {
                markRead.syncWithServer(
                    abcId,
                    undefined,
                    [
                        { threadRootMessageIndex: 1, readUpTo: 1 },
                        { threadRootMessageIndex: 2, readUpTo: 5 },
                    ],
                    undefined,
                );
                const count = markRead.staleThreadCountForChat(abcId, threadSyncs);
                expect(count).toEqual(1);
            });
            test("with unread + local updates", () => {
                markRead.syncWithServer(
                    abcId,
                    undefined,
                    [
                        { threadRootMessageIndex: 1, readUpTo: 1 },
                        { threadRootMessageIndex: 2, readUpTo: 5 },
                    ],
                    undefined,
                );
                markRead.markReadUpTo({ chatId: abcId, threadRootMessageIndex: 1 }, 2);
                const count = markRead.staleThreadCountForChat(abcId, threadSyncs);
                expect(count).toEqual(1);
            });
            test("with local updates - up to date", () => {
                markRead.syncWithServer(
                    abcId,
                    undefined,
                    [
                        { threadRootMessageIndex: 1, readUpTo: 1 },
                        { threadRootMessageIndex: 2, readUpTo: 5 },
                    ],
                    undefined,
                );
                markRead.markReadUpTo({ chatId: abcId, threadRootMessageIndex: 1 }, 3);
                const count = markRead.staleThreadCountForChat(abcId, threadSyncs);
                expect(count).toEqual(0);
            });

            // Replies 0-3, read up to 1
            const withMyLatestReplies = (myLatestReplies: number) => [
                { ...threadSyncs[0], myLatestReplies },
            ];
            const readUpTo1 = () =>
                markRead.syncWithServer(
                    abcId,
                    undefined,
                    [{ threadRootMessageIndex: 1, readUpTo: 1 }],
                    undefined,
                );

            // #11127: the read the sending page would have made never reached the server
            test("a thread whose unread replies are all my own isn't stale", () => {
                readUpTo1();
                expect(markRead.staleThreadCountForChat(abcId, withMyLatestReplies(2))).toEqual(0);
            });

            test("someone else's unread reply before my own keeps the thread stale", () => {
                readUpTo1();
                // reply 2 is someone else's, reply 3 mine
                expect(markRead.staleThreadCountForChat(abcId, withMyLatestReplies(1))).toEqual(1);
            });
        });
    });

    describe("unread message count", () => {
        describe("when all messages are confirmed", () => {
            test("with no latest message + waiting local messages", () => {
                markRead.value.waiting.set({ chatId: abcId }, new SvelteMap<bigint, number>());
                markRead.value.waiting.get({ chatId: abcId })?.set(BigInt(0), 0);
                markRead.value.waiting.get({ chatId: abcId })?.set(BigInt(1), 1);
                markRead.value.waiting.get({ chatId: abcId })?.set(BigInt(2), 2);
                expect(markRead.unreadMessageCount(abcId, undefined)).toEqual(0);
            });
            test("with no latest message", () => {
                expect(markRead.unreadMessageCount(abcId, undefined)).toEqual(0);
            });
            test("with no messages read", () => {
                expect(markRead.unreadMessageCount(abcId, 100)).toEqual(101);
            });
            test("with server state only", () => {
                const mr = new MessagesRead();
                mr.readUpTo = 20;
                markRead.value.serverState.set(abcId, mr);
                expect(markRead.unreadMessageCount(abcId, 50)).toEqual(30);
            });
            test("with local state only", () => {
                const mr = new MessagesRead();
                mr.readUpTo = 30;
                markRead.value.state.set(abcId, mr);
                expect(markRead.unreadMessageCount(abcId, 50)).toEqual(20);
            });
            test("with server state ahead of local state", () => {
                const mr = new MessagesRead();
                mr.readUpTo = 90;
                const ms = new MessagesRead();
                ms.readUpTo = 50;
                markRead.value.serverState.set(abcId, mr);
                markRead.value.state.set(abcId, ms);
                expect(markRead.unreadMessageCount(abcId, 100)).toEqual(10);
            });
            test("with local state ahead of server state", () => {
                const mr = new MessagesRead();
                mr.readUpTo = 90;
                const ms = new MessagesRead();
                ms.readUpTo = 50;
                markRead.value.serverState.set(abcId, mr);
                markRead.value.state.set(abcId, ms);
                expect(markRead.unreadMessageCount(abcId, 100)).toEqual(10);
            });
        });
        describe("when some messages are unconfirmed", () => {
            test("with multiple gaps", () => {
                markRead.value.waiting.get({ chatId: abcId })?.set(BigInt(1), 11);
                markRead.value.waiting.get({ chatId: abcId })?.set(BigInt(2), 12);
                markRead.value.waiting.get({ chatId: abcId })?.set(BigInt(3), 13);
                const mr = new MessagesRead();
                mr.readUpTo = 10;
                markRead.value.serverState.set(abcId, mr);
                expect(markRead.unreadMessageCount(abcId, 100)).toEqual(87);
            });
        });
    });

    // #11505 invariant 1
    describe("the first unread mention is the oldest, then the next oldest", () => {
        const firstUnread = (messageIndexes: number[]) =>
            markRead.getFirstUnreadMention({
                kind: "group_chat",
                id: abcId,
                membership: {
                    mentions: messageIndexes.map((i) => ({
                        messageId: BigInt(i),
                        messageIndex: i,
                        eventIndex: i,
                    })),
                },
            } as unknown as ChatSummary)?.messageIndex;

        test.each([
            ["newest first", [30, 20, 10]],
            ["oldest first", [10, 20, 30]],
            ["mixed", [20, 10, 30]],
        ])("held %s", (_, held) => {
            expect(firstUnread(held)).toBe(10);
            markRead.markReadUpTo({ chatId: abcId }, 10);
            expect(firstUnread(held)).toBe(20);
            markRead.markReadUpTo({ chatId: abcId }, 20);
            expect(firstUnread(held)).toBe(30);
            markRead.markReadUpTo({ chatId: abcId }, 30);
            expect(firstUnread(held)).toBeUndefined();
        });
    });

    describe("combined unread count for chats", () => {
        function chat(
            groupId: string,
            latestMessageIndex: number,
            notificationsMuted: boolean,
        ): ChatSummary {
            return {
                kind: "group_chat",
                id: { kind: "group_chat", groupId },
                latestMessage: { event: { messageIndex: latestMessageIndex } },
                membership: { notificationsMuted, mentions: [], latestThreads: [] },
            } as unknown as ChatSummary;
        }

        test("counts unread chats, split by muted, skipping unknown and undefined chats", () => {
            const mr = new MessagesRead();
            mr.readUpTo = 20;
            markRead.value.serverState.set(abcId, mr);
            markRead.value.serverState.set({ kind: "group_chat", groupId: "def" }, mr);
            markRead.value.serverState.set({ kind: "group_chat", groupId: "ghi" }, mr);
            const chats = [
                chat("abc", 50, false),
                chat("def", 50, true),
                chat("ghi", 20, false), // fully read
                chat("unknown", 50, false), // no server state => previewed, not counted
                undefined,
            ];
            const counts = markRead.combinedUnreadCountForChats(chats);
            expect(counts.chats).toEqual({ muted: 1, unmuted: 1, mentions: false });
            expect(counts.threads).toEqual({ muted: 0, unmuted: 0, mentions: false });
        });
    });

    // Auto-unarchiving and the unread badges both read this: a chat whose latest message has
    // expired has nothing unread left
    test("a chat whose latest message has expired has no unread messages", () => {
        const mr = new MessagesRead();
        mr.readUpTo = 20;
        markRead.value.serverState.set(abcId, mr);
        const chat = (expiresAt: bigint) =>
            ({
                kind: "group_chat",
                id: abcId,
                latestMessage: { event: { messageIndex: 50 }, expiresAt },
            }) as unknown as ChatSummary;
        const now = BigInt(Date.now());
        expect(markRead.unreadMessagesInChat(chat(now + 60_000n))).toBe(30);
        expect(markRead.unreadMessagesInChat(chat(now - 60_000n))).toBe(0);
    });

    describe("incremental unread counts", () => {
        function chat(
            groupId: string,
            latestMessageIndex: number,
            notificationsMuted: boolean,
        ): ChatSummary {
            return {
                kind: "group_chat",
                id: { kind: "group_chat", groupId },
                latestMessage: { event: { messageIndex: latestMessageIndex } },
                membership: { notificationsMuted, mentions: [], latestThreads: [] },
            } as unknown as ChatSummary;
        }

        function setup(n: number) {
            const tracker = new MessageReadTracker();
            const chats: ChatSummary[] = [];
            for (let i = 0; i < n; i++) {
                const c = chat(`g${i}`, 50, i % 3 === 0);
                chats.push(c);
                tracker.syncWithServer(c.id, i % 5 === 0 ? 50 : 10, [], undefined);
            }
            return { tracker, chats };
        }

        test("marking one message read gives the same counts as a full recompute", () => {
            const { tracker, chats } = setup(300);
            const before = tracker.combinedUnreadCountForChats(chats);
            expect(before.chats).toEqual({ muted: 80, unmuted: 160, mentions: false });

            const spy = vi.spyOn(tracker, "unreadMessageCount");
            for (let i = 11; i <= 60; i++) {
                tracker.markMessageRead({ chatId: chats[1].id }, i, undefined);
                tracker.combinedUnreadCountForChats(chats);
            }
            tracker.markMessageRead({ chatId: chats[2].id }, 50, undefined);
            const after = tracker.combinedUnreadCountForChats(chats);
            const evaluations = spy.mock.calls.length;
            spy.mockRestore();

            // independent full computation with a fresh tracker
            const fresh = setup(300);
            fresh.tracker.markReadUpTo({ chatId: fresh.chats[1].id }, 60);
            fresh.tracker.markReadUpTo({ chatId: fresh.chats[2].id }, 50);
            expect(after).toEqual(fresh.tracker.combinedUnreadCountForChats(fresh.chats));
            expect(after.chats).toEqual({ muted: 80, unmuted: 158, mentions: false });
            // one evaluation per changed chat per recompute (was 51 x 300 before the per-chat cache)
            expect(evaluations).toEqual(51);
            console.log(
                `markRead.spec: per-chat evaluations for 51 marks over 300 chats: ${evaluations}`,
            );
        });

        test("a new chat object or a server sync is re-evaluated", () => {
            const { tracker, chats } = setup(10);
            expect(tracker.combinedUnreadCountForChats(chats).chats.unmuted).toEqual(5);
            // muting a chat by replacing its object
            const replaced = chats.slice();
            replaced[1] = chat("g1", 50, true);
            expect(tracker.combinedUnreadCountForChats(replaced).chats).toEqual({
                muted: 4,
                unmuted: 4,
                mentions: false,
            });
            // server sync marks g2 as fully read
            tracker.syncWithServer(chats[2].id, 50, [], undefined);
            expect(tracker.combinedUnreadCountForChats(chats).chats).toEqual({
                muted: 3,
                unmuted: 4,
                mentions: false,
            });
            // reading an unconfirmed message counts it as read until it is removed
            const unconfirmed = vi
                .spyOn(localUpdates, "isUnconfirmed")
                .mockImplementation((_ctx, messageId) => messageId === BigInt(1));
            const ctx = { chatId: chats[4].id };
            tracker.syncWithServer(ctx.chatId, 49, [], undefined);
            expect(tracker.combinedUnreadCountForChats(chats).chats.unmuted).toEqual(4);
            tracker.markMessageRead(ctx, 50, BigInt(1));
            expect(tracker.value.waiting.get(ctx)?.has(BigInt(1))).toBe(true);
            expect(tracker.combinedUnreadCountForChats(chats).chats.unmuted).toEqual(3);
            expect(tracker.removeUnconfirmedMessage(ctx, BigInt(1))).toBe(true);
            expect(tracker.combinedUnreadCountForChats(chats).chats.unmuted).toEqual(4);
            unconfirmed.mockRestore();
        });
    });

    describe("batched marks", () => {
        test("marks inside withPausedStores publish once", () => {
            const tracker = new MessageReadTracker();
            let publishes = 0;
            const unsub = tracker.subscribe(() => publishes++);
            publishes = 0;
            withPausedStores(() => {
                for (let i = 1; i <= 10; i++) {
                    tracker.markMessageRead({ chatId: abcId }, i, undefined);
                }
            });
            expect(publishes).toEqual(1);
            expect(tracker.value.state.get(abcId)?.readUpTo).toEqual(10);
            unsub();
        });
    });

    describe("getting first unread message index", () => {
        test("where we have read everything", () => {
            markRead.markReadUpTo({ chatId: abcId }, 100);
            expect(markRead.getFirstUnreadMessageIndex(abcId, 100)).toEqual(undefined);
        });
        test("where we have no messages", () => {
            expect(markRead.getFirstUnreadMessageIndex(abcId, undefined)).toEqual(undefined);
        });
        test("where we have read nothing", () => {
            expect(markRead.getFirstUnreadMessageIndex(abcId, 100)).toEqual(0);
        });
        test("where we have read some messages", () => {
            markRead.markReadUpTo({ chatId: abcId }, 80);
            expect(markRead.getFirstUnreadMessageIndex(abcId, 100)).toEqual(81);
        });
    });

    describe("a followed thread's replies", () => {
        const thread = { chatId: abcId, threadRootMessageIndex: 1 };
        const synced = (latestMessageIndex: number) => [
            {
                threadRootMessageIndex: 1,
                lastUpdated: BigInt(0),
                latestEventIndex: latestMessageIndex,
                latestMessageIndex,
            },
        ];

        type Send = (req: MarkReadRequest) => Promise<MarkReadResponse>;

        function sendMarkReadRequest() {
            return vi.fn<Send>(() => Promise.resolve("success"));
        }

        // A send that stays on its way until `resolve` is called
        function sendInFlight() {
            let resolve = () => {};
            const send = vi.fn<Send>(
                () =>
                    new Promise<MarkReadResponse>((r) => {
                        resolve = () => r("success");
                    }),
            );
            return { send, resolve: () => resolve() };
        }

        // With the loop running, as in the app
        function started(send: Send): MessageReadTracker {
            const tracker = new MessageReadTracker();
            tracker.start({ sendMarkReadRequest: send }, true);
            return tracker;
        }

        // A message as a send marks it read, then its confirmation brings its index
        function confirmed(
            tracker: MessageReadTracker,
            context: MessageContext,
            messageIndex: number,
            own: boolean,
        ) {
            const messageId = BigInt(1000 + messageIndex);
            localUpdates.addUnconfirmed(context, createDummyMessage(messageId));
            tracker.markMessageRead(context, messageIndex, messageId);
            localUpdates.deleteUnconfirmed(context, messageId);
            tracker.confirmMessage(context, messageIndex, messageId, own);
        }

        const ownReply = (tracker: MessageReadTracker, messageIndex: number) =>
            confirmed(tracker, thread, messageIndex, true);

        test("a reply from someone else after the thread was read counts again (#10760, regression)", () => {
            const tracker = new MessageReadTracker();
            tracker.syncWithServer(
                abcId,
                undefined,
                [{ threadRootMessageIndex: 1, readUpTo: 2 }],
                undefined,
            );
            expect(tracker.staleThreadCountForChat(abcId, synced(2))).toEqual(0);
            // the next summary update brings the new reply as the thread's latest message
            expect(tracker.staleThreadCountForChat(abcId, synced(3))).toEqual(1);
            expect(tracker.unreadThreadMessageCount(abcId, 1, 3)).toEqual(1);
        });

        test("the user's own reply isn't counted on the page that sent it (regression)", () => {
            const tracker = new MessageReadTracker();
            tracker.syncWithServer(
                abcId,
                undefined,
                [{ threadRootMessageIndex: 1, readUpTo: 2 }],
                undefined,
            );
            ownReply(tracker, 3);
            expect(tracker.staleThreadCountForChat(abcId, synced(3))).toEqual(0);
            expect(tracker.unreadThreadMessageCount(abcId, 1, 3)).toEqual(0);
        });

        test("the user's own reply goes to the server a second later, not at the loop's turn", async () => {
            const send = sendMarkReadRequest();
            const tracker = started(send);
            ownReply(tracker, 0);
            await vi.advanceTimersByTimeAsync(999);
            expect(send).not.toHaveBeenCalled();
            await vi.advanceTimersByTimeAsync(1);
            expect(send).toHaveBeenCalledTimes(1);
            expect(send.mock.calls[0][0]).toEqual([
                {
                    chatId: abcId,
                    readUpTo: undefined,
                    threads: [{ threadRootMessageIndex: 1, readUpTo: 0 }],
                    dateReadPinned: undefined,
                },
            ]);
            tracker.stop();
        });

        test("replies within the second go in one send, a second after the first", async () => {
            const send = sendMarkReadRequest();
            const tracker = started(send);
            ownReply(tracker, 0);
            await vi.advanceTimersByTimeAsync(500);
            ownReply(tracker, 1);
            // not pushed back by the second reply
            await vi.advanceTimersByTimeAsync(500);
            expect(send).toHaveBeenCalledTimes(1);
            expect(send.mock.calls[0][0][0].threads).toEqual([
                { threadRootMessageIndex: 1, readUpTo: 1 },
            ]);
            tracker.stop();
        });

        test("a reply confirmed while a send is on its way goes a second after it's back", async () => {
            const { send, resolve } = sendInFlight();
            const tracker = started(send);
            ownReply(tracker, 0);
            await vi.advanceTimersByTimeAsync(1000);
            expect(send).toHaveBeenCalledTimes(1);
            // reply B, two seconds after A, while A's send is still on its way
            await vi.advanceTimersByTimeAsync(1000);
            ownReply(tracker, 1);
            await vi.advanceTimersByTimeAsync(1000);
            resolve();
            await vi.advanceTimersByTimeAsync(999);
            expect(send).toHaveBeenCalledTimes(1);
            await vi.advanceTimersByTimeAsync(1);
            expect(send).toHaveBeenCalledTimes(2);
            expect(send.mock.calls[1][0][0].threads).toEqual([
                { threadRootMessageIndex: 1, readUpTo: 1 },
            ]);
            tracker.stop();
        });

        test("someone else's reply, confirmed after arriving over WebRTC, waits for the loop", async () => {
            const send = sendMarkReadRequest();
            const tracker = started(send);
            confirmed(tracker, thread, 0, false);
            await vi.advanceTimersByTimeAsync(9999);
            expect(send).not.toHaveBeenCalled();
            await vi.advanceTimersByTimeAsync(1);
            expect(send).toHaveBeenCalledTimes(1);
            tracker.stop();
        });

        test("the user's own message in the chat itself waits for the loop", async () => {
            const send = sendMarkReadRequest();
            const tracker = started(send);
            confirmed(tracker, { chatId: abcId }, 5, true);
            await vi.advanceTimersByTimeAsync(9999);
            expect(send).not.toHaveBeenCalled();
            await vi.advanceTimersByTimeAsync(1);
            expect(send).toHaveBeenCalledTimes(1);
            tracker.stop();
        });

        test("nothing is sent while the tracker is stopped (offline)", async () => {
            const send = sendMarkReadRequest();
            const tracker = started(send);
            tracker.stop();
            ownReply(tracker, 0);
            await vi.advanceTimersByTimeAsync(30000);
            expect(send).not.toHaveBeenCalled();
        });
    });

    describe("the mark read loop", () => {
        test("started again while a send is on its way, it still runs once", async () => {
            let resolveFirst = () => {};
            const send = vi.fn(
                (_: MarkReadRequest): Promise<MarkReadResponse> =>
                    send.mock.calls.length === 1
                        ? new Promise((r) => {
                              resolveFirst = () => r("success");
                          })
                        : Promise.resolve("success"),
            );
            const tracker = new MessageReadTracker();
            tracker.start({ sendMarkReadRequest: send }, true);
            tracker.markReadUpTo({ chatId: abcId }, 3);
            await vi.advanceTimersByTimeAsync(10000);
            expect(send).toHaveBeenCalledTimes(1);
            // offline, then online again, while that send is on its way
            tracker.stop();
            tracker.start({ sendMarkReadRequest: send }, true);
            resolveFirst();
            await vi.advanceTimersByTimeAsync(30000);
            // one send every 10s, as from a single loop
            expect(send).toHaveBeenCalledTimes(4);
            tracker.stop();
        });

        test("sendNow sends at once, settles when the server answers, and the loop carries on", async () => {
            let answer = () => {};
            const send = vi.fn(
                (_: MarkReadRequest): Promise<MarkReadResponse> =>
                    send.mock.calls.length === 1
                        ? new Promise((r) => {
                              answer = () => r("success");
                          })
                        : Promise.resolve("success"),
            );
            const tracker = new MessageReadTracker();
            tracker.start({ sendMarkReadRequest: send }, true);
            tracker.markReadUpTo({ chatId: abcId }, 3);
            let settled = false;
            const sent = tracker.sendNow().then(() => {
                settled = true;
            });
            expect(send).toHaveBeenCalledTimes(1);
            expect(send.mock.calls[0][0]).toEqual([
                { chatId: abcId, readUpTo: 3, threads: [], dateReadPinned: undefined },
            ]);
            // the answer comes 4s in, so the loop's first timer (due at 10s) would fire before
            // one rescheduled 10s after the answer
            await vi.advanceTimersByTimeAsync(4000);
            expect(settled).toBe(false);
            expect(send).toHaveBeenCalledTimes(1);
            answer();
            await sent;
            // the loop's timer was replaced, not doubled: its next turn is 10s after the answer
            await vi.advanceTimersByTimeAsync(9999);
            expect(send).toHaveBeenCalledTimes(1);
            await vi.advanceTimersByTimeAsync(1);
            expect(send).toHaveBeenCalledTimes(2);
            tracker.stop();
        });

        test("sendNow waits for a send on its way, and a sendSoon during its own send still goes a second later", async () => {
            const answers: (() => void)[] = [];
            const send = vi.fn(
                (_: MarkReadRequest): Promise<MarkReadResponse> =>
                    new Promise((r) => {
                        answers.push(() => r("success"));
                    }),
            );
            const tracker = new MessageReadTracker();
            tracker.start({ sendMarkReadRequest: send }, true);
            tracker.markReadUpTo({ chatId: abcId }, 3);
            // the loop's send is on its way
            await vi.advanceTimersByTimeAsync(10000);
            expect(send).toHaveBeenCalledTimes(1);
            let settled = false;
            const sent = tracker.sendNow().then(() => {
                settled = true;
            });
            await vi.advanceTimersByTimeAsync(0);
            // no second send while the first is on its way
            expect(send).toHaveBeenCalledTimes(1);
            answers[0]();
            await vi.advanceTimersByTimeAsync(0);
            expect(send).toHaveBeenCalledTimes(2);
            // a reply confirmed while sendNow's send is on its way
            tracker.sendSoon();
            answers[1]();
            await sent;
            expect(settled).toBe(true);
            await vi.advanceTimersByTimeAsync(999);
            expect(send).toHaveBeenCalledTimes(2);
            await vi.advanceTimersByTimeAsync(1);
            expect(send).toHaveBeenCalledTimes(3);
            answers[2]();
            tracker.stop();
        });

        test("sendNow settles when the send fails", async () => {
            const send = vi.fn(
                (_: MarkReadRequest): Promise<MarkReadResponse> => Promise.reject(new Error("x")),
            );
            vi.spyOn(console, "log").mockImplementation(() => {});
            const tracker = new MessageReadTracker();
            tracker.start({ sendMarkReadRequest: send }, true);
            tracker.markReadUpTo({ chatId: abcId }, 3);
            await expect(tracker.sendNow()).resolves.toBeUndefined();
            tracker.stop();
        });

        test("sendNow sends nothing when stopped, or when nothing was read", async () => {
            const send = vi.fn(
                (_: MarkReadRequest): Promise<MarkReadResponse> => Promise.resolve("success"),
            );
            const tracker = new MessageReadTracker();
            tracker.start({ sendMarkReadRequest: send }, true);
            await tracker.sendNow();
            expect(send).not.toHaveBeenCalled();
            tracker.markReadUpTo({ chatId: abcId }, 3);
            tracker.stop();
            await tracker.sendNow();
            expect(send).not.toHaveBeenCalled();
        });

        test("started twice, it runs once", async () => {
            const send = vi.fn(
                (_: MarkReadRequest): Promise<MarkReadResponse> => Promise.resolve("success"),
            );
            const tracker = new MessageReadTracker();
            tracker.start({ sendMarkReadRequest: send }, true);
            tracker.start({ sendMarkReadRequest: send }, true);
            tracker.markReadUpTo({ chatId: abcId }, 3);
            await vi.advanceTimersByTimeAsync(30000);
            expect(send).toHaveBeenCalledTimes(3);
            tracker.stop();
        });
    });
});
