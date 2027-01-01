import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// A store the client builds at import time reads the screen width through
// matchMedia, which jsdom does not provide
vi.hoisted(() => {
    window.matchMedia = ((query: string) =>
        ({
            matches: false,
            media: query,
            addEventListener: () => {},
            removeEventListener: () => {},
            addListener: () => {},
            removeListener: () => {},
            onchange: null,
            dispatchEvent: () => false,
        }) as unknown as MediaQueryList) as typeof window.matchMedia;
});

// The constructor starts an auth client against IndexedDB; keep it inert
vi.mock("@icp-sdk/auth/client", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    AuthClient: { create: () => new Promise(() => {}) },
}));

import {
    CommonResponses,
    ErrorCode,
    ChatMap,
    ROLE_MEMBER,
    anonymousUser,
    subscribe,
    type AttachmentContent,
    type GroupChatIdentifier,
    type GroupChatSummary,
    type Message,
    type EventWrapper,
    type MessageContext,
    type User,
    type WorkerRequest,
} from "@shared";
import type { OpenChatConfig } from "./config";
import { OpenChat } from "./openchat";
import { currentUserStore, localUpdates, messagesRead, serverGroupChatsStore } from "./state";
import { connectionUnusableChanged } from "./stores/network";
import { mostRecentStore } from "./stores/throttling";
import { OfflineSendQueue } from "./utils/offlineSendQueue";
import { WorkerAgent } from "./workerAgent";

// A message sent without a connection: with `queueOfflineSends` (the new UIs) it waits, queued,
// to go once the app is back online; a backend failure is failed, with Retry; and without the
// flag (the old UIs) an offline send fails with Retry rather than vanishing (#10591).

class FakeWorker {
    onmessage: ((ev: MessageEvent) => void) | undefined;
    postMessage() {}
    addEventListener() {}
}

function config(queueOfflineSends: boolean): OpenChatConfig {
    return {
        mobileLayout: "v1",
        websiteVersion: "test",
        logger: { error: vi.fn(), debug: vi.fn(), warn: vi.fn(), log: vi.fn() },
        proposalBotCanister: "aaaaa-aa",
        queueOfflineSends,
    } as unknown as OpenChatConfig;
}

const chatId: GroupChatIdentifier = { kind: "group_chat", groupId: "aaaaa-aa" };
const context = { chatId };
const bob: User = { userId: "bob", username: "bob", displayName: undefined };

function group(): GroupChatSummary {
    return {
        kind: "group_chat",
        id: chatId,
        name: "g",
        description: "",
        public: true,
        minVisibleEventIndex: 0,
        minVisibleMessageIndex: 0,
        latestEventIndex: 0,
        latestMessageIndex: undefined,
        latestMessage: undefined,
        membership: {
            role: ROLE_MEMBER,
            archived: false,
            lapsed: false,
            rulesAccepted: true,
            latestThreads: [],
            mentions: [],
        },
        gateConfig: { gate: { kind: "no_gate" }, expiry: undefined },
        permissions: {},
        level: "group",
        lastUpdated: 0n,
        memberCount: 2,
        frozen: false,
        historyVisible: true,
    } as unknown as GroupChatSummary;
}

const transfer = {
    kind: "crypto_content",
    transfer: { kind: "pending", ledger: "ryjl3-tyaaa-aaaaa-aaaba-cai", amountE8s: 1n },
} as unknown as AttachmentContent;

type Handlers = {
    onResult: (value: unknown, final: boolean) => void;
    onError?: (reason?: unknown) => void;
};

describe("a message sent without a connection", () => {
    let client: OpenChat;
    // each send that reached the worker, with what answers it
    let sends: { req: WorkerRequest; handlers: Handlers }[];
    // the other requests that reached the worker
    let requests: WorkerRequest[];
    let failedToasts: number;
    let unsubscribe: (() => void) | undefined;

    function make(queueOfflineSends: boolean) {
        client = new OpenChat(config(queueOfflineSends));
    }

    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal("Worker", FakeWorker);
        vi.spyOn(console, "debug").mockImplementation(() => {});
        vi.spyOn(console, "error").mockImplementation(() => {});
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        sends = [];
        requests = [];
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation(((req: WorkerRequest) => ({
            subscribe: (handlers: Handlers) => {
                if (req.kind === "sendMessage") sends.push({ req, handlers });
            },
        })) as never);
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
            requests.push(req);
            return Promise.resolve(undefined);
        }) as never);
        const groups = new ChatMap<GroupChatSummary>();
        groups.set(chatId, group());
        serverGroupChatsStore.set(groups);
        failedToasts = 0;
        unsubscribe = subscribe("sendMessageFailed", () => failedToasts++);
    });

    afterEach(() => {
        unsubscribe?.();
        connectionUnusableChanged(false);
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        currentUserStore.set(anonymousUser());
        mostRecentStore.set([]);
        serverGroupChatsStore.set(new ChatMap());
        localUpdates.clearAll();
        localUpdates.draftMessages.delete(context);
    });

    async function send(attachment?: AttachmentContent, mentioned: User[] = []): Promise<bigint> {
        void client.sendMessage(context, "hello", false, attachment, mentioned);
        await vi.advanceTimersByTimeAsync(0);
        const req = sends[sends.length - 1].req;
        if (req.kind !== "sendMessage") throw new Error("not a send");
        return req.event.event.messageId;
    }

    function lastSend(): Handlers {
        return sends[sends.length - 1].handlers;
    }

    async function answer(value: unknown) {
        lastSend().onResult(value, true);
        await vi.advanceTimersByTimeAsync(0);
    }

    async function fail(error: unknown) {
        lastSend().onError?.(error);
        await vi.advanceTimersByTimeAsync(0);
    }

    function failedMessage(messageId: bigint): EventWrapper<Message> | undefined {
        return localUpdates
            .failedMessagesForContext(context)
            .find((e) => e.event.messageId === messageId);
    }

    function recorded(messageId: bigint): { queued: boolean } | undefined {
        const req = requests.findLast(
            (r) => r.kind === "recordFailedMessage" && r.event.event.messageId === messageId,
        );
        return req?.kind === "recordFailedMessage"
            ? { queued: req.queued !== undefined }
            : undefined;
    }

    describe("in the new UIs (queueOfflineSends)", () => {
        beforeEach(() => make(true));

        test("the agent's offline answer queues it: still shown, as queued, no failure", async () => {
            connectionUnusableChanged(true);
            const id = await send();
            await answer([CommonResponses.offline(), {} as Message]);
            expect(failedMessage(id)).toBeDefined();
            expect(localUpdates.isQueued(context, id)).toBe(true);
            expect(localUpdates.isUnconfirmed(context, id)).toBe(false);
            expect(recorded(id)).toEqual({ queued: true });
            expect(failedToasts).toBe(0);
        });

        test("still shown long after the unconfirmed message would have timed out", async () => {
            connectionUnusableChanged(true);
            const id = await send();
            await answer([CommonResponses.offline(), {} as Message]);
            await vi.advanceTimersByTimeAsync(120_000);
            expect(failedMessage(id)).toBeDefined();
            expect(localUpdates.isQueued(context, id)).toBe(true);
        });

        test("going offline mid-send queues it", async () => {
            const id = await send();
            connectionUnusableChanged(true);
            await fail({ name: "HttpError", message: "Request timed out" });
            expect(localUpdates.isQueued(context, id)).toBe(true);
            expect(failedToasts).toBe(0);
        });

        test("a request that got no response queues it, the app still saying online", async () => {
            const id = await send();
            await fail({ name: "HttpError", message: "Failed to fetch HTTP request: TypeError" });
            expect(localUpdates.isQueued(context, id)).toBe(true);
        });

        test("a backend failure while online fails it, with Retry", async () => {
            const id = await send();
            await fail({ name: "HttpError", message: "Call was rejected: IC0503" });
            expect(failedMessage(id)).toBeDefined();
            expect(localUpdates.isQueued(context, id)).toBe(false);
            expect(failedToasts).toBe(1);
        });

        test("Retry while offline puts it back in the queue: nothing lost", async () => {
            const id = await send();
            await fail({ name: "HttpError", message: "Call was rejected: IC0503" });
            const index = failedMessage(id)!.index;
            connectionUnusableChanged(true);
            void client.retrySendMessage(context, failedMessage(id)!);
            await vi.advanceTimersByTimeAsync(0);
            // in the failed copy's place, so it stays among the chat's events
            expect(localUpdates.unconfirmedMessages(context).map((e) => e.index)).toEqual([index]);
            await vi.advanceTimersByTimeAsync(0);
            await answer([CommonResponses.offline(), {} as Message]);
            await vi.advanceTimersByTimeAsync(120_000);
            expect(failedMessage(id)).toBeDefined();
            expect(localUpdates.isQueued(context, id)).toBe(true);
        });

        test("a deleted queued message is gone, from the device too", async () => {
            connectionUnusableChanged(true);
            const id = await send();
            await answer([CommonResponses.offline(), {} as Message]);
            await client.deleteFailedMessage(chatId, id);
            expect(failedMessage(id)).toBeUndefined();
            expect(localUpdates.isQueued(context, id)).toBe(false);
            expect(requests.some((r) => r.kind === "deleteFailedMessage")).toBe(true);
        });

        // and invariant 1 of #10811: kept there with its mentions, which a reload then sends
        test("deleting the first of two queued messages keeps the second, in its place, with its mentions (#10591, #10811 invariant 1)", async () => {
            connectionUnusableChanged(true);
            const first = await send();
            const second = await send(undefined, [bob]);
            for (const { handlers } of sends) {
                handlers.onResult([CommonResponses.offline(), {} as Message], true);
            }
            await vi.advanceTimersByTimeAsync(0);
            const firstIndex = failedMessage(first)!.index;
            expect(failedMessage(second)!.index).toBe(firstIndex + 1);

            await client.deleteFailedMessage(chatId, first);

            expect(failedMessage(first)).toBeUndefined();
            expect(localUpdates.isQueued(context, second)).toBe(true);
            // moved into the deleted one's place, so the chat goes on showing it
            expect(failedMessage(second)!.index).toBe(firstIndex);
            // and kept on the device there, still queued
            const kept = requests.findLast(
                (r) => r.kind === "recordFailedMessage" && r.event.event.messageId === second,
            );
            expect(kept?.kind === "recordFailedMessage" && kept.event.index).toBe(firstIndex);
            expect(kept?.kind === "recordFailedMessage" && kept.queued).toEqual({
                mentioned: [bob],
                acceptedRules: undefined,
            });
            // only the deleted one leaves the device
            const removed = requests.filter((r) => r.kind === "deleteFailedMessage");
            expect(removed.map((r) => r.kind === "deleteFailedMessage" && r.messageId)).toEqual([
                first,
            ]);
        });

        test("a crypto transfer isn't queued, nor posted: the draft holding it stays", async () => {
            connectionUnusableChanged(true);
            const outcome = client.sendMessage(context, "hello", false, transfer, []);
            await vi.advanceTimersByTimeAsync(0);
            expect(await outcome).toEqual({ kind: "failed" });
            expect(sends).toHaveLength(0);
            expect(localUpdates.allQueuedMessages()).toEqual([]);
        });

        test("a crypto transfer from its dialog says the device is offline", async () => {
            connectionUnusableChanged(true);
            const outcome = await client.sendCryptoTransfer(
                context,
                transfer.kind === "crypto_content"
                    ? (transfer.transfer as Parameters<OpenChat["sendCryptoTransfer"]>[1])
                    : (undefined as never),
                "",
            );
            expect(outcome).toEqual({
                kind: "failed",
                message: expect.objectContaining({ key: "offlineError" }),
            });
            expect(sends).toHaveLength(0);
        });

        // the chat's summary as if others had posted up to this index since
        function othersPostedUpTo(latestEventIndex: number) {
            const groups = new ChatMap<GroupChatSummary>();
            groups.set(chatId, { ...group(), latestEventIndex });
            serverGroupChatsStore.set(groups);
        }

        test("one the IC had taken before the connection went is queued, and if it had gone, sent again it counts as delivered", async () => {
            const id = await send();
            lastSend().onResult("accepted", false);
            await vi.advanceTimersByTimeAsync(0);
            await fail({ name: "HttpError", message: "Failed to fetch HTTP request: TypeError" });
            // not left to time out as sending: the IC may yet refuse it, or let it expire
            expect(localUpdates.isQueued(context, id)).toBe(true);
            expect(failedToasts).toBe(0);
            void client.retrySendMessage(context, failedMessage(id)!);
            await vi.advanceTimersByTimeAsync(0);
            await answer([
                { kind: "error", code: ErrorCode.MessageIdAlreadyExists, message: undefined },
                {} as Message,
            ]);
            expect(failedMessage(id)).toBeUndefined();
            expect(localUpdates.isUnconfirmed(context, id)).toBe(false);
            expect(failedToasts).toBe(0);
        });

        test("sent again but already there (MessageIdAlreadyExists): delivered, not failed", async () => {
            const id = await send();
            await fail({ name: "HttpError", message: "Call was rejected: IC0503" });
            failedToasts = 0;
            void client.retrySendMessage(context, failedMessage(id)!);
            await vi.advanceTimersByTimeAsync(0);
            await answer([
                { kind: "error", code: ErrorCode.MessageIdAlreadyExists, message: undefined },
                {} as Message,
            ]);
            expect(failedMessage(id)).toBeUndefined();
            expect(localUpdates.isUnconfirmed(context, id)).toBe(false);
            expect(failedToasts).toBe(0);
            expect(
                requests.some((r) => r.kind === "deleteFailedMessage" && r.messageId === id),
            ).toBe(true);
        });

        // Invariant (#10760): someone else's reply counts as unread until it's read, whatever
        // became of the user's own sends
        describe("a thread reply sent again but already there", () => {
            const noResponse = { name: "HttpError", message: "Failed to fetch HTTP request" };
            const alreadyThere = [
                { kind: "error", code: ErrorCode.MessageIdAlreadyExists, message: undefined },
                {} as Message,
            ];

            // the chat's summary with the thread's latest reply at this index
            function threadUpTo(threadRootMessageIndex: number, latest: number) {
                const chat = group();
                chat.membership.latestThreads = [
                    {
                        threadRootMessageIndex,
                        lastUpdated: 0n,
                        latestEventIndex: latest,
                        latestMessageIndex: latest,
                    },
                ];
                const groups = new ChatMap<GroupChatSummary>();
                groups.set(chatId, chat);
                serverGroupChatsStore.set(groups);
            }

            // the user's reply, after four they've read, whose answer is lost: the backend has it, at 5
            async function replyWithAnswerLost(threadRootMessageIndex: number) {
                const thread = { chatId, threadRootMessageIndex };
                threadUpTo(threadRootMessageIndex, 4);
                messagesRead.syncWithServer(
                    chatId,
                    undefined,
                    [{ threadRootMessageIndex, readUpTo: 4 }],
                    undefined,
                );
                void client.sendMessage(thread, "hello", false, undefined, []);
                await vi.advanceTimersByTimeAsync(0);
                await fail(noResponse);
                return thread;
            }

            async function resend(thread: MessageContext): Promise<EventWrapper<Message>> {
                const [queued] = localUpdates.failedMessagesForContext(thread);
                void client.retrySendMessage(thread, queued);
                await vi.advanceTimersByTimeAsync(0);
                return queued;
            }

            test("once it's read, a later reply by someone else counts", async () => {
                const thread = await replyWithAnswerLost(3);
                const own = await resend(thread);
                await answer(alreadyThere);
                client.markMessageRead(thread, 5, own.event.messageId);
                expect(client.unreadThreadMessageCount(chatId, 3, 5)).toBe(0);
                expect(client.unreadThreadMessageCount(chatId, 3, 6)).toBe(1);
            });

            test("with two answers lost, the others' replies since the first still count", async () => {
                const thread = await replyWithAnswerLost(4);
                threadUpTo(4, 7);
                await resend(thread);
                // now numbered after theirs
                expect(localUpdates.unconfirmedMessages(thread)[0].event.messageIndex).toBe(8);
                await fail(noResponse);
                await resend(thread);
                await answer(alreadyThere);
                // 6 and 7, and the user's own 5, whose index the client can't know
                expect(client.unreadThreadMessageCount(chatId, 4, 7)).toBe(3);
            });
        });

        test("no response three times in a row while online: failed, with Retry", async () => {
            const noResponse = { name: "HttpError", message: "Failed to fetch HTTP request" };
            const id = await send();
            await fail(noResponse);
            expect(localUpdates.isQueued(context, id)).toBe(true);
            for (let attempt = 2; attempt <= 3; attempt++) {
                void client.retrySendMessage(context, failedMessage(id)!);
                await vi.advanceTimersByTimeAsync(0);
                await fail(noResponse);
            }
            expect(failedMessage(id)).toBeDefined();
            expect(localUpdates.isQueued(context, id)).toBe(false);
        });

        // Back from airplane mode, the first sends get nothing while the connection
        // settles; the third used to show the message failed, with Retry, for a moment
        test("just back online, sends that get no response keep it queued, however many", async () => {
            const queuedCalls = vi.spyOn(OfflineSendQueue.prototype, "queued");
            const setOnline = (value: boolean) => {
                connectionUnusableChanged(!value);
            };
            const noResponse = { name: "HttpError", message: "Failed to fetch HTTP request" };
            setOnline(false);
            const id = await send();
            await answer([CommonResponses.offline(), {} as Message]);
            const queue = queuedCalls.mock.contexts[0] as OfflineSendQueue;
            queue.start();
            setOnline(true);
            await vi.advanceTimersByTimeAsync(0);
            // the queue's own resend, and two more, each getting nothing
            await fail(noResponse);
            for (let attempt = 2; attempt <= 4; attempt++) {
                void client.retrySendMessage(context, failedMessage(id)!);
                await vi.advanceTimersByTimeAsync(0);
                await fail(noResponse);
            }
            expect(localUpdates.isQueued(context, id)).toBe(true);
            expect(failedToasts).toBe(0);
            queue.stop();
        });

        test("taken in by the IC, then its answer lost (a timeout), it stays queued, not failed", async () => {
            const id = await send();
            lastSend().onResult("accepted", false);
            await vi.advanceTimersByTimeAsync(0);
            await fail({ name: "HttpError", message: "Request timed out after 300000 msec" });
            expect(localUpdates.isQueued(context, id)).toBe(true);
            expect(failedToasts).toBe(0);
        });

        test("refused by the IC once taken in (a reject): failed, with Retry", async () => {
            const id = await send();
            lastSend().onResult("accepted", false);
            await vi.advanceTimersByTimeAsync(0);
            await fail({ name: "HttpError", message: "Call was rejected: Reject code: 5" });
            expect(localUpdates.isQueued(context, id)).toBe(false);
            expect(failedMessage(id)).toBeDefined();
        });

        test("while offline it stays queued however often it's tried", async () => {
            connectionUnusableChanged(true);
            const id = await send();
            for (let attempt = 1; attempt <= 5; attempt++) {
                if (attempt > 1) {
                    void client.retrySendMessage(context, failedMessage(id)!);
                    await vi.advanceTimersByTimeAsync(0);
                }
                await answer([CommonResponses.offline(), {} as Message]);
            }
            expect(localUpdates.isQueued(context, id)).toBe(true);
        });

        test("sent again after others have posted, it goes at the end, not in its old place", async () => {
            const id = await send();
            await fail({ name: "HttpError", message: "Call was rejected: IC0503" });
            const old = failedMessage(id)!;
            othersPostedUpTo(10);
            await vi.advanceTimersByTimeAsync(1_000);
            void client.retrySendMessage(context, old);
            await vi.advanceTimersByTimeAsync(0);
            const resent = localUpdates.unconfirmedMessages(context)[0];
            expect(resent.index).toBe(11);
            expect(resent.timestamp).not.toBe(old.timestamp);
        });

        test("deleting an out-of-date failed message moves nothing onto the chat's events", async () => {
            connectionUnusableChanged(true);
            const first = await send();
            const second = await send();
            for (const { handlers } of sends) {
                handlers.onResult([CommonResponses.offline(), {} as Message], true);
            }
            await vi.advanceTimersByTimeAsync(0);
            const secondIndex = failedMessage(second)!.index;
            othersPostedUpTo(10);
            await client.deleteFailedMessage(chatId, first);
            expect(failedMessage(second)!.index).toBe(secondIndex);
        });

        test("a new message in a chat with queued ones waits behind them", async () => {
            connectionUnusableChanged(true);
            const first = await send();
            await answer([CommonResponses.offline(), {} as Message]);
            connectionUnusableChanged(false);
            const before = sends.length;
            void client.sendMessage(context, "after", false, undefined, []);
            await vi.advanceTimersByTimeAsync(0);
            await vi.advanceTimersByTimeAsync(0);
            // not sent past the queued one: queued behind it
            expect(sends).toHaveLength(before);
            const queued = localUpdates.allQueuedMessages().map((q) => q.event.event.messageId);
            expect(queued).toHaveLength(2);
            expect(queued).toContain(first);
            expect(localUpdates.unconfirmedMessages(context)).toHaveLength(0);
        });

        // #10595: the queue used to try a throttled message again on its retry delays, and each
        // try counted towards the throttle, so the window never cleared. Also #10811 invariant 1:
        // the second, kept after the first once it goes, keeps its mentions on the device.
        test("held back by the send throttle, queued messages go as soon as it allows, in order, once each, keeping their mentions (#10811 invariant 1)", async () => {
            const queuedCalls = vi.spyOn(OfflineSendQueue.prototype, "queued");
            const setOnline = (value: boolean) => {
                connectionUnusableChanged(!value);
            };
            const sentIds = () =>
                sends.map(({ req }) =>
                    req.kind === "sendMessage" ? req.event.event.messageId : 0n,
                );

            // 8 sent a second apart, then 2 offline, queued: the minute's 10
            const start = Date.now();
            for (let i = 0; i < 8; i++) {
                await send();
                await vi.advanceTimersByTimeAsync(1_000);
            }
            setOnline(false);
            const first = await send();
            await answer([CommonResponses.offline(), {} as Message]);
            await vi.advanceTimersByTimeAsync(1_000);
            void client.sendMessage(context, "second", false, undefined, [bob]);
            await vi.advanceTimersByTimeAsync(0);
            await vi.advanceTimersByTimeAsync(0);
            const second = localUpdates
                .allQueuedMessages()
                .map((q) => q.event.event.messageId)
                .find((id) => id !== first)!;
            expect(localUpdates.allQueuedMessages()).toHaveLength(2);
            expect(sends).toHaveLength(9);

            // back online, the throttle holds them back: still queued, not failed
            const queue = queuedCalls.mock.contexts[0] as OfflineSendQueue;
            queue.start();
            setOnline(true);
            await vi.advanceTimersByTimeAsync(0);
            expect(sends).toHaveLength(9);
            expect(localUpdates.isQueued(context, first)).toBe(true);
            expect(localUpdates.isQueued(context, second)).toBe(true);
            expect(failedToasts).toBe(0);

            // the first goes once the first of the 10 leaves the window, however often the queue
            // was held back meanwhile
            await vi.advanceTimersByTimeAsync(start + 60_001 - Date.now() - 1);
            expect(sends).toHaveLength(9);
            await vi.advanceTimersByTimeAsync(1);
            expect(sentIds().slice(9)).toEqual([first]);
            expect(localUpdates.isQueued(context, second)).toBe(true);
            const resent = sends[9].req;
            const recordsOfSecond = () =>
                requests.filter(
                    (r) => r.kind === "recordFailedMessage" && r.event.event.messageId === second,
                );
            const recordedBefore = recordsOfSecond().length;
            await answer([
                { kind: "success", timestamp: BigInt(Date.now()), messageIndex: 1, eventIndex: 1 },
                resent.kind === "sendMessage" ? resent.event.event : ({} as Message),
            ]);
            expect(localUpdates.isQueued(context, second)).toBe(true);
            // kept on the device after the first, retimed, with its mentions (#10811 invariant 1)
            expect(recordsOfSecond().length).toBeGreaterThan(recordedBefore);
            const kept = recordsOfSecond().at(-1);
            expect(kept?.kind === "recordFailedMessage" && kept.queued).toEqual({
                mentioned: [bob],
                acceptedRules: undefined,
            });

            // the second once the next leaves it, a second later
            await vi.advanceTimersByTimeAsync(1_000 - 1);
            expect(sends).toHaveLength(10);
            await vi.advanceTimersByTimeAsync(1);
            expect(sentIds().slice(9)).toEqual([first, second]);

            // and neither again
            await vi.advanceTimersByTimeAsync(120_000);
            expect(sentIds().slice(9)).toEqual([first, second]);
            queue.stop();
        });
    });

    describe("in the old UIs", () => {
        beforeEach(() => make(false));

        test("the agent's offline answer fails it, with Retry, rather than it vanishing", async () => {
            connectionUnusableChanged(true);
            const id = await send();
            await answer([CommonResponses.offline(), {} as Message]);
            await vi.advanceTimersByTimeAsync(120_000);
            expect(failedMessage(id)).toBeDefined();
            expect(localUpdates.isQueued(context, id)).toBe(false);
            expect(failedToasts).toBe(1);
        });

        test("a request that got no response fails it, as before", async () => {
            const id = await send();
            await fail({ name: "HttpError", message: "Failed to fetch HTTP request: TypeError" });
            expect(failedMessage(id)).toBeDefined();
            expect(localUpdates.isQueued(context, id)).toBe(false);
        });
    });
});
