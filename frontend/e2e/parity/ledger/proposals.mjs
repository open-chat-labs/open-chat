// Proposals: what the old trees let a user do in a proposals group (a group whose subtype is
// governance_proposals): read a proposal's card, vote on it, filter and collapse proposals, and
// make one. Proposing to publish or remove a bot is bot-proposal (bots.mjs), and a store build
// offering no Make proposal is store-proposals (store.mjs). Both new trees draw a proposal with
// the kit's ProposalMessage. The rows here are the gaps the triage of 2026-12-21 found, not yet
// every proposal capability. Legacy refs are under frontend/app/src.

const both = (entry) => ({ desktop: entry, mobile: entry });

export const rows = [
    // Gaps found by the code-reading triage of 2026-12-21. Each names the issue that tracks it.
    {
        id: "proposal-make",
        capability:
            "Make a proposal from a proposals group's menu where its nervous system takes them (a motion, an SNS funds transfer, a token, an achievement, a verification), seeing what it costs first",
        legacy: [
            "components/home/CurrentChatMenu.svelte:102",
            "components/home/proposal/MakeProposalModal.svelte:123",
            "components_mobile/home/CurrentChatMenu.svelte:52",
            "components_mobile/home/proposal/MakeProposalModal.svelte:101",
        ],
        ...both({ missing: "#11199" }),
    },
    {
        id: "proposal-filters",
        capability:
            "Filter a proposals group by proposal type, or Enable all and Disable all: a type switched off shows collapsed",
        legacy: [
            "components/home/CurrentChatMenu.svelte:471",
            "components/home/ProposalGroupFilters.svelte:54",
            "components_mobile/home/CurrentChatMenu.svelte:172",
            "components_mobile/home/ProposalGroupFilters.svelte:34",
        ],
        desktop: {
            untested:
                "built: web/features/conversation/ProposalFiltersScreen.svelte (logic/proposal/proposalFilters.ts)",
        },
        mobile: {
            untested:
                "built: native/features/conversation/ProposalFiltersScreen.svelte (logic/proposal/proposalFilters.ts)",
        },
    },
    {
        id: "proposal-collapse",
        capability: "Collapse one proposal from its menu, and expand a collapsed one",
        legacy: [
            "components/home/ChatMessageMenu.svelte:331",
            "components_mobile/home/ChatMessageOptions.svelte:614",
        ],
        desktop: {
            untested:
                "built: logic/conversation/messageAction.ts (collapse_proposal), web/features/conversation/MessageArea.svelte (expandProposal)",
        },
        mobile: {
            untested:
                "built: logic/conversation/messageAction.ts (collapse_proposal), native/features/conversation/messageMenu.adapter.ts, native/features/conversation/ConversationScreen.svelte (expandProposal)",
        },
    },
    {
        id: "proposal-vote-until-deadline",
        capability: "Vote on a proposal until its deadline, even once it has been decided",
        legacy: [
            "components/home/proposals/ProposalContent.svelte:171",
            "components_mobile/home/proposals/ProposalContent.svelte:99",
        ],
        ...both({
            untested:
                "built: openchat-ui/src/lib/proposalCard.ts (offersVote), logic/conversation/messageRow.ts (proposalVoting)",
        }),
    },
    {
        id: "proposal-your-vote",
        capability: "A proposal you voted on shows which way, whatever its status",
        legacy: [
            "components/home/proposals/ProposalVoteButton.svelte:23",
            "components_mobile/home/proposals/ProposalVoteButton.svelte:30",
        ],
        ...both({
            untested:
                "built: openchat-ui/src/lib/proposalCard.ts (voteShownIn), logic/conversation/messageRow.ts (proposalMessage)",
        }),
    },
    {
        id: "proposal-title-link",
        capability: "A proposal's title links to the proposal's own page",
        legacy: [
            "components/home/proposals/ProposalContent.svelte:196",
            "components_mobile/home/proposals/ProposalContent.svelte:208",
        ],
        ...both({
            untested:
                "built: logic/conversation/messageHandlers.ts (onTitle), openchat-ui/src/lib/components/ProposalMessage.svelte",
        }),
    },
    {
        id: "proposal-id-proposer",
        capability: "A proposal shows its ID, and its proposer linked to the neuron",
        legacy: [
            "components/home/proposals/ProposalContent.svelte:274",
            "components/home/proposals/ProposalContent.svelte:278",
            "components_mobile/home/proposals/ProposalContent.svelte:379",
            "components_mobile/home/proposals/ProposalContent.svelte:400",
        ],
        ...both({
            untested:
                "built: logic/conversation/messageRow.ts (number), logic/conversation/proposalVote.ts (proposerPage), openchat-ui/src/lib/components/ProposalMessage.svelte",
        }),
    },
    {
        id: "proposal-voting-ended",
        capability: "An ended proposal says when voting ended",
        legacy: [
            "components/home/proposals/ProposalVotingProgress.svelte:59",
            "components_mobile/home/proposals/ProposalVotingProgress.svelte:77",
        ],
        ...both({
            untested: "built: logic/conversation/messageRow.ts (proposalWhen)",
        }),
    },
    {
        id: "proposal-passing-explained",
        capability: "A proposal explains in words how it passes, at each of its two thresholds",
        legacy: ["components_mobile/home/proposals/ProposalContent.svelte:434"],
        desktop: {
            untested:
                "built: the kit's ProposalMessage legend names both thresholds (the old desktop card drew two unlabelled marks)",
        },
        mobile: {
            untested:
                "built: native/features/conversation/ProposalSummarySheet.svelte (@client proposalPassing)",
        },
    },
];
