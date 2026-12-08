// The composer's "+" → Poll, in both new trees (web 5d, native N9): the backend's limits as the
// builders take them, and a built poll as the client sends it. What holds a poll back is the
// library's (lib/pollDraft), so the web's dialog and the native screen share it.
import {
    MAX_POLL_ANSWER_BYTES,
    MAX_POLL_ANSWERS,
    MAX_POLL_QUESTION_LENGTH,
    pollAnswerBytes,
    type NewPoll,
} from "@client";
import type { PollDraft, PollLimits } from "@openchat/ui/src/lib/pollDraft";

/** The client's poll limits, as the builders take them: an answer counted in bytes. */
export const pollLimits: PollLimits = {
    questionMax: MAX_POLL_QUESTION_LENGTH,
    answersMax: MAX_POLL_ANSWERS,
    answerMax: MAX_POLL_ANSWER_BYTES,
    answerLength: pollAnswerBytes,
};

/**
 * A poll as `PollBuilderDialog` publishes it, as `newPollContent` takes it: public votes are a poll
 * that isn't anonymous, hidden results one that doesn't show its votes before it ends, and "lock
 * votes" a poll that doesn't let its voters change them (a multiple-choice poll always does).
 */
export function newPoll(draft: PollDraft): NewPoll {
    return {
        question: draft.question,
        answers: draft.options.map((o) => o.label),
        anonymous: !draft.publicVotes,
        showVotesBeforeEndDate: !draft.hideResults,
        allowMultipleVotesPerUser: draft.multiple,
        allowUserToChangeVote: draft.canChange,
        durationMs: draft.durationMs,
    };
}
