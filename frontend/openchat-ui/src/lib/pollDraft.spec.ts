import { describe, expect, test } from 'vitest';
import { RUN_LENGTH_DEFAULT } from './durations';
import { pollBlock, pollDraft, pollQuestion, repeatsAnswer, type PollForm } from './pollDraft';

const limits = {
  questionMax: 250,
  answersMax: 10,
  answerMax: 5,
  answerLength: (a: string) => a.length,
};

const form: PollForm = {
  question: ' Lunch? ',
  answers: ['Soup ', '', 'Salad', ''],
  duration: RUN_LENGTH_DEFAULT,
  publicVotes: false,
  multiple: false,
  locked: true,
  hideResults: false,
};

// N9 invariant 6: the web's dialog and the native screen hold a poll back for these same reasons
describe('a poll is held back', () => {
  test('until it has a question, then two answers', () => {
    expect(pollBlock('  ', ['a', 'b'], limits)).toBe('question');
    expect(pollBlock('q', ['a', ' ', ''], limits)).toBe('answers');
  });

  test('while two answers are the same, ignoring case and spaces', () => {
    expect(pollBlock('q', ['Soup', ' SOUP'], limits)).toBe('duplicate');
    expect(repeatsAnswer(['Soup', ' SOUP'], 1)).toBe(true);
    expect(repeatsAnswer(['Soup', ' SOUP'], 0)).toBe(false);
    // empty rows never count as the same answer
    expect(pollBlock('q', ['a', '', 'b', ''], limits)).toBeUndefined();
  });

  test('while an answer is longer than the backend takes, as the host measures it', () => {
    expect(pollBlock('q', ['a', 'abcdef'], limits)).toBe('tooLong');
    expect(pollBlock('q', ['a', 'abcde'], limits)).toBeUndefined();
  });
});

describe('a poll as published', () => {
  test('never has a question longer than the backend takes', () => {
    expect(pollQuestion('a'.repeat(300), limits)).toHaveLength(250);
    expect(pollQuestion('Lunch?', limits)).toBe('Lunch?');
  });

  test('keeps the answers typed, trimmed, and is stamped to end its duration from now', () => {
    const poll = pollDraft(form, '1 day', 1000);
    expect(poll.question).toBe('Lunch?');
    expect(poll.options.map((o) => o.label)).toEqual(['Soup', 'Salad']);
    expect(poll.durationMs).toBe(86_400_000);
    expect(poll.endsAt).toBe(1000 + 86_400_000);
  });

  test('locks votes only for a single-choice poll', () => {
    expect(pollDraft(form, '', 0).canChange).toBe(false);
    expect(pollDraft({ ...form, multiple: true }, '', 0).canChange).toBe(true);
  });
});
