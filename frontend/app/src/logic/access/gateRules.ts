import {
    hasAccessGateChanged,
    stripSuspendedGate,
    type AccessGate,
    type AccessGateConfig,
    type ActiveLeafGate,
    type Level,
    type ResourceKey,
} from "@client";
import type { AccessGateRule } from "@openchat/ui/src/lib/types";
import { i18nKey } from "@src/i18n/i18n";
import {
    balanceGateOf,
    chitGateOf,
    neuronGateOf,
    paymentGateOf,
    paymentPriceProblem,
    type GateLookups,
} from "./gateValues";

// What a gate editor may save, and who may change gates, as the old editors had it. Gates decide
// who may join, so a gate the user entered is either saved or the save is refused with a reason.

/**
 * The gate types AccessGates offers to add: not unique-person (suspended) or credential
 * (AccessGates can't pick a credential yet; one already there still shows).
 */
export const OFFERED_GATE_TYPES: string[] = [
    "lifetime",
    "diamond",
    "neuron",
    "payment",
    "balance",
    "locked",
    "chit",
];

/** The most gates a chat or community may have: the old editors stopped adding at 10. */
export const MAX_GATES = 10;

/**
 * The gate an AccessGates rule makes, or undefined when it doesn't make one (`ruleProblem` says
 * why). A neuron gate's fields are optional, but one typed that the gate would leave out (not a
 * number above 0) makes no gate rather than a gate without it.
 */
export function ruleGate(rule: AccessGateRule, lookups: GateLookups): ActiveLeafGate | undefined {
    switch (rule.type) {
        case "lifetime":
            return { kind: "lifetime_diamond_gate" };
        case "diamond":
            return { kind: "diamond_gate" };
        case "locked":
            return { kind: "locked_gate" };
        case "chit":
            return chitGateOf(rule.a);
        case "payment": {
            const token = lookups.tokens.get(rule.asset);
            return token && paymentGateOf(token, rule.a);
        }
        case "balance": {
            const token = lookups.tokens.get(rule.asset);
            return token && balanceGateOf(token, rule.a);
        }
        case "neuron": {
            const ns = lookups.nervousSystems.get(rule.asset);
            if (ns === undefined) return undefined;
            const gate = neuronGateOf(ns, rule.a, rule.b);
            const lost =
                (rule.a.trim() !== "" && gate.minDissolveDelay === undefined) ||
                (rule.b.trim() !== "" && gate.minStakeE8s === undefined);
            return lost ? undefined : gate;
        }
        // unique-person is suspended, and a new credential gate has no credential to name
        default:
            return undefined;
    }
}

/** Why an AccessGates rule can't be saved; undefined only when `ruleGate` makes its gate. */
export function ruleProblem(rule: AccessGateRule, lookups: GateLookups): ResourceKey | undefined {
    if (ruleGate(rule, lookups) !== undefined) return undefined;
    switch (rule.type) {
        case "chit":
            return i18nKey("access.chitInvalid");
        case "payment": {
            const token = lookups.tokens.get(rule.asset);
            if (token !== undefined) {
                return paymentPriceProblem(token, rule.a) ?? i18nKey("access.priceInvalid");
            }
            break;
        }
        case "balance":
            if (lookups.tokens.has(rule.asset)) return i18nKey("access.minBalanceInvalid");
            break;
        case "neuron":
            if (lookups.nervousSystems.has(rule.asset)) return i18nKey("access.neuronInvalid");
            break;
    }
    return i18nKey("access.gateInvalid");
}

/** Why a gate can't be saved for having more than MAX_GATES gates in it; undefined otherwise. */
export function gateCountProblem(gate: AccessGate): ResourceKey | undefined {
    const count =
        gate.kind === "composite_gate" ? gate.gates.length : gate.kind === "no_gate" ? 0 : 1;
    return count > MAX_GATES ? i18nKey("access.tooManyGates", { n: MAX_GATES }) : undefined;
}

/**
 * Whether gates can be added or changed: Diamond's only when a group or community is created
 * (never a channel), as the old editors had it. Editing an existing one's gates doesn't ask for it,
 * and the backend doesn't check it.
 */
export function canAddGates(isDiamond: boolean, creating: boolean, level: Level): boolean {
    return isDiamond || !creating || level === "channel";
}

/**
 * Whether non-members may still preview a group's messages once its gates go from `before` to
 * `after`: not once a gate is added or changed, as the old editors had it.
 */
export function messagesVisibleWithGates(
    visible: boolean | undefined,
    before: AccessGateConfig,
    after: AccessGateConfig,
): boolean | undefined {
    const gated =
        hasAccessGateChanged(after, before) && stripSuspendedGate(after.gate).kind !== "no_gate";
    return visible && gated ? false : visible;
}
