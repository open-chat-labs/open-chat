import {
    chatIdentifiersEqual,
    type CommunitySummary,
    type EnhancedAccessGate,
    type GateCheckFailedReason,
    type GateCheckSucceeded,
    type GateChecksByLevel,
    type JoinCommunity,
    type JoinGroup,
    type JoinOutcome,
    type JoinedCommunityOnly,
    type MultiUserChat,
    i18nKey,
    type OpenChat,
    type ResourceKey,
    type RulesToAccept,
} from "@client";

// Joining a group, channel or community from its preview, shared by every tree (it was
// utils/preview.svelte.ts). The client does the join (`joinGroup`, `joinCommunity`); this keeps what
// the views show while it happens (the Join button's spinner, the gates to evaluate, the gates that
// weren't met) and says what the view should do next as a `JoinStep`, which each tree renders its
// own way (an evaluator, a toast, a dialog).
//
// The new trees start a join with `beginJoin`, which first reads the rules of what's joined: with
// rules to agree to it answers `agree_to_rules`, the view shows them with "Agree and join", and
// `agreeAndJoin` carries on (through the gates, if any). The client keeps what was agreed to, and
// the first message sent there accepts it. The old trees join with `startJoin` and are asked to
// accept the rules before their first message, as before.

/** What to join: a group or channel, or a whole community. */
export type JoinTarget =
    | { kind: "group"; chat: MultiUserChat }
    | { kind: "community"; community: CommunitySummary };

/** What a join asks of the view next. */
export type JoinStep =
    | { kind: "joined" }
    // nothing was sent: a guest's join (recorded for after sign-in, which is opened), or a member's
    | { kind: "not_sent" }
    // there are gates the user must meet first: show them, then `continueJoin` with what they gave
    | { kind: "evaluate_gates"; gates: EnhancedAccessGate[] }
    // the backend found a gate the user doesn't meet: `reason` names the requirement (the gates'
    // evaluation marks it unmet), and the join is kept, as for `evaluate_gates`, to send again
    | { kind: "gate_check_failed"; gates: EnhancedAccessGate[]; reason: GateCheckFailedReason }
    | { kind: "failed"; message: ResourceKey }
    // the user dismissed the PIN prompt for a payment: nothing joined, nothing to say
    | { kind: "cancelled" };

/** How a join from the new trees starts: the rules to agree to first, or as `JoinStep`. */
export type JoinStart = { kind: "agree_to_rules"; rules: RulesToAccept } | JoinStep;

/** What the view does with a join's outcome. Every outcome but success says something. */
export function joinStep(outcome: JoinOutcome): JoinStep {
    switch (outcome.kind) {
        case "success":
            return { kind: "joined" };
        case "skipped":
            return { kind: "not_sent" };
        case "needs_gate_evaluation":
            return { kind: "evaluate_gates", gates: outcome.gates };
        case "gate_check_failed":
            return { kind: "gate_check_failed", gates: outcome.gates, reason: outcome.reason };
        case "failed":
            return { kind: "failed", message: outcome.message };
        default:
            return outcome satisfies never;
    }
}

/**
 * Why a join didn't go through, as a toast says it: for a gate the backend found unmet, when
 * there's no requirement shown to mark (the new trees mark the one it names in the gates' dialog).
 */
export function joinFailure(
    step: Extract<JoinStep, { kind: "failed" | "gate_check_failed" }>,
): ResourceKey {
    return step.kind === "failed" ? step.message : i18nKey("access.gateCheckFailed");
}

type JoinClient = Pick<OpenChat, "joinGroup" | "joinCommunity">;
type RulesClient = JoinClient & Pick<OpenChat, "rulesToAcceptBeforeJoining">;

/**
 * One kind of join (groups and channels, or communities). `joining` is the one on its way to the
 * backend (through the PIN prompt and the payment approval too); `evaluating` the one whose gates
 * are being evaluated, which `continueJoin` carries on with and `reset` drops. The rules agreed to
 * before the join go with it, through the gates' evaluation too.
 */
export class JoinFlow<T> {
    #request: (
        client: JoinClient,
        target: T,
        gateCheck?: GateCheckSucceeded,
        agreedRules?: RulesToAccept,
    ) => Promise<JoinOutcome>;
    #rules: (client: RulesClient, target: T) => Promise<RulesToAccept | undefined>;
    #joining = $state.raw<T | undefined>();
    #evaluating = $state.raw<T | undefined>();
    #agreedRules: RulesToAccept | undefined;
    #gatesToEvaluate = $state.raw<EnhancedAccessGate[]>([]);
    #gateCheckFailed = $state.raw<EnhancedAccessGate[]>([]);

    constructor(
        request: (
            client: JoinClient,
            target: T,
            gateCheck?: GateCheckSucceeded,
            agreedRules?: RulesToAccept,
        ) => Promise<JoinOutcome>,
        rules: (client: RulesClient, target: T) => Promise<RulesToAccept | undefined>,
    ) {
        this.#request = request;
        this.#rules = rules;
    }

    get joining(): T | undefined {
        return this.#joining;
    }

    get evaluating(): T | undefined {
        return this.#evaluating;
    }

    get gatesToEvaluate(): EnhancedAccessGate[] {
        return this.#gatesToEvaluate;
    }

    get gateCheckFailed(): EnhancedAccessGate[] {
        return this.#gateCheckFailed;
    }

    /** Joins, `agreedRules` being the rules the user agreed to first (none from the old trees). */
    join(client: JoinClient, target: T, agreedRules?: RulesToAccept): Promise<JoinStep> {
        this.reset();
        this.#agreedRules = agreedRules;
        return this.#send(client, target);
    }

    /**
     * Starts a join from the new trees: the rules to agree to first if there are any (busy while
     * they're read), else the join itself. Nothing (`not_sent`) if, by the time the rules have
     * been read, the join is no longer `wanted` (the user has gone to another page).
     */
    async begin(client: RulesClient, target: T, wanted: () => boolean): Promise<JoinStart> {
        this.reset();
        this.#joining = target;
        let rules: RulesToAccept | undefined;
        try {
            rules = await this.#rules(client, target);
        } catch {
            // the client says nothing when it can't read them: the first send asks instead
            rules = undefined;
        } finally {
            if (this.#joining === target) this.#joining = undefined;
        }
        if (!wanted()) return { kind: "not_sent" };
        if (rules !== undefined) return { kind: "agree_to_rules", rules };
        return this.#send(client, target);
    }

    /** Carries on with the join whose gates were evaluated; nothing if it was dropped meanwhile. */
    async continueJoin(client: JoinClient, gateCheck: GateCheckSucceeded): Promise<JoinStep> {
        const target = this.#evaluating;
        if (target === undefined) return { kind: "not_sent" };
        const agreedRules = this.#agreedRules;
        this.reset();
        this.#agreedRules = agreedRules;
        return this.#send(client, target, gateCheck);
    }

    /**
     * As `continueJoin`, for an evaluator that stays open until the join goes through: the join is
     * kept while it doesn't (a dismissed PIN prompt, a failed approval or join, a gate the backend
     * found unmet), so the same `gateCheck` can be sent again; once joined (or not sent) it's
     * dropped. Nothing if it was dropped meanwhile.
     */
    async submitGates(client: JoinClient, gateCheck: GateCheckSucceeded): Promise<JoinStep> {
        const target = this.#evaluating;
        if (target === undefined) return { kind: "not_sent" };
        const step = await this.#send(client, target, gateCheck);
        if (step.kind === "joined" || step.kind === "not_sent") this.reset();
        return step;
    }

    /**
     * As `submitGates`, for a join sent another way (`request`), which may get the user into only
     * the community of the channel they're joining: the join is kept then too, to try the channel
     * again. One at a time: pressed again while it's on its way, nothing more is sent.
     */
    async submitWith(
        request: (
            target: T,
            agreedRules?: RulesToAccept,
        ) => Promise<JoinOutcome | JoinedCommunityOnly>,
    ): Promise<JoinStep | JoinedCommunityOnly> {
        const target = this.#evaluating;
        if (target === undefined) return { kind: "not_sent" };
        if (this.#joining === target) return { kind: "cancelled" };
        this.#joining = target;
        let outcome: JoinOutcome | JoinedCommunityOnly;
        try {
            outcome = await request(target, this.#agreedRules);
        } catch {
            // the client rejects only when the PIN prompt for a payment is dismissed
            return { kind: "cancelled" };
        } finally {
            if (this.#joining === target) this.#joining = undefined;
        }
        if (outcome.kind === "joined_community_only") return outcome;
        const step = joinStep(outcome);
        if (step.kind === "joined" || step.kind === "not_sent") this.reset();
        return step;
    }

    /** The gates' evaluation, or the gate check failure, was closed. */
    reset(): void {
        this.#evaluating = undefined;
        this.#agreedRules = undefined;
        this.#gatesToEvaluate = [];
        this.#gateCheckFailed = [];
    }

    async #send(client: JoinClient, target: T, gateCheck?: GateCheckSucceeded): Promise<JoinStep> {
        this.#joining = target;
        let step: JoinStep;
        try {
            step = joinStep(await this.#request(client, target, gateCheck, this.#agreedRules));
        } catch {
            // the client rejects only when the PIN prompt for a payment is dismissed
            step = { kind: "cancelled" };
        } finally {
            // another join may have started meanwhile: it stays busy until it settles itself
            if (this.#joining === target) this.#joining = undefined;
        }
        if (step.kind === "evaluate_gates") {
            this.#evaluating = target;
            this.#gatesToEvaluate = step.gates;
        } else if (step.kind === "gate_check_failed") {
            // kept to send again once the user has met what was refused (submitGates)
            this.#evaluating = target;
            this.#gateCheckFailed = step.gates;
        }
        return step;
    }
}

/** Joining groups and channels. */
export const groupJoin = new JoinFlow<MultiUserChat>(
    (client, chat, gateCheck, agreedRules) => client.joinGroup(chat, gateCheck, agreedRules),
    (client, chat) => client.rulesToAcceptBeforeJoining(chat),
);

/** Joining communities. */
export const communityJoin = new JoinFlow<CommunitySummary>(
    (client, community, gateCheck, agreedRules) =>
        client.joinCommunity(community, gateCheck, agreedRules),
    (client, community) => client.rulesToAcceptBeforeJoining(community),
);

/** Starts joining a group, channel or community. */
export function startJoin(client: JoinClient, target: JoinTarget): Promise<JoinStep> {
    return target.kind === "group"
        ? groupJoin.join(client, target.chat)
        : communityJoin.join(client, target.community);
}

/**
 * Starts joining from the new trees: the rules to agree to first (`agree_to_rules`, then
 * `agreeAndJoin`), else as `startJoin`; nothing if the join is no longer `wanted` once the rules
 * have been read (`JoinFlow.begin`).
 */
export function beginJoin(
    client: RulesClient,
    target: JoinTarget,
    wanted: () => boolean,
): Promise<JoinStart> {
    return target.kind === "group"
        ? groupJoin.begin(client, target.chat, wanted)
        : communityJoin.begin(client, target.community, wanted);
}

/** Joins once the user agreed to the rules `beginJoin` gave; the gates, if any, come next. */
export function agreeAndJoin(
    client: JoinClient,
    target: JoinTarget,
    rules: RulesToAccept,
): Promise<JoinStep> {
    return target.kind === "group"
        ? groupJoin.join(client, target.chat, rules)
        : communityJoin.join(client, target.community, rules);
}

/** Carries on with a join once its gates were evaluated. */
export function continueJoin(
    client: JoinClient,
    target: JoinTarget,
    gateCheck: GateCheckSucceeded,
): Promise<JoinStep> {
    return target.kind === "group"
        ? groupJoin.continueJoin(client, gateCheck)
        : communityJoin.continueJoin(client, gateCheck);
}

/** As `continueJoin`, keeping the join while it doesn't go through (`JoinFlow.submitGates`). */
export function submitGates(
    client: JoinClient,
    target: JoinTarget,
    gateCheck: GateCheckSucceeded,
): Promise<JoinStep> {
    return target.kind === "group"
        ? groupJoin.submitGates(client, gateCheck)
        : communityJoin.submitGates(client, gateCheck);
}

/**
 * As `submitGates`, joining a channel's community first, if the user isn't in it, then the channel,
 * each with what its own level was met with (#11454).
 */
export function submitGatesByLevel(
    client: JoinClient & Pick<OpenChat, "joinCommunityThenChannel">,
    target: JoinTarget,
    gateCheck: GateCheckSucceeded,
    checks: GateChecksByLevel,
): Promise<JoinStep | JoinedCommunityOnly> {
    if (target.kind === "community") return submitGates(client, target, gateCheck);
    return groupJoin.submitWith((chat, agreedRules) =>
        chat.kind === "channel"
            ? client.joinCommunityThenChannel(chat, checks, agreedRules)
            : client.joinGroup(chat, gateCheck, agreedRules),
    );
}

/** Drops a join whose gates were being evaluated (the evaluator was closed). */
export function dropJoin(target: JoinTarget): void {
    if (target.kind === "group") groupJoin.reset();
    else communityJoin.reset();
}

/** Whether this target's join is on its way. */
export function isJoining(target: JoinTarget): boolean {
    if (target.kind === "group") {
        const joining = groupJoin.joining;
        return joining !== undefined && chatIdentifiersEqual(joining.id, target.chat.id);
    }
    return communityJoin.joining?.id.communityId === target.community.id.communityId;
}

/** The name of what's being joined. */
export function joinTargetName(target: JoinTarget): string {
    return target.kind === "group" ? target.chat.name : target.community.name;
}

/**
 * The rules to agree to before joining, a section per set: a channel's own, then its
 * community's, each headed with whose they are when there are both. The title names the first.
 */
export function rulesToAcceptSections(rules: RulesToAccept): {
    title: string;
    sections: { heading: string | undefined; text: string }[];
} {
    const sets = [rules.chat, rules.community].filter((set) => set !== undefined);
    return {
        title: sets[0].name,
        sections: sets.map((set) => ({
            heading: sets.length > 1 ? set.name : undefined,
            text: set.text,
        })),
    };
}

/** A guest's join, recorded before sign-in (`client.takePostLoginJoin`), as a target. */
export function postLoginTarget(join: JoinGroup | JoinCommunity): JoinTarget {
    return join.kind === "join_group"
        ? { kind: "group", chat: join.group }
        : { kind: "community", community: join.community };
}
