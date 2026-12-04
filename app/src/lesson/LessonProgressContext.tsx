import type { Lesson } from '@franzoesisch/content-schema';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  deleteAllLearningProgress,
  markLessonFinished,
  readAllLessonProgress,
  saveResumeStep,
  type LessonProgressRecord,
} from '../persistence/lessonProgressRepository';
import { recordAppError } from '../persistence/errorLogRepository';
import { createItemState, type LeitnerBox } from '../review/leitner';
import { todayFor, useSettings } from '../settings/SettingsContext';

interface LessonProgressContextValue {
  progressByLessonId: ReadonlyMap<string, LessonProgressRecord>;
  recordResumeStep: (lessonId: string, finishedStepKey: string, nextStepKey: string | null) => Promise<void>;
  /** Also puts the lesson's words and sentences into the review (PRD 5.1). */
  recordLessonFinished: (lesson: Lesson, finalStatus: 'completed' | 'skipped', lastStepKey: string | null) => Promise<void>;
  resetAllProgress: () => Promise<void>;
}

/** «Das kann ich schon» passed: the learner already knows the lesson, so its items start one box higher. */
const ENTRY_BOX_BY_STATUS: Record<'completed' | 'skipped', LeitnerBox> = { completed: 1, skipped: 2 };

const LessonProgressContext = createContext<LessonProgressContextValue | null>(null);

export function LessonProgressProvider({ children }: { children: ReactNode }) {
  const { appSettings } = useSettings();
  const [progressByLessonId, setProgressByLessonId] = useState<ReadonlyMap<string, LessonProgressRecord>>(new Map());

  const reloadProgress = useCallback(async () => setProgressByLessonId(await readAllLessonProgress()), []);
  useEffect(() => {
    let isStillMounted = true;
    readAllLessonProgress()
      .then((storedProgress) => {
        if (isStillMounted) setProgressByLessonId(storedProgress);
      })
      .catch((readError: unknown) => recordAppError('progress', readError));
    return () => {
      isStillMounted = false;
    };
  }, []);

  const contextValue = useMemo<LessonProgressContextValue>(
    () => ({
      progressByLessonId,
      recordResumeStep: async (lessonId, finishedStepKey, nextStepKey) => {
        await saveResumeStep(lessonId, finishedStepKey, nextStepKey);
        await reloadProgress();
      },
      recordLessonFinished: async (lesson, finalStatus, lastStepKey) => {
        const today = todayFor(appSettings);
        const newReviewItems = lesson.reviewItems.map((reviewItem) => createItemState(reviewItem.id, lesson.id, ENTRY_BOX_BY_STATUS[finalStatus], today));
        await markLessonFinished(lesson.id, finalStatus, lastStepKey, newReviewItems);
        await reloadProgress();
      },
      resetAllProgress: async () => {
        await deleteAllLearningProgress();
        await reloadProgress();
      },
    }),
    [appSettings, progressByLessonId, reloadProgress],
  );
  return <LessonProgressContext.Provider value={contextValue}>{children}</LessonProgressContext.Provider>;
}

export function useLessonProgress(): LessonProgressContextValue {
  const contextValue = useContext(LessonProgressContext);
  if (!contextValue) throw new Error('useLessonProgress must be used inside LessonProgressProvider');
  return contextValue;
}
