import type { ResourceKey } from "../utils/i18n";
import type { GateCheckFailedReason } from "./chat";
import type { OCError } from "./error";
import type { Offline, Success } from "./response";
import type { Level } from "./structure";

export type EnhancedAccessGate = {
    collectionName: string;
    level: Level;
    expiry: bigint | undefined;
} & AccessGate;
export type EnhancedLeafGate = {
    collectionName: string;
    level: Level;
    expiry: bigint | undefined;
} & LeafGate;

export type AccessGate = LeafGate | CompositeGate;

export type AccessGateConfig = {
    gate: AccessGate;
    expiry: bigint | undefined;
};

export type ActiveLeafGate = Exclude<LeafGate, NoGate>;

export type PreprocessedGate = CredentialGate | PaymentGate | UniquePersonGate;

export type MergeableAccessGate =
    | DiamondGate
    | LifetimeDiamondGate
    | UniquePersonGate
    | LockedGate
    | ReferredByMemberGate;

export type LeafGate =
    | NoGate
    | NeuronGate
    | PaymentGate
    | DiamondGate
    | ChitEarnedGate
    | LifetimeDiamondGate
    | NftGate
    | CredentialGate
    | TokenBalanceGate
    | UniquePersonGate
    | LockedGate
    | ReferredByMemberGate;

export type ChitEarnedGate = {
    kind: "chit_earned_gate";
    minEarned: number;
};

export type ReferredByMemberGate = {
    kind: "referred_by_member_gate";
};

export type LockedGate = {
    kind: "locked_gate";
};

export type CompositeGate = {
    kind: "composite_gate";
    gates: LeafGate[];
    operator: "and" | "or";
};

export type NoGate = { kind: "no_gate" };

export type NftGate = { kind: "nft_gate" };

export type Credential = {
    credentialName: string;
    issuerCanisterId: string;
    issuerOrigin: string;
    credentialType: string;
    credentialArguments?: Record<string, string | number>;
};

export type CredentialGate = {
    kind: "credential_gate";
    credential: Credential;
};

export type VerifiedCredentialArgs = {
    userIIPrincipal: string;
    iiOrigin: string;
    credentialJwts: string[];
};

export type NeuronGate = {
    kind: "neuron_gate";
    governanceCanister: string;
    minStakeE8s?: number;
    minDissolveDelay?: number;
};

export type PaymentGateApproval = { amount: bigint; approvalFee: bigint };

export type PaymentGateApprovals = Map<string, PaymentGateApproval>;

export type PaymentGate = {
    kind: "payment_gate";
    ledgerCanister: string;
    amount: bigint;
    fee: bigint;
};

export type TokenBalanceGate = {
    kind: "token_balance_gate";
    ledgerCanister: string;
    minBalance: bigint;
};

export function isLeafGate(gate: AccessGate): gate is LeafGate {
    return gate.kind !== "composite_gate";
}

export function shouldPreprocessGate(gate: AccessGate): gate is PreprocessedGate {
    return [
        // "unique_person_gate" omitted - DecideAI verification is suspended
        "credential_gate",
        "payment_gate",
        "lifetime_diamond_gate",
        "diamond_gate",
    ].includes(gate.kind);
}

export function isLocked(gate: AccessGate | undefined): boolean {
    if (gate === undefined) return false;
    if (isCompositeGate(gate)) {
        switch (gate.operator) {
            case "and":
                return gate.gates.some(isLockedGate);
            case "or":
                return gate.gates.every(isLockedGate);
        }
    } else {
        return isLockedGate(gate);
    }
}

function isLockedGate(gate: AccessGate): gate is LockedGate {
    return gate.kind === "locked_gate";
}

export function isCompositeGate(gate: AccessGate): gate is CompositeGate {
    return gate.kind === "composite_gate";
}

export function isNeuronGate(gate: AccessGate): gate is NeuronGate {
    return gate.kind === "neuron_gate";
}

export function isPaymentGate(gate: AccessGate): gate is PaymentGate {
    return gate.kind === "payment_gate";
}

export function isBalanceGate(gate: AccessGate): gate is TokenBalanceGate {
    return gate.kind === "token_balance_gate";
}

export function isChitEarnedGate(gate: AccessGate): gate is ChitEarnedGate {
    return gate.kind === "chit_earned_gate";
}

export function isCredentialGate(gate: AccessGate): gate is CredentialGate {
    return gate.kind === "credential_gate";
}

export function isUniquePersonGate(gate: AccessGate): gate is UniquePersonGate {
    return gate.kind === "unique_person_gate";
}

// The unique person ("verified user", DecideAI) concept is suspended. For display purposes we
// strip any unique person gate so that a standalone unique person gate looks like no gate, and a
// composite gate drops it (collapsing to the single remaining gate, or no gate if none remain).
export function stripSuspendedGate(gate: AccessGate): AccessGate {
    if (isUniquePersonGate(gate)) {
        return { kind: "no_gate" };
    }
    if (isCompositeGate(gate)) {
        const remaining = gate.gates.filter((g) => !isUniquePersonGate(g));
        if (remaining.length === 0) {
            return { kind: "no_gate" };
        }
        if (remaining.length === 1) {
            return remaining[0];
        }
        return { ...gate, gates: remaining };
    }
    return gate;
}

export function isLifetimeDiamondGate(gate: AccessGate): gate is LifetimeDiamondGate {
    return gate.kind === "lifetime_diamond_gate";
}

export function isDiamondGate(gate: AccessGate): gate is DiamondGate {
    return gate.kind === "diamond_gate";
}

export type DiamondGate = { kind: "diamond_gate" };

export type LifetimeDiamondGate = { kind: "lifetime_diamond_gate" };

export type UniquePersonGate = { kind: "unique_person_gate" };

export type AccessControlled = {
    gateConfig: AccessGateConfig;
    public: boolean;
    frozen: boolean;
    historyVisible: boolean;
};

export type VersionedRules = Rules & {
    version: number;
};

export type Rules = {
    text: string;
    enabled: boolean;
};

export type UpdatedRules = Rules & {
    newVersion: boolean;
};

/**
 * A group's, channel's or community's rules as someone who isn't a member yet reads them: their
 * text if they're enabled. A group's come without their version, so it's the text that's kept.
 */
export type RulesBeforeJoiningResponse =
    | { kind: "success"; text: string | undefined }
    | OCError
    | Offline;

/** One set of rules to agree to before joining: whose they are (the name), and their text. */
export type RulesToAcceptSet = { name: string; text: string };

/**
 * The rules joining a group, channel or community asks the user to agree to first: each set
 * that's enabled and that the user hasn't accepted yet (a channel's own, and its community's when
 * the user isn't a member of that yet). At least one is there.
 */
export type RulesToAccept =
    | { chat: RulesToAcceptSet; community: RulesToAcceptSet | undefined }
    | { chat: undefined; community: RulesToAcceptSet };

/** Rules the user agreed to as they joined: the text they read, and when (ms since the epoch). */
export type AgreedRules = { text: string; agreedAt: number };

/**
 * The rules the user agreed to as they joined a group, channel or community, which their first
 * message there accepts: by chat (`chatIdentifierToString`) and by community id. Kept in the
 * user's cache on the device, so a reload or a restart before that message doesn't lose them.
 */
export type RulesAgreedOnJoining = {
    chats: ReadonlyMap<string, AgreedRules>;
    communities: ReadonlyMap<string, AgreedRules>;
};

/**
 * A change to the rules agreed to on joining, which the agent makes to what's cached in one
 * transaction (`applyRulesAgreedChange`): none (just read them), rules agreed to as a chat (`key`,
 * `chatIdentifierToString`) and its community were joined, and forgetting them once a message
 * accepted them or the user left the chat or the community (and its channels).
 */
export type RulesAgreedChange =
    | { kind: "read" }
    | {
          kind: "agreed";
          chat: { key: string; text: string } | undefined;
          community: { id: string; text: string } | undefined;
      }
    | { kind: "forget"; chatKey: string; communityId: string | undefined }
    | { kind: "forget_community"; communityId: string };

export function defaultChatRules(level: Level): VersionedRules {
    let text = "";

    if (level !== "channel") {
        text = `- Do not impersonate others in a deceptive or misleading manner
- Do not intentionally share false or misleading information
- Keep messages relevant to the ${level === "community" ? "channel" : "group"}

If you break the rules you might be blocked and/or have your message(s) deleted.`;
    }

    return {
        text,
        enabled: false,
        version: 0,
    };
}

export type GateCheckSucceeded = {
    credentials: string[];
    paymentApprovals: PaymentGateApprovals;
    compositeGateIndex?: number;
};

/**
 * What meets the gate at each level when a channel is joined with its community: each level's join
 * is sent with its own (`joinCommunityThenChannel`). A level that asks for nothing has none.
 */
export type GateChecksByLevel = Partial<Record<Level, GateCheckSucceeded>>;

/**
 * What came of asking to join a group, channel or community. `skipped` means no join was sent:
 * either the user is anonymous (the join is replayed after login) or they are already a member.
 */
export type JoinOutcome =
    | Success
    | { kind: "skipped" }
    | { kind: "needs_gate_evaluation"; gates: EnhancedAccessGate[] }
    // the backend refused the join at a gate: `gates` are the join's, `reason` the kind of
    // requirement it found unmet
    | { kind: "gate_check_failed"; gates: EnhancedAccessGate[]; reason: GateCheckFailedReason }
    | { kind: "failed"; message: ResourceKey };

/**
 * The user joined the channel's community (`community`: its name), but not the channel: `gates` are
 * what the channel still asks for, `failure` why it wasn't joined (`cancelled`: they dismissed the
 * PIN prompt for its payment).
 */
export type JoinedCommunityOnly = {
    kind: "joined_community_only";
    community: string;
    gates: EnhancedAccessGate[];
    failure:
        | { kind: "gate_check_failed"; reason: GateCheckFailedReason }
        | { kind: "failed"; message: ResourceKey }
        | { kind: "cancelled" };
};
