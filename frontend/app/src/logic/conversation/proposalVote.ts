import {
    neuronDashboardUrl,
    neuronLabel,
    proposalDashboardUrl,
    type ChatIdentifier,
    type Message,
    type OpenChat,
    type ProposalContent,
    type ProposalVoteOutcome,
    type ResourceKey,
} from "@client";
import { NamedNeurons } from "@src/stores/namedNeurons";

// Voting on a governance proposal in a proposals chat, and its page, for every tree that shows the
// proposal's card (logic/conversation/messageRow's).

/**
 * Why a vote didn't go through, as the old trees' card showed it in a dialog: no neuron the reader
 * can vote with (their OpenChat principal, to add to a neuron as a hotkey), or each of their
 * neurons that couldn't vote, with why.
 */
export type ProposalVoteProblem =
    | { kind: "no_eligible_neurons"; hotkey: string }
    | {
          kind: "neuron_votes_failed";
          failures: { neuronId: string; label: string; url: string; reason: ResourceKey }[];
      };

/** What a vote came to, for the view: nothing to say, a problem to show, or a failure to toast. */
export type ProposalVoteResult =
    | { kind: "done" }
    | { kind: "problem"; problem: ProposalVoteProblem }
    | { kind: "failed"; message: ResourceKey };

/**
 * The reader's vote on the proposal in `msg` (`voteOnProposal`, which shows it at once and refuses a
 * second one), and what to show if it didn't go through.
 */
export async function voteOnProposal(
    client: Pick<OpenChat, "voteOnProposal" | "tryGetNervousSystem" | "OcIdentityPrincipal">,
    chatId: ChatIdentifier,
    msg: Pick<Message, "messageId" | "messageIndex">,
    content: ProposalContent,
    adopt: boolean,
): Promise<ProposalVoteResult> {
    const outcome = await client.voteOnProposal(
        chatId,
        msg.messageIndex,
        msg.messageId,
        content,
        adopt,
    );
    return proposalVoteResult(outcome, content, client);
}

/** A vote's outcome as the view shows it (`voteOnProposal`'s). */
export function proposalVoteResult(
    outcome: ProposalVoteOutcome,
    content: ProposalContent,
    client: Pick<OpenChat, "tryGetNervousSystem" | "OcIdentityPrincipal">,
): ProposalVoteResult {
    switch (outcome.kind) {
        case "voted":
        case "skipped":
            return { kind: "done" };
        case "no_eligible_neurons":
            return {
                kind: "problem",
                problem: { kind: "no_eligible_neurons", hotkey: client.OcIdentityPrincipal },
            };
        case "neuron_votes_failed": {
            const nns = content.proposal.kind === "nns";
            const root = rootCanister(client, content);
            return {
                kind: "problem",
                problem: {
                    kind: "neuron_votes_failed",
                    failures: outcome.failures.map(({ neuronId, reason }) => ({
                        neuronId,
                        label: neuronLabel(neuronId, NamedNeurons),
                        url: neuronDashboardUrl(neuronId, nns, root),
                        reason,
                    })),
                },
            };
        }
        case "failed":
            return { kind: "failed", message: outcome.message };
    }
}

// what a motion's payload renders as when it says nothing more than its summary
const EMPTY_MOTION_PAYLOAD = "# Motion Proposal:\n## Motion Text:\n\n";

/**
 * The proposal's payload, as markdown, where it says anything: none when it's missing, empty or
 * a motion's bare template, which the old cards never showed.
 */
export function proposalPayload(content: ProposalContent): string | undefined {
    const payload = content.proposal.payloadTextRendering;
    return payload === undefined || payload === EMPTY_MOTION_PAYLOAD || payload.length === 0
        ? undefined
        : payload;
}

/** The proposal's page on the IC dashboard (its summary, payload and votes). */
export function proposalPage(
    client: Pick<OpenChat, "tryGetNervousSystem">,
    content: ProposalContent,
): string {
    return proposalDashboardUrl(content.proposal, rootCanister(client, content));
}

/** The proposer's neuron on the IC dashboard. */
export function proposerPage(
    client: Pick<OpenChat, "tryGetNervousSystem">,
    content: ProposalContent,
): string {
    const { kind, proposer } = content.proposal;
    return neuronDashboardUrl(proposer, kind === "nns", rootCanister(client, content));
}

/**
 * The link its proposer gave the proposal, where it's a web page's: none without one, or for any
 * other scheme, as the text is whatever they typed.
 */
export function proposalLink(content: ProposalContent): string | undefined {
    const url = content.proposal.url;
    return /^https?:\/\//i.test(url) ? url : undefined;
}

function rootCanister(
    client: Pick<OpenChat, "tryGetNervousSystem">,
    content: ProposalContent,
): string {
    return client.tryGetNervousSystem(content.governanceCanisterId)?.rootCanisterId ?? "";
}
