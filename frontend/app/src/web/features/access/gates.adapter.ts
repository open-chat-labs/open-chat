import {
    editableGates,
    gateWithHidden,
    type AccessGateConfig,
    type ActiveLeafGate,
    type CryptocurrencyDetails,
    type ResourceKey,
} from "@client";
import type { GateAsset } from "@openchat/ui/src/features/components/AccessGates.svelte";
import type { AccessGateRule, AccessGatesState } from "@openchat/ui/src/lib/types";
import {
    gateCountProblem,
    MAX_GATES,
    OFFERED_GATE_TYPES,
    ruleGate,
    ruleProblem,
} from "@src/logic/access/gateRules";
import {
    DAY_MS,
    gateAmountText,
    gateBalanceTokens,
    gateNervousSystems,
    gateTokens,
    neuronGateText,
    type GateLookups,
} from "@src/logic/access/gateValues";

export type { GateLookups };

// A chat's or community's gate config to and from AccessGates' state. The editor never shows the
// suspended unique-person gate or a gate it has no row for, and writing back keeps them
// (editableGates / gateWithHidden). A rule the user left as it was is written back as the gate it
// came from, so reading and saving never changes a gate. The values themselves are read and
// written as the native gates page does (logic/access/gateValues).

// AccessGates' own interval labels, by their length in days
const INTERVAL_LABELS: Record<number, string> = {
    1: "1 day",
    7: "1 week",
    14: "2 weeks",
    30: "1 month",
    90: "3 months",
    180: "6 months",
};

function toRule(
    gate: ActiveLeafGate,
    id: string,
    lookups: GateLookups,
): AccessGateRule | undefined {
    const rule = { id, asset: "", a: "", b: "" };
    switch (gate.kind) {
        case "lifetime_diamond_gate":
            return { ...rule, type: "lifetime" };
        case "diamond_gate":
            return { ...rule, type: "diamond" };
        case "locked_gate":
            return { ...rule, type: "locked" };
        case "credential_gate":
            return { ...rule, type: "credential" };
        case "chit_earned_gate":
            return { ...rule, type: "chit", a: String(gate.minEarned) };
        case "payment_gate":
            return {
                ...rule,
                type: "payment",
                asset: gate.ledgerCanister,
                a: gateAmountText(gate.amount, lookups.tokens.get(gate.ledgerCanister)?.decimals),
            };
        case "token_balance_gate":
            return {
                ...rule,
                type: "balance",
                asset: gate.ledgerCanister,
                a: gateAmountText(
                    gate.minBalance,
                    lookups.tokens.get(gate.ledgerCanister)?.decimals,
                ),
            };
        case "neuron_gate": {
            const { days, stake } = neuronGateText(gate, lookups);
            return { ...rule, type: "neuron", asset: gate.governanceCanister, a: days, b: stake };
        }
        default:
            return undefined;
    }
}

/** AccessGates' `value` for a gate config. */
export function gatesState(config: AccessGateConfig, lookups: GateLookups): AccessGatesState {
    const { shown, operator } = editableGates(config.gate);
    const rules = shown.flatMap((gate, i) => toRule(gate, `g${i}`, lookups) ?? []);
    const days = config.expiry === undefined ? undefined : Number(config.expiry) / DAY_MS;
    return {
        count: rules.length,
        joiner: operator === "or" ? "Any" : "All",
        rules,
        complete: true,
        intervalOn: config.expiry !== undefined,
        every: days === undefined ? "1 month" : (INTERVAL_LABELS[days] ?? `${days} days`),
        everyDays: days,
    };
}

const sameRule = (a: AccessGateRule, b: AccessGateRule) =>
    a.type === b.type && a.asset === b.asset && a.a === b.a && a.b === b.b;

// The gate a rule left as it was came from, in `original`; undefined for a new or changed rule
function untouchedGate(
    rule: AccessGateRule,
    original: AccessGateConfig,
    lookups: GateLookups,
): ActiveLeafGate | undefined {
    const { shown } = editableGates(original.gate);
    const before = gatesState(original, lookups);
    const index = before.rules.findIndex((r) => r.id === rule.id);
    return index >= 0 && sameRule(before.rules[index], rule) ? shown[index] : undefined;
}

/**
 * Why AccessGates' state can't be saved: a new or changed rule that makes no gate (which
 * `gateConfig` would otherwise leave out), or more than MAX_GATES gates. Undefined when it can.
 */
export function gatesProblem(
    state: AccessGatesState,
    original: AccessGateConfig,
    lookups: GateLookups,
): ResourceKey | undefined {
    for (const rule of state.rules) {
        if (untouchedGate(rule, original, lookups)) continue;
        const problem = ruleProblem(rule, lookups);
        if (problem) return problem;
    }
    return gateCountProblem(gateConfig(state, original, lookups).gate);
}

/**
 * The gate config AccessGates' state makes, from the `original` it was opened with. Rules left as
 * they were are their original gates; a rule that makes no gate is left out (`gatesProblem`
 * says so first).
 */
export function gateConfig(
    state: AccessGatesState,
    original: AccessGateConfig,
    lookups: GateLookups,
): AccessGateConfig {
    const before = gatesState(original, lookups);
    const gates = state.rules.flatMap(
        (rule) => untouchedGate(rule, original, lookups) ?? ruleGate(rule, lookups) ?? [],
    );
    const gate = gateWithHidden(gates, state.joiner === "Any" ? "or" : "and", original.gate);

    let expiry: bigint | undefined = undefined;
    if (state.intervalOn && gate.kind !== "no_gate") {
        expiry =
            state.every === before.every && original.expiry !== undefined
                ? original.expiry
                : state.everyDays !== undefined
                  ? BigInt(state.everyDays * DAY_MS)
                  : original.expiry;
    }
    return { gate, expiry };
}

/** The gate editor's props, as GroupSettingsDialog and CreateGroupDialog take them. */
export type GateEditorProps = {
    gateTokens: GateAsset[];
    gateBalanceTokens: GateAsset[];
    gateSystems: GateAsset[];
    gateTypes: string[];
    gateMax: number;
};

/**
 * The gate editor's props (spread onto the dialogs): the tokens and nervous systems the old gate
 * editors offered (payment gates' tokens, every token for balance gates), the gate types offered to
 * add (never unique-person) and the most gates there may be.
 */
export function gateAssets(lookups: GateLookups): GateEditorProps {
    const asset = (token: CryptocurrencyDetails): GateAsset => ({
        id: token.ledger,
        symbol: token.symbol,
        name: token.name,
    });
    return {
        gateTokens: gateTokens(lookups).map(asset),
        gateBalanceTokens: gateBalanceTokens(lookups).map(asset),
        gateSystems: gateNervousSystems(lookups).map((ns) => ({
            id: ns.governanceCanisterId,
            symbol: ns.token.symbol,
            name: ns.token.name,
        })),
        gateTypes: OFFERED_GATE_TYPES,
        gateMax: MAX_GATES,
    };
}
