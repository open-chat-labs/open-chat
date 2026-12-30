import {
    i18nKey,
    type EnhancedAccessGate,
    type GateCheckSucceeded,
    type JoinOutcome,
    type MultiUserChat,
    type OpenChat,
    type RulesToAccept,
} from "@client";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
    groupJoin,
    JoinFlow,
    joinStep,
    rulesToAcceptSections,
    submitGatesByLevel,
} from "./joinFlow.svelte";

type JoinClient = Pick<OpenChat, "joinGroup" | "joinCommunity">;

// what the flows here read as the rules: none, unless a test says
const noRules = async () => undefined;

const gate: EnhancedAccessGate = {
    kind: "diamond_gate",
    level: "group",
    collectionName: "g",
    expiry: undefined,
};
const gateCheck: GateCheckSucceeded = {
    credentials: [],
    paymentApprovals: new Map(),
    compositeGateIndex: undefined,
};
// the flow only hands the chat to the client
const chat = { id: { kind: "group_chat" as const, groupId: "g" }, name: "g" } as MultiUserChat;

function flow(...outcomes: (JoinOutcome | Error)[]) {
    const request = vi.fn(async () => {
        const next = outcomes.shift();
        if (next === undefined || next instanceof Error) throw next ?? new Error("no outcome");
        return next;
    });
    const client: JoinClient = { joinGroup: request, joinCommunity: request };
    const join = new JoinFlow<MultiUserChat>(
        (c, target, check) => c.joinGroup(target, check),
        noRules,
    );
    return { join, client, request };
}

describe("a join's next step", () => {
    // 8b invariant 5: every non-success join outcome reaches the user as a message or a dialog
    test("every non-success join outcome reaches the user as a message or a dialog", () => {
        expect(joinStep({ kind: "success" })).toEqual({ kind: "joined" });
        expect(joinStep({ kind: "skipped" })).toEqual({ kind: "not_sent" });
        expect(joinStep({ kind: "needs_gate_evaluation", gates: [gate] })).toEqual({
            kind: "evaluate_gates",
            gates: [gate],
        });
        expect(
            joinStep({ kind: "gate_check_failed", gates: [gate], reason: "not_diamond" }),
        ).toEqual({
            kind: "gate_check_failed",
            gates: [gate],
            reason: "not_diamond",
        });
        const message = i18nKey("joinGroupFailed");
        expect(joinStep({ kind: "failed", message })).toEqual({ kind: "failed", message });
    });
});

describe("the join flow", () => {
    test("holds the join while its gates are evaluated, and carries it on once with what they gave", async () => {
        const { join, client, request } = flow(
            { kind: "needs_gate_evaluation", gates: [gate] },
            { kind: "success" },
        );

        expect(await join.join(client, chat)).toMatchObject({ kind: "evaluate_gates" });
        expect(join.evaluating).toBe(chat);
        expect(join.gatesToEvaluate).toEqual([gate]);

        expect(await join.continueJoin(client, gateCheck)).toEqual({ kind: "joined" });
        expect(request).toHaveBeenLastCalledWith(chat, gateCheck);
        expect(join.evaluating).toBeUndefined();
        expect(join.gatesToEvaluate).toEqual([]);

        // nothing left to carry on with
        expect(await join.continueJoin(client, gateCheck)).toEqual({ kind: "not_sent" });
        expect(request).toHaveBeenCalledTimes(2);
    });

    test("a closed evaluation drops the join", async () => {
        const { join, client, request } = flow({ kind: "needs_gate_evaluation", gates: [gate] });
        await join.join(client, chat);

        join.reset();

        expect(await join.continueJoin(client, gateCheck)).toEqual({ kind: "not_sent" });
        expect(request).toHaveBeenCalledOnce();
    });

    // the Join button keeps its spinner through the PIN, the approval and the join
    test("is joining until the client answers", async () => {
        let answer: (outcome: JoinOutcome) => void = () => {};
        const request = vi.fn(() => new Promise<JoinOutcome>((resolve) => (answer = resolve)));
        const client: JoinClient = { joinGroup: request, joinCommunity: request };
        const join = new JoinFlow<MultiUserChat>(
            (c, target, check) => c.joinGroup(target, check),
            noRules,
        );

        const joined = join.join(client, chat);
        expect(join.joining).toBe(chat);
        answer({ kind: "success" });
        await joined;
        expect(join.joining).toBeUndefined();
    });

    // a second join started while the first is on its way stays busy until it settles itself
    test("one join settling leaves another still on its way joining", async () => {
        const answers: ((outcome: JoinOutcome) => void)[] = [];
        const request = vi.fn(() => new Promise<JoinOutcome>((resolve) => answers.push(resolve)));
        const client: JoinClient = { joinGroup: request, joinCommunity: request };
        const join = new JoinFlow<MultiUserChat>(
            (c, target, check) => c.joinGroup(target, check),
            noRules,
        );
        const other = { ...chat, name: "other" };

        const first = join.join(client, chat);
        const second = join.join(client, other);
        answers[0]({ kind: "success" });
        await first;
        expect(join.joining).toBe(other);

        answers[1]({ kind: "success" });
        await second;
        expect(join.joining).toBeUndefined();
    });

    // the web's gate dialog stays open while the join doesn't go through, and sends it again
    test("submitting the gates keeps the join while it doesn't go through", async () => {
        const { join, client, request } = flow(
            { kind: "needs_gate_evaluation", gates: [gate] },
            new Error("PIN prompt dismissed"),
            { kind: "failed", message: i18nKey("joinGroupFailed") },
            { kind: "success" },
        );
        await join.join(client, chat);

        expect(await join.submitGates(client, gateCheck)).toEqual({ kind: "cancelled" });
        expect(join.evaluating).toBe(chat);
        expect(await join.submitGates(client, gateCheck)).toMatchObject({ kind: "failed" });
        expect(join.evaluating).toBe(chat);

        expect(await join.submitGates(client, gateCheck)).toEqual({ kind: "joined" });
        expect(request).toHaveBeenLastCalledWith(chat, gateCheck);
        expect(join.evaluating).toBeUndefined();
        expect(await join.submitGates(client, gateCheck)).toEqual({ kind: "not_sent" });
    });

    test("a dismissed PIN prompt is a cancelled join, with nothing to say", async () => {
        const { join, client } = flow(new Error("PIN prompt dismissed"));

        expect(await join.join(client, chat)).toEqual({ kind: "cancelled" });
        expect(join.joining).toBeUndefined();
    });

    test("keeps the refused join, to send again, and its gates until they're closed", async () => {
        const { join, client } = flow({
            kind: "gate_check_failed",
            gates: [gate],
            reason: "not_diamond",
        });

        await join.join(client, chat);
        expect(join.gateCheckFailed).toEqual([gate]);
        expect(join.evaluating).toBe(chat);
        join.reset();
        expect(join.gateCheckFailed).toEqual([]);
    });
});

// #11454
describe("submitting the gates of a channel and its community", () => {
    const channel = {
        kind: "channel" as const,
        id: { kind: "channel" as const, communityId: "c", channelId: 1 },
        name: "ch",
    } as MultiUserChat;
    const checks = { community: gateCheck, channel: { ...gateCheck, compositeGateIndex: 1 } };

    async function evaluating(target: MultiUserChat) {
        const joinGroup = vi.fn<OpenChat["joinGroup"]>(async () => ({
            kind: "needs_gate_evaluation",
            gates: [gate],
        }));
        const joinCommunityThenChannel = vi.fn<OpenChat["joinCommunityThenChannel"]>();
        const client = { joinGroup, joinCommunity: vi.fn(), joinCommunityThenChannel };
        await groupJoin.join(client, target);
        joinGroup.mockClear();
        const submit = () =>
            submitGatesByLevel(client, { kind: "group", chat: target }, gateCheck, checks);
        return { joinGroup, joinCommunityThenChannel, submit };
    }

    afterEach(() => groupJoin.reset());

    test("invariant 1: a channel's join is sent with each level's check, and a group's as ever", async () => {
        const inChannel = await evaluating(channel);
        inChannel.joinCommunityThenChannel.mockResolvedValue({ kind: "success" });
        expect(await inChannel.submit()).toEqual({ kind: "joined" });
        expect(inChannel.joinCommunityThenChannel).toHaveBeenCalledWith(channel, checks, undefined);
        expect(inChannel.joinGroup).not.toHaveBeenCalled();

        const group = { ...chat, kind: "group_chat" } as MultiUserChat;
        const inGroup = await evaluating(group);
        inGroup.joinGroup.mockResolvedValue({ kind: "success" });
        expect(await inGroup.submit()).toEqual({ kind: "joined" });
        expect(inGroup.joinGroup).toHaveBeenCalledWith(group, gateCheck, undefined);
    });

    test("a second press sends nothing while the join is on its way", async () => {
        const { joinCommunityThenChannel, submit } = await evaluating(channel);
        let answer: (outcome: JoinOutcome) => void = () => {};
        joinCommunityThenChannel.mockReturnValue(new Promise((resolve) => (answer = resolve)));

        const first = submit();
        expect(await submit()).toEqual({ kind: "cancelled" });
        answer({ kind: "success" });

        expect(await first).toEqual({ kind: "joined" });
        expect(joinCommunityThenChannel).toHaveBeenCalledOnce();
    });

    test("a join that got the user into only the community is kept, to try the channel again", async () => {
        const { joinCommunityThenChannel, submit } = await evaluating(channel);
        const only = {
            kind: "joined_community_only" as const,
            community: "c",
            gates: [gate],
            failure: { kind: "cancelled" as const },
        };
        joinCommunityThenChannel.mockResolvedValueOnce(only).mockResolvedValueOnce({
            kind: "success",
        });

        expect(await submit()).toEqual(only);
        expect(await submit()).toEqual({ kind: "joined" });
    });
});

describe("the rules to agree to, as shown", () => {
    const channel = { name: "#general", text: "channel" };
    const community = { name: "Book Club", text: "community" };

    test("one set: named in the title, with no heading", () => {
        expect(rulesToAcceptSections({ chat: channel, community: undefined })).toEqual({
            title: "#general",
            sections: [{ heading: undefined, text: "channel" }],
        });
        expect(rulesToAcceptSections({ chat: undefined, community })).toEqual({
            title: "Book Club",
            sections: [{ heading: undefined, text: "community" }],
        });
    });

    test("a channel's own, then its community's, each headed with whose they are", () => {
        expect(rulesToAcceptSections({ chat: channel, community })).toEqual({
            title: "#general",
            sections: [
                { heading: "#general", text: "channel" },
                { heading: "Book Club", text: "community" },
            ],
        });
    });
});

describe("agreeing to the rules before joining", () => {
    const agreed: RulesToAccept = {
        chat: { name: "g", text: "be nice" },
        community: undefined,
    };
    const wanted = () => true;

    function rulesFlow(rules: RulesToAccept | undefined | Error, ...outcomes: JoinOutcome[]) {
        const request = vi.fn(async () => outcomes.shift() ?? { kind: "success" as const });
        const readRules = vi.fn(async () => {
            if (rules instanceof Error) throw rules;
            return rules;
        });
        const client = {
            joinGroup: request,
            joinCommunity: request,
            rulesToAcceptBeforeJoining: readRules,
        };
        const join = new JoinFlow<MultiUserChat>(
            (c, target, check, agreedRules) => c.joinGroup(target, check, agreedRules),
            (c, target) => c.rulesToAcceptBeforeJoining(target),
        );
        return { join, client, request, readRules };
    }

    test("rules to agree to come first, and nothing is joined yet", async () => {
        const { join, client, request } = rulesFlow(agreed);

        expect(await join.begin(client, chat, wanted)).toEqual({
            kind: "agree_to_rules",
            rules: agreed,
        });
        expect(request).not.toHaveBeenCalled();
        expect(join.joining).toBeUndefined();
    });

    test("with no rules to agree to, it joins straight away", async () => {
        const { join, client, request } = rulesFlow(undefined);

        expect(await join.begin(client, chat, wanted)).toEqual({ kind: "joined" });
        expect(request).toHaveBeenCalledWith(chat, undefined, undefined);
    });

    test("rules that couldn't be read don't stop the join", async () => {
        const { join, client, request } = rulesFlow(new Error("offline"));

        expect(await join.begin(client, chat, wanted)).toEqual({ kind: "joined" });
        expect(request).toHaveBeenCalledOnce();
    });

    test("nothing is joined or shown if the join isn't wanted once the rules are read", async () => {
        const withRules = rulesFlow(agreed);
        expect(await withRules.join.begin(withRules.client, chat, () => false)).toEqual({
            kind: "not_sent",
        });
        const noRules = rulesFlow(undefined);
        expect(await noRules.join.begin(noRules.client, chat, () => false)).toEqual({
            kind: "not_sent",
        });
        expect(noRules.request).not.toHaveBeenCalled();
        expect(noRules.join.joining).toBeUndefined();
    });

    test("is joining while the rules are read", async () => {
        const { join, client, readRules } = rulesFlow(undefined);
        let answer: (rules: RulesToAccept | undefined) => void = () => {};
        readRules.mockImplementation(() => new Promise((resolve) => (answer = resolve)));

        const begun = join.begin(client, chat, wanted);
        expect(join.joining).toBe(chat);
        answer(agreed);
        await begun;
        expect(join.joining).toBeUndefined();
    });

    test("the rules agreed to go with the join", async () => {
        const { join, client, request } = rulesFlow(agreed);

        expect(await join.join(client, chat, agreed)).toEqual({ kind: "joined" });
        expect(request).toHaveBeenCalledWith(chat, undefined, agreed);
    });

    test("the rules agreed to go with the join through its gates", async () => {
        const { join, client, request } = rulesFlow(
            agreed,
            { kind: "needs_gate_evaluation", gates: [gate] },
            { kind: "failed", message: i18nKey("joinGroupFailed") },
            { kind: "success" },
        );

        expect(await join.join(client, chat, agreed)).toMatchObject({ kind: "evaluate_gates" });
        expect(await join.submitGates(client, gateCheck)).toMatchObject({ kind: "failed" });
        expect(request).toHaveBeenLastCalledWith(chat, gateCheck, agreed);
        expect(await join.submitGates(client, gateCheck)).toEqual({ kind: "joined" });
        expect(request).toHaveBeenLastCalledWith(chat, gateCheck, agreed);
    });

    test("continuing after the gates keeps the rules agreed to", async () => {
        const { join, client, request } = rulesFlow(agreed, {
            kind: "needs_gate_evaluation",
            gates: [gate],
        });

        await join.join(client, chat, agreed);
        expect(await join.continueJoin(client, gateCheck)).toEqual({ kind: "joined" });
        expect(request).toHaveBeenLastCalledWith(chat, gateCheck, agreed);
    });

    test("a closed evaluation drops the rules agreed to with the join", async () => {
        const { join, client, request } = rulesFlow(
            agreed,
            { kind: "needs_gate_evaluation", gates: [gate] },
            { kind: "success" },
        );

        await join.join(client, chat, agreed);
        join.reset();
        await join.join(client, chat);
        expect(request).toHaveBeenLastCalledWith(chat, undefined, undefined);
    });
});
