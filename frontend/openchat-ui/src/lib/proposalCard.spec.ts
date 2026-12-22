import { describe, expect, test } from 'vitest';
import { offersVote, voteShownIn, type ProposalState } from './proposalCard';

const DECIDED: ProposalState[] = ['adopted', 'executed', 'rejected', 'failed', 'expired'];

describe("a proposal card's vote", () => {
  // #11204 invariant 1
  test('is offered whatever the state while the host says the viewer can vote and they have not', () => {
    for (const state of ['open', ...DECIDED] as const) {
      expect(offersVote(state, null, true)).toBe(true);
      expect(offersVote(state, 'adopt', true)).toBe(false);
    }
  });

  // #11204 invariant 3: the host's canVote is false from the deadline on (messageRow.spec.ts)
  test('is not offered once the host says the viewer cannot vote, even on a proposal still open', () => {
    expect(offersVote('open', null, false)).toBe(false);
    expect(offersVote('adopted', null, false)).toBe(false);
  });

  test('goes by the state for a host that does not say', () => {
    expect(offersVote('open', null, undefined)).toBe(true);
    expect(offersVote('executed', null, undefined)).toBe(false);
  });

  // #11204 invariant 2
  test('is shown whatever the state: in the outcome pill while open, in its own pill once decided', () => {
    expect(voteShownIn('open', 'reject')).toBe('outcome');
    for (const state of DECIDED) expect(voteShownIn(state, 'adopt')).toBe('pill');
    expect(voteShownIn('executed', null)).toBeNull();
  });
});
