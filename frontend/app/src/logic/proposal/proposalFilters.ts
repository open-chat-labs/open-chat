import { groupBy, type ChatSummary } from "@client";
import type { ProposalActionCategory } from "@src/stores/proposalSections";
import { OC_GOVERNANCE_CANISTER_ID } from "@src/utils/sns";

// A proposals chat's filters (every tree's): its proposals' types, each shown or collapsed
// (`FilteredProposals`), in sections by the canister their action is for in OpenChat's own
// proposals chat.

/** A section's heading (a resource key); none for the one section of any other chat. */
export const PROPOSAL_SECTION_LABELS: Record<ProposalActionCategory, string> = {
    all: "",
    unknown: "proposal.unknownActionCategory",
    builtIn: "proposal.builtInAction",
    userIndex: "proposal.userIndexAction",
    groupIndex: "proposal.groupIndexAction",
    notifications: "proposal.notificationsAction",
    proposalsBot: "proposal.proposalsBotAction",
    storageIndex: "proposal.storageIndexAction",
    cyclesDispenser: "proposal.cyclesDispenserAction",
    registry: "proposal.registryAction",
    neuronController: "proposal.neuronControllerAction",
    openchatInstaller: "proposal.openchatInstallerAction",
};

/** Whether a chat's proposal types are in sections: OpenChat's own proposals chat's are. */
export function proposalTypesInSections(chat: ChatSummary): boolean {
    return (
        chat.kind !== "direct_chat" &&
        chat.subtype?.governanceCanisterId === OC_GOVERNANCE_CANISTER_ID
    );
}

/** The section an OpenChat proposal's action is in, by its id's range. */
function actionCategory(id: number): ProposalActionCategory {
    if (id < 1000) return "builtIn";
    if (id < 2000) return "userIndex";
    if (id < 3000) return "groupIndex";
    if (id < 4000) return "notifications";
    if (id < 5000) return "proposalsBot";
    if (id < 6000) return "storageIndex";
    if (id < 7000) return "cyclesDispenser";
    if (id < 8000) return "registry";
    if (id < 9000) return "neuronController";
    if (id < 10000) return "openchatInstaller";
    return "unknown";
}

/**
 * A chat's proposal types (`proposalTopicsStore`: id and name) in their sections, in the order
 * they come: all in one ("all") unless `inSections`.
 */
export function proposalFilterSections(
    topics: Iterable<[number, string]>,
    inSections: boolean,
): [ProposalActionCategory, [number, string][]][] {
    return [...groupBy(topics, ([id]) => (inSections ? actionCategory(id) : "all"))];
}
