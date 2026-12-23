import {
    ChatMap,
    ChatSet,
    CommunityMap,
    emptyChatMetrics,
    emptyRules,
    LEDGER_CANISTER_CKBTC,
    LEDGER_CANISTER_CKETH,
    LEDGER_CANISTER_ICP,
    nullMembership,
    ROLE_ADMIN,
    ROLE_MEMBER,
    ROLE_MODERATOR,
    ROLE_NONE,
    ROLE_OWNER,
    type ChannelSummary,
    type ChatIdentifier,
    type CommunityIdentifier,
    type CommunityPermissions,
    type CommunitySummary,
    type CryptocurrencyDetails,
    type DirectChatIdentifier,
    type DirectChatSummary,
    type EventWrapper,
    type GroupChatIdentifier,
    type GroupChatSummary,
    type Member,
    type Message,
    type RouteParams,
    type UserSummary,
} from "@shared";
import { get } from "svelte/store";
import { vi } from "vitest";
import { OpenChat } from "../../openchat";
import { unconfirmedReadByThem } from "../../stores/unconfirmed";
import { chatDetailsLocalUpdates } from "../chat/detailsUpdates";
import { ChatDetailsState } from "../chat/serverDetails";
import { communityLocalUpdates } from "../community/detailUpdates";
import { CommunityDetailsState } from "../community/server";
import { localUpdates } from "../localUpdates";
import { messagesRead } from "../unread/markRead";
import { withPausedStores } from "../../utils/stores";
import {
    notFoundStore,
    pathContextStore,
    routeStore,
    selectedCommunityIdStore,
} from "../path/stores";
import { FilteredProposals } from "../filteredProposals.svelte";
import {
    currentChatVisit,
    expandDeletedMessages,
    filteredProposalsStore,
    selectedChatExpandedDeletedMessageStore,
    selectedChatFor,
    selectedServerChatStore,
    serverEventsStore,
    startChatVisit,
} from "../selectedChat";
import { userStore } from "../users/state";
import { allUsersStore, suspendedUsersStore } from "../users/stores";
import { addToWritableMap } from "../utils";
import {
    allChatsStore,
    cryptoBalanceStore,
    cryptoLookup,
    allServerChatsStore,
    chatListScopeStore,
    chatSummariesListStore,
    chatSummariesStore,
    communitiesStore,
    directChatBotsStore,
    eventsStore,
    globalUnreadCountStore,
    getConvertedBalances,
    messageFiltersStore,
    currentUserStore,
    messagePermissionsForSelectedChatStore,
    pinnedChatsStore,
    selectedChatIdStore,
    selectedChatBlockedOrSuspendedUsersStore,
    selectedChatMembersStore,
    selectedChatRulesStore,
    selectedCommunityBlockedUsersStore,
    selectedCommunityMembersStore,
    selectedServerCommunityStore,
    serverCommunitiesStore,
    serverDirectChatsStore,
    serverFavouritesStore,
    serverGroupChatsStore,
    serverPinnedChatsStore,
    threadPermissionsForSelectedChatStore,
    threadsByChatStore,
    threadsFollowedByMeStore,
    translationsStore,
    unreadCommunityChannelCountsStore,
    unreadDirectCountsStore,
    unreadFavouriteCountsStore,
    unreadGroupCountsStore,
    walletTokenBySymbol,
} from "./stores";

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
//@ts-ignore
const mockContext: PageJS.Context = {
    save: vi.fn(),
    pushState: vi.fn(),
    handled: false,
    canonicalPath: "",
    path: "",
    querystring: "",
    hash: "",
    pathname: "",
    state: {},
    title: "",
    params: {},
};

// A new visit to the selected chat, which starts with no events
function setSelectedChat() {
    startChatVisit(selectedChatIdStore.value);
}

function setRouteParams(ctx: PageJS.Context, p: RouteParams) {
    routeStore.set(p);
    pathContextStore.set(ctx);
    notFoundStore.set(false);
}

describe("app state", () => {
    beforeEach(() => {
        localUpdates.clearAll();
        setRouteParams(mockContext, {
            kind: "home_route",
            scope: { kind: "chats" },
        });
    });

    describe("clearing selected chat", () => {
        test("unselected a chat and make sure id store is undefined", () => {
            routeStore.set({
                kind: "global_chat_selected_route",
                chatId: { kind: "group_chat", groupId: "123456" },
                chatType: "group_chat",
                open: false,
                scope: { kind: "chats" },
            });

            expect(selectedChatIdStore.value).toEqual({ kind: "group_chat", groupId: "123456" });

            routeStore.set({
                kind: "chat_list_route",
                scope: { kind: "chats" },
            });

            expect(selectedChatIdStore.value).toBeUndefined();
        });
    });

    describe("chat state", () => {
        const communityId: CommunityIdentifier = { kind: "community", communityId: "123456" };
        const chatId: ChatIdentifier = {
            kind: "channel",
            communityId: "123456",
            channelId: 123456,
        };
        beforeEach(() => {
            setRouteParams(mockContext, {
                kind: "selected_channel_route",
                chatId,
                communityId,
                messageIndex: 0,
                open: false,
                scope: { kind: "community", id: communityId },
            });
            setSelectedChat();
        });

        test("chat list scope is set", () => {
            expect(chatListScopeStore.value).toMatchObject({ kind: "community", id: communityId });
            setRouteParams(mockContext, {
                kind: "chat_list_route",
                scope: { kind: "chats" },
            });
            expect(get(chatListScopeStore)).toMatchObject({ kind: "chats" });
            expect(chatListScopeStore.value).toMatchObject({ kind: "chats" });
        });

        test("selected chat id is set", () => {
            expect(get(selectedChatIdStore)).toEqual(chatId);
            expect(selectedChatIdStore.value).toEqual(chatId);
        });

        function setChatDetails(chatId: ChatIdentifier) {
            setSelectedChat();
            currentChatVisit()?.setDetails(
                new ChatDetailsState(
                    chatId,
                    BigInt(0),
                    new Map([
                        [
                            "user_one",
                            {
                                role: ROLE_MEMBER,
                                userId: "user_one",
                                displayName: "User One",
                                lapsed: false,
                            },
                        ],
                    ]),
                    new Set(),
                    new Set(["a", "b", "c"]),
                    new Set(),
                    new Map(),
                    new Map(),
                    new Map(),
                    emptyRules(),
                ),
            );
            const selected = selectedChatIdStore.value;
            if (selected !== undefined) {
                selectedChatFor(selected)?.updateEvents(() => [chatMessage()]);
            }
        }

        describe("setting chat details", () => {
            beforeEach(() => setChatDetails(chatId));

            test("make sure local updates are merged", () => {
                expect(get(messageFiltersStore)).toEqual([]);
                expect(get(selectedChatMembersStore).has("user_one")).toBe(true);
                const undo = localUpdates.removeChatMember(chatId, "user_one");
                expect(get(selectedChatMembersStore).has("user_one")).toBe(false);
                undo();
                expect(get(selectedChatMembersStore).has("user_one")).toBe(true);
            });

            test("make sure that all state is overwritten if the chatId *does* change", () => {
                expandDeletedMessages(new Set([1, 2, 3]));
                currentChatVisit()?.setFilteredProposals(new FilteredProposals("aaaaa-aa"));
                expect(selectedChatExpandedDeletedMessageStore.value.has(3)).toBe(true);
                expect(filteredProposalsStore.value).toBeDefined();
                setChatDetails({ ...chatId, channelId: 654321 }); // reset the server state for a different chatId
                expect(selectedChatExpandedDeletedMessageStore.value.has(3)).toBe(false);
                expect(filteredProposalsStore.value).toBeUndefined();
            });

            test("the details are cleared when a different chat is selected", () => {
                expect(selectedChatRulesStore.value).toBeDefined();
                setRouteParams(mockContext, {
                    kind: "selected_channel_route",
                    chatId: { ...chatId, channelId: 654321 },
                    communityId,
                    messageIndex: 0,
                    open: false,
                    scope: { kind: "community", id: communityId },
                });
                expect(selectedServerChatStore.value).toBeUndefined();
                expect(selectedChatRulesStore.value).toBeUndefined();
                expect(selectedChatMembersStore.value.size).toBe(0);
            });

            test("the details are kept when the route changes within the chat", () => {
                setRouteParams(mockContext, {
                    kind: "selected_channel_route",
                    chatId,
                    communityId,
                    messageIndex: 5,
                    open: false,
                    scope: { kind: "community", id: communityId },
                });
                expect(selectedServerChatStore.value?.chatId).toEqual(chatId);
                expect(selectedChatMembersStore.value.has("user_one")).toBe(true);
            });
        });

        describe("chat summary local updates", () => {
            const groupId: GroupChatIdentifier = { kind: "group_chat", groupId: "123456" };

            beforeEach(() => {
                initialiseGlobalState();
            });

            describe("direct chat bots", () => {
                test("bots correctly initialised", () => {
                    expect(directChatBotsStore.value.has("123456")).toBe(true);
                });

                test("install a bot works", () => {
                    localUpdates.installDirectChatBot("654321", {
                        command: {
                            chatPermissions: [],
                            communityPermissions: [],
                            messagePermissions: [],
                        },
                        autonomous: undefined,
                    });
                    expect(directChatBotsStore.value.has("654321")).toBe(true);
                    expect(directChatBotsStore.value.has("123456")).toBe(true);
                });

                test("uninstall a bot works", () => {
                    localUpdates.removeDirectChatBot("123456");
                    expect(directChatBotsStore.value.has("123456")).toBe(false);
                });
            });

            describe("last message updates", () => {
                beforeEach(() => {
                    setRouteParams(mockContext, {
                        kind: "home_route",
                        scope: { kind: "chats" },
                    });
                    localUpdates.addChat(groupChat("654321", chatMessage()));
                });
                test("tips", () => {
                    localUpdates.markTip(123456n, "ledger1", "user2", 123n);
                    const chat = chatSummariesStore.value.get({
                        kind: "group_chat",
                        groupId: "654321",
                    });
                    expect(chat).not.toBeUndefined();
                    expect(chat?.latestMessage?.event.tips).toMatchObject({
                        ledger1: {
                            user2: 123n,
                        },
                    });
                });
            });

            describe("chat properties", () => {
                beforeEach(() => {
                    localUpdates.clearAll();
                });

                test("chat found in all chats", () => {
                    groupChatExpectation(groupId, (g) => {
                        expect(g.name).toEqual("group chat one");
                    });
                });

                test("notifications muted", () => {
                    expect(get(allChatsStore).get(groupId)?.membership.notificationsMuted).toEqual(
                        false,
                    );
                    localUpdates.updateNotificationsMuted(groupId, true, undefined);
                    expect(get(allChatsStore).get(groupId)?.membership.notificationsMuted).toEqual(
                        true,
                    );
                });

                test("archived", () => {
                    expect(get(allChatsStore).get(groupId)?.membership.archived).toEqual(false);
                    localUpdates.updateArchived(groupId, true);
                    expect(get(allChatsStore).get(groupId)?.membership.archived).toEqual(true);
                });

                test("name", () => {
                    groupChatExpectation(groupId, (g) => {
                        expect(g.name).toEqual("group chat one");
                        localUpdates.updateChatProperties(groupId, "name updated");
                        groupChatExpectation(groupId, (g) => {
                            expect(g.name).toEqual("name updated");
                        });
                    });
                });

                test("when no updates, the server chat is returned", () => {
                    const g = get(allChatsStore).get(groupId);
                    const s = get(allServerChatsStore).get(groupId);
                    expect(g === s).toBe(true);
                });

                test("when there are updates, the server chat is not mutated", () => {
                    localUpdates.updateChatProperties(groupId, "name updated");
                    const client = get(allChatsStore).get(groupId);
                    const server = get(allServerChatsStore).get(groupId);
                    expect(client === server).toBe(false);
                    expect(client?.kind === "group_chat" && client.name === "name updated").toBe(
                        true,
                    );
                    expect(server?.kind === "group_chat" && server.name === "group chat one").toBe(
                        true,
                    );
                });

                test("undoing a local update restores the server chat values", () => {
                    const server = get(allServerChatsStore).get(groupId);
                    const undo = localUpdates.updateChatProperties(groupId, "name updated");
                    groupChatExpectation(groupId, (g) => expect(g.name).toEqual("name updated"));
                    undo();
                    groupChatExpectation(groupId, (g) => {
                        expect(g.name).toEqual("group chat one");
                        expect(g.membership).toEqual(server?.membership);
                    });
                    // once every local update has been undone the server chat is returned as-is
                    expect(get(allChatsStore).get(groupId) === server).toBe(true);
                });

                test("undoing a latest message update restores the server chat values", () => {
                    const server = get(allServerChatsStore).get(groupId);
                    const undo = localUpdates.updateLatestMessage(groupId, chatMessage());
                    expect(get(allChatsStore).get(groupId)?.latestMessage).not.toBeUndefined();
                    undo();
                    const client = get(allChatsStore).get(groupId);
                    expect(client?.latestMessage).toBeUndefined();
                    expect(client?.latestEventIndex).toEqual(server?.latestEventIndex);
                    expect(client?.membership).toEqual(server?.membership);
                    expect(client === server).toBe(true);
                });

                test("a local update does not mutate the server chat's membership", () => {
                    const server = get(allServerChatsStore).get(groupId);
                    localUpdates.updateNotificationsMuted(groupId, true, true);
                    const client = get(allChatsStore).get(groupId);
                    expect(client?.membership.notificationsMuted).toBe(true);
                    expect(client?.membership.atEveryoneMuted).toBe(true);
                    expect(server?.membership.notificationsMuted).toBe(false);
                    expect(server?.membership.atEveryoneMuted).toBe(false);
                    expect(client?.membership === server?.membership).toBe(false);
                });

                describe("a chat's mute and its @everyone mute, both pending", () => {
                    const mutes = () => {
                        const membership = get(allChatsStore).get(groupId)?.membership;
                        return [membership?.notificationsMuted, membership?.atEveryoneMuted];
                    };

                    // #11266 invariant 1
                    test("the second one made leaves the first in place", () => {
                        localUpdates.updateNotificationsMuted(groupId, true, undefined);
                        localUpdates.updateNotificationsMuted(groupId, undefined, true);
                        expect(mutes()).toEqual([true, true]);

                        localUpdates.clearAll();
                        localUpdates.updateNotificationsMuted(groupId, undefined, true);
                        localUpdates.updateNotificationsMuted(groupId, true, undefined);
                        expect(mutes()).toEqual([true, true]);
                    });

                    // #11266 invariant 2
                    test("undoing one clears it and leaves the other in place", () => {
                        localUpdates.updateNotificationsMuted(groupId, true, undefined);
                        localUpdates.updateNotificationsMuted(groupId, undefined, true)();
                        expect(mutes()).toEqual([true, false]);

                        localUpdates.clearAll();
                        const undoMute = localUpdates.updateNotificationsMuted(
                            groupId,
                            true,
                            undefined,
                        );
                        localUpdates.updateNotificationsMuted(groupId, undefined, true);
                        undoMute();
                        expect(mutes()).toEqual([false, true]);
                    });

                    // #11266 invariant 3
                    test("a late undo of an earlier call leaves a later call's value for the same field", () => {
                        const undoUnmute = localUpdates.updateNotificationsMuted(
                            groupId,
                            false,
                            undefined,
                        );
                        localUpdates.updateNotificationsMuted(groupId, true, undefined);
                        undoUnmute();
                        expect(mutes()).toEqual([true, false]);
                    });
                });

                test("local updates to permissions and gate do not mutate the server chat", () => {
                    const server = get(allServerChatsStore).get(groupId);
                    localUpdates.updateChatProperties(
                        groupId,
                        undefined,
                        undefined,
                        {
                            changeRoles: ROLE_OWNER,
                            messagePermissions: undefined,
                            threadPermissions: undefined,
                        },
                        { gate: { kind: "diamond_gate" }, expiry: undefined },
                    );
                    const client = get(allChatsStore).get(groupId);
                    if (client?.kind !== "group_chat" || server?.kind !== "group_chat") {
                        throw new Error("expected group chats");
                    }
                    expect(client.permissions.changeRoles).toEqual(ROLE_OWNER);
                    expect(server.permissions.changeRoles).toEqual(ROLE_ADMIN);
                    expect(client.gateConfig.gate.kind).toEqual("diamond_gate");
                    expect(server.gateConfig.gate.kind).toEqual("no_gate");
                });

                test("scoping works as expected", () => {
                    setRouteParams(mockContext, {
                        kind: "home_route",
                        scope: { kind: "chats" },
                    });
                    expect(get(allChatsStore).get(groupId)).not.toBeUndefined();
                    expect(chatSummariesStore.value.get(groupId)).not.toBeUndefined();
                    setRouteParams(mockContext, {
                        kind: "home_route",
                        scope: { kind: "favourite" },
                    });
                    expect(chatSummariesStore.value.get(groupId)).toBeUndefined();
                });
            });

            describe("chat summaries list", () => {
                const a: GroupChatIdentifier = { kind: "group_chat", groupId: "a" };
                const b: GroupChatIdentifier = { kind: "group_chat", groupId: "b" };
                const c: GroupChatIdentifier = { kind: "group_chat", groupId: "c" };

                beforeEach(() => {
                    chatDetailsLocalUpdates.clearAll();
                    setRouteParams(mockContext, {
                        kind: "home_route",
                        scope: { kind: "chats" },
                    });
                    localUpdates.addChat({ ...groupChat("a"), eventsTtlLastUpdated: 10n });
                    localUpdates.addChat({ ...groupChat("b"), eventsTtlLastUpdated: 30n });
                    localUpdates.addChat({ ...groupChat("c"), eventsTtlLastUpdated: 20n });
                });

                test("unpinned chats are sorted by display date descending", () => {
                    serverPinnedChatsStore.set(new Map());
                    const ids = get(chatSummariesListStore).map((c) => c.id);
                    expect(ids).toEqual([b, c, a, groupId]);
                });

                test("pinned chats come first in pinned order, then the rest by date", () => {
                    serverPinnedChatsStore.set(
                        new Map([["chats", [a, { kind: "group_chat", groupId: "missing" }, c]]]),
                    );
                    const ids = get(chatSummariesListStore).map((c) => c.id);
                    expect(ids).toEqual([a, c, b, groupId]);
                });

                test("pins in another scope are ignored", () => {
                    serverPinnedChatsStore.set(new Map([["favourite", [a]]]));
                    const ids = get(chatSummariesListStore).map((c) => c.id);
                    expect(ids).toEqual([b, c, a, groupId]);
                });
            });

            describe("add or remove chats", () => {
                test("remove a chat", () => {
                    localUpdates.removeChat(groupId);
                    expect(get(allChatsStore).get(groupId)).toBeUndefined();
                });
                test("add a chat", () => {
                    expect(
                        get(allChatsStore).get({ kind: "group_chat", groupId: "654321" }),
                    ).toBeUndefined();
                    localUpdates.addChat(groupChat("654321"));
                    expect(
                        get(allChatsStore).get({ kind: "group_chat", groupId: "654321" }),
                    ).not.toBeUndefined();
                });
                test("preview a chat", () => {
                    localUpdates.addGroupPreview(groupChat("654321"));
                    expect(
                        get(allChatsStore).get({ kind: "group_chat", groupId: "654321" }),
                    ).not.toBeUndefined();
                });
            });
        });

        describe("chat events", () => {
            beforeEach(() => setChatDetails(chatId));

            test("server events are returned when there are no updates", () => {
                const client = get(eventsStore)[0];
                const server = get(serverEventsStore)[0];
                expect(client === server).toBe(true);
            });

            test("server object should not be mutated if there are updates", () => {
                addToWritableMap(123456n, "whatever", translationsStore);
                const client = get(eventsStore)[0];
                const server = get(serverEventsStore)[0];
                expect(client === server).toBe(false);
                expect(
                    client.event.kind === "message" &&
                        client.event.content.kind === "text_content" &&
                        client.event.content.text === "whatever",
                ).toBe(true);
            });
        });
    });

    describe("blocked or suspended users", () => {
        beforeEach(() => {
            suspendedUsersStore.set(new Set());
        });

        test("includes suspended users", () => {
            suspendedUsersStore.set(new Set(["s1", "s2"]));
            const users = get(selectedChatBlockedOrSuspendedUsersStore);
            expect(users.has("s1")).toBe(true);
            expect(users.has("s2")).toBe(true);
            suspendedUsersStore.set(new Set(["s1"]));
            expect(get(selectedChatBlockedOrSuspendedUsersStore).has("s2")).toBe(false);
        });

        test("does not publish when the resulting set is unchanged", () => {
            let publishes = 0;
            const unsub = selectedChatBlockedOrSuspendedUsersStore.subscribe(() => publishes++);
            const before = get(selectedChatBlockedOrSuspendedUsersStore);
            suspendedUsersStore.set(new Set());
            expect(publishes).toBe(1);
            expect(get(selectedChatBlockedOrSuspendedUsersStore) === before).toBe(true);
            suspendedUsersStore.set(new Set(["x"]));
            expect(publishes).toBe(2);
            expect(get(selectedChatBlockedOrSuspendedUsersStore).has("x")).toBe(true);
            unsub();
        });
    });

    describe("community state", () => {
        const communityId: CommunityIdentifier = { kind: "community", communityId: "123456" };
        beforeEach(() => {
            setRouteParams(mockContext, {
                kind: "selected_community_route",
                communityId,
                scope: { kind: "community", id: communityId },
            });
        });

        test("selected community id is set", () => {
            expect(get(selectedCommunityIdStore)).toMatchObject(communityId);

            setRouteParams(mockContext, {
                kind: "home_route",
                scope: { kind: "chats" },
            });

            expect(get(selectedCommunityIdStore)).toBeUndefined();
        });

        describe("setting community details", () => {
            beforeEach(() => {
                selectedServerCommunityStore.set(
                    new CommunityDetailsState(
                        communityId,
                        BigInt(0),
                        new Map(),
                        new Map([
                            [
                                "user_one",
                                {
                                    role: ROLE_MEMBER,
                                    userId: "user_one",
                                    displayName: "User One",
                                    lapsed: false,
                                },
                            ],
                        ]),
                        new Set(["a", "b", "c"]),
                        new Set(),
                        new Set(),
                        new Set(),
                        new Map(),
                    ),
                );
            });

            test("local map updates - remove member", () => {
                expect(selectedCommunityMembersStore.value.has("user_one")).toBe(true);
                const undo = communityLocalUpdates.removeMember(communityId, "user_one");
                expect(selectedCommunityMembersStore.value.has("user_one")).toBe(false);
                undo();
                expect(selectedCommunityMembersStore.value.has("user_one")).toBe(true);
            });

            test("local map updates - update member", () => {
                const updated: Member = {
                    role: ROLE_ADMIN,
                    userId: "user_one",
                    displayName: "Mr One",
                    lapsed: false,
                };
                expect(selectedCommunityMembersStore.value.has("user_two")).toBe(false);
                const undo = communityLocalUpdates.updateMember(communityId, "user_one", updated);
                expect(selectedCommunityMembersStore.value.get("user_one")?.displayName).toEqual(
                    "Mr One",
                );
                undo();
                expect(selectedCommunityMembersStore.value.get("user_one")?.displayName).toEqual(
                    "User One",
                );
            });

            test("local set updates", () => {
                expect(selectedCommunityBlockedUsersStore.value.has("a")).toBe(true);
                expect(selectedCommunityBlockedUsersStore.value.has("d")).toBe(false);

                // check that local updates work and are correctly merged with server state
                const undo = communityLocalUpdates.blockUser(communityId, "d");
                expect(selectedCommunityBlockedUsersStore.value.has("d")).toBe(true);

                // undo the local update
                undo();
                expect(selectedCommunityBlockedUsersStore.value.has("d")).toBe(false);

                // try unblock
                communityLocalUpdates.unblockUser(communityId, "a");
                expect(selectedCommunityBlockedUsersStore.value.has("a")).toBe(false);
            });
        });
    });

    describe("CommunityMap from list", () => {
        test("it works", () => {
            const map = CommunityMap.fromList([
                createCommunitySummary("123456", 1),
                createCommunitySummary("654321", 2),
            ]);
            expect(map.size).toEqual(2);
        });
    });

    describe("global state", () => {
        beforeEach(() => {
            serverCommunitiesStore.set(
                CommunityMap.fromList([
                    createCommunitySummary("123456", 1),
                    createCommunitySummary("654321", 2),
                ]),
            );
        });
        test("communities list", () => {
            expect(get(serverCommunitiesStore).size).toEqual(2);
        });
        test("community indexes", () => {
            const id: CommunityIdentifier = { kind: "community", communityId: "123456" };
            expect(get(communitiesStore).size).toEqual(2);
            expect(get(communitiesStore).get(id)?.membership.index).toEqual(1);
            localUpdates.updateCommunityIndex(id, 3);
            expect(get(communitiesStore).get(id)?.membership.index).toEqual(3);
        });

        test("a community frozen here shows straight away, before the sync brings it", () => {
            const id: CommunityIdentifier = { kind: "community", communityId: "123456" };
            expect(get(communitiesStore).get(id)?.frozen).toBe(false);
            const undo = localUpdates.updateCommunityFrozen(id, true);
            expect(get(communitiesStore).get(id)?.frozen).toBe(true);
            expect(get(serverCommunitiesStore).get(id)?.frozen).toBe(false);
            undo();
            expect(get(communitiesStore).get(id)?.frozen).toBe(false);
        });

        test("should get the server object if there are no updates", () => {
            const server = get(serverCommunitiesStore).get({
                kind: "community",
                communityId: "123456",
            });
            const client = get(communitiesStore).get({ kind: "community", communityId: "123456" });
            expect(client === server).toBe(true);
        });

        test("should not mutate the server object if there are local updates", () => {
            const id: CommunityIdentifier = { kind: "community", communityId: "123456" };
            localUpdates.updateCommunityDisplayName(id, "Mr. OpenChat");
            const server = get(serverCommunitiesStore).get(id);
            const client = get(communitiesStore).get(id);
            expect(client === server).toBe(false);
        });

        test("local updates only change the membership of the client copy", () => {
            const id: CommunityIdentifier = { kind: "community", communityId: "123456" };
            localUpdates.updateCommunityIndex(id, 7);
            localUpdates.updateCommunityDisplayName(id, "Mr. OpenChat");
            localUpdates.updateCommunityRulesAccepted(id, true);
            const server = get(serverCommunitiesStore).get(id);
            const client = get(communitiesStore).get(id);
            expect(client?.membership).toEqual({
                ...server?.membership,
                index: 7,
                displayName: "Mr. OpenChat",
                rulesAccepted: true,
            });
            expect(server?.membership.index).toEqual(1);
            expect(server?.membership.displayName).toBeUndefined();
            expect(server?.membership.rulesAccepted).toBe(false);
            expect(client?.membership === server?.membership).toBe(false);
            expect({ ...client, membership: undefined }).toEqual({
                ...server,
                membership: undefined,
            });
            // everything other than membership is shared with the server object
            expect(client?.channels === server?.channels).toBe(true);
        });

        test("community display name", () => {
            const id: CommunityIdentifier = { kind: "community", communityId: "123456" };
            expect(get(communitiesStore).get(id)?.membership.displayName).toBeUndefined();
            localUpdates.updateCommunityDisplayName(id, "Mr. OpenChat");
            expect(get(communitiesStore).get(id)?.membership.displayName).toEqual("Mr. OpenChat");
        });

        describe("pinned chats", () => {
            beforeEach(() => {
                chatDetailsLocalUpdates.clearAll();
                serverPinnedChatsStore.set(
                    new Map([
                        [
                            "chats",
                            [
                                { kind: "direct_chat", userId: "123456" },
                                { kind: "direct_chat", userId: "888888" },
                                { kind: "direct_chat", userId: "654321" },
                            ],
                        ],
                    ]),
                );
            });

            test("add a pinned chat", () => {
                const chatId: ChatIdentifier = { kind: "direct_chat", userId: "7777777" };
                localUpdates.pinToScope(chatId, "favourite");
                const favs = get(pinnedChatsStore).get("favourite");
                expect(favs).not.toBeUndefined();
                expect(favs?.length).toEqual(1);
                expect(favs?.[0]).toEqual(chatId);
            });

            test("added chat goes first", () => {
                const chatId: ChatIdentifier = { kind: "direct_chat", userId: "7777777" };
                localUpdates.pinToScope(chatId, "chats");
                const directs = get(pinnedChatsStore).get("chats");
                expect(directs).not.toBeUndefined();
                expect(directs?.length).toEqual(4);
                expect(directs?.[0]).toEqual(chatId);
            });

            test("remove pinned chat", () => {
                const chatId: ChatIdentifier = { kind: "direct_chat", userId: "123456" };
                localUpdates.unpinFromScope(chatId, "chats");
                const directs = get(pinnedChatsStore).get("chats");
                expect(directs).not.toBeUndefined();
                expect(directs?.length).toEqual(2);
                expect(directs?.[0]).toEqual({ kind: "direct_chat", userId: "888888" });
            });
        });
    });
});

function createCommunitySummary(id: string, index: number): CommunitySummary {
    return {
        kind: "community",
        id: { kind: "community", communityId: id },
        name: "",
        description: "",
        memberCount: 0,
        avatar: {},
        banner: {},
        gateConfig: { gate: { kind: "no_gate" }, expiry: undefined },
        public: true,
        permissions: defaultPermissions,
        historyVisible: true,
        frozen: false,
        level: "community",
        lastUpdated: BigInt(0),
        latestEventIndex: 0,
        channels: [],
        membership: {
            role: ROLE_OWNER,
            joined: BigInt(0),
            archived: false,
            pinned: [],
            index,
            displayName: undefined,
            rulesAccepted: false,
            lapsed: false,
        },
        primaryLanguage: "en",
        metrics: emptyChatMetrics(),
        userGroups: new Map(),
        localUserIndex: "",
        isInvited: false,
        verified: false,
        moderationFlags: 0,
    };
}

const defaultPermissions: CommunityPermissions = {
    changeRoles: ROLE_ADMIN,
    updateDetails: ROLE_ADMIN,
    inviteUsers: ROLE_ADMIN,
    removeMembers: ROLE_ADMIN,
    createPublicChannel: ROLE_ADMIN,
    createPrivateChannel: ROLE_ADMIN,
    manageUserGroups: ROLE_ADMIN,
};

function initialiseGlobalState() {
    OpenChat.setGlobalStateStores(
        [],
        [groupChat("123456")],
        [],
        [],
        [],
        [],
        [],
        [],
        [],
        [],
        new Set(),
        chitState(),
        [],
        { kind: "auto_wallet", minDollarValue: 100 },
        {
            readUpToTimestamp: BigInt(Date.now() - 10_000),
            latestTimestamp: BigInt(Date.now()),
            unreadCount: 10,
        },
        new Map([
            [
                "123456",
                {
                    command: {
                        chatPermissions: [],
                        messagePermissions: ["text"],
                        communityPermissions: [],
                    },
                    autonomous: undefined,
                },
            ],
        ]),
        undefined,
        new Set(),
    );
}

function groupChat(groupId: string, lastMessage?: EventWrapper<Message>): GroupChatSummary {
    return {
        id: { kind: "group_chat", groupId },
        kind: "group_chat",
        name: "group chat one",
        description: "this is the first group chat",
        historyVisible: true,
        public: false,
        frozen: false,
        permissions: {
            changeRoles: ROLE_ADMIN,
            removeMembers: ROLE_MODERATOR,
            deleteMessages: ROLE_MODERATOR,
            updateGroup: ROLE_ADMIN,
            pinMessages: ROLE_ADMIN,
            inviteUsers: ROLE_ADMIN,
            addMembers: ROLE_ADMIN,
            mentionAllMembers: ROLE_MEMBER,
            reactToMessages: ROLE_MEMBER,
            tipMessages: ROLE_MEMBER,
            startVideoCall: ROLE_MEMBER,
            messagePermissions: {
                default: ROLE_MEMBER,
                p2pSwap: ROLE_NONE,
            },
            threadPermissions: undefined,
        },
        gateConfig: { gate: { kind: "no_gate" }, expiry: undefined },
        level: "group",
        membership: {
            ...nullMembership(),
            role: ROLE_OWNER,
        },
        messagesVisibleToNonMembers: false,
        verified: false,
        lastUpdated: 1000n,
        latestMessage: lastMessage,
        latestEventIndex: lastMessage?.index ?? 0,
        latestMessageIndex: lastMessage?.event?.messageIndex ?? 0,
        metrics: emptyChatMetrics(),
        eventsTTL: undefined,
        eventsTtlLastUpdated: 0n,
        videoCallInProgress: undefined,
        minVisibleEventIndex: 0,
        minVisibleMessageIndex: 0,
        memberCount: 1000,
        subtype: undefined,
        previewed: false,
        localUserIndex: "",
        isInvited: false,
        dateLastPinned: undefined,
        dateReadPinned: undefined,
    };
}

function groupChatExpectation(id: GroupChatIdentifier, fn: (g: GroupChatSummary) => void) {
    const g = get(allChatsStore).get(id);
    if (g && g.kind === "group_chat") {
        fn(g);
    } else {
        throw new Error("Could not find expected group chat");
    }
}

function chitState() {
    return {
        streak: 10,
        maxStreak: 10,
        streakEnds: BigInt(Date.now() + 1000 * 60 * 60 * 24),
        nextDailyChitClaim: BigInt(Date.now() + 1000 * 60 * 60 * 24),
        chitBalance: 10_000,
        totalChitEarned: 50_000,
    };
}

function chatMessage(): EventWrapper<Message> {
    return {
        index: 0,
        timestamp: BigInt(Date.now()),
        expiresAt: undefined,
        event: {
            kind: "message",
            messageId: 123456n,
            messageIndex: 0,
            content: { kind: "text_content", text: "hello there" },
            sender: "user1",
            reactions: [],
            deleted: false,
            edited: false,
            forwarded: false,
            blockLevelMarkdown: false,
            tips: {},
            ogPreviews: [],
            messagePreviews: [],
        },
    };
}

describe("cryptoBalanceStore", () => {
    test("setBalance only publishes when the balance changes", () => {
        let publishes = 0;
        const unsub = cryptoBalanceStore.subscribe(() => publishes++);
        publishes = 0;
        cryptoBalanceStore.setBalance("ledger1", 100n);
        expect(publishes).toBe(1);
        cryptoBalanceStore.setBalance("ledger1", 100n);
        expect(publishes).toBe(1);
        cryptoBalanceStore.setBalance("ledger1", 200n);
        expect(publishes).toBe(2);
        expect(cryptoBalanceStore.value.get("ledger1")).toBe(200n);
        expect(cryptoBalanceStore.valueIfUpdatedRecently("ledger1")).toBe(200n);
        unsub();
    });
});

describe("getConvertedBalances", () => {
    // Two tokens in the registry with the symbol TENDY
    const TENDY_LEDGER = "kylwo-viaaa-aaaaq-aae7a-cai";
    const OTHER_TENDY_LEDGER = "iozql-7iaaa-aaaah-advvq-cai";
    const xr = new Map([
        [LEDGER_CANISTER_ICP, { toUSD: 4 }],
        [LEDGER_CANISTER_CKBTC, { toUSD: 80_000 }],
        [LEDGER_CANISTER_CKETH, { toUSD: 2_000 }],
        [TENDY_LEDGER, { toUSD: 0.08 }],
        [OTHER_TENDY_LEDGER, { toUSD: 0.3 }],
    ]);
    // 40,000 tokens with 8 decimals
    const balance = 4_000_000_000_000n;

    test("values a balance at its own ledger's rate, not that of a token with the same symbol", () => {
        expect(getConvertedBalances(xr, balance, 8, TENDY_LEDGER).dollarBalance).toBeCloseTo(3_200);
        expect(getConvertedBalances(xr, balance, 8, OTHER_TENDY_LEDGER).dollarBalance).toBeCloseTo(
            12_000,
        );
    });

    test("converts to ICP, BTC and ETH at the rates of the ICP, ckBTC and ckETH ledgers", () => {
        const converted = getConvertedBalances(xr, balance, 8, TENDY_LEDGER);

        expect(converted.icpBalance).toBeCloseTo(800);
        expect(converted.btcBalance).toBeCloseTo(0.04);
        expect(converted.ethBalance).toBeCloseTo(1.6);
    });

    test("has no value in a currency without a rate", () => {
        const withoutCkETH = new Map(xr);
        withoutCkETH.delete(LEDGER_CANISTER_CKETH);
        const converted = getConvertedBalances(withoutCkETH, balance, 8, TENDY_LEDGER);

        expect(converted.ethBalance).toBeUndefined();
        expect(converted.btcBalance).toBeCloseTo(0.04);
    });

    test("has no values for a ledger without a rate", () => {
        expect(getConvertedBalances(xr, balance, 8, "2ouva-viaaa-aaaaq-aaamq-cai")).toEqual({
            dollarBalance: undefined,
            icpBalance: undefined,
            btcBalance: undefined,
            ethBalance: undefined,
        });
    });
});

describe("walletTokenBySymbol", () => {
    // Two tokens in the registry with the symbol TENDY
    const TENDY_LEDGER = "kylwo-viaaa-aaaaq-aae7a-cai";
    const OTHER_TENDY_LEDGER = "iozql-7iaaa-aaaah-advvq-cai";

    function token(ledger: string, enabled: boolean): CryptocurrencyDetails {
        return {
            name: "Tendy",
            symbol: "TENDY",
            ledger,
            index: undefined,
            decimals: 8,
            transferFee: 10_000n,
            logo: "",
            infoUrl: "",
            transactionUrlFormat: "",
            supportedStandards: [],
            added: 0n,
            enabled,
            oneSecEnabled: false,
            evmContractAddresses: [],
            lastUpdated: 0n,
        };
    }

    function registry(...tokens: CryptocurrencyDetails[]) {
        cryptoLookup.set(new Map(tokens.map((t) => [t.ledger, t])));
    }

    afterEach(() => {
        cryptoLookup.set(new Map());
        cryptoBalanceStore.setBalance(TENDY_LEDGER, 0n);
        cryptoBalanceStore.setBalance(OTHER_TENDY_LEDGER, 0n);
    });

    test("prefers the one the user holds", () => {
        registry(token(TENDY_LEDGER, true), token(OTHER_TENDY_LEDGER, true));
        cryptoBalanceStore.setBalance(OTHER_TENDY_LEDGER, 100n);

        expect(walletTokenBySymbol("TENDY")?.ledger).toBe(OTHER_TENDY_LEDGER);
    });

    test("prefers an enabled one over a disabled one the user holds", () => {
        registry(token(TENDY_LEDGER, true), token(OTHER_TENDY_LEDGER, false));
        cryptoBalanceStore.setBalance(OTHER_TENDY_LEDGER, 100n);

        expect(walletTokenBySymbol("TENDY")?.ledger).toBe(TENDY_LEDGER);
    });

    test("takes a disabled one the user holds when none is enabled", () => {
        registry(token(TENDY_LEDGER, false), token(OTHER_TENDY_LEDGER, false));
        cryptoBalanceStore.setBalance(OTHER_TENDY_LEDGER, 100n);

        expect(walletTokenBySymbol("TENDY")?.ledger).toBe(OTHER_TENDY_LEDGER);
    });

    test("skips a disabled one the user holds none of", () => {
        registry(token(TENDY_LEDGER, false));

        expect(walletTokenBySymbol("TENDY")).toBeUndefined();
    });

    test("matches the symbol regardless of case", () => {
        registry(token(TENDY_LEDGER, true));

        expect(walletTokenBySymbol("tendy")?.ledger).toBe(TENDY_LEDGER);
    });
});

describe("unread count stores", () => {
    const msg = chatMessage();
    msg.event.messageIndex = 100;
    function channel(communityId: string, channelId: string): ChannelSummary {
        return {
            ...groupChat(channelId, msg),
            kind: "channel",
            id: { kind: "channel", communityId, channelId },
        } as unknown as ChannelSummary;
    }

    test("marking messages read in one chat only re-evaluates that chat", () => {
        const groups: GroupChatSummary[] = [];
        for (let i = 0; i < 300; i++) {
            groups.push(groupChat(`g${i}`, msg));
        }
        const communities: CommunitySummary[] = [];
        for (let c = 0; c < 20; c++) {
            const community = createCommunitySummary(`c${c}`, c);
            for (let ch = 0; ch < 40; ch++) {
                community.channels.push(channel(`c${c}`, `${c}_${ch}`));
            }
            communities.push(community);
        }
        const all: (GroupChatSummary | ChannelSummary)[] = [
            ...groups,
            ...communities.flatMap((c) => c.channels),
        ];
        withPausedStores(() => {
            for (const c of all) {
                messagesRead.syncWithServer(c.id, 0, [], undefined);
            }
            serverGroupChatsStore.set(ChatMap.fromList(all.slice(0, 300) as GroupChatSummary[]));
            serverCommunitiesStore.set(
                CommunityMap.fromList(
                    communities.map((c, i) => ({
                        ...c,
                        channels: all.slice(300 + i * 40, 340 + i * 40) as ChannelSummary[],
                    })),
                ),
            );
        });

        let publishes = 0;
        const unsub = globalUnreadCountStore.subscribe(() => publishes++);
        const before = get(globalUnreadCountStore);
        expect(before.chats).toEqual({ muted: 0, unmuted: 1100, mentions: false });

        const spy = vi.spyOn(messagesRead, "unreadMessageCount");
        const target = all[7];
        for (let i = 1; i <= 50; i++) {
            if (!messagesRead.isRead({ chatId: target.id }, i, undefined)) {
                messagesRead.markMessageRead({ chatId: target.id }, i, undefined);
            }
        }
        const evaluations = spy.mock.calls.length;
        spy.mockRestore();

        const after = get(globalUnreadCountStore);
        expect(after.chats).toEqual({ muted: 0, unmuted: 1100, mentions: false });
        // only the changed chat is re-evaluated per publish (was 50 x 1100 before the per-chat cache)
        expect(evaluations).toEqual(50);
        messagesRead.markMessageRead({ chatId: target.id }, 100, undefined);
        expect(get(globalUnreadCountStore).chats).toEqual({
            muted: 0,
            unmuted: 1099,
            mentions: false,
        });
        unsub();
        // the initial subscription and the final mark: the 50 before it left the counts as they were
        expect(publishes).toEqual(2);
    });

    test("marking a message read publishes only the counts it changes", () => {
        const group = groupChat("g1", msg);
        const community = { ...createCommunitySummary("c1", 0), channels: [channel("c1", "1")] };
        const them: DirectChatIdentifier = { kind: "direct_chat", userId: "them" };
        const direct = {
            ...group,
            kind: "direct_chat",
            id: them,
            them,
        } as unknown as DirectChatSummary;
        const channelId = community.channels[0].id;
        withPausedStores(() => {
            messagesRead.syncWithServer(group.id, 0, [], undefined);
            messagesRead.syncWithServer(channelId, 0, [], undefined);
            messagesRead.syncWithServer(them, 0, [], undefined);
            serverGroupChatsStore.set(ChatMap.fromList([group]));
            serverDirectChatsStore.set(ChatMap.fromList([direct]));
            serverCommunitiesStore.set(CommunityMap.fromList([community]));
            // the channel is the one favourite
            serverFavouritesStore.set(new ChatSet([channelId]));
        });
        const publishes = { groups: 0, direct: 0, channels: 0, favourites: 0 };
        const unsubs = [
            unreadGroupCountsStore.subscribe(() => publishes.groups++),
            unreadDirectCountsStore.subscribe(() => publishes.direct++),
            unreadCommunityChannelCountsStore.subscribe(() => publishes.channels++),
            unreadFavouriteCountsStore.subscribe(() => publishes.favourites++),
        ];
        const channelCounts = get(unreadCommunityChannelCountsStore);
        expect(publishes).toEqual({ groups: 1, direct: 1, channels: 1, favourites: 1 });
        expect(get(unreadFavouriteCountsStore).chats.unmuted).toBe(1);

        // not the latest message, so the group still has one unread chat
        messagesRead.markMessageRead({ chatId: group.id }, 50, undefined);
        expect(publishes).toEqual({ groups: 1, direct: 1, channels: 1, favourites: 1 });

        messagesRead.markMessageRead({ chatId: group.id }, 100, undefined);
        expect(publishes).toEqual({ groups: 2, direct: 1, channels: 1, favourites: 1 });
        expect(get(unreadGroupCountsStore).chats.unmuted).toBe(0);
        expect(get(unreadCommunityChannelCountsStore)).toBe(channelCounts);

        // each of the others publishes when a chat of its own is read
        messagesRead.markMessageRead({ chatId: channelId }, 100, undefined);
        expect(publishes).toEqual({ groups: 2, direct: 1, channels: 2, favourites: 2 });
        expect(get(unreadCommunityChannelCountsStore).get(community.id)?.chats.unmuted).toBe(0);
        expect(get(unreadFavouriteCountsStore).chats.unmuted).toBe(0);

        messagesRead.markMessageRead({ chatId: them }, 100, undefined);
        expect(publishes).toEqual({ groups: 2, direct: 2, channels: 2, favourites: 2 });
        expect(get(unreadDirectCountsStore).chats.unmuted).toBe(0);
        unsubs.forEach((u) => u());
        withPausedStores(() => {
            serverDirectChatsStore.set(new ChatMap());
            serverFavouritesStore.set(new ChatSet());
        });
    });
});

describe("the chat stores publish only what has changed", () => {
    const g1: GroupChatIdentifier = { kind: "group_chat", groupId: "g1" };
    const g2: GroupChatIdentifier = { kind: "group_chat", groupId: "g2" };
    const thumbsUp = { reaction: "👍", kind: "add", userId: "me" } as const;

    function message(messageId: bigint, index: number): EventWrapper<Message> {
        const m = chatMessage();
        return { ...m, index, event: { ...m.event, messageId, messageIndex: index } };
    }

    // How many times each store publishes from here on
    function countPublishes() {
        const counts = { allChats: 0, chatSummaries: 0, chatSummariesList: 0 };
        const unsubs = [
            allChatsStore.subscribe(() => counts.allChats++),
            chatSummariesStore.subscribe(() => counts.chatSummaries++),
            chatSummariesListStore.subscribe(() => counts.chatSummariesList++),
        ];
        // each was given its value as it subscribed
        counts.allChats = counts.chatSummaries = counts.chatSummariesList = 0;
        return { counts, stop: () => unsubs.forEach((u) => u()) };
    }

    beforeEach(() => {
        localUpdates.clearAll();
        setRouteParams(mockContext, { kind: "home_route", scope: { kind: "chats" } });
        withPausedStores(() => {
            serverGroupChatsStore.set(
                ChatMap.fromList([
                    groupChat("g1", message(1n, 10)),
                    groupChat("g2", message(2n, 20)),
                ]),
            );
            serverCommunitiesStore.set(new CommunityMap());
        });
    });

    // any reaction, edit or deletion anywhere runs allChatsStore again, as does its undo timer
    test("a local change to a message that isn't a chat's latest publishes none of them", () => {
        const publishes = countPublishes();
        const [chats, list] = [get(allChatsStore), get(chatSummariesListStore)];

        const undo = localUpdates.markReaction(999n, thumbsUp);
        undo();

        expect(publishes.counts).toEqual({ allChats: 0, chatSummaries: 0, chatSummariesList: 0 });
        expect(get(allChatsStore)).toBe(chats);
        expect(get(chatSummariesListStore)).toBe(list);
        publishes.stop();
    });

    test("a local change to a chat's latest message publishes them once, and not again while the chat says the same", () => {
        const publishes = countPublishes();
        const before = get(allChatsStore);

        localUpdates.markReaction(1n, thumbsUp);

        const changed = get(allChatsStore).get(g1);
        expect(publishes.counts).toEqual({ allChats: 1, chatSummaries: 1, chatSummariesList: 1 });
        expect(changed).not.toBe(before.get(g1));
        expect(changed?.latestMessage?.event.reactions).toHaveLength(1);
        expect(get(allChatsStore).get(g2)).toBe(before.get(g2));

        // g1 is built again each time, its reaction still to apply, and says what it said
        localUpdates.markReaction(999n, thumbsUp);

        expect(publishes.counts).toEqual({ allChats: 1, chatSummaries: 1, chatSummariesList: 1 });
        expect(get(allChatsStore).get(g1)).toBe(changed);
        publishes.stop();
    });

    test("undoing the local change to a chat's latest message gives back the server's chat", () => {
        const undo = localUpdates.markReaction(1n, thumbsUp);
        expect(get(allChatsStore).get(g1)).not.toBe(get(allServerChatsStore).get(g1));

        undo();

        expect(get(allChatsStore).get(g1)).toBe(get(allServerChatsStore).get(g1));
    });

    // #11370: the chat with the reaction applied is built from the server's, and was given the
    // server's own sets of who reacted. So the reaction was written into the server's chat, the
    // two said the same, nothing was published, and undoing it left the server's chat changed.
    test("a local reaction with an emoji someone else has used leaves the server's chat as it was", () => {
        const reacted = message(1n, 10);
        reacted.event.reactions = [{ reaction: "👍", userIds: new Set(["them"]) }];
        serverGroupChatsStore.update((map) => map.set(g1, groupChat("g1", reacted)));
        const publishes = countPublishes();
        const whoReacted = (chats: typeof allChatsStore | typeof allServerChatsStore) => [
            ...(get(chats).get(g1)?.latestMessage?.event.reactions[0]?.userIds ?? []),
        ];

        const undo = localUpdates.markReaction(1n, thumbsUp);

        expect(publishes.counts).toEqual({ allChats: 1, chatSummaries: 1, chatSummariesList: 1 });
        expect(whoReacted(allChatsStore)).toEqual(["them", "me"]);
        expect(whoReacted(allServerChatsStore)).toEqual(["them"]);

        undo();

        expect(whoReacted(allChatsStore)).toEqual(["them"]);
        expect(whoReacted(allServerChatsStore)).toEqual(["them"]);
        expect(get(allChatsStore).get(g1)).toBe(get(allServerChatsStore).get(g1));
        publishes.stop();
    });

    test("a chat replaced by the server publishes them, and leaves the other chats the objects they were", () => {
        const publishes = countPublishes();
        const before = get(allChatsStore);

        serverGroupChatsStore.update((map) => map.set(g2, groupChat("g2", message(3n, 30))));

        expect(publishes.counts).toEqual({ allChats: 1, chatSummaries: 1, chatSummariesList: 1 });
        expect(get(allChatsStore).get(g2)?.latestMessage?.event.messageId).toBe(3n);
        expect(get(allChatsStore).get(g1)).toBe(before.get(g1));
        publishes.stop();
    });

    // An edit, deletion or reaction in a thread changes the chat but nothing the chat says of its
    // threads, and the thread lists load their previews again on this store publishing
    test("the followed threads are published again when a chat in the scope changes, though they are as they were", () => {
        const thread = {
            threadRootMessageIndex: 5,
            lastUpdated: 100n,
            latestEventIndex: 3,
            latestMessageIndex: 2,
        };
        const withThread = (latest: EventWrapper<Message>) => {
            const chat = groupChat("g1", latest);
            return { ...chat, membership: { ...chat.membership, latestThreads: [thread] } };
        };
        serverGroupChatsStore.update((map) => map.set(g1, withThread(message(1n, 10))));
        const publishes = { threads: 0, followed: 0 };
        const unsubs = [
            threadsByChatStore.subscribe(() => publishes.threads++),
            threadsFollowedByMeStore.subscribe(() => publishes.followed++),
        ];
        expect(get(threadsByChatStore).get(g1)).toEqual([thread]);

        serverGroupChatsStore.update((map) => map.set(g1, withThread(message(1n, 11))));

        expect(get(threadsByChatStore).get(g1)).toEqual([thread]);
        // which threads are followed is read for its value alone, and that hasn't changed
        expect(publishes).toEqual({ threads: 2, followed: 1 });

        // another thread followed is a change to it
        const another = { ...thread, threadRootMessageIndex: 7 };
        serverGroupChatsStore.update((map) => {
            const chat = withThread(message(1n, 11));
            chat.membership.latestThreads = [thread, another];
            return map.set(g1, chat);
        });

        expect(publishes).toEqual({ threads: 3, followed: 2 });
        expect(get(threadsFollowedByMeStore).get(g1)).toEqual(new Set([5, 7]));
        unsubs.forEach((u) => u());
    });

    test("a change to a chat outside the scope on screen leaves the scope's chats as they were", () => {
        const channel = (latest: EventWrapper<Message>) =>
            ({
                ...groupChat("1", latest),
                kind: "channel",
                id: { kind: "channel", communityId: "c1", channelId: 1 },
            }) as unknown as ChannelSummary;
        const community = (latest: EventWrapper<Message>) =>
            CommunityMap.fromList([
                { ...createCommunitySummary("c1", 0), channels: [channel(latest)] },
            ]);
        serverCommunitiesStore.set(community(message(4n, 40)));
        const publishes = countPublishes();
        const list = get(chatSummariesListStore);

        serverCommunitiesStore.set(community(message(5n, 50)));

        expect(publishes.counts).toEqual({ allChats: 1, chatSummaries: 0, chatSummariesList: 0 });
        expect(get(chatSummariesListStore)).toBe(list);
        publishes.stop();
    });
});

describe("a DM's read receipts", () => {
    const them: DirectChatIdentifier = { kind: "direct_chat", userId: "them" };

    function dm(readByThemUpTo: number | undefined): DirectChatSummary {
        return {
            kind: "direct_chat",
            id: them,
            them,
            readByThemUpTo,
            dateCreated: 0n,
            lastUpdated: 0n,
            latestMessage: undefined,
            latestEventIndex: 0,
            latestMessageIndex: 0,
            metrics: emptyChatMetrics(),
            membership: { ...nullMembership(), role: ROLE_OWNER },
            eventsTTL: undefined,
            eventsTtlLastUpdated: 0n,
        };
    }

    function applyDirectChat(chat: DirectChatSummary) {
        OpenChat.setGlobalStateStores(
            [chat],
            [],
            [],
            [],
            [],
            [],
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
        );
    }

    beforeEach(() => {
        setRouteParams(mockContext, {
            kind: "global_chat_selected_route",
            chatId: them,
            chatType: "direct_chat",
            open: false,
            scope: { kind: "chats" },
        });
        setSelectedChat();
        selectedChatFor(them)?.updateEvents(() => [chatMessage()]);
        unconfirmedReadByThem.clear();
    });

    test("invariant 2: once readByThemUpTo covers a message, its id leaves unconfirmedReadByThem", () => {
        const { messageId, messageIndex } = chatMessage().event;
        unconfirmedReadByThem.add(messageId, { chatId: them, messageIndex });

        applyDirectChat(dm(undefined));
        expect(unconfirmedReadByThem.value.has(messageId)).toBe(true);

        applyDirectChat(dm(messageIndex));
        expect(unconfirmedReadByThem.value.has(messageId)).toBe(false);
    });

    test("invariant 2: a DM that isn't selected drops its confirmed receipts too", () => {
        const other: DirectChatIdentifier = { kind: "direct_chat", userId: "other" };
        unconfirmedReadByThem.add(999n, { chatId: other, messageIndex: 7 });

        applyDirectChat({ ...dm(7), id: other, them: other });
        expect(unconfirmedReadByThem.value.has(999n)).toBe(false);
    });
});

describe("a DM's composer follows the other user's suspension", () => {
    const them: DirectChatIdentifier = { kind: "direct_chat", userId: "suspendee" };

    function recipient(userId: string): UserSummary {
        return {
            kind: "user",
            userId,
            username: userId,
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
        };
    }

    beforeEach(() => {
        allUsersStore.set(new Map());
        suspendedUsersStore.set(new Set());
        userStore.addMany([recipient("suspendee"), recipient("someone_else")]);
        OpenChat.setGlobalStateStores(
            [
                {
                    kind: "direct_chat",
                    id: them,
                    them,
                    readByThemUpTo: undefined,
                    dateCreated: 0n,
                    lastUpdated: 0n,
                    latestMessage: undefined,
                    latestEventIndex: 0,
                    latestMessageIndex: 0,
                    metrics: emptyChatMetrics(),
                    membership: { ...nullMembership(), role: ROLE_OWNER },
                    eventsTTL: undefined,
                    eventsTtlLastUpdated: 0n,
                },
            ],
            [],
            [],
            [],
            [],
            [],
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
        );
        setRouteParams(mockContext, {
            kind: "global_chat_selected_route",
            chatId: them,
            chatType: "direct_chat",
            open: false,
            scope: { kind: "chats" },
        });
        setSelectedChat();
    });

    test("suspending them stops the selected chat's sending, and un-suspending brings it back", () => {
        // held open, as the composer holds it, so it doesn't just recompute on each read
        let canSend = false;
        const unsub = messagePermissionsForSelectedChatStore.subscribe(
            (permitted) => (canSend = permitted.has("text")),
        );
        expect(canSend).toBe(true);

        userStore.userSuspended("suspendee", true);
        expect(canSend).toBe(false);

        userStore.userSuspended("suspendee", false);
        expect(canSend).toBe(true);
        unsub();
    });

    test("a change to some other user doesn't republish the selected chat's permissions", () => {
        let publishes = 0;
        const unsub = messagePermissionsForSelectedChatStore.subscribe(() => publishes++);
        userStore.userSuspended("someone_else", true);
        userStore.addUser({ ...recipient("newcomer"), displayName: "New" });
        expect(publishes).toBe(1);
        unsub();
    });

    test("setting the current user again doesn't republish the selected chat's permissions", () => {
        let publishes = 0;
        const unsub = messagePermissionsForSelectedChatStore.subscribe(() => publishes++);
        const unsubThread = threadPermissionsForSelectedChatStore.subscribe(() => publishes++);
        currentUserStore.set({ ...currentUserStore.value });
        expect(publishes).toBe(2);
        // what may be sent changing still publishes
        userStore.userSuspended("suspendee", true);
        expect(publishes).toBe(3);
        unsub();
        unsubThread();
    });
});
