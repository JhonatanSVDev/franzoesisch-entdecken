import type { Lesson } from '@franzoesisch/content-schema';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  deleteAllLearningProgress,
  markLessonFinished,
  readAllLessonProgress,
  saveResumeStep,
  type LessonProgressRecord,
  type StepCompletionKind,
} from '../persistence/lessonProgressRepository';
import { recordAppError } from '../persistence/errorLogRepository';
import { createItemState } from '../review/leitner';
import { entryBoxForNewItem } from '../review/reviewBackfill';
import { todayFor, useSettings } from '../settings/SettingsContext';
import { usePracticeStreak } from '../streak/PracticeStreakContext';

interface LessonProgressContextValue {
  progressByLessonId: ReadonlyMap<string, LessonProgressRecord>;
  recordResumeStep: (lessonId: string, finishedStepKey: string, nextStepKey: string | null, completionKind?: StepCompletionKind) => Promise<void>;
  /**
   * Also puts the lesson's words and sentences into the review (PRD 5.1); knownReviewItemIds (steps
   * passed with «Das kann ich schon») start one box higher.
   */
  recordLessonFinished: (lesson: Lesson, finalStatus: 'completed' | 'skipped', lastStepKey: string | null, finishOptions?: LessonFinishOptions) => Promise<void>;
  resetAllProgress: () => Promise<void>;
}

export interface LessonFinishOptions {
  lastStepCompletionKind?: StepCompletionKind;
  knownReviewItemIds?: ReadonlySet<string>;
}

const LessonProgressContext = createContext<LessonProgressContextValue | null>(null);

export function LessonProgressProvider({ children }: { children: ReactNode }) {
  const { appSettings } = useSettings();
  const { recordPracticeToday, reloadPracticeDays } = usePracticeStreak();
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
      recordResumeStep: async (lessonId, finishedStepKey, nextStepKey, completionKind) => {
        await saveResumeStep(lessonId, finishedStepKey, nextStepKey, completionKind);
        recordPracticeToday();
        await reloadProgress();
      },
      recordLessonFinished: async (lesson, finalStatus, lastStepKey, finishOptions = {}) => {
        const today = todayFor(appSettings);
        const knownReviewItemIds = finishOptions.knownReviewItemIds ?? new Set<string>();
        const newReviewItems = lesson.reviewItems.map((reviewItem) =>
          createItemState(reviewItem.id, lesson.id, entryBoxForNewItem(finalStatus, knownReviewItemIds.has(reviewItem.id)), today),
        );
        await markLessonFinished(lesson.id, finalStatus, lastStepKey, newReviewItems, finishOptions.lastStepCompletionKind);
        recordPracticeToday();
        await reloadProgress();
      },
      resetAllProgress: async () => {
        await deleteAllLearningProgress();
        await Promise.all([reloadProgress(), reloadPracticeDays()]);
      },
    }),
    [appSettings, progressByLessonId, recordPracticeToday, reloadPracticeDays, reloadProgress],
  );
  return <LessonProgressContext.Provider value={contextValue}>{children}</LessonProgressContext.Provider>;
}

export function useLessonProgress(): LessonProgressContextValue {
  const contextValue = useContext(LessonProgressContext);
  if (!contextValue) throw new Error('useLessonProgress must be used inside LessonProgressProvider');
  return contextValue;
}
