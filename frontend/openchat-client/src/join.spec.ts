import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from "vitest";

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
    ChatMap,
    CommunityMap,
    ROLE_MEMBER,
    ROLE_NONE,
    Stream,
    subscribe,
    ANON_USER_ID,
    anonymousUser,
    type AccessGate,
    type ChannelSummary,
    type CommunitySummary,
    type GroupChatSummary,
    type WorkerRequest,
} from "@shared";
import type { OpenChatConfig } from "./config";
import { OpenChat } from "./openchat";
import {
    chatSummariesStore,
    chatsInitialisedStore,
    chatsLoadedForUserStore,
    communitiesStore,
    currentUserStore,
    identityStateStore,
    routeStore,
    selectedChatSummaryStore,
    serverCommunitiesStore,
    serverEventsStore,
    serverGroupChatsStore,
} from "./state";
import { communityPreviewOriginStore } from "./stores/previewOrigin";
import { localUpdates } from "./state/localUpdates";
import { startChatVisit } from "./state/selectedChat";
import { paymentGateSplit } from "./utils/accessGates";
import { isPreviewingCommunity } from "./utils/community";
import { postLoginJoin } from "./utils/join";
import { MiniAppService } from "./utils/miniAppService";
import { WorkerAgent } from "./workerAgent";

class FakeWorker {
    onmessage: ((ev: MessageEvent) => void) | undefined;
    postMessage() {}
    addEventListener() {}
}

const chatId = { kind: "group_chat" as const, groupId: "bbbbb-bb" };
const communityId = { kind: "community" as const, communityId: "ccccc-cc" };
const ledger = "ryjl3-tyaaa-aaaaa-aaaba-cai";
const paymentGate: AccessGate = {
    kind: "payment_gate",
    ledgerCanister: ledger,
    amount: 100_000n,
    fee: 10_000n,
};

function group(
    role: typeof ROLE_MEMBER | typeof ROLE_NONE,
    gate: AccessGate = { kind: "no_gate" },
): GroupChatSummary {
    return {
        kind: "group_chat",
        id: chatId,
        name: "g",
        level: "group",
        public: true,
        membership: { role, archived: false, lapsed: false },
        gateConfig: { gate, expiry: undefined },
        isInvited: false,
    } as unknown as GroupChatSummary;
}

function community(
    role: typeof ROLE_MEMBER | typeof ROLE_NONE,
    gate: AccessGate = { kind: "no_gate" },
): CommunitySummary {
    return {
        kind: "community",
        id: communityId,
        name: "c",
        level: "community",
        membership: { role, archived: false, lapsed: false },
        gateConfig: { gate, expiry: undefined },
        isInvited: false,
        channels: [],
    } as unknown as CommunitySummary;
}

function config(): OpenChatConfig {
    return {
        mobileLayout: "v1",
        websiteVersion: "test",
        logger: { error: vi.fn(), debug: vi.fn(), warn: vi.fn(), log: vi.fn() },
        proposalBotCanister: "aaaaa-aa",
    } as unknown as OpenChatConfig;
}

describe("joining a group or community", () => {
    let client: OpenChat;
    let sent: WorkerRequest[];

    function joinRequests() {
        return sent.filter((r) => r.kind === "joinGroup" || r.kind === "joinCommunity");
    }

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        client = new OpenChat(config());
        sent = [];
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
            sent.push(req);
            switch (req.kind) {
                case "joinGroup":
                case "joinCommunity":
                case "approveAccessGatePayment":
                    return Promise.resolve({ kind: "error", code: 0 });
                default:
                    return new Promise(() => {});
            }
        }) as never);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        currentUserStore.set(anonymousUser());
        serverGroupChatsStore.set(new ChatMap<GroupChatSummary>());
        serverCommunitiesStore.set(new CommunityMap<CommunitySummary>());
        identityStateStore.set({ kind: "loading_user", registering: false });
    });

    // Invariant 1: an anonymous user's join never calls the backend; it is recorded for after login
    test("an anonymous user's join is recorded for after login, not sent", async () => {
        currentUserStore.set(anonymousUser());
        const g = group(ROLE_NONE);

        expect(await client.joinGroup(g)).toEqual({ kind: "skipped" });

        expect(sent).toEqual([]);
        const state = identityStateStore.value;
        expect(state.postLogin).toEqual({ kind: "join_group", group: g });
        expect(postLoginJoin(state, true)).toBeUndefined();
        expect(postLoginJoin({ ...state, kind: "logged_in" }, false)).toBeUndefined();
        expect(postLoginJoin({ ...state, kind: "logged_in" }, true)).toEqual(state.postLogin);
    });

    // Invariant 1: an anonymous user's join never calls the backend; it is recorded for after login
    test("an anonymous user's community join is recorded for after login, not sent", async () => {
        currentUserStore.set(anonymousUser());
        const c = community(ROLE_NONE);

        expect(await client.joinCommunity(c)).toEqual({ kind: "skipped" });

        expect(sent).toEqual([]);
        const state = identityStateStore.value;
        expect(state.postLogin).toEqual({ kind: "join_community", community: c });
        expect(postLoginJoin({ ...state, kind: "logged_in" }, false)).toBeUndefined();
        expect(postLoginJoin({ ...state, kind: "logged_in" }, true)).toEqual(state.postLogin);
    });

    // Invariant 2: no join request for a group the user is already a non-lapsed member of
    test("a member's join is not sent", async () => {
        const g = group(ROLE_MEMBER);
        serverGroupChatsStore.set(new ChatMap<GroupChatSummary>().set(g.id, g));

        expect(await client.joinGroup(g)).toEqual({ kind: "skipped" });

        expect(joinRequests()).toEqual([]);
    });

    // "Agree and join": a member's join is skipped, so there are no rules to agree to first
    test("a member isn't asked to agree to the rules before a join", async () => {
        const g = group(ROLE_MEMBER);
        serverGroupChatsStore.set(new ChatMap<GroupChatSummary>().set(g.id, g));
        serverCommunitiesStore.set(CommunityMap.fromList([community(ROLE_MEMBER)]));

        expect(await client.rulesToAcceptBeforeJoining(g)).toBeUndefined();
        expect(await client.rulesToAcceptBeforeJoining(community(ROLE_NONE))).toBeUndefined();
        expect(sent.filter((r) => r.kind === "getRulesBeforeJoining")).toEqual([]);
    });

    test("a non-member is asked to agree to the rules the group has enabled", async () => {
        const g = group(ROLE_NONE);
        vi.mocked(WorkerAgent.prototype.send).mockImplementation(((req: WorkerRequest) => {
            sent.push(req);
            return req.kind === "getRulesBeforeJoining"
                ? Promise.resolve({ kind: "success", text: "be nice" })
                : new Promise(() => {});
        }) as never);

        expect(await client.rulesToAcceptBeforeJoining(g)).toEqual({
            chat: { name: g.name, text: "be nice" },
            community: undefined,
        });
    });

    // Invariant 2: a lapsed member is not a member, whichever chat list is showing
    test("a lapsed member's join is sent", async () => {
        const g = group(ROLE_MEMBER);
        g.membership.lapsed = true;
        serverGroupChatsStore.set(new ChatMap<GroupChatSummary>().set(g.id, g));

        await client.joinGroup(g);

        expect(joinRequests()).toHaveLength(1);
    });

    // Invariant 3: gates needing evaluation are evaluated before any join request
    test("a gate that needs evaluating stops the join before anything is sent", async () => {
        const g = group(ROLE_NONE, paymentGate);

        const outcome = await client.joinGroup(g);

        expect(outcome.kind).toBe("needs_gate_evaluation");
        expect(sent).toEqual([]);
    });

    // Invariant 3: the join sends exactly the payment approvals the user produced
    test("the payment the user approved is the one sent", async () => {
        const g = group(ROLE_NONE, paymentGate);
        vi.mocked(WorkerAgent.prototype.send).mockImplementation(((req: WorkerRequest) => {
            sent.push(req);
            return Promise.resolve({ kind: "success" });
        }) as never);

        await client.joinGroup(g, {
            credentials: [],
            paymentApprovals: new Map([[ledger, { amount: 100_000n, approvalFee: 10_000n }]]),
            compositeGateIndex: 1,
        });

        expect(sent.map((r) => r.kind)).toEqual(["approveAccessGatePayment", "joinGroup"]);
        expect(sent[0]).toMatchObject({ ledger, canisterId: chatId.groupId, amount: 90_000n });
        expect(sent[1]).toMatchObject({ compositeGateIndex: 1 });
    });

    // an approval made for a join that then failed stands for a few minutes: trying again doesn't
    // approve the payment (and pay the approval fee) again, until it's about to expire
    test("trying a failed join again doesn't approve its payment again while the approval stands", async () => {
        const g = group(ROLE_NONE, paymentGate);
        vi.mocked(WorkerAgent.prototype.send).mockImplementation(((req: WorkerRequest) => {
            sent.push(req);
            return Promise.resolve(
                req.kind === "joinGroup" ? { kind: "error", code: 0 } : { kind: "success" },
            );
        }) as never);
        const gateCheck = {
            credentials: [],
            paymentApprovals: new Map([[ledger, { amount: 100_000n, approvalFee: 10_000n }]]),
            compositeGateIndex: undefined,
        };
        const kinds = () => sent.splice(0).map((r) => r.kind);

        expect((await client.joinGroup(g, gateCheck)).kind).toBe("failed");
        expect(kinds()).toEqual(["approveAccessGatePayment", "joinGroup"]);
        await client.joinGroup(g, gateCheck);
        expect(kinds()).toEqual(["joinGroup"]);

        // four and a half minutes on, too little is left for the join: approved again
        const now = Date.now();
        vi.spyOn(Date, "now").mockReturnValue(now + 4.5 * 60_000);
        await client.joinGroup(g, gateCheck);
        expect(kinds()).toEqual(["approveAccessGatePayment", "joinGroup"]);
    });

    // #11126: a channel's join that got the user into only its community spent the approval for
    // the community's gate, so it no longer stands: trying again approves again. Going back no
    // longer leads to where the community's preview was opened from
    test("a channel's join that gets the user into only its community uses the community's approvals", async () => {
        const c = {
            ...group(ROLE_NONE, paymentGate),
            kind: "channel",
            id: { kind: "channel", communityId: communityId.communityId, channelId: 1 },
            level: "channel",
        } as unknown as ChannelSummary;
        vi.mocked(WorkerAgent.prototype.send).mockImplementation(((req: WorkerRequest) => {
            sent.push(req);
            switch (req.kind) {
                case "approveAccessGatePayment":
                    return Promise.resolve({ kind: "success" });
                case "joinGroup":
                    return Promise.resolve({
                        kind: "joined_community_not_channel",
                        community: community(ROLE_MEMBER),
                        channelFailure: { kind: "gate_check_failed", reason: "not_diamond" },
                    });
                default:
                    return new Promise(() => {});
            }
        }) as never);
        const gateCheck = {
            credentials: [],
            paymentApprovals: new Map([[ledger, { amount: 100_000n, approvalFee: 10_000n }]]),
            compositeGateIndex: undefined,
        };
        const kinds = () =>
            sent
                .splice(0)
                .map((r) => r.kind)
                .filter((k) => k === "approveAccessGatePayment" || k === "joinGroup");
        client.setCommunityPreviewOrigin(communityId.communityId, "/communities?q=cats");

        try {
            expect((await client.joinGroup(c, gateCheck)).kind).toBe("gate_check_failed");
            expect(kinds()).toEqual(["approveAccessGatePayment", "joinGroup"]);
            expect(communityPreviewOriginStore.value).toBeUndefined();

            await client.joinGroup(c, gateCheck);
            expect(kinds()).toEqual(["approveAccessGatePayment", "joinGroup"]);
        } finally {
            localUpdates.clearAll();
        }
    });

    // an approval replaces the allowance on its ledger: after approving another amount (another
    // branch of an "any" gate, the community alone), the first one doesn't stand any more
    test("an approval of another amount on the same ledger replaces the one standing", async () => {
        const g = group(ROLE_NONE, paymentGate);
        vi.mocked(WorkerAgent.prototype.send).mockImplementation(((req: WorkerRequest) => {
            sent.push(req);
            return Promise.resolve(
                req.kind === "joinGroup" ? { kind: "error", code: 0 } : { kind: "success" },
            );
        }) as never);
        const paying = (amount: bigint) => ({
            credentials: [],
            paymentApprovals: new Map([[ledger, { amount, approvalFee: 10_000n }]]),
            compositeGateIndex: undefined,
        });
        const approved = () =>
            sent
                .splice(0)
                .flatMap((r) => (r.kind === "approveAccessGatePayment" ? [r.amount] : []));

        await client.joinGroup(g, paying(150_000n));
        await client.joinGroup(g, paying(100_000n));
        expect(approved()).toEqual([140_000n, 90_000n]);

        // 150 isn't allowed any more: approved again
        await client.joinGroup(g, paying(150_000n));
        expect(approved()).toEqual([140_000n]);
    });

    // an approval that fails without saying what the ledger did (a timeout, a dropped connection)
    // may have replaced the allowance: what stood before isn't trusted any more
    test("an approval whose outcome isn't known leaves nothing standing", async () => {
        const g = group(ROLE_NONE, paymentGate);
        let approvalTimesOut = false;
        vi.mocked(WorkerAgent.prototype.send).mockImplementation(((req: WorkerRequest) => {
            sent.push(req);
            if (req.kind === "approveAccessGatePayment" && approvalTimesOut) {
                return Promise.reject(new Error("timed out"));
            }
            return Promise.resolve(
                req.kind === "joinGroup" ? { kind: "error", code: 0 } : { kind: "success" },
            );
        }) as never);
        const paying = (amount: bigint) => ({
            credentials: [],
            paymentApprovals: new Map([[ledger, { amount, approvalFee: 10_000n }]]),
            compositeGateIndex: undefined,
        });
        const approved = () =>
            sent
                .splice(0)
                .flatMap((r) => (r.kind === "approveAccessGatePayment" ? [r.amount] : []));

        await client.joinGroup(g, paying(150_000n));
        approvalTimesOut = true;
        await client.joinGroup(g, paying(100_000n));
        expect(approved()).toEqual([140_000n, 90_000n]);

        approvalTimesOut = false;
        await client.joinGroup(g, paying(150_000n));
        expect(approved()).toEqual([140_000n]);
    });

    // Invariant 2: no join request for a community the user is already a non-lapsed member of
    test("a community member's join is not sent", async () => {
        // the join replayed after login carries the community as it was before login
        serverCommunitiesStore.set(CommunityMap.fromList([community(ROLE_MEMBER)]));

        expect(await client.joinCommunity(community(ROLE_NONE))).toEqual({ kind: "skipped" });

        expect(joinRequests()).toEqual([]);
    });

    // Invariant 2: a lapsed member is not a member
    test("a lapsed community member's join is sent", async () => {
        const c = community(ROLE_MEMBER);
        c.membership.lapsed = true;
        serverCommunitiesStore.set(CommunityMap.fromList([c]));

        await client.joinCommunity(c);

        expect(joinRequests()).toHaveLength(1);
    });

    // Invariant 3: gates needing evaluation are evaluated before any join request
    test("a community gate that needs evaluating stops the join before anything is sent", async () => {
        const outcome = await client.joinCommunity(community(ROLE_NONE, paymentGate));

        expect(outcome.kind).toBe("needs_gate_evaluation");
        expect(sent).toEqual([]);
    });

    // Invariant 3: the join sends exactly the payment approvals the user produced
    test("the community payment the user approved is the one sent", async () => {
        vi.mocked(WorkerAgent.prototype.send).mockImplementation(((req: WorkerRequest) => {
            sent.push(req);
            return Promise.resolve({ kind: "success" });
        }) as never);

        await client.joinCommunity(community(ROLE_NONE, paymentGate), {
            credentials: [],
            paymentApprovals: new Map([[ledger, { amount: 100_000n, approvalFee: 10_000n }]]),
            compositeGateIndex: 1,
        });

        expect(sent.map((r) => r.kind)).toEqual(["approveAccessGatePayment", "joinCommunity"]);
        expect(sent[0]).toMatchObject({
            ledger,
            canisterId: communityId.communityId,
            amount: 90_000n,
        });
        expect(sent[1]).toMatchObject({ compositeGateIndex: 1 });
    });

    test("a failed community join carries a message to show", async () => {
        const outcome = await client.joinCommunity(community(ROLE_NONE));

        expect(outcome).toMatchObject({
            kind: "failed",
            message: { key: "communities.errors.joinFailed" },
        });
        expect(joinRequests()).toHaveLength(1);
    });

    // Invariant 4: a gate check the client can't explain still tells the user the join failed
    test("a failed gate check with no gates the client knows of carries a message", async () => {
        vi.mocked(WorkerAgent.prototype.send).mockImplementation(((req: WorkerRequest) => {
            sent.push(req);
            return Promise.resolve({ kind: "gate_check_failed" });
        }) as never);

        expect(await client.joinGroup(group(ROLE_NONE))).toMatchObject({ kind: "failed" });
        expect(await client.joinCommunity(community(ROLE_NONE))).toMatchObject({
            kind: "failed",
        });
    });

    test("a failed join carries a message to show", async () => {
        const outcome = await client.joinGroup(group(ROLE_NONE));

        expect(outcome).toMatchObject({ kind: "failed", message: { key: "joinGroupFailed" } });
        expect(joinRequests()).toHaveLength(1);
    });

    // 8b invariant 1: a guest's Join sends no join request, and after sign-in the recorded join is
    // sent exactly once, in every tree
    test("a guest's join is handed out once, after sign-in and once their chats have loaded", async () => {
        currentUserStore.set(anonymousUser());
        const g = group(ROLE_NONE);
        await client.joinGroup(g);
        expect(sent).toEqual([]);
        chatsLoadedForUserStore.set(ANON_USER_ID);

        expect(client.takePostLoginJoin()).toBeUndefined();
        identityStateStore.update((s) => ({ ...s, kind: "logged_in" }));
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        expect(client.takePostLoginJoin()).toBeUndefined();

        // the anonymous session's chats, standing in after a sign-up, don't count
        chatsInitialisedStore.set(true);
        expect(client.takePostLoginJoin()).toBeUndefined();

        chatsLoadedForUserStore.set("me");
        expect(client.takePostLoginJoin()).toEqual({ kind: "join_group", group: g });
        expect(client.takePostLoginJoin()).toBeUndefined();
        expect(identityStateStore.value.postLogin).toBeUndefined();
        chatsInitialisedStore.set(false);
        chatsLoadedForUserStore.set(undefined);
    });
});

describe("cancelling a preview", () => {
    let client: OpenChat;
    let sent: WorkerRequest[];
    let removedCommunity: MockInstance<OpenChat["removeCommunity"]>;
    let removedChat: MockInstance<OpenChat["removePreviewedChat"]>;

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        client = new OpenChat(config());
        sent = [];
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
            sent.push(req);
            return Promise.resolve({ kind: "success" });
        }) as never);
        // the local removals would outlive the test
        removedCommunity = vi.spyOn(client, "removeCommunity").mockImplementation(() => {});
        removedChat = vi.spyOn(client, "removePreviewedChat").mockImplementation(() => {});
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        currentUserStore.set(anonymousUser());
        serverGroupChatsStore.set(new ChatMap<GroupChatSummary>());
        serverCommunitiesStore.set(new CommunityMap<CommunitySummary>());
        communityPreviewOriginStore.set(undefined);
    });

    // 8b invariant 7: cancelling a private group's preview declines the invitation
    test("cancelling a private group's preview declines the invitation", () => {
        const g = { ...group(ROLE_NONE), public: false };
        serverGroupChatsStore.set(new ChatMap<GroupChatSummary>().set(g.id, g));

        client.cancelPreview(g.id);

        expect(sent).toMatchObject([{ kind: "declineInvitation", chatId: g.id }]);
        expect(removedChat).toHaveBeenCalledWith(g.id);
    });

    test("cancelling a public group's preview declines nothing", () => {
        const g = group(ROLE_NONE);
        serverGroupChatsStore.set(new ChatMap<GroupChatSummary>().set(g.id, g));

        client.cancelPreview(g.id);

        expect(sent).toEqual([]);
    });

    // cancelling a community preview entered from Explore goes back there, once; otherwise to the
    // default scope
    test("cancelling a community preview goes back where it was opened from", () => {
        const c = community(ROLE_NONE);
        serverCommunitiesStore.set(CommunityMap.fromList([c]));
        const scope = client.cancelPreview({ kind: "community", communityId: "other" });

        client.setCommunityPreviewOrigin(communityId.communityId, "/communities?q=cats");
        expect(client.cancelPreview(communityId)).toBe("/communities?q=cats");
        expect(removedCommunity).toHaveBeenCalledWith(communityId);

        serverCommunitiesStore.set(CommunityMap.fromList([c]));
        expect(client.cancelPreview(communityId)).toBe(scope);
    });

    test("a previewed community's origin isn't another community's", () => {
        serverCommunitiesStore.set(CommunityMap.fromList([community(ROLE_NONE)]));
        const scope = client.cancelPreview({ kind: "community", communityId: "other" });

        client.setCommunityPreviewOrigin("other", "/communities");
        expect(client.cancelPreview(communityId)).toBe(scope);
    });

    // leaving the community another way (the selected community changing), or joining it, ends
    // its preview: a later preview of it doesn't go back to the old search
    test("a community left or joined no longer goes back where its preview was opened from", async () => {
        serverCommunitiesStore.set(CommunityMap.fromList([community(ROLE_NONE)]));

        client.setCommunityPreviewOrigin(communityId.communityId, "/communities?q=cats");
        client.removeCommunityIfPreviewing({ kind: "community", communityId: "other" });
        expect(communityPreviewOriginStore.value?.communityId).toBe(communityId.communityId);
        client.removeCommunityIfPreviewing(communityId);
        expect(communityPreviewOriginStore.value).toBeUndefined();

        vi.mocked(WorkerAgent.prototype.send).mockImplementation(((req: WorkerRequest) =>
            Promise.resolve(
                req.kind === "joinCommunity"
                    ? { kind: "success", community: { ...community(ROLE_MEMBER), channels: [] } }
                    : { kind: "success" },
            )) as never);
        vi.spyOn(localUpdates, "addCommunity").mockImplementation(() => {});
        client.setCommunityPreviewOrigin(communityId.communityId, "/communities?q=cats");
        expect(await client.joinCommunity(community(ROLE_NONE))).toEqual({ kind: "success" });
        expect(communityPreviewOriginStore.value).toBeUndefined();
    });

    // a channel of a community being previewed: the community's preview is the one cancelled
    test("cancelling a channel's preview in a previewed community cancels the community's", () => {
        serverCommunitiesStore.set(CommunityMap.fromList([community(ROLE_NONE)]));
        client.setCommunityPreviewOrigin(communityId.communityId, "/welcome");

        const path = client.cancelPreview({
            kind: "channel",
            communityId: communityId.communityId,
            channelId: 1,
        });

        expect(path).toBe("/welcome");
        expect(removedCommunity).toHaveBeenCalledWith(communityId);
    });
});

describe("a preview answered after the chat list has brought the chat in", () => {
    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        localUpdates.clearAll();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        localUpdates.clearAll();
        serverGroupChatsStore.set(new ChatMap<GroupChatSummary>());
        routeStore.set({ kind: "home_route", scope: { kind: "chats" } });
    });

    // #10579 invariant 1: a group the user has joined never stays shown as a preview once their
    // chats have loaded, wherever they've gone while the preview was in flight
    test.each([
        ["still among their chats", { kind: "chats" as const }],
        ["now in a community", { kind: "community" as const, id: communityId }],
    ])("a joined group isn't shown as a preview: the user is %s", async (_, scope) => {
        const client = new OpenChat(config());
        let answer!: (resp: unknown) => void;
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(
            ((req: WorkerRequest) =>
                new Promise((resolve) => {
                    if (req.kind === "getPublicGroupSummary") answer = resolve;
                })) as never,
        );
        routeStore.set({ kind: "home_route", scope: { kind: "chats" } });

        const previewed = client.previewChat(chatId);
        const joined = group(ROLE_MEMBER);
        serverGroupChatsStore.set(new ChatMap<GroupChatSummary>().set(joined.id, joined));
        routeStore.set({ kind: "home_route", scope });
        answer({ kind: "success", group: group(ROLE_NONE) });
        await previewed;

        routeStore.set({ kind: "home_route", scope: { kind: "chats" } });
        expect(client.isPreviewing(chatId)).toBe(false);
    });
});

describe("a payment gate's split", () => {
    // 8b invariant 8: the owner and treasury shares of a payment gate sum to its amount, for any
    // amount
    test("the owner and treasury shares sum to the amount, for any amount", () => {
        for (const amount of [0n, 1n, 49n, 50n, 12_345_678n, 100_000_000n, 2n ** 70n + 3n]) {
            const { owner, treasury } = paymentGateSplit(amount);
            expect(owner + treasury).toBe(amount);
            expect(owner).toBe((amount * 98n) / 100n);
        }
        expect(paymentGateSplit(100_000_000n)).toEqual({
            owner: 98_000_000n,
            treasury: 2_000_000n,
        });
    });
});

describe("joining a chat with games in it", () => {
    let client: OpenChat;
    let joinedChat: ReturnType<typeof vi.spyOn>;
    const channelId = {
        kind: "channel" as const,
        communityId: communityId.communityId,
        channelId: 1,
    };

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        client = new OpenChat({ ...config(), miniAppServiceUrl: "https://minigames.example.com" });
        joinedChat = vi.spyOn(MiniAppService.prototype, "joinedChat");
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
            switch (req.kind) {
                case "joinGroup":
                    return Promise.resolve({ kind: "success", group: group(ROLE_MEMBER) });
                case "joinCommunity":
                    return Promise.resolve({
                        kind: "success",
                        community: { ...community(ROLE_MEMBER), channels: [{ id: channelId }] },
                    });
                default:
                    return new Promise(() => {});
            }
        }) as never);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        currentUserStore.set(anonymousUser());
        serverGroupChatsStore.set(new ChatMap<GroupChatSummary>());
        serverCommunitiesStore.set(new CommunityMap<CommunitySummary>());
        identityStateStore.set({ kind: "loading_user", registering: false });
    });

    // so a user who was only watching its games may join them
    test("gets fresh tokens for the chat's games once the user's a member", async () => {
        expect(await client.joinGroup(group(ROLE_NONE))).toEqual({ kind: "success" });
        expect(joinedChat).toHaveBeenCalledWith(chatId);

        await client.joinCommunity(community(ROLE_NONE));
        expect(joinedChat).toHaveBeenCalledWith(channelId);
    });
});

// #11117: the backend gives a community's member only the channels they're in, so one the join
// doesn't bring (its own gate is locked, say) isn't in the community the join returns
describe("joining a community from one of its channels", () => {
    const channelId = {
        kind: "channel" as const,
        communityId: communityId.communityId,
        channelId: 1,
    };
    let client: OpenChat;

    function channel(
        role: typeof ROLE_MEMBER | typeof ROLE_NONE,
        latestEventIndex = 1,
    ): ChannelSummary {
        return {
            ...group(role, { kind: "locked_gate" }),
            kind: "channel",
            id: channelId,
            level: "channel",
            messagesVisibleToNonMembers: true,
            minVisibleEventIndex: 0,
            minVisibleMessageIndex: 0,
            latestEventIndex,
            lastUpdated: 1n,
        } as unknown as ChannelSummary;
    }

    // event 2 is sent after the preview opens
    function open(returned: ChannelSummary[], isPublic = false) {
        localUpdates.addCommunityPreview({
            ...community(ROLE_NONE),
            public: isPublic,
            channels: [channel(ROLE_NONE)],
        });
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
            if (req.kind === "getChannelSummary") return Promise.resolve(channel(ROLE_NONE, 2));
            if (req.kind !== "joinCommunity") return new Promise(() => {});
            return Promise.resolve({
                kind: "success",
                community: { ...community(ROLE_MEMBER), channels: returned },
            });
        }) as never);
    }

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        client = new OpenChat(config());
        localUpdates.clearAll();
        routeStore.set({
            kind: "selected_channel_route",
            scope: { kind: "community", id: communityId },
            communityId,
            chatId: channelId,
            open: false,
        });
        // the events up to the latest the client knows of
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation(((req: WorkerRequest) => {
            const latest = req.kind === "chatEvents" ? req.eventIndexRange[1] : 0;
            const resp = {
                events: [1, 2]
                    .filter((index) => index <= latest)
                    .map((index) => ({
                        index,
                        timestamp: BigInt(index),
                        event: { kind: "group_chat_created" },
                    })),
                expiredEventRanges: [],
                latestEventIndex: latest,
            };
            return new Stream((resolve) => setTimeout(() => resolve(resp as never, true), 0));
        }) as never);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        localUpdates.clearAll();
        currentUserStore.set(anonymousUser());
        startChatVisit(undefined);
        routeStore.set({ kind: "home_route", scope: { kind: "chats" } });
    });

    // Invariant 1: joining a community from one of its channels never leaves that channel loading
    test.each([
        ["the user isn't in", []],
        ["the join brings", [channel(ROLE_MEMBER, 2)]],
    ])(
        "a channel %s stays open and shows its messages, those sent since it was opened too",
        async (_, returned) => {
            open(returned);
            await client.setSelectedChat(channelId);
            expect(serverEventsStore.value).toEqual([]);

            expect(await client.joinCommunity(community(ROLE_NONE))).toEqual({ kind: "success" });
            // the events load in the background: wait for them, as a fixed wait can be too short
            // on a busy CI runner
            await vi.waitFor(() =>
                expect(serverEventsStore.value.map((e) => e.index)).toEqual([1, 2]),
            );

            expect(selectedChatSummaryStore.value?.id).toEqual(channelId);
        },
    );

    test("a channel whose messages show already gets those sent since it was opened", async () => {
        open([], true);
        // not awaited: it waits for the chat's details, which never come here
        void client.setSelectedChat(channelId);
        await vi.waitFor(() => expect(serverEventsStore.value.map((e) => e.index)).toEqual([1]));
        // as the timeline does
        const unsubscribe = subscribe("chatUpdated", ({ chatId }) =>
            client.loadNewMessages(chatId),
        );

        await client.joinCommunity(community(ROLE_NONE));
        await vi.waitFor(() => expect(serverEventsStore.value.map((e) => e.index)).toEqual([1, 2]));
        unsubscribe();
    });

    // #11126 invariant 2: a join that took the community's gate payment shows the community
    // joined, even though the channel's own gate refused the user, and says why it did
    test("a channel's join that gets the user into only its community adds the community and reports the channel's gate", async () => {
        open([]);
        vi.mocked(WorkerAgent.prototype.send).mockImplementation(((req: WorkerRequest) => {
            if (req.kind === "getChannelSummary") return Promise.resolve(channel(ROLE_NONE, 2));
            if (req.kind !== "joinGroup") return new Promise(() => {});
            return Promise.resolve({
                kind: "joined_community_not_channel",
                community: { ...community(ROLE_MEMBER), channels: [] },
                channelFailure: { kind: "gate_check_failed", reason: "not_diamond" },
            });
        }) as never);
        await client.setSelectedChat(channelId);

        const outcome = await client.joinGroup(channel(ROLE_NONE));

        expect(outcome).toMatchObject({ kind: "gate_check_failed", reason: "not_diamond" });
        const joined = communitiesStore.value.get(communityId);
        expect(joined !== undefined && !isPreviewingCommunity(joined)).toBe(true);
        expect(selectedChatSummaryStore.value?.id).toEqual(channelId);
    });
});

// #11454: one request for both sends one way in, which the backend drops, so the community's join
// could take the payment approved for the channel
describe("joining a channel and its community", () => {
    const channelId = {
        kind: "channel" as const,
        communityId: communityId.communityId,
        channelId: 1,
    };
    let client: OpenChat;
    let sent: WorkerRequest[];
    let communityJoin: () => unknown;
    let channelJoin: () => unknown;

    function channel(role: typeof ROLE_MEMBER | typeof ROLE_NONE): ChannelSummary {
        return {
            ...group(role, paymentGate),
            kind: "channel",
            id: channelId,
            level: "channel",
        } as unknown as ChannelSummary;
    }

    const paying = (amount: bigint, compositeGateIndex: number) => ({
        credentials: [],
        paymentApprovals: new Map([[ledger, { amount, approvalFee: 10_000n }]]),
        compositeGateIndex,
    });

    // what was approved and joined, in order
    const money = () =>
        sent.splice(0).flatMap((r) => {
            switch (r.kind) {
                case "approveAccessGatePayment":
                    return [`approve ${r.amount}`];
                case "joinCommunity":
                case "joinGroup":
                    return [`${r.kind} ${r.compositeGateIndex}`];
                default:
                    return [];
            }
        });

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        client = new OpenChat(config());
        localUpdates.clearAll();
        localUpdates.addCommunityPreview({
            ...community(ROLE_NONE, paymentGate),
            channels: [channel(ROLE_NONE)],
        });
        routeStore.set({
            kind: "selected_channel_route",
            scope: { kind: "community", id: communityId },
            communityId,
            chatId: channelId,
            open: false,
        });
        sent = [];
        // the backend gives only the channels the user is in, so not this one
        communityJoin = () => ({
            kind: "success",
            community: { ...community(ROLE_MEMBER, paymentGate), channels: [] },
        });
        channelJoin = () => ({ kind: "success", group: channel(ROLE_MEMBER) });
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
            sent.push(req);
            switch (req.kind) {
                case "approveAccessGatePayment":
                    return Promise.resolve({ kind: "success" });
                case "joinCommunity":
                    return Promise.resolve(communityJoin());
                case "joinGroup":
                    return Promise.resolve(channelJoin());
                case "leaveCommunity":
                    return Promise.resolve({ kind: "success" });
                default:
                    return new Promise(() => {});
            }
        }) as never);
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation(
            (() => new Stream(() => {})) as never,
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        localUpdates.clearAll();
        currentUserStore.set(anonymousUser());
        serverCommunitiesStore.set(new CommunityMap<CommunitySummary>());
        routeStore.set({ kind: "home_route", scope: { kind: "chats" } });
    });

    // the channel's payment isn't approved until the community's has been taken. The same amount at
    // both levels is still two approvals
    test.each([300_000n, 200_000n])(
        "invariants 1 and 2: each level's join has only its own payment approved, and sends its own way in (channel: %s)",
        async (amount) => {
            const checks = { community: paying(200_000n, 1), channel: paying(amount, 0) };

            expect(await client.joinCommunityThenChannel(channel(ROLE_NONE), checks)).toEqual({
                kind: "success",
            });

            expect(money()).toEqual([
                "approve 190000",
                "joinCommunity 1",
                `approve ${amount - 10_000n}`,
                "joinGroup 0",
            ]);
            // both show as joined before the chats updates bring them
            const joined = communitiesStore.value.get(communityId);
            expect(joined !== undefined && !isPreviewingCommunity(joined)).toBe(true);
            expect(joined?.channels.map((c) => c.id)).toEqual([channelId]);
            expect(chatSummariesStore.value.get(channelId)?.membership.role).toBe(ROLE_MEMBER);
        },
    );

    test("invariant 3: the channel isn't tried, or its payment approved, if the community's join fails", async () => {
        const checks = { community: paying(200_000n, 1), channel: paying(300_000n, 0) };

        communityJoin = () => ({ kind: "gate_check_failed", reason: "payment_failed" });
        const refused = await client.joinCommunityThenChannel(channel(ROLE_NONE), checks);
        expect(refused).toMatchObject({
            kind: "gate_check_failed",
            gates: [{ level: "community" }, { level: "channel" }],
        });
        expect(money()).toEqual(["approve 190000", "joinCommunity 1"]);

        communityJoin = () => ({ kind: "failure" });
        const failed = await client.joinCommunityThenChannel(channel(ROLE_NONE), checks);
        expect(failed.kind).toBe("failed");
        expect(money()).toEqual(["joinCommunity 1"]);
    });

    test("invariant 4: after the channel's join fails, trying again neither joins nor pays for the community again", async () => {
        const checks = { community: paying(200_000n, 1), channel: paying(300_000n, 0) };
        channelJoin = () => ({ kind: "gate_check_failed", reason: "payment_failed" });

        expect(await client.joinCommunityThenChannel(channel(ROLE_NONE), checks)).toMatchObject({
            kind: "joined_community_only",
            community: "c",
            gates: [{ level: "channel" }],
            failure: { kind: "gate_check_failed", reason: "payment_failed" },
        });
        const joined = communitiesStore.value.get(communityId);
        expect(joined !== undefined && !isPreviewingCommunity(joined)).toBe(true);
        money();

        channelJoin = () => ({ kind: "success", group: channel(ROLE_MEMBER) });
        expect(await client.joinCommunityThenChannel(channel(ROLE_NONE), checks)).toEqual({
            kind: "success",
        });
        // the channel's approval still stands from the first try
        expect(money()).toEqual(["joinGroup 0"]);
    });

    const checks = { community: paying(200_000n, 1), channel: paying(300_000n, 0) };

    test("a chats update landing between the two joins doesn't part the channel from its community", async () => {
        channelJoin = () => {
            const synced = { ...community(ROLE_MEMBER, paymentGate), channels: [] };
            serverCommunitiesStore.set(CommunityMap.fromList([synced]));
            return { kind: "success", group: channel(ROLE_MEMBER) };
        };

        await client.joinCommunityThenChannel(channel(ROLE_NONE), checks);

        expect(chatSummariesStore.value.get(channelId)?.membership.role).toBe(ROLE_MEMBER);
        expect(client.getCommunityForChannel(channelId)?.channels.map((c) => c.id)).toEqual([
            channelId,
        ]);
    });

    test.each<[string, () => Promise<unknown>]>([
        ["and its channel", () => client.joinCommunityThenChannel(channel(ROLE_NONE), checks)],
        [
            "alone, its open channel with it,",
            () => {
                communityJoin = () => ({
                    kind: "success",
                    community: { ...community(ROLE_MEMBER), channels: [channel(ROLE_MEMBER)] },
                });
                return client.joinCommunity(community(ROLE_NONE));
            },
        ],
    ])("a community joined %s then left at once can be joined again", async (_, join) => {
        await join();
        expect(chatSummariesStore.value.has(channelId)).toBe(true);
        expect(await client.leaveCommunity(communityId)).toBe(true);
        expect(chatSummariesStore.value.has(channelId)).toBe(false);

        money();
        // not skipped, as a member's is
        expect((await client.joinGroup(channel(ROLE_NONE), checks.channel)).kind).toBe("success");
        expect(money()).toContain("joinGroup 0");
    });
});

// #11124: the chats updates only cover the chats the user is in
describe("previewing a chat while messages are sent to it", () => {
    const channelId = {
        kind: "channel" as const,
        communityId: communityId.communityId,
        channelId: 1,
    };
    const INTERVAL = 5_000;
    let client: OpenChat;
    let sent: WorkerRequest["kind"][];
    let latestEventIndex: number;
    let answer: (chat: GroupChatSummary | ChannelSummary) => Promise<unknown>;
    let visibility: DocumentVisibilityState;
    let unsubscribe: () => void;

    function preview(
        latestEventIndex: number,
        settings: Partial<GroupChatSummary> = {},
    ): GroupChatSummary {
        return {
            ...group(ROLE_NONE),
            messagesVisibleToNonMembers: true,
            minVisibleEventIndex: 0,
            minVisibleMessageIndex: 0,
            latestEventIndex,
            lastUpdated: BigInt(latestEventIndex),
            ...settings,
        } as unknown as GroupChatSummary;
    }

    function previewChannel(latestEventIndex: number): ChannelSummary {
        return {
            ...preview(latestEventIndex),
            kind: "channel",
            id: channelId,
            level: "channel",
        } as unknown as ChannelSummary;
    }

    const summaryRequests = () =>
        sent.filter((k) => k === "getPublicGroupSummary" || k === "getChannelSummary").length;
    const shown = () => serverEventsStore.value.map((e) => e.index);

    async function openGroup(settings: Partial<GroupChatSummary> = {}) {
        localUpdates.addGroupPreview(preview(1, settings));
        routeStore.set({
            kind: "global_chat_selected_route",
            scope: { kind: "chats" },
            chatType: "group_chat",
            chatId,
            open: false,
        });
        await select(chatId);
    }

    async function openChannel(settings: Partial<CommunitySummary> = {}) {
        localUpdates.addCommunityPreview({
            ...community(ROLE_NONE),
            public: true,
            channels: [previewChannel(1)],
            ...settings,
        });
        routeStore.set({
            kind: "selected_channel_route",
            scope: { kind: "community", id: communityId },
            communityId,
            chatId: channelId,
            open: false,
        });
        await select(channelId);
    }

    async function select(id: typeof chatId | typeof channelId) {
        startChatVisit(id);
        // not awaited: it waits for the chat's details, which never come here
        void client.setSelectedChat(id);
        await vi.advanceTimersByTimeAsync(10);
    }

    function setVisibility(state: DocumentVisibilityState) {
        visibility = state;
        document.dispatchEvent(new Event("visibilitychange"));
    }

    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal("Worker", FakeWorker);
        visibility = "visible";
        vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        client = new OpenChat(config());
        localUpdates.clearAll();
        sent = [];
        latestEventIndex = 1;
        answer = (chat) =>
            Promise.resolve(chat.kind === "channel" ? chat : { kind: "success", group: chat });
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
            sent.push(req.kind);
            switch (req.kind) {
                case "getPublicGroupSummary":
                    return answer(preview(latestEventIndex));
                case "getChannelSummary":
                    return answer(previewChannel(latestEventIndex));
                default:
                    return new Promise(() => {});
            }
        }) as never);
        // the events up to the latest the client knows of
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation(((req: WorkerRequest) => {
            sent.push(req.kind);
            if (req.kind !== "chatEvents") return new Stream(() => {});
            const latest = req.eventIndexRange[1];
            const resp = {
                events: Array.from({ length: latest }, (_, i) => ({
                    index: i + 1,
                    timestamp: BigInt(i + 1),
                    event: { kind: "group_chat_created" },
                })),
                expiredEventRanges: [],
                latestEventIndex: latest,
            };
            return new Stream((resolve) => setTimeout(() => resolve(resp as never, true), 0));
        }) as never);
        // as the timeline does
        unsubscribe = subscribe("chatUpdated", ({ chatId }) => client.loadNewMessages(chatId));
        client.resumeEventLoop();
    });

    afterEach(() => {
        client.pauseEventLoop();
        unsubscribe();
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        localUpdates.clearAll();
        serverGroupChatsStore.set(new ChatMap<GroupChatSummary>());
        currentUserStore.set(anonymousUser());
        startChatVisit(undefined);
        routeStore.set({ kind: "home_route", scope: { kind: "chats" } });
    });

    test.each([
        ["group", () => openGroup()],
        ["previewed community's channel", () => openChannel()],
    ])("invariant 1: a message sent while previewing a %s shows", async (_, open) => {
        await open();
        expect(shown()).toEqual([1]);

        latestEventIndex = 2;
        await vi.advanceTimersByTimeAsync(INTERVAL);
        expect(shown()).toEqual([1, 2]);

        // an answer from a replica that's behind doesn't take the summary back
        latestEventIndex = 1;
        await vi.advanceTimersByTimeAsync(INTERVAL);
        expect(selectedChatSummaryStore.value?.latestEventIndex).toBe(2);
    });

    test("invariant 2: a preview whose messages are hidden asks for nothing", async () => {
        latestEventIndex = 2;
        await openGroup({ messagesVisibleToNonMembers: false });
        sent = [];
        await vi.advanceTimersByTimeAsync(INTERVAL);
        expect(summaryRequests()).toBe(0);
        expect(sent).not.toContain("chatEvents");

        // its community hides them
        await openChannel({ public: false });
        await vi.advanceTimersByTimeAsync(INTERVAL);
        expect(summaryRequests()).toBe(0);
        expect(sent).not.toContain("chatEvents");
    });

    test("invariant 2: messages hidden while previewing aren't asked for", async () => {
        await openGroup();
        expect(shown()).toEqual([1]);
        sent = [];

        answer = () =>
            Promise.resolve({
                kind: "success",
                group: preview(2, { messagesVisibleToNonMembers: false }),
            });
        await vi.advanceTimersByTimeAsync(INTERVAL);
        expect(selectedChatSummaryStore.value?.latestEventIndex).toBe(2);
        expect(sent).not.toContain("chatEvents");
    });

    test("a hidden app asks for nothing until it's back", async () => {
        await openGroup();
        await vi.advanceTimersByTimeAsync(INTERVAL);
        expect(summaryRequests()).toBe(1);

        setVisibility("hidden");
        latestEventIndex = 2;
        await vi.advanceTimersByTimeAsync(10 * INTERVAL);
        expect(summaryRequests()).toBe(1);

        setVisibility("visible");
        await vi.advanceTimersByTimeAsync(10);
        expect(shown()).toEqual([1, 2]);
    });

    test("an answer that comes after the preview was closed or joined doesn't bring it back", async () => {
        let release = () => {};
        answer = (chat) =>
            new Promise((resolve) => {
                release = () => resolve({ kind: "success", group: chat });
            });
        latestEventIndex = 2;

        await openGroup();
        await vi.advanceTimersByTimeAsync(INTERVAL);
        client.removePreviewedChat(chatId);
        release();
        await vi.advanceTimersByTimeAsync(10);
        expect(chatSummariesStore.value.has(chatId)).toBe(false);

        await openGroup();
        await vi.advanceTimersByTimeAsync(INTERVAL);
        const joined = { ...preview(1), membership: group(ROLE_MEMBER).membership };
        serverGroupChatsStore.set(new ChatMap<GroupChatSummary>().set(chatId, joined));
        client.removePreviewedChat(chatId);
        release();
        await vi.advanceTimersByTimeAsync(10);
        expect(client.isPreviewing(chatId)).toBe(false);
    });
});

// #11119
describe("joining a community from a channel, with the chats updates around it", () => {
    const channelId = {
        kind: "channel" as const,
        communityId: communityId.communityId,
        channelId: 1,
    };
    let client: OpenChat;
    let worker: FakeWorker;
    let version: number;
    let serverCommunity: CommunitySummary;
    let joined: (resp: unknown) => void;
    let invalidated: number;
    let unsubscribe: () => void;

    const settle = () => vi.advanceTimersByTimeAsync(10);

    function channel(
        role: typeof ROLE_MEMBER | typeof ROLE_NONE,
        latestEventIndex = 1,
    ): ChannelSummary {
        return {
            ...group(role),
            kind: "channel",
            id: channelId,
            level: "channel",
            messagesVisibleToNonMembers: true,
            minVisibleEventIndex: 0,
            minVisibleMessageIndex: 0,
            latestEventIndex,
            lastUpdated: 1n,
        } as unknown as ChannelSummary;
    }

    function memberOf(channels: ChannelSummary[]): CommunitySummary {
        return { ...community(ROLE_MEMBER), userGroups: new Map(), channels };
    }

    // the worker announces that its cache has changed, and the client pulls what did
    async function chatsUpdate(c: CommunitySummary) {
        serverCommunity = c;
        const event = { subkind: "sync_head", userId: "me", version: ++version };
        worker.onmessage?.({ data: { kind: "worker_event", event } } as MessageEvent);
        await settle();
    }

    beforeEach(async () => {
        vi.useFakeTimers();
        vi.spyOn(console, "debug").mockImplementation(() => {});
        worker = new FakeWorker();
        vi.stubGlobal(
            "Worker",
            vi.fn(function () {
                return worker;
            }),
        );
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        localUpdates.clearAll();
        version = 0;
        invalidated = 0;
        unsubscribe = subscribe("selectedChatInvalid", () => invalidated++);
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation(((req: WorkerRequest) => {
            if (req.kind === "getUpdates") {
                // seeds the sync cursor; the fold stops at once at a suspension change
                const updates = { suspensionChanged: false };
                return new Stream((resolve) =>
                    setTimeout(() => resolve({ userId: "me", version, updates } as never, true), 0),
                );
            }
            if (req.kind !== "chatEvents") return new Stream(() => {});
            const latest = req.eventIndexRange[1];
            const events = [1, 2]
                .filter((index) => index <= latest)
                .map((index) => ({
                    index,
                    timestamp: BigInt(index),
                    event: { kind: "group_chat_created" },
                }));
            const resp = { events, expiredEventRanges: [], latestEventIndex: latest };
            return new Stream((resolve) => setTimeout(() => resolve(resp as never, true), 0));
        }) as never);
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
            switch (req.kind) {
                case "joinCommunity":
                    return new Promise((resolve) => (joined = resolve));
                case "leaveGroup":
                    return Promise.resolve({ kind: "success" });
                case "getChannelSummary":
                    return Promise.resolve(channel(ROLE_NONE, 2));
                case "getUsers":
                    return Promise.resolve({ users: [], deletedUserIds: new Set() });
                case "syncSince":
                    return Promise.resolve({
                        userId: "me",
                        version,
                        updates: {
                            directChatsAddedUpdated: [],
                            directChatsRemoved: [],
                            groupsAddedUpdated: [],
                            groupsRemoved: [],
                            communitiesAddedUpdated: [serverCommunity],
                            communitiesRemoved: [],
                            updatedEvents: new Map(),
                            newAchievements: [],
                        },
                    });
                default:
                    return new Promise(() => {});
            }
        }) as never);

        client = new OpenChat(config());
        client.resumeEventLoop();
        await settle();
        client.pauseEventLoop();

        localUpdates.addCommunityPreview({
            ...community(ROLE_NONE),
            public: true,
            channels: [channel(ROLE_NONE)],
        });
        routeStore.set({
            kind: "selected_channel_route",
            scope: { kind: "community", id: communityId },
            communityId,
            chatId: channelId,
            open: false,
        });
        // not awaited: it waits for the chat's details, which never come here
        void client.setSelectedChat(channelId);
        await settle();
    });

    afterEach(() => {
        unsubscribe();
        vi.clearAllTimers();
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        localUpdates.clearAll();
        currentUserStore.set(anonymousUser());
        serverCommunitiesStore.set(new CommunityMap<CommunitySummary>());
        startChatVisit(undefined);
        routeStore.set({ kind: "home_route", scope: { kind: "chats" } });
    });

    // Invariant 1: a channel that's open while its community is joined stays open until the user
    // leaves it. The backend tells the user's canister of the join as it replies, so a chats
    // update can reach the client before the reply does
    test.each([
        ["the user isn't in", [], ROLE_NONE],
        ["the join brings", [channel(ROLE_MEMBER, 2)], ROLE_MEMBER],
    ])("a channel %s stays open when a chats update beats the reply", async (_, channels, role) => {
        // as the timeline does
        const stopTimeline = subscribe("chatUpdated", ({ chatId }) =>
            client.loadNewMessages(chatId),
        );
        const joining = client.joinCommunity(community(ROLE_NONE));
        await chatsUpdate(memberOf(channels));

        expect(invalidated).toBe(0);
        expect(selectedChatSummaryStore.value?.membership.role).toBe(role);

        joined({ kind: "success", community: memberOf(channels) });
        expect(await joining).toEqual({ kind: "success" });
        await chatsUpdate(memberOf(channels));
        stopTimeline();

        expect(invalidated).toBe(0);
        expect(selectedChatSummaryStore.value?.membership.role).toBe(role);
        expect(serverEventsStore.value.map((e) => e.index)).toEqual([1, 2]);
    });

    // Invariant 2: a channel the user has left isn't in the list afterwards, even once the local
    // updates of the join and of leaving have run out (a minute each)
    test.each([
        ["before", false],
        ["after", true],
    ])("a channel left %s the first chats update doesn't come back", async (_, updated) => {
        const member = memberOf([channel(ROLE_MEMBER, 2)]);
        const joining = client.joinCommunity(community(ROLE_NONE));
        await settle();
        joined({ kind: "success", community: member });
        await joining;
        if (updated) await chatsUpdate(member);
        expect(chatSummariesStore.value.has(channelId)).toBe(true);

        expect(await client.leaveGroup(channelId)).toBe("success");
        await chatsUpdate(memberOf([]));
        expect(chatSummariesStore.value.has(channelId)).toBe(false);

        await vi.advanceTimersByTimeAsync(2 * 60_000);
        expect(chatSummariesStore.value.has(channelId)).toBe(false);
    });
});

// #10950: the backend gives the channels of a private community, or one with a payment gate, to its
// members only
describe("opening a channel of a community", () => {
    let client: OpenChat;
    let logger: OpenChatConfig["logger"];
    let requested: string[];
    // not the one the tests above join, which stays in the local updates
    const id = { kind: "community" as const, communityId: "dgegb-daaaa-aaaar-arlhq-cai" };
    const channelId = { kind: "channel" as const, communityId: id.communityId, channelId: 1 };

    function withChannel(
        role: typeof ROLE_MEMBER | typeof ROLE_NONE,
        settings: { public: boolean; gate?: AccessGate; lapsed?: boolean },
    ): CommunitySummary {
        const c = community(role, settings.gate);
        const membership = { ...c.membership, lapsed: settings.lapsed ?? false };
        const channel = {
            ...group(role),
            kind: "channel",
            id: channelId,
            level: "channel",
            messagesVisibleToNonMembers: true,
            minVisibleEventIndex: 0,
            minVisibleMessageIndex: 0,
            latestEventIndex: 10,
            latestMessageIndex: 5,
            membership,
        } as unknown as ChannelSummary;
        return { ...c, id, public: settings.public, membership, channels: [channel] };
    }

    const settle = () => new Promise((r) => setTimeout(r, 10));

    function goToChannel() {
        routeStore.set({
            kind: "selected_channel_route",
            scope: { kind: "community", id },
            chatId: channelId,
            communityId: id,
            open: false,
        });
        startChatVisit(channelId);
    }

    async function open(c: CommunitySummary, messageIndex?: number) {
        serverCommunitiesStore.set(CommunityMap.fromList([c]));
        goToChannel();
        // not awaited: it waits for the chat's details, which never come here
        void client.setSelectedChat(channelId, messageIndex);
        await settle();
    }

    beforeEach(() => {
        vi.stubGlobal("Worker", FakeWorker);
        vi.spyOn(console, "debug").mockImplementation(() => {});
        currentUserStore.set({ ...anonymousUser(), userId: "me" });
        const cfg = config();
        logger = cfg.logger;
        client = new OpenChat(cfg);
        requested = [];
        vi.spyOn(WorkerAgent.prototype, "stream").mockImplementation((req) => {
            requested.push(req.kind);
            return new Stream((_, reject) =>
                setTimeout(() => reject(new Error("refused")), 0),
            ) as never;
        });
        vi.spyOn(WorkerAgent.prototype, "send").mockImplementation(((req: WorkerRequest) => {
            const joined = withChannel(ROLE_MEMBER, { public: false });
            switch (req.kind) {
                case "joinGroup":
                    return Promise.resolve({ kind: "success_joined_community", community: joined });
                case "joinCommunity":
                    return Promise.resolve({ kind: "success", community: joined });
                default:
                    return new Promise(() => {});
            }
        }) as never);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        routeStore.set({ kind: "home_route", scope: { kind: "none" } });
        currentUserStore.set(anonymousUser());
        serverCommunitiesStore.set(new CommunityMap<CommunitySummary>());
    });

    test.each([
        ["a private community", withChannel(ROLE_NONE, { public: false })],
        ["a paid community", withChannel(ROLE_NONE, { public: true, gate: paymentGate })],
        ["a private community, lapsed", withChannel(ROLE_MEMBER, { public: false, lapsed: true })],
    ])("invariant 1: previewing %s asks for no events and reports no empty chat", async (_, c) => {
        await open(c);
        // and by a link to one of its messages
        await open(c, 3);

        expect(requested).toEqual([]);
        expect(logger.error).not.toHaveBeenCalled();
    });

    test("invariant 2: a member's channel loads, as does one of a public community without a payment gate", async () => {
        for (const c of [
            withChannel(ROLE_MEMBER, { public: false }),
            withChannel(ROLE_MEMBER, { public: true, gate: paymentGate }),
            withChannel(ROLE_NONE, { public: true, gate: { kind: "diamond_gate" } }),
        ]) {
            requested = [];
            await open(c);
            expect(requested).toContain("chatEvents");
        }
    });

    // a link opened cold looks the community and the channel up at once, in either order
    test.each([
        ["invariant 1: a paid", withChannel(ROLE_NONE, { public: true, gate: paymentGate }), []],
        ["invariant 2: a public", withChannel(ROLE_NONE, { public: true }), ["chatEvents"]],
    ])(
        "%s community's channel, looked up before the community is, waits for it",
        async (_, c, loads) => {
            const lookups: string[] = [];
            let communityFound = () => {};
            vi.mocked(WorkerAgent.prototype.send).mockImplementation(((req: WorkerRequest) => {
                switch (req.kind) {
                    case "getChannelSummary":
                        lookups.push(req.kind);
                        return Promise.resolve(c.channels[0]);
                    case "getCommunitySummary":
                        lookups.push(req.kind);
                        return new Promise((resolve) => (communityFound = () => resolve(c)));
                    default:
                        return new Promise(() => {});
                }
            }) as never);
            vi.spyOn(client, "loadPreviousMessages");
            goToChannel();

            const previewed = client.setSelectedCommunity(id);
            void client.setSelectedChat(channelId);
            await settle();
            expect(requested).toEqual([]);
            // nor may a list be shown for the channel yet: it would ask for its events
            expect(chatSummariesStore.value.has(channelId)).toBe(false);

            communityFound();
            expect(await previewed).toBe(true);
            await settle();
            expect(client.loadPreviousMessages).toHaveBeenCalledTimes(1);
            expect([...new Set(requested)]).toEqual(loads);
            expect(lookups).toEqual(["getCommunitySummary", "getChannelSummary"]);
            if (loads.length === 0) expect(logger.error).not.toHaveBeenCalled();

            client.removeCommunityIfPreviewing(id);
        },
    );

    test("joining the channel loads the messages its preview didn't", async () => {
        const c = withChannel(ROLE_NONE, { public: false });
        await open(c);
        expect(requested).toEqual([]);

        expect(await client.joinGroup(c.channels[0])).toEqual({ kind: "success" });
        await settle();
        expect(requested).toEqual(["chatEvents"]);
    });

    // last, as the community joined stays in the local updates
    test("joining the community loads the channel's messages, and lets its list ask for them", async () => {
        const c = withChannel(ROLE_NONE, { public: false });
        await open(c);

        expect(await client.joinCommunity(c)).toEqual({ kind: "success" });
        await settle();
        expect(requested).toEqual(["chatEvents"]);
        // refused here, so the list, shown in the notice's place, asks for what it's missing
        await client.loadNewMessages(channelId);
        expect(requested).toEqual(["chatEvents", "chatEvents"]);
    });
});
