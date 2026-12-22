// What a poll's card says of its rules and its votes (PollMessage).

/** A poll's rules, as its card needs them. */
export interface PollRules {
  publicVotes: boolean;
  multiple: boolean;
  canChange: boolean;
  /** Nobody sees the results until it ends, voting or not. */
  resultsAtEnd: boolean;
}

/** A rule's chip: its label's resource key and its icon. */
export interface PollRule {
  label: string;
  icon: string;
}

/** The chips under a poll's question. Whether a vote can be changed is always said, as is a hidden result. */
export function pollRules(poll: PollRules): PollRule[] {
  return [
    poll.publicVotes ? { label: 'ui.pollMessage.publicVotes', icon: 'eye' } : { label: 'ui.pollMessage.anonymous', icon: 'eye-off' },
    poll.multiple ? { label: 'ui.pollMessage.pickAny', icon: 'check-double' } : { label: 'ui.pollMessage.pickOne', icon: 'check' },
    poll.canChange ? { label: 'ui.pollMessage.canChangeVote', icon: 'rotate-back' } : { label: 'ui.pollMessage.cannotChangeVote', icon: 'lock' },
    ...(poll.resultsAtEnd ? [{ label: 'ui.pollBuilderDialog.summary.resultsHidden', icon: 'timer' }] : []),
  ];
}

/** The footer's resource key. Voting shows no results on a poll that keeps them to its end, so it gives the count instead. */
export function pollFoot(card: { closed: boolean; showResults: boolean; resultsAtEnd: boolean }): string {
  if (card.closed) return 'ui.pollMessage.footClosed';
  return card.showResults || card.resultsAtEnd ? 'ui.pollMessage.footVoted' : 'ui.pollMessage.footHidden';
}
