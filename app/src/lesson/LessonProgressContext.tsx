import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  deleteAllLessonProgress,
  markLessonFinished,
  readAllLessonProgress,
  saveResumeStep,
  type LessonProgressRecord,
} from '../persistence/lessonProgressRepository';

interface LessonProgressContextValue {
  progressByLessonId: ReadonlyMap<string, LessonProgressRecord>;
  recordResumeStep: (lessonId: string, nextStepKey: string | null) => Promise<void>;
  recordLessonFinished: (lessonId: string, finalStatus: 'completed' | 'skipped') => Promise<void>;
  resetAllProgress: () => Promise<void>;
}

const LessonProgressContext = createContext<LessonProgressContextValue | null>(null);

export function LessonProgressProvider({ children }: { children: ReactNode }) {
  const [progressByLessonId, setProgressByLessonId] = useState<ReadonlyMap<string, LessonProgressRecord>>(new Map());

  const reloadProgress = useCallback(async () => setProgressByLessonId(await readAllLessonProgress()), []);
  useEffect(() => {
    let isStillMounted = true;
    void readAllLessonProgress().then((storedProgress) => {
      if (isStillMounted) setProgressByLessonId(storedProgress);
    });
    return () => {
      isStillMounted = false;
    };
  }, []);

  const contextValue = useMemo<LessonProgressContextValue>(
    () => ({
      progressByLessonId,
      recordResumeStep: async (lessonId, nextStepKey) => {
        await saveResumeStep(lessonId, nextStepKey);
        await reloadProgress();
      },
      recordLessonFinished: async (lessonId, finalStatus) => {
        await markLessonFinished(lessonId, finalStatus);
        await reloadProgress();
      },
      resetAllProgress: async () => {
        await deleteAllLessonProgress();
        await reloadProgress();
      },
    }),
    [progressByLessonId, reloadProgress],
  );
  return <LessonProgressContext.Provider value={contextValue}>{children}</LessonProgressContext.Provider>;
}

export function useLessonProgress(): LessonProgressContextValue {
  const contextValue = useContext(LessonProgressContext);
  if (!contextValue) throw new Error('useLessonProgress must be used inside LessonProgressProvider');
  return contextValue;
}
