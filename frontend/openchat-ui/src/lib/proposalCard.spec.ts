import { describe, expect, test } from 'vitest';
import { offersVote, takesVotes, voteShownIn, type ProposalState } from './proposalCard';

const DECIDED: ProposalState[] = ['adopted', 'executed', 'rejected', 'failed', 'expired'];

describe("a proposal card's vote", () => {
  // #11204 invariant 1
  test('is offered whatever the state while the host says the viewer can vote and they have not', () => {
    for (const state of ['open', ...DECIDED] as const) {
      expect(offersVote(state, null, true, true)).toBe(true);
      expect(offersVote(state, 'adopt', true, true)).toBe(false);
    }
  });

  // #11204 invariant 3: the host's canVote is false from the deadline on (messageRow.spec.ts)
  test('is not offered once the host says the viewer cannot vote, even on a proposal still open', () => {
    expect(offersVote('open', null, false, true)).toBe(false);
    expect(offersVote('adopted', null, false, true)).toBe(false);
  });

  test('goes by the state for a host that does not say', () => {
    expect(offersVote('open', null, undefined, true)).toBe(true);
    expect(offersVote('executed', null, undefined, true)).toBe(false);
  });

  // #11278 invariant 1: v3 mobile's pinned messages and message info pass the row's vote and no handler
  test('is never offered where pressing it does not vote', () => {
    const noHandler = takesVotes(null, undefined);
    expect(offersVote('open', null, true, noHandler)).toBe(false);
    expect(offersVote('adopted', null, true, noHandler)).toBe(false);
    expect(takesVotes(null, () => {})).toBe(true);
    // the card keeps the vote itself for a host that passes none
    expect(takesVotes(undefined, undefined)).toBe(true);
  });

  // #11204 invariant 2
  test('is shown whatever the state: in the outcome pill while open, in its own pill once decided', () => {
    expect(voteShownIn('open', 'reject')).toBe('outcome');
    for (const state of DECIDED) expect(voteShownIn(state, 'adopt')).toBe('pill');
    expect(voteShownIn('executed', null)).toBeNull();
  });
});
