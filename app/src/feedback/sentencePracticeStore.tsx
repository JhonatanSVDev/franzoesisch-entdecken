/**
 * Practice state of the CURRENT sentence: attempt counters per exercise (for the reviewed
 * "encourage after the third attempt" templates) and the online word history (consistency rule).
 * The provider is keyed by the sentence in App.tsx, so changing the sentence starts from zero.
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AttemptWordRecords } from '../scoring/attemptHistory';

export type GuidedExerciseName = 'guidedOnline' | 'guidedOffline';

export interface ExerciseProgress {
  attemptCount: number;
  lastTemplateNumber: number | null;
}

export interface SentencePracticeState {
  exerciseProgress: Record<GuidedExerciseName, ExerciseProgress>;
  /** Online attempts of this sentence, oldest first. */
  onlineAttemptHistory: AttemptWordRecords[];
}

export const EMPTY_SENTENCE_PRACTICE_STATE: SentencePracticeState = {
  exerciseProgress: {
    guidedOnline: { attemptCount: 0, lastTemplateNumber: null },
    guidedOffline: { attemptCount: 0, lastTemplateNumber: null },
  },
  onlineAttemptHistory: [],
};

const MAXIMUM_KEPT_ONLINE_ATTEMPTS = 10;

export function recordExerciseAttempt(
  practiceState: SentencePracticeState,
  exerciseName: GuidedExerciseName,
  usedTemplateNumber: number,
  onlineWordRecords: AttemptWordRecords | null,
): SentencePracticeState {
  const previousProgress = practiceState.exerciseProgress[exerciseName];
  return {
    exerciseProgress: {
      ...practiceState.exerciseProgress,
      [exerciseName]: { attemptCount: previousProgress.attemptCount + 1, lastTemplateNumber: usedTemplateNumber },
    },
    onlineAttemptHistory: onlineWordRecords
      ? [...practiceState.onlineAttemptHistory, onlineWordRecords].slice(-MAXIMUM_KEPT_ONLINE_ATTEMPTS)
      : practiceState.onlineAttemptHistory,
  };
}

/** "Weiter" restarts the counter of that exercise; the word history stays (same sentence). */
export function resetExerciseAttempts(practiceState: SentencePracticeState, exerciseName: GuidedExerciseName): SentencePracticeState {
  return {
    ...practiceState,
    exerciseProgress: { ...practiceState.exerciseProgress, [exerciseName]: { attemptCount: 0, lastTemplateNumber: null } },
  };
}

interface SentencePracticeContextValue {
  practiceState: SentencePracticeState;
  /** Read synchronously inside async handlers (avoids stale closures). */
  getPracticeState: () => SentencePracticeState;
  registerAttempt: (exerciseName: GuidedExerciseName, usedTemplateNumber: number, onlineWordRecords: AttemptWordRecords | null) => void;
  resetAttempts: (exerciseName: GuidedExerciseName) => void;
}

const SentencePracticeContext = createContext<SentencePracticeContextValue | null>(null);

export function SentencePracticeProvider({ children }: { children: ReactNode }) {
  const [practiceState, setPracticeState] = useState<SentencePracticeState>(EMPTY_SENTENCE_PRACTICE_STATE);
  const practiceStateRef = useRef(practiceState);

  const updatePracticeState = useCallback((computeNextState: (previousState: SentencePracticeState) => SentencePracticeState) => {
    const nextState = computeNextState(practiceStateRef.current);
    practiceStateRef.current = nextState;
    setPracticeState(nextState);
  }, []);

  const contextValue = useMemo<SentencePracticeContextValue>(
    () => ({
      practiceState,
      getPracticeState: () => practiceStateRef.current,
      registerAttempt: (exerciseName, usedTemplateNumber, onlineWordRecords) =>
        updatePracticeState((previousState) => recordExerciseAttempt(previousState, exerciseName, usedTemplateNumber, onlineWordRecords)),
      resetAttempts: (exerciseName) => updatePracticeState((previousState) => resetExerciseAttempts(previousState, exerciseName)),
    }),
    [practiceState, updatePracticeState],
  );
  return <SentencePracticeContext.Provider value={contextValue}>{children}</SentencePracticeContext.Provider>;
}

export function useSentencePractice(): SentencePracticeContextValue {
  const contextValue = useContext(SentencePracticeContext);
  if (!contextValue) throw new Error('useSentencePractice must be used inside SentencePracticeProvider');
  return contextValue;
}
