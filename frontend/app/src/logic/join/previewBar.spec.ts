import {
    ROLE_MEMBER,
    ROLE_NONE,
    type AccessGate,
    type CommunitySummary,
    type EnhancedAccessGate,
    type MultiUserChat,
} from "@client";
import { describe, expect, test, vi } from "vitest";
import {
    hiddenMessagesNotice,
    noChatPreviewBar,
    previewBar,
    type PreviewBarInput,
} from "./previewBar";

const group = {
    kind: "group_chat",
    id: { kind: "group_chat", groupId: "g" },
    name: "Pixel Art",
    level: "group",
} as MultiUserChat;
const channel = {
    kind: "channel",
    id: { kind: "channel", communityId: "c", channelId: 1 },
    name: "general",
    level: "channel",
} as MultiUserChat;

function community(role: number, lapsed = false): CommunitySummary {
    return {
        kind: "community",
        id: { kind: "community", communityId: "c" },
        name: "DAO Builders",
        membership: { role, lapsed },
    } as CommunitySummary;
}

function enhanced(gate: AccessGate, level: EnhancedAccessGate["level"]): EnhancedAccessGate {
    return { ...gate, level, collectionName: "x", expiry: undefined };
}

const payment: AccessGate = { kind: "payment_gate", ledgerCanister: "l", amount: 1n, fee: 0n };
const diamond: AccessGate = { kind: "diamond_gate" };

function input(over: Partial<PreviewBarInput>): PreviewBarInput {
    return {
        chat: group,
        community: undefined,
        lapsed: false,
        gates: [],
        guest: false,
        origin: undefined,
        meets: () => false,
        ...over,
    };
}

describe("the preview bar", () => {
    // the old footers joined the channel, and the backend joins its community with it
    test("a channel of a community being previewed shows the community's bar, and Join joins the channel", () => {
        const c = community(ROLE_NONE);
        const bar = previewBar(input({ chat: channel, community: c }));

        expect(bar.target).toEqual({ kind: "group", chat: channel });
        expect(bar.community).toBe(c);
        expect(bar.name).toBe("DAO Builders");
        expect(bar.state).toBe("preview");
        // the design's own copy: Join community, its hint
        expect(bar.joinLabel).toBeUndefined();
        expect(bar.hint).toBeUndefined();
    });

    // cancelling a community preview entered from Explore goes back there
    test("Back says Back to Explore only for the community Explore opened", () => {
        const c = community(ROLE_NONE);
        const explore = (communityId: string) => ({ communityId, from: "explore" as const });
        expect(previewBar(input({ chat: channel, community: c, origin: explore("c") })).back).toBe(
            "explore",
        );
        expect(
            previewBar(input({ chat: channel, community: c, origin: explore("other") })).back,
        ).toBe("back");
        expect(previewBar(input({ chat: group, origin: explore("c") })).back).toBe("back");
    });

    // Landing's featured communities set an origin too, so cancelling goes back to Landing: the
    // bar mustn't call that Explore
    test("a preview opened from Landing says plain Back", () => {
        const c = community(ROLE_NONE);
        const bar = previewBar(
            input({ chat: channel, community: c, origin: { communityId: "c", from: "landing" } }),
        );

        expect(bar.back).toBe("back");
    });

    test("a channel of a joined community, or a group, is the chat's own bar", () => {
        const bar = previewBar(input({ chat: channel, community: community(ROLE_MEMBER) }));

        expect(bar.target).toEqual({ kind: "group", chat: channel });
        expect(bar.community).toBeUndefined();
        expect(bar.name).toBe("general");
        expect(bar.joinLabel).toMatchObject({ key: "joinGroup", level: "channel" });
        expect(bar.hint).toMatchObject({ key: "access.previewHint" });
    });

    test("gates the user doesn't meet make it gated, with their requirements counted", () => {
        const gates = [
            enhanced(
                {
                    kind: "composite_gate",
                    operator: "and",
                    gates: [payment, diamond, { kind: "unique_person_gate" }],
                },
                "community",
            ),
            enhanced(payment, "channel"),
        ];
        const bar = previewBar(input({ chat: channel, community: community(ROLE_NONE), gates }));

        // both levels, as joining asks for both: the community's two, less the suspended
        // unique-person gate, and the channel's one
        expect(bar.state).toBe("gated");
        expect(bar.requirements).toBe(3);
    });

    test("an any gate is one requirement, however many ways in it has", () => {
        const any = enhanced(
            { kind: "composite_gate", operator: "or", gates: [payment, diamond] },
            "group",
        );

        expect(previewBar(input({ gates: [any] })).requirements).toBe(1);
        // one way in met (Diamond): the client says the gate is met, so none
        const diamondOnly = (g: AccessGate): boolean =>
            g.kind === "diamond_gate" || (g.kind === "composite_gate" && g.gates.some(diamondOnly));
        expect(previewBar(input({ gates: [any], meets: diamondOnly })).requirements).toBe(0);
    });

    test("an all gate counts only the leaves the user doesn't meet yet", () => {
        const all = enhanced(
            { kind: "composite_gate", operator: "and", gates: [payment, diamond] },
            "group",
        );
        const bar = previewBar(input({ gates: [all], meets: (g) => g.kind === "diamond_gate" }));

        expect(bar.state).toBe("gated");
        expect(bar.requirements).toBe(1);
    });

    test("gates the user already meets leave it a plain preview", () => {
        const bar = previewBar(
            input({ gates: [enhanced(diamond, "group")], meets: (g) => g.kind === "diamond_gate" }),
        );

        expect(bar.state).toBe("preview");
        expect(bar.requirements).toBe(0);
    });

    test("a gated group says how many requirements in its own words", () => {
        const bar = previewBar(input({ gates: [enhanced(payment, "group")] }));

        expect(bar.state).toBe("gated");
        expect(bar.joinLabel).toBeUndefined();
        expect(bar.hint).toMatchObject({ key: "access.previewGatedHint", params: { count: 1 } });
    });

    test("a guest is asked to sign in, in the bar's own words", () => {
        const bar = previewBar(input({ guest: true, gates: [enhanced(payment, "group")] }));

        expect(bar.state).toBe("guest");
        expect(bar.joinLabel).toBeUndefined();
        expect(bar.hint).toBeUndefined();
    });

    // a locked gate disables Join and labels it access.lockedGate
    test("a locked gate disables Join and labels it Locked", () => {
        const bar = previewBar(input({ gates: [enhanced({ kind: "locked_gate" }, "group")] }));

        expect(bar.locked).toBe(true);
        expect(bar.state).toBe("preview");
        expect(bar.joinLabel).toMatchObject({ key: "access.lockedGate" });
    });

    // the user can join the community, just not this channel
    test("a locked channel in a community that isn't locked joins the community alone", () => {
        const c = community(ROLE_NONE);
        const bar = previewBar(
            input({
                chat: channel,
                community: c,
                gates: [
                    enhanced(payment, "community"),
                    enhanced({ kind: "locked_gate" }, "channel"),
                ],
            }),
        );

        expect(bar.target).toEqual({ kind: "community", community: c });
        expect(bar.locked).toBe(false);
        expect(bar.joinLabel).toBeUndefined();
        expect(bar.state).toBe("gated");
        expect(bar.requirements).toBe(1);
    });

    test("a locked community is locked, whatever its channel", () => {
        const bar = previewBar(
            input({
                chat: channel,
                community: community(ROLE_NONE),
                gates: [enhanced({ kind: "locked_gate" }, "community")],
            }),
        );

        expect(bar.target).toEqual({ kind: "group", chat: channel });
        expect(bar.locked).toBe(true);
        expect(bar.joinLabel).toMatchObject({ key: "access.lockedGate", level: "community" });
    });

    // lapsed labels it access.lapsed.rejoin; a lapsed member is still a member, so no Back
    test("a lapsed member rejoins, with no Back", () => {
        const bar = previewBar(input({ chat: channel, community: community(ROLE_MEMBER, true) }));

        expect(bar.community?.name).toBe("DAO Builders");
        expect(bar.joinLabel).toMatchObject({ key: "access.lapsed.rejoin", level: "community" });
        expect(bar.back).toBe("none");
        expect(bar.lapsed).toBe(true);

        const lapsedGroup = previewBar(input({ lapsed: true }));
        expect(lapsedGroup.joinLabel).toMatchObject({
            key: "access.lapsed.rejoin",
            level: "group",
        });
        expect(lapsedGroup.back).toBe("none");
        expect(lapsedGroup.lapsed).toBe(true);
        expect(previewBar(input({})).lapsed).toBe(false);
    });
});

describe("a chat list with no chat open (#11224)", () => {
    const list = { kind: "community", id: { kind: "community", communityId: "c" } } as const;

    function client(gates: AccessGate[] = []) {
        return {
            accessGatesForCommunity: vi.fn(() => gates.map((g) => enhanced(g, "community"))),
            doesUserMeetAccessGate: () => false,
        };
    }

    test("invariant 1: beside the list of a community being previewed it offers to join that community, and nowhere else", () => {
        const previewed = community(ROLE_NONE);
        const bar = noChatPreviewBar(client(), list, previewed, false);

        expect(bar?.target).toEqual({ kind: "community", community: previewed });
        expect(bar?.locked).toBe(false);
        expect(bar?.back).toBe("back");

        // a member has nothing to join; the other lists aren't the community's
        expect(noChatPreviewBar(client(), list, community(ROLE_MEMBER), false)).toBeUndefined();
        expect(noChatPreviewBar(client(), { kind: "chats" }, previewed, false)).toBeUndefined();
        expect(noChatPreviewBar(client(), undefined, previewed, false)).toBeUndefined();
        expect(noChatPreviewBar(client(), list, undefined, false)).toBeUndefined();
    });

    test("invariant 2: it asks for the community's requirements as its channel's bar does", () => {
        const previewed = community(ROLE_NONE);
        const gates = [payment, diamond];
        const ofChannel = previewBar(
            input({
                chat: channel,
                community: previewed,
                gates: gates.map((g) => enhanced(g, "community")),
            }),
        );
        const bar = noChatPreviewBar(client(gates), list, previewed, false);

        expect(ofChannel.state).toBe("gated");
        expect(bar?.state).toBe(ofChannel.state);
        expect(bar?.requirements).toBe(ofChannel.requirements);
    });

    test("invariant 3: someone invited is asked for no requirement an invitation bypasses", () => {
        const invited = { ...community(ROLE_NONE), isInvited: true };
        const stub = client();
        noChatPreviewBar(stub, list, invited, false);

        // `excludeInvited`: the client leaves out the gates of a community that invited the user
        expect(stub.accessGatesForCommunity).toHaveBeenCalledWith(invited, true);
    });
});

describe("a preview whose messages are hidden (#10375)", () => {
    const hides = (hidden: boolean) => ({ maskChatMessages: () => hidden });

    test("invariant 7: a public chat that hides its messages says members only, never that only an invitation lets you in", () => {
        const notice = hiddenMessagesNotice(hides(true), { ...channel, public: true }, undefined);
        expect(notice?.title.key).toBe("group.membersOnly");
        expect(notice?.body.key).toBe("group.membersOnlyInfo");
        expect(
            hiddenMessagesNotice(hides(true), { ...group, public: false }, undefined)?.body.key,
        ).toBe("group.privateGroupInfo");
    });

    test("invariant 7: messages the chat's own settings show need no notice, whatever its gates", () => {
        expect(
            hiddenMessagesNotice(hides(false), { ...channel, public: true }, undefined),
        ).toBeUndefined();
        // nor do a public community's gates, a payment gate (below) aside: a payment inside a
        // composite gate doesn't hide them (the backend's `has_payment_gate` is the top level only)
        const composite: AccessGate = {
            kind: "composite_gate",
            gates: [diamond, payment],
            operator: "or",
        };
        for (const gate of [diamond, composite]) {
            const gated = {
                ...community(ROLE_NONE),
                public: true,
                gateConfig: { gate, expiry: undefined },
            };
            expect(
                hiddenMessagesNotice(hides(false), { ...channel, public: true }, gated),
            ).toBeUndefined();
        }
    });
});

describe("a channel of a public community with a payment gate, being previewed", () => {
    const shown = { maskChatMessages: () => false };
    const paidCommunity = (role: number, lapsed = false): CommunitySummary => ({
        ...community(role, lapsed),
        public: true,
        gateConfig: { gate: payment, expiry: undefined },
    });
    const publicChannel = { ...channel, public: true } as MultiUserChat;

    test("invariant 1: it says the community's messages are for members, so the list never waits for messages the backend won't give", () => {
        const notice = hiddenMessagesNotice(shown, publicChannel, paidCommunity(ROLE_NONE));
        expect(notice?.title.key).toBe("group.membersOnly");
        expect(notice?.body.key).toBe("group.membersOnlyInfo");
        expect(notice?.body.level).toBe("community");
        // a public community never says only an invitation lets you in
        expect(notice?.body.key).not.toBe("group.privateGroupInfo");
        // a lapsed member too
        expect(
            hiddenMessagesNotice(shown, publicChannel, paidCommunity(ROLE_MEMBER, true))?.title.key,
        ).toBe("group.membersOnly");
    });

    test("a member of the paid community sees the channel's messages", () => {
        expect(
            hiddenMessagesNotice(shown, publicChannel, paidCommunity(ROLE_MEMBER)),
        ).toBeUndefined();
    });
});

describe("a channel of a private community being previewed (#10902)", () => {
    const shown = { maskChatMessages: () => false };
    const privateCommunity = (role: number, lapsed = false): CommunitySummary => ({
        ...community(role, lapsed),
        public: false,
    });
    const publicChannel = { ...channel, public: true } as MultiUserChat;

    test("invariant 1: it says the community is private, so the list never waits for messages the backend won't give", () => {
        const notice = hiddenMessagesNotice(shown, publicChannel, privateCommunity(ROLE_NONE));
        expect(notice?.title.key).toBe("group.privateGroup");
        expect(notice?.title.level).toBe("community");
        expect(notice?.body.key).toBe("group.privateGroupInfo");
        expect(notice?.body.level).toBe("community");
        // the channel's own privacy too: it's the community's that keeps the user out
        expect(
            hiddenMessagesNotice(
                { maskChatMessages: () => true },
                { ...channel, public: false },
                privateCommunity(ROLE_NONE),
            )?.title.level,
        ).toBe("community");
    });

    test("a lapsed member of a private community is shown the notice too", () => {
        expect(
            hiddenMessagesNotice(shown, publicChannel, privateCommunity(ROLE_MEMBER, true)),
        ).toBeDefined();
    });

    test("a member of the private community sees the channel's messages", () => {
        expect(
            hiddenMessagesNotice(shown, publicChannel, privateCommunity(ROLE_MEMBER)),
        ).toBeUndefined();
    });

    test("only the channel's own community counts", () => {
        const other = {
            ...privateCommunity(ROLE_NONE),
            id: { kind: "community", communityId: "other" },
        } as CommunitySummary;
        expect(hiddenMessagesNotice(shown, publicChannel, other)).toBeUndefined();
        // and a group has no community
        expect(
            hiddenMessagesNotice(shown, { ...group, public: true }, privateCommunity(ROLE_NONE)),
        ).toBeUndefined();
    });
});
