import { i18nKey, type ResourceKey } from "@client";

export type ProposalType =
    | "motion"
    | "publish_bot"
    | "remove_bot"
    | "transfer_sns_funds"
    | "register_external_achievement"
    | "advance_sns_target_version"
    | "add_token"
    | "update_token"
    | "set_community_verification"
    | "set_group_verification"
    | "revoke_community_verification"
    | "revoke_group_verification";

const ANY_SNS_PROPOSAL_TYPES: ProposalType[] = [
    "motion",
    "transfer_sns_funds",
    "advance_sns_target_version",
];

// The types with no fields of their own, only a title, link and summary
export const FIELDLESS_PROPOSAL_TYPES: ProposalType[] = ["motion", "advance_sns_target_version"];

// These execute OpenChat's own SNS functions, so only the CHAT SNS can carry them out.
export const CHAT_ONLY_PROPOSAL_TYPES: ProposalType[] = [
    "register_external_achievement",
    "add_token",
    "update_token",
    "publish_bot",
    "remove_bot",
    "set_community_verification",
    "set_group_verification",
    "revoke_community_verification",
    "revoke_group_verification",
];

// The proposal types to offer for an SNS, identified by its governance token symbol.
export function proposalTypesFor(symbol: string): ProposalType[] {
    return symbol === "CHAT"
        ? [...ANY_SNS_PROPOSAL_TYPES, ...CHAT_ONLY_PROPOSAL_TYPES]
        : ANY_SNS_PROPOSAL_TYPES;
}

// The types v3's forms don't have fields for yet: publishing and removing a bot wait on #10984, and
// verification is #11199
const NOT_IN_V3: ProposalType[] = [
    "publish_bot",
    "remove_bot",
    "set_community_verification",
    "set_group_verification",
    "revoke_community_verification",
    "revoke_group_verification",
];

// The proposal types v3's forms offer for an SNS
export function v3ProposalTypesFor(symbol: string): ProposalType[] {
    return proposalTypesFor(symbol).filter((type) => !NOT_IN_V3.includes(type));
}

export function proposalTypeLabel(type: ProposalType): ResourceKey {
    switch (type) {
        case "motion":
            return i18nKey("Motion");
        case "transfer_sns_funds":
            return i18nKey("Transfer SNS funds");
        case "advance_sns_target_version":
            return i18nKey("Advance SNS target version");
        case "register_external_achievement":
            return i18nKey("Register external achievement");
        case "add_token":
            return i18nKey("Add token");
        case "update_token":
            return i18nKey("Update token");
        case "publish_bot":
            return i18nKey("Publish a bot");
        case "remove_bot":
            return i18nKey("bots.manage.remove");
        case "set_community_verification":
            return i18nKey("verified.verify", undefined, "community", true);
        case "set_group_verification":
            return i18nKey("verified.verify", undefined, "group", true);
        case "revoke_community_verification":
            return i18nKey("verified.revoke", undefined, "community", true);
        case "revoke_group_verification":
            return i18nKey("verified.revoke", undefined, "group", true);
    }
}
