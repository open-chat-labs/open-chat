// What a governance proposal's card (ProposalMessage) offers and says about the viewer's vote. A proposal's decision
// and its voting are two things: one decided early stays open for votes until its deadline (the votes still earn
// rewards), and one still marked open stops taking votes at its deadline. The card doesn't know the deadline, so it
// follows what the host says (#11204).

export type ProposalVote = 'adopt' | 'reject';
export type ProposalState = 'open' | 'rejected' | 'expired' | 'adopted' | 'executed' | 'failed';

/**
 * Whether the card offers Adopt and Reject: while the host says the viewer can vote (`canVote`) and they haven't,
 * whatever the proposal's state. A host that doesn't say leaves it to the state: an open proposal can be voted on.
 */
export function offersVote(state: ProposalState, mine: ProposalVote | null, canVote: boolean | undefined): boolean {
  return mine === null && (canVote ?? state === 'open');
}

/**
 * Where the card says which way the viewer voted, null with no vote. An open proposal says it in its outcome pill, in
 * place of Open or Passing. A decided one keeps its decision there, and says the vote in a pill of its own beside it.
 */
export function voteShownIn(state: ProposalState, mine: ProposalVote | null): 'outcome' | 'pill' | null {
  if (mine === null) return null;
  return state === 'open' ? 'outcome' : 'pill';
}
