import {
  behaviorOf,
  DIFFICULTY_BEHAVIOR,
  MINIMUM_SCORED_ITEMS_PER_RUN,
  questionsForDifficulty,
  suggestDifficultyChange,
  type DifficultyMode,
  type FinishedLessonRun,
} from '../difficulty/difficultyRules';
import { LessonScoreSheet, speakingScoreOf } from '../difficulty/lessonScore';

function lessonRun(difficultyMode: DifficultyMode, day: number, firstTryCorrectCount: number, scoredItemCount = 10): FinishedLessonRun {
  return { difficultyMode, finishedAt: `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`, scoredItemCount, firstTryCorrectCount };
}

describe('what each difficulty changes (PRD v7 §3.3)', () => {
  it('maps each mode to its translation mode (PRD 3.3)', () => {
    expect(DIFFICULTY_BEHAVIOR.relaxed.translationMode).toBe('visible');
    expect(DIFFICULTY_BEHAVIOR.normal.translationMode).toBe('hiddenWithShowAllSwitch');
    expect(DIFFICULTY_BEHAVIOR.challenging.translationMode).toBe('hiddenLineByLine');
  });

  it('shows challengeOnly questions only in Herausfordernd; outside lessons it behaves like Normal', () => {
    const questions = [{ id: 'a' }, { id: 'extra', challengeOnly: true }];
    expect(questionsForDifficulty(questions, DIFFICULTY_BEHAVIOR.challenging).map((question) => question.id)).toEqual(['a', 'extra']);
    expect(questionsForDifficulty(questions, DIFFICULTY_BEHAVIOR.relaxed).map((question) => question.id)).toEqual(['a']);
    expect(behaviorOf(null)).toBe(DIFFICULTY_BEHAVIOR.normal);
  });

  it('opens the hints only in Entspannt and hides suggested answers only in Herausfordernd', () => {
    expect([DIFFICULTY_BEHAVIOR.relaxed, DIFFICULTY_BEHAVIOR.normal, DIFFICULTY_BEHAVIOR.challenging].map((behavior) => behavior.areHintsOpenByDefault)).toEqual([true, false, false]);
    expect([DIFFICULTY_BEHAVIOR.relaxed, DIFFICULTY_BEHAVIOR.normal, DIFFICULTY_BEHAVIOR.challenging].map((behavior) => behavior.areSuggestedAnswersHidden)).toEqual([false, false, true]);
  });
});

describe('soft auto-adjust', () => {
  it('proposes Herausfordernd after two lessons in a row with at least 90 %', () => {
    expect(suggestDifficultyChange([lessonRun('normal', 1, 9), lessonRun('normal', 2, 10)], 'normal', null)).toEqual({ proposedMode: 'challenging', direction: 'harder' });
  });

  it('proposes an easier mode after two lessons in a row below 50 %', () => {
    expect(suggestDifficultyChange([lessonRun('challenging', 1, 4), lessonRun('challenging', 2, 3)], 'challenging', null)).toEqual({ proposedMode: 'normal', direction: 'easier' });
    expect(suggestDifficultyChange([lessonRun('normal', 1, 4), lessonRun('normal', 2, 3)], 'normal', null)).toEqual({ proposedMode: 'relaxed', direction: 'easier' });
  });

  it('needs two lessons in a row: one good lesson, a mixed pair or 50 % exactly is not enough', () => {
    expect(suggestDifficultyChange([lessonRun('normal', 1, 10)], 'normal', null)).toBeNull();
    expect(suggestDifficultyChange([lessonRun('normal', 1, 10), lessonRun('normal', 2, 8)], 'normal', null)).toBeNull();
    expect(suggestDifficultyChange([lessonRun('normal', 1, 9), lessonRun('normal', 2, 8), lessonRun('normal', 3, 10)], 'normal', null)).toBeNull();
    expect(suggestDifficultyChange([lessonRun('normal', 1, 5), lessonRun('normal', 2, 4)], 'normal', null)).toBeNull();
  });

  it('ignores the order of the input and uses the two most recent lessons', () => {
    expect(suggestDifficultyChange([lessonRun('normal', 5, 10), lessonRun('normal', 1, 2), lessonRun('normal', 4, 9)], 'normal', null)?.proposedMode).toBe('challenging');
  });

  it('never goes beyond the ends and never proposes the current default', () => {
    expect(suggestDifficultyChange([lessonRun('challenging', 1, 10), lessonRun('challenging', 2, 10)], 'challenging', null)).toBeNull();
    expect(suggestDifficultyChange([lessonRun('relaxed', 1, 1), lessonRun('relaxed', 2, 1)], 'relaxed', null)).toBeNull();
    // Two strong lessons chosen as Normal while the default is already Herausfordernd: nothing to propose.
    expect(suggestDifficultyChange([lessonRun('normal', 1, 10), lessonRun('normal', 2, 10)], 'challenging', null)).toBeNull();
  });

  it('needs both lessons in the same mode', () => {
    expect(suggestDifficultyChange([lessonRun('relaxed', 1, 10), lessonRun('normal', 2, 10)], 'normal', null)).toBeNull();
  });

  it('skips lessons with too few scored items and lessons before the last answer', () => {
    const shortLesson = lessonRun('normal', 3, MINIMUM_SCORED_ITEMS_PER_RUN - 1, MINIMUM_SCORED_ITEMS_PER_RUN - 1);
    expect(suggestDifficultyChange([lessonRun('normal', 1, 10), shortLesson, lessonRun('normal', 4, 10)], 'normal', null)?.proposedMode).toBe('challenging');
    expect(suggestDifficultyChange([lessonRun('normal', 1, 10), lessonRun('normal', 4, 10)], 'normal', '2026-12-02T00:00:00.000Z')).toBeNull();
  });
});

describe('first-try score of a lesson visit', () => {
  it('counts only the first answer per item', () => {
    const scoreSheet = new LessonScoreSheet();
    scoreSheet.recordFirstTry('q1', false);
    scoreSheet.recordFirstTry('q1', true);
    scoreSheet.recordFirstTry('gap', true);
    expect(scoreSheet.summarize()).toEqual({ scoredItemCount: 2, firstTryCorrectCount: 1 });
  });

  it('scores judged speaking results and skips unjudged ones', () => {
    expect(['perfekt', 'fast', 'enoughWords'].map(speakingScoreOf)).toEqual([true, true, true]);
    expect(['nochmalZusammen', 'tooShort', 'missingRequiredWords'].map(speakingScoreOf)).toEqual([false, false, false]);
    expect([null, 'neutral'].map(speakingScoreOf)).toEqual([null, null]);
  });
});
