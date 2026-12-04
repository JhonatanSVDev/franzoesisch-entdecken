/**
 * Practice state of ONE speaking exercise while it is on screen: the attempt counter (for the
 * reviewed "encourage after the third attempt" templates), the last template used (never the same
 * twice in a row) and the online word scores of earlier attempts (consistency rule, PRD 4.5).
 * Milestone 4 keeps the attempt history in SQLite as well.
 */
import type { AttemptWordRecords } from './scoring/attemptHistory';

export interface ExercisePracticeState {
  attemptCount: number;
  lastTemplateNumber: number | null;
  /** Online attempts of this sentence, oldest first. */
  onlineAttemptHistory: AttemptWordRecords[];
}

export const EMPTY_EXERCISE_PRACTICE_STATE: ExercisePracticeState = {
  attemptCount: 0,
  lastTemplateNumber: null,
  onlineAttemptHistory: [],
};

const MAXIMUM_KEPT_ONLINE_ATTEMPTS = 10;

export function recordPracticeAttempt(
  practiceState: ExercisePracticeState,
  usedTemplateNumber: number | null,
  onlineWordRecords: AttemptWordRecords | null,
): ExercisePracticeState {
  return {
    attemptCount: practiceState.attemptCount + 1,
    lastTemplateNumber: usedTemplateNumber ?? practiceState.lastTemplateNumber,
    onlineAttemptHistory: onlineWordRecords
      ? [...practiceState.onlineAttemptHistory, onlineWordRecords].slice(-MAXIMUM_KEPT_ONLINE_ATTEMPTS)
      : practiceState.onlineAttemptHistory,
  };
}
