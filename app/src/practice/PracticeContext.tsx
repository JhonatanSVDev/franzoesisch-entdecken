/**
 * Where a speaking exercise is shown (lesson, «Das kann ich schon», review), so its attempts are
 * stored with the right context. Lessons are the default.
 */
import { createContext, useCallback, useContext, type ReactNode } from 'react';
import { recordAppError } from '../persistence/errorLogRepository';
import { saveSpeakingAttempt, type PracticeContextName, type SpeakingAttemptToSave } from '../persistence/speakingAttemptRepository';
import { useRecordPracticeToday } from '../streak/PracticeStreakContext';

const PracticeContext = createContext<PracticeContextName>('lesson');

/** Hears every judged speaking attempt (exercise id + result type); the level test scores the first one. */
export type SpeakingResultListener = (exerciseId: string, resultType: string | null) => void;
const SpeakingResultListenerContext = createContext<SpeakingResultListener | null>(null);

export function SpeakingResultListenerProvider({ onSpeakingResult, children }: { onSpeakingResult: SpeakingResultListener; children: ReactNode }) {
  return <SpeakingResultListenerContext.Provider value={onSpeakingResult}>{children}</SpeakingResultListenerContext.Provider>;
}

/**
 * Hears that an exercise could not be judged for a technical reason (no microphone permission, no
 * speech recognition, no connection): the lesson then lets her go on without a judged attempt.
 */
const SpeakingUnavailableListenerContext = createContext<(() => void) | null>(null);

export function SpeakingUnavailableListenerProvider({ onSpeakingUnavailable, children }: { onSpeakingUnavailable: () => void; children: ReactNode }) {
  return <SpeakingUnavailableListenerContext.Provider value={onSpeakingUnavailable}>{children}</SpeakingUnavailableListenerContext.Provider>;
}

export function useSpeakingUnavailableListener(): (() => void) | null {
  return useContext(SpeakingUnavailableListenerContext);
}

export function PracticeContextProvider({ practiceContext, children }: { practiceContext: PracticeContextName; children: ReactNode }) {
  return <PracticeContext.Provider value={practiceContext}>{children}</PracticeContext.Provider>;
}

export type SpeakingAttemptRecorder = (captureMode: SpeakingAttemptToSave['captureMode'], resultType: string | null) => void;

/** Returns a fire-and-forget function that stores one judged attempt of this exercise. */
export function useSpeakingAttemptRecorder(exerciseId: string, exerciseType: string): SpeakingAttemptRecorder {
  const practiceContext = useContext(PracticeContext);
  const recordPracticeToday = useRecordPracticeToday();
  const onSpeakingResult = useContext(SpeakingResultListenerContext);
  return useCallback(
    (captureMode, resultType) => {
      recordPracticeToday();
      onSpeakingResult?.(exerciseId, resultType);
      saveSpeakingAttempt({ practiceContext, exerciseId, exerciseType, captureMode, resultType }).catch((saveError: unknown) =>
        recordAppError('speakingHistory', saveError),
      );
    },
    [exerciseId, exerciseType, onSpeakingResult, practiceContext, recordPracticeToday],
  );
}
