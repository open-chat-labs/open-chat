import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// A store the client builds at import time reads the screen width through
// matchMedia, which jsdom does not provide
vi.hoisted(() => {
    window.matchMedia = (query: string): MediaQueryList => ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        onchange: null,
        dispatchEvent: () => false,
    });
});

// The constructor starts an auth client against IndexedDB; keep it inert
vi.mock("@icp-sdk/auth/client", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    AuthClient: { create: () => new Promise(() => {}) },
}));

import { Principal } from "@icp-sdk/core/principal";
import {
    ChatMap,
    ROLE_ADMIN,
    ROLE_MEMBER,
    ROLE_MODERATOR,
    anonymousUser,
    chatIdentifierToString,
    emptyChatMetrics,
    type DirectChatIdentifier,
    type EnhancedReplyContext,
    type EventWrapper,
    type GroupChatIdentifier,
    type GroupChatSummary,
    type Member,
    type Message,
    type MessageContent,
    type SendMessageResponse,
    type UserSummary,
    type WorkerRequest,
} from "@shared";
import type { OpenChatConfig } from "./config";
import { OpenChat } from "./openchat";
import {
    allChatsStore,
    currentUserStore,
    localUpdates,
    pinNumberRequiredStore,
    pinNumberResolverStore,
    routeStore,
    serverGroupChatsStore,
} from "./state";
import { messageLocalUpdates } from "./state/message/localUpdates";
import { userStore } from "./state/users/state";
import { mostRecentStore } from "./stores/throttling";
import { WorkerAgent } from "./workerAgent";

// What the message menu's actions call on the client (#10117): toggling a reaction, retrying a
// failed message, replying privately and forwarding to several chats.

class FakeWorker {
    onmessage: ((ev: MessageEvent) => void) | undefined;
    postMessage() {}
    addEventListener() {}
}

const chatId = { kind: "group_chat" as const, groupId: "aaaaa-aa" };
const context = { chatId };

function groupChat(): GroupChatSummary {
    return {
        kind: "group_chat",
        name: "g",
        description: "",
        id: chatId,
        lastUpdated: 0n,
        latestMessage: undefined,
        public: true,
        historyVisible: true,
        minVisibleEventIndex: 0,
        minVisibleMessageIndex: 0,
        latestEventIndex: 0,
        latestMessageIndex: undefined,
        memberCount: 2,
        permissions: {
            changeRoles: ROLE_ADMIN,
            removeMembers: ROLE_MODERATOR,
            deleteMessages: ROLE_MODERATOR,
            updateGroup: ROLE_ADMIN,
            pinMessages: ROLE_ADMIN,
            inviteUsers: ROLE_ADMIN,
            addMembers: ROLE_ADMIN,
            reactToMessages: ROLE_MEMBER,
            tipMessages: ROLE_MEMBER,
            mentionAllMembers: ROLE_MEMBER,
            startVideoCall: ROLE_ADMIN,
            messagePermissions: { default: ROLE_MEMBER },
            threadPermissions: undefined,
        },
        metrics: emptyChatMetrics(),
        subtype: undefined,
        previewed: false,
        frozen: false,
        dateLastPinned: undefined,
        dateReadPinned: undefined,
        gateConfig: { gate: { kind: "no_gate" }, expiry: undefined },
        level: "group",
        eventsTTL: undefined,
        eventsTtlLastUpdated: 0n,
        membership: {
            lapsed: false,
            archived: false,
            mentions: [],
            notificationsMuted: false,
            atEveryoneMuted: false,
            role: ROLE_MEMBER,
            readByMeUpTo: undefined,
            joined: 0n,
            myMetrics: emptyChatMetrics(),
            rulesAccepted: true,
            latestThreads: [],
        },
        localUserIndex: "",
        isInvited: false,
        messagesVisibleToNonMembers: false,
        verified: false,
    };
}

function message(overrides: Partial<Message> = {}): EventWrapper<Message> {
    return {
        index: 4,
        timestamp: 1000n,
        event: {
            kind: "message",
            messageId: 77n,
            messageIndex: 2,
            sender: "me",
            content: { kind: "text_content", text: "hello" },
            reactions: [],
            tips: {},
            edited: false,
            forwarded: false,
            deleted: false,
            blockLevelMarkdown: false,
            ogPreviews: [],
            messagePreviews: [],
            ...overrides,
        },
    };
}

function config(): OpenChatConfig {
    const canister = "aaaaa-aa";
    return {
        mobileLayout: "v1",
        webAuthnOrigin: undefined,
        openStorageIndexCanister: canister,
        groupIndexCanister: canister,
        notificationsCanister: canister,
        identityCanister: canister,
        onlineCanister: canister,
        dailyPuzzleCanister: canister,
        userIndexCanister: canister,
        translationsCanister: canister,
        registryCanister: canister,
        internetIdentityUrl: "",
        nfidUrl: "",
        userGeekApiKey: "",
        videoBridgeUrl: "",
        translateProxyUrl: "",
        previewProxyUrl: "",
        meteredApiKey: "",
        blobUrlPattern: "",
        bridgeAvatarsUrl: "",
        priceServiceUrl: "",
        miniAppServiceUrl: "",
        canisterUrlPath: "",
        proposalBotCanister: canister,
        signInWithEmailCanister: canister,
        signInWithEthereumCanister: canister,
        signInWithSolanaCanister: canister,
        oneSecForwarderCanister: canister,
        oneSecMinterCanister: canister,
        i18nFormatter: (key) => key,
        logger: { error: () => {}, debug: () => {}, log: () => {} },
        websiteVersion: "test",
        rollbarApiKey: "",
        env: "test",
        bitcoinMainnetEnabled: false,
        vapidPublicKey: "",
        accountLinkingCodesEnabled: false,
        baseOrigin: "",
    };
}

describe("the message menu's calls on the client", () => {
    let client: OpenChat;
    let sent: WorkerRequest[];
    let succeed: boolean;
    let answerFollow: () => Promise<{ kind: string }>;

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        vi.spyOn(console, "debug").mockImplementation(() => {});
        currentUserStore.set({ ...anonymousUser(), userId: "me", username: "me" });
        routeStore.set({
            kind: "global_chat_selected_route",
            scope: { kind: "chats" },
            chatId,
            chatType: "group_chat",
            open: false,
        });
        const chats = new ChatMap<GroupChatSummary>();
        chats.set(chatId, groupChat());
        serverGroupChatsStore.set(chats);
        sent = [];
        succeed = true;
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
            sent.push(req);
            switch (req.kind) {
                case "addReaction":
                case "removeReaction":
                    return Promise.resolve(
                        succeed ? { kind: "success" } : { kind: "error", code: 0 },
                    );
                case "followThread":
                    return answerFollow();
                case "deleteFailedMessage":
                    return Promise.resolve();
                default:
                    return new Promise(() => {});
            }
        }) as never);
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation(((req: WorkerRequest) => {
            sent.push(req);
            const response: SendMessageResponse = { kind: "failure" };
            return {
                subscribe: ({ onResult }: { onResult: (r: unknown) => void }) =>
                    req.kind === "sendMessage"
                        ? queueMicrotask(() => onResult([response, req.event.event]))
                        : undefined,
            };
        }) as never);
        client = new OpenChat(config());
        // only what the calls under test send
        sent = [];
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        currentUserStore.set(anonymousUser());
        serverGroupChatsStore.set(new ChatMap());
    });

    test("a reaction is added, and taken off again by the one who added it", async () => {
        expect(await client.toggleReaction(context, message().event, "👍")).toBe("added");
        expect(sent.map((r) => r.kind)).toEqual(["addReaction"]);

        const reacted = message({ reactions: [{ reaction: "👍", userIds: new Set(["me"]) }] });
        expect(await client.toggleReaction(context, reacted.event, "👍")).toBe("removed");
        expect(sent.map((r) => r.kind)).toEqual(["addReaction", "removeReaction"]);
    });

    test("a reaction that doesn't go through is a failure", async () => {
        succeed = false;
        expect(await client.toggleReaction(context, message().event, "👍")).toBe("failed");
    });

    describe("following a thread", () => {
        const root = (messageIndex: number) =>
            message({ messageId: BigInt(messageIndex), messageIndex }).event;
        const followedRoots = () =>
            allChatsStore.value
                .get(chatId)
                ?.membership.latestThreads.map((t) => t.threadRootMessageIndex);
        // what the root says here over the server's answer
        const rootSays = (messageIndex: number) =>
            messageLocalUpdates.value.get(BigInt(messageIndex))?.threadFollows.at(-1)?.followed;

        function following(...roots: number[]): GroupChatSummary {
            const chat = groupChat();
            chat.membership.latestThreads = roots.map((threadRootMessageIndex) => ({
                threadRootMessageIndex,
                lastUpdated: 1n,
                latestEventIndex: 1,
                latestMessageIndex: 1,
            }));
            return chat;
        }

        beforeEach(() => {
            localUpdates.clearAll();
            serverGroupChatsStore.set(ChatMap.fromList([following(1, 2)]));
        });

        // #11045: in the stores, so a list of threads opened again leaves it out too
        test("an unfollowed thread leaves its chat's followed threads before the call answers", () => {
            answerFollow = () => new Promise(() => {});
            void client.followThread(chatId, root(1), false);
            expect(followedRoots()).toEqual([2]);
            expect(rootSays(1)).toBe(false);
        });

        // #11045 invariant 1
        test.each([
            ["refused", () => Promise.resolve({ kind: "error" })],
            ["lost with the connection", () => Promise.reject(new Error("offline"))],
        ])("a follow or unfollow that's %s leaves the thread as it was", async (_, answer) => {
            answerFollow = () => Promise.resolve({ kind: "success" });
            expect(await client.followThread(chatId, root(2), false)).toBe(true);

            answerFollow = answer;
            expect(await client.followThread(chatId, root(1), false)).toBe(false);
            expect(rootSays(1)).toBeUndefined();
            expect(await client.followThread(chatId, root(3), true)).toBe(false);
            expect(rootSays(3)).toBeUndefined();
            // the other thread's unfollow stands
            expect(followedRoots()).toEqual([1]);
        });

        // #11045 invariant 1
        test("a reply sent meanwhile doesn't keep a failed unfollow, nor lose its count to it", async () => {
            answerFollow = () => Promise.reject(new Error("offline"));
            const unfollowing = client.followThread(chatId, root(1), false);
            client.markThreadSummaryUpdated(1n, { numberOfReplies: 3 });
            await unfollowing;
            expect(rootSays(1)).toBeUndefined();
            expect(messageLocalUpdates.value.get(1n)?.threadSummary?.numberOfReplies).toBe(3);
        });

        // #11045 invariant 1
        test("a follow that fails after an unfollow leaves the thread unfollowed", async () => {
            answerFollow = () => Promise.resolve({ kind: "success" });
            await client.followThread(chatId, root(2), false);
            answerFollow = () => Promise.reject(new Error("offline"));
            expect(await client.followThread(chatId, root(2), true)).toBe(false);
            expect(followedRoots()).toEqual([1]);
            expect(rootSays(2)).toBe(false);
        });

        /** #11499 invariant 1: a thread ends up followed or not as last chosen, however quickly. */
        test("a follow straight after an unfollow waits for it", async () => {
            // as the backend: the first change to arrive takes longest, and one that changes
            // nothing is refused
            let followed = true;
            let delay = 20;
            answerFollow = () => {
                const req = sent.at(-1) as Extract<WorkerRequest, { kind: "followThread" }>;
                const took = (delay -= 10);
                return new Promise((resolve) =>
                    setTimeout(() => {
                        const changed = followed !== req.follow;
                        followed = req.follow;
                        resolve({ kind: changed ? "success" : "error" });
                    }, took),
                );
            };
            expect(
                await Promise.all([
                    client.followThread(chatId, root(2), false),
                    client.followThread(chatId, root(2), true),
                ]),
            ).toEqual([true, true]);
            expect(followed).toBe(true);
            expect(rootSays(2)).toBe(true);
        });

        // #11045 invariant 1
        test("an unfollow and a follow that both fail leave the thread as it was", async () => {
            answerFollow = () => Promise.reject(new Error("offline"));
            await Promise.all([
                client.followThread(chatId, root(2), false),
                client.followThread(chatId, root(2), true),
            ]);
            expect(followedRoots()).toEqual([1, 2]);
            expect(rootSays(2)).toBeUndefined();
        });

        test("an unfollow a sync has dropped doesn't undo another thread's when it runs out", async () => {
            vi.useFakeTimers();
            try {
                answerFollow = () => Promise.resolve({ kind: "success" });
                await client.followThread(chatId, root(1), false);
                vi.advanceTimersByTime(30_000);
                serverGroupChatsStore.set(ChatMap.fromList([following(2)]));
                localUpdates.unfollowedThreadsSynced(following(2));
                await client.followThread(chatId, root(2), false);
                // past the first's 60s, not the second's
                vi.advanceTimersByTime(31_000);
                expect(followedRoots()).toEqual([]);
            } finally {
                vi.useRealTimers();
            }
        });

        test("a thread followed again once a sync has dropped it is listed", async () => {
            answerFollow = () => Promise.resolve({ kind: "success" });
            await client.followThread(chatId, root(1), false);
            // a sync from before the unfollow still lists it
            localUpdates.unfollowedThreadsSynced(following(1, 2));
            expect(followedRoots()).toEqual([2]);
            localUpdates.unfollowedThreadsSynced(following(2));
            // a mention in it follows it again
            serverGroupChatsStore.set(ChatMap.fromList([following(1, 2)]));
            expect(followedRoots()).toEqual([1, 2]);
        });
    });

    // invariant 4
    test("retry resends with the failed message's id, so it replaces the failed message instead of adding a new one", async () => {
        const failed = message({ forwarded: true });
        await client.retrySendMessage(context, failed);

        const sends = sent.filter((r) => r.kind === "sendMessage");
        expect(sends).toHaveLength(1);
        const send = sends[0];
        if (send.kind !== "sendMessage") throw new Error("not a send");
        expect(send.event.event.messageId).toBe(77n);
        expect(send.event.event.forwarded).toBe(true);
        expect(send.mentioned).toEqual([]);
        // the failed one is taken off first, so the retry takes its place
        expect(sent.findIndex((r) => r.kind === "deleteFailedMessage")).toBeLessThan(
            sent.findIndex((r) => r.kind === "sendMessage"),
        );
    });

    test("retry keeps the failed message's own reply, not whatever the draft replies to now", async () => {
        const quoted = message().event;
        const replyingTo: EnhancedReplyContext = {
            kind: "rehydrated_reply_context",
            senderId: "them",
            eventIndex: 1,
            content: quoted.content,
            messageId: 5n,
            messageIndex: 1,
            edited: false,
            isThreadRoot: false,
            sourceContext: context,
        };
        localUpdates.draftMessages.setReplyingTo(context, { ...replyingTo, messageId: 6n });
        await client.retrySendMessage(context, message({ repliesTo: replyingTo }));

        const send = sent.find((r) => r.kind === "sendMessage");
        if (send?.kind !== "sendMessage") throw new Error("not sent");
        expect(send.event.event.repliesTo).toMatchObject({ messageId: 5n });
        localUpdates.draftMessages.delete(context);
    });

    // invariant 8
    test("reply privately sets the reply on the DM with the sender and finds the DM across all scopes", async () => {
        userStore.addUser({
            kind: "user",
            userId: "them",
            username: "them",
            displayName: undefined,
            updated: 0n,
            suspended: false,
            diamondStatus: "inactive",
            chitBalance: 0,
            streak: 0,
            maxStreak: 0,
            isUniquePerson: false,
            totalChitEarned: 0,
            hideOnlineStatus: false,
        });
        const dm: DirectChatIdentifier = { kind: "direct_chat", userId: "them" };
        const replyingTo: EnhancedReplyContext = {
            kind: "rehydrated_reply_context",
            senderId: "them",
            eventIndex: 4,
            content: { kind: "text_content", text: "hello" },
            messageId: 77n,
            messageIndex: 2,
            edited: false,
            isThreadRoot: false,
            sourceContext: context,
        };
        localUpdates.draftMessages.setTextContent({ chatId: dm }, "half written");

        // from a community, whose scope holds no DMs
        const community = { kind: "community" as const, communityId: "c" };
        routeStore.set({
            kind: "selected_channel_route",
            scope: { kind: "community", id: community },
            communityId: community,
            chatId: { kind: "channel", communityId: "c", channelId: 1 },
            open: false,
        });
        expect(await client.replyPrivately(replyingTo)).toEqual(dm);
        const draft = localUpdates.draftMessages.value.get({ chatId: dm });
        expect(draft?.replyingTo).toEqual(replyingTo);
        expect(draft?.textContent).toBe("");

        // the DM it made is found the next time
        expect(await client.replyPrivately(replyingTo)).toEqual(dm);
        localUpdates.draftMessages.delete({ chatId: dm });
    });
});

describe("forwarding a message to several chats", () => {
    let client: OpenChat;
    // the messages sent, in order
    let sends: Extract<WorkerRequest, { kind: "sendMessage" }>[];
    // what was asked of the worker besides sending
    let requests: WorkerRequest[];

    const userId = (n: number) => Principal.fromUint8Array(new Uint8Array([n])).toText();
    // alice is a member of the chat forwarded to, zed a user who isn't
    const [alice, zed] = [2, 3].map(userId);
    const userIds: Record<string, string> = { alice, zed };
    // a group other than the one selected (`chatId`), which is what a forward goes to
    const other: GroupChatIdentifier = {
        kind: "group_chat",
        groupId: "ryjl3-tyaaa-aaaaa-aaaba-cai",
    };

    const user = (userId: string, username: string): UserSummary => ({
        kind: "user",
        userId,
        username,
        displayName: undefined,
        updated: 0n,
        suspended: false,
        diamondStatus: "inactive",
        chitBalance: 0,
        totalChitEarned: 0,
        streak: 0,
        maxStreak: 0,
        isUniquePerson: false,
        hideOnlineStatus: false,
    });

    const member = (userId: string): Member => ({
        userId,
        role: ROLE_MEMBER,
        displayName: undefined,
        lapsed: false,
    });

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        vi.spyOn(console, "debug").mockImplementation(() => {});
        currentUserStore.set({ ...anonymousUser(), userId: "me", username: "me" });
        routeStore.set({
            kind: "global_chat_selected_route",
            scope: { kind: "chats" },
            chatId,
            chatType: "group_chat",
            open: false,
        });
        const chats = new ChatMap<GroupChatSummary>();
        chats.set(chatId, groupChat());
        chats.set(other, { ...groupChat(), id: other });
        serverGroupChatsStore.set(chats);
        userStore.addMany([user(alice, "alice"), user(zed, "zed")]);
        sends = [];
        requests = [];
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation((async (req: WorkerRequest) => {
            requests.push(req);
            switch (req.kind) {
                case "getUserIdByUsername":
                    return userIds[req.username];
                case "lookupMembers":
                    return {
                        kind: "success",
                        members: req.userIds.filter((u) => u === alice).map(member),
                    };
                case "getUsers":
                    return { users: [], deletedUserIds: new Set() };
                default:
                    return new Promise(() => {});
            }
        }) as never);
        // every message sent goes
        let messageIndex = 0;
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation(((req: WorkerRequest) => {
            if (req.kind === "sendMessage") sends.push(req);
            return {
                subscribe: ({ onResult }: { onResult: (r: unknown) => void }) =>
                    req.kind === "sendMessage"
                        ? queueMicrotask(() =>
                              onResult([
                                  {
                                      kind: "success",
                                      timestamp: 1n,
                                      messageIndex: messageIndex++,
                                      eventIndex: messageIndex,
                                  },
                                  req.event.event,
                              ]),
                          )
                        : undefined,
            };
        }) as never);
        client = new OpenChat(config());
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        currentUserStore.set(anonymousUser());
        serverGroupChatsStore.set(new ChatMap());
        mostRecentStore.set([]);
        pinNumberRequiredStore.set(undefined);
        pinNumberResolverStore.set(undefined);
    });

    // the text a send carries
    const text = (req: (typeof sends)[number]) =>
        req.event.event.content.kind === "text_content" ? req.event.event.content.text : undefined;

    test("sends the copy, then the note, mentioning those typed in it who are members there", async () => {
        const outcome = await client.forwardMessageToChats(
            [other],
            message().event,
            " for @alice and @zed ",
        );
        expect(outcome).toEqual({ kind: "forwarded" });
        expect(sends).toHaveLength(2);
        expect(sends[0].event.event.forwarded).toBe(true);
        expect(text(sends[0])).toBe("hello");
        expect(text(sends[1])).toBe(`for @UserId(${alice}) and @zed`);
        expect(sends[1].mentioned.map((u) => u.userId)).toEqual([alice]);
        // membership of the chat forwarded to, as it is now
        expect(requests.find((r) => r.kind === "lookupMembers")).toMatchObject({
            id: other,
            latestKnownUpdate: 0n,
        });
    });

    // #10798 invariant 1: forwarding to the chats picked sends one copy to each of them and to no
    // other chat
    test("sends one copy to each chat picked, however often it's named, and none to any other", async () => {
        const third: GroupChatIdentifier = {
            kind: "group_chat",
            groupId: "rrkah-fqaaa-aaaaa-aaaaq-cai",
        };
        const chats = new ChatMap<GroupChatSummary>();
        for (const id of [chatId, other, third]) chats.set(id, { ...groupChat(), id });
        serverGroupChatsStore.set(chats);

        const outcome = await client.forwardMessageToChats(
            [other, third, other],
            message().event,
            "fyi",
        );
        expect(outcome).toEqual({ kind: "forwarded" });
        const sentTo = (forwarded: boolean) =>
            sends
                .filter((s) => s.event.event.forwarded === forwarded)
                .map((s) => chatIdentifierToString(s.messageContext.chatId))
                .sort();
        const picked = [other, third].map(chatIdentifierToString).sort();
        // one copy each, and the note, its own message, once each too; nothing to the open chat
        expect(sentTo(true)).toEqual(picked);
        expect(sentTo(false)).toEqual(picked);
    });

    test("sends nothing when that's more than the send throttle allows now", async () => {
        // one send left this minute: the copy and its note would take two
        mostRecentStore.set(Array.from({ length: 9 }, () => Date.now()));
        expect(await client.forwardMessageToChats([other], message().event, "note")).toEqual({
            kind: "throttled",
        });
        expect(sends).toHaveLength(0);
        // the copy alone fits
        expect(await client.forwardMessageToChats([other], message().event, "")).toEqual({
            kind: "forwarded",
        });
        expect(sends).toHaveLength(1);
    });

    test("is a failure, never a rejection, when a send rejects (the PIN prompt dismissed)", async () => {
        const transfer = {
            kind: "crypto_content",
            transfer: { kind: "pending", ledger: "ryjl3-tyaaa-aaaaa-aaaba-cai", amountE8s: 1n },
        } as unknown as MessageContent;
        pinNumberRequiredStore.set(true);
        const outcome = client.forwardMessageToChats(
            [other],
            message({ content: transfer }).event,
            "",
        );
        await vi.waitFor(() => expect(pinNumberResolverStore.value).toBeDefined());
        pinNumberResolverStore.value?.reject();
        expect(await outcome).toEqual({ kind: "failed" });
        expect(sends).toHaveLength(0);
    });
});
