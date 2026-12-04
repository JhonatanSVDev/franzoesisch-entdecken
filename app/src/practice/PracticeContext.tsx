/**
 * Where a speaking exercise is shown (lesson, «Das kann ich schon», review), so its attempts are
 * stored with the right context. Lessons are the default.
 */
import { createContext, useCallback, useContext, type ReactNode } from 'react';
import { recordAppError } from '../persistence/errorLogRepository';
import { saveSpeakingAttempt, type PracticeContextName, type SpeakingAttemptToSave } from '../persistence/speakingAttemptRepository';

const PracticeContext = createContext<PracticeContextName>('lesson');

export function PracticeContextProvider({ practiceContext, children }: { practiceContext: PracticeContextName; children: ReactNode }) {
  return <PracticeContext.Provider value={practiceContext}>{children}</PracticeContext.Provider>;
}

export type SpeakingAttemptRecorder = (captureMode: SpeakingAttemptToSave['captureMode'], resultType: string | null) => void;

/** Returns a fire-and-forget function that stores one judged attempt of this exercise. */
export function useSpeakingAttemptRecorder(exerciseId: string, exerciseType: string): SpeakingAttemptRecorder {
  const practiceContext = useContext(PracticeContext);
  return useCallback(
    (captureMode, resultType) => {
      saveSpeakingAttempt({ practiceContext, exerciseId, exerciseType, captureMode, resultType }).catch((saveError: unknown) =>
        recordAppError('speakingHistory', saveError),
      );
    },
    [exerciseId, exerciseType, practiceContext],
  );
}
