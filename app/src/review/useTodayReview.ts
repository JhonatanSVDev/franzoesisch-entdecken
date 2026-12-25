/**
 * What today's review looks like: how many cards, how the words are spread over the boxes and when it
 * goes on. Re-read whenever the screen comes back into focus, e.g. after a lesson or a review.
 * null until it is read.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useContentLibrary } from '../content/ContentContext';
import { useLessonProgress } from '../lesson/LessonProgressContext';
import { recordAppError } from '../persistence/errorLogRepository';
import { countReviewsOnDay } from '../persistence/reviewRepository';
import { DAILY_REVIEW_LIMIT_BY_PACE } from '../persistence/settingsRepository';
import { todayFor, useSettings } from '../settings/SettingsContext';
import type { CalendarDay } from './leitner';
import { loadReviewItemsWithBackfill } from './loadReviewItems';
import { collectReviewItems } from './reviewContent';
import { summarizeTodayReview, type TodayReviewSummary } from './todayReviewSummary';

export function useTodayReview(): (TodayReviewSummary & { today: CalendarDay }) | null {
  const contentLibrary = useContentLibrary();
  const { appSettings, areSettingsLoaded } = useSettings();
  const { progressByLessonId } = useLessonProgress();
  const [todayReview, setTodayReview] = useState<(TodayReviewSummary & { today: CalendarDay }) | null>(null);
  const reviewItemsById = useMemo(() => collectReviewItems(contentLibrary), [contentLibrary]);

  useFocusEffect(
    useCallback(() => {
      if (!areSettingsLoaded) return undefined;
      let isStillFocused = true;
      const today = todayFor(appSettings);
      const allLessons = contentLibrary.episodes.flatMap((loadedEpisode) => loadedEpisode.lessons);
      Promise.all([loadReviewItemsWithBackfill(allLessons, progressByLessonId, today), countReviewsOnDay(today)])
        .then(([itemStates, reviewsDoneToday]) => {
          const knownItemStates = itemStates.filter((itemState) => reviewItemsById.has(itemState.itemId));
          const summary = summarizeTodayReview(knownItemStates, today, reviewsDoneToday, DAILY_REVIEW_LIMIT_BY_PACE[appSettings.learningPace]);
          if (isStillFocused) setTodayReview({ ...summary, today });
        })
        .catch((readError: unknown) => recordAppError('review', readError));
      return () => {
        isStillFocused = false;
      };
    }, [appSettings, areSettingsLoaded, contentLibrary, progressByLessonId, reviewItemsById]),
  );
  return todayReview;
}
