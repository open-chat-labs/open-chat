import { describe, expect, test } from 'vitest';
import { pollFoot, pollRules } from './pollCard';

const poll = { publicVotes: false, multiple: false, canChange: true, resultsAtEnd: false };
const labels = (rules: Partial<typeof poll>) => pollRules({ ...poll, ...rules }).map((r) => r.label);

describe("a poll's card", () => {
  // #11249 invariant 2
  test("says when a vote can't be changed", () => {
    expect(labels({ canChange: false })).toContain('ui.pollMessage.cannotChangeVote');
    expect(labels({ canChange: true })).not.toContain('ui.pollMessage.cannotChangeVote');
  });

  // #11249 invariant 3
  test('says when its results are hidden until it ends, and never that voting shows them', () => {
    expect(labels({ resultsAtEnd: true })).toContain('ui.pollBuilderDialog.summary.resultsHidden');
    expect(labels({ resultsAtEnd: false })).not.toContain('ui.pollBuilderDialog.summary.resultsHidden');
    expect(pollFoot({ closed: false, showResults: false, resultsAtEnd: true })).toBe('ui.pollMessage.footVoted');
    expect(pollFoot({ closed: false, showResults: false, resultsAtEnd: false })).toBe('ui.pollMessage.footHidden');
  });
});
