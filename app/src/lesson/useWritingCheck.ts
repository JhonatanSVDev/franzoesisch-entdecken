import type { Lesson } from '@franzoesisch/content-schema';
import { useCallback, useState } from 'react';
import { assessWriting } from '../api/workerClient';
import { useDebugLog } from '../debug/debugLog';
import { useLessonDifficultyMode } from '../difficulty/LessonDifficultyContext';
import { hasInternetConnection } from '../practice/useSpeechAttempt';
import { comparisonState, writingCheckStateFromOutcome, type WritingCheckState } from './writingCheck';

type Schreiben = NonNullable<Lesson['schreiben']>;

/** Sends the text to POST /assess-writing when online; otherwise goes straight to the comparison. */
export function useWritingCheck(schreiben: Schreiben) {
  const { addDebugLogEntry } = useDebugLog();
  const difficultyMode = useLessonDifficultyMode();
  const [checkState, setCheckState] = useState<WritingCheckState>({ phase: 'writing' });

  const checkText = useCallback(
    async (writtenText: string) => {
      setCheckState({ phase: 'checking' });
      if (!(await hasInternetConnection())) {
        setCheckState(comparisonState(true));
        return;
      }
      const assessmentOutcome = await assessWriting({
        taskGerman: schreiben.taskGerman,
        modelAnswers: schreiben.modelAnswers,
        learnerText: writtenText,
        ...(schreiben.receivedMessage ? { receivedMessage: schreiben.receivedMessage.spoken.sentence.cleanText } : {}),
        ...(schreiben.noteForModel ? { noteForModel: schreiben.noteForModel } : {}),
        ...(difficultyMode ? { difficultyMode } : {}),
      });
      addDebugLogEntry({
        cardName: `Schreiben ${schreiben.id} · online`,
        usedMode: 'online',
        latencyMilliseconds: assessmentOutcome.latencyMilliseconds,
        succeeded: assessmentOutcome.succeeded,
        rawResponseBody: assessmentOutcome.rawResponseBody,
        errorText: assessmentOutcome.succeeded ? null : `${assessmentOutcome.failureKind}: ${assessmentOutcome.failureDetails}`,
      });
      setCheckState(writingCheckStateFromOutcome(assessmentOutcome));
    },
    [addDebugLogEntry, difficultyMode, schreiben],
  );

  const writeAgain = useCallback(() => setCheckState({ phase: 'writing' }), []);
  const confirmSelfCheck = useCallback(() => setCheckState({ phase: 'selfConfirmed' }), []);
  return { checkState, checkText, writeAgain, confirmSelfCheck };
}
