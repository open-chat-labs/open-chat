// A poll being built (composer + → Poll): what it holds, how long it can run, and what keeps it from
// being published. One home for the rules, so the web's PollBuilderDialog and the app's native Poll
// screen hold a poll back for the same reasons.

/** A poll as a builder publishes it. */
export interface PollDraft {
  question: string;
  options: { label: string; votes: number }[];
  multiple: boolean;
  publicVotes: boolean;
  canChange: boolean;
  hideResults: boolean;
  /** How long it runs; stamp the end when it is actually sent. */
  durationMs: number;
  /** Display label for the duration ("1 day"). */
  endsIn: string;
  /** Now + durationMs at the moment Publish was pressed. */
  endsAt: number;
}

/** What the backend accepts in a poll, from the host. */
export interface PollLimits {
  /** The longest question, in characters. */
  questionMax: number;
  /** The most answers. */
  answersMax: number;
  /** The longest answer, measured by `answerLength`. */
  answerMax: number;
  answerLength: (answer: string) => number;
}

/** The lengths a poll can run for, as [label resource key, length in ms]: 3 × 2 in a picker. */
export const POLL_DURATIONS: readonly (readonly [string, number])[] = [
  ['ui.pollBuilderDialog.durations.hour1', 3600e3],
  ['ui.pollBuilderDialog.durations.hours6', 6 * 3600e3],
  ['ui.pollBuilderDialog.durations.day1', 86400e3],
  ['ui.pollBuilderDialog.durations.days3', 3 * 86400e3],
  ['ui.pollBuilderDialog.durations.week1', 7 * 86400e3],
  ['ui.pollBuilderDialog.durations.month1', 30 * 86400e3],
];

/** The length a new poll starts on (1 day). */
export const POLL_DEFAULT_DURATION = 2;

/** The answers typed, trimmed, without the empty rows. */
export function pollAnswers(answers: readonly string[]): string[] {
  return answers.map((a) => a.trim()).filter(Boolean);
}

/** The question as typed, cut at the longest the backend takes. */
export function pollQuestion(text: string, limits: PollLimits): string {
  return text.slice(0, limits.questionMax);
}

/** The answer rows after an edit: the answers so far, then one empty row to type the next into. */
export function pollAnswerRows(values: readonly string[]): string[] {
  return [...values, ''];
}

/** Whether answer `i` repeats an earlier one, ignoring case and the spaces around it. */
export function repeatsAnswer(answers: readonly string[], i: number): boolean {
  const clean = answers.map((a) => a.trim().toLowerCase());
  return clean[i] !== '' && clean.indexOf(clean[i]) !== i;
}

/** Why a poll can't be published yet, the first that applies; undefined once it can. */
export type PollBlock = 'question' | 'answers' | 'duplicate' | 'tooLong';

export function pollBlock(question: string, answers: readonly string[], limits: PollLimits): PollBlock | undefined {
  const filled = pollAnswers(answers);
  if (!question.trim()) return 'question';
  if (filled.length < 2) return 'answers';
  if (answers.some((_, i) => repeatsAnswer(answers, i))) return 'duplicate';
  if (filled.some((a) => limits.answerLength(a) > limits.answerMax)) return 'tooLong';
  return undefined;
}

/** A multiple-choice poll always lets voters change their votes: Lock votes only counts for a single choice. */
export function pollCanChange(multiple: boolean, locked: boolean): boolean {
  return multiple || !locked;
}

/** What a builder holds, as the settings and fields set it. */
export interface PollForm {
  question: string;
  answers: readonly string[];
  /** An index into POLL_DURATIONS. */
  duration: number;
  publicVotes: boolean;
  multiple: boolean;
  locked: boolean;
  hideResults: boolean;
}

/** The poll a builder publishes, its end stamped `now`; `endsIn` is its duration's label, translated. */
export function pollDraft(form: PollForm, endsIn: string, now: number): PollDraft {
  const ms = POLL_DURATIONS[form.duration][1];
  return {
    question: form.question.trim(),
    options: pollAnswers(form.answers).map((label) => ({ label, votes: 0 })),
    multiple: form.multiple,
    publicVotes: form.publicVotes,
    canChange: pollCanChange(form.multiple, form.locked),
    hideResults: form.hideResults,
    durationMs: ms,
    endsIn,
    endsAt: now + ms,
  };
}
