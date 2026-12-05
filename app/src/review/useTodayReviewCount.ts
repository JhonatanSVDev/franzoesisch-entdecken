/**
 * How many cards today's review would show (for the home screen button). Re-read whenever the
 * screen comes back into focus, e.g. after finishing a lesson or a review.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useContentLibrary } from '../content/ContentContext';
import { recordAppError } from '../persistence/errorLogRepository';
import { countReviewsOnDay } from '../persistence/reviewRepository';
import { useLessonProgress } from '../lesson/LessonProgressContext';
import { loadReviewItemsWithBackfill } from './loadReviewItems';
import { DAILY_REVIEW_LIMIT_BY_PACE } from '../persistence/settingsRepository';
import { todayFor, useSettings } from '../settings/SettingsContext';
import { selectDailyReviewQueue } from './leitner';
import { collectReviewItems } from './reviewContent';

export function useTodayReviewCount(): number {
  const contentLibrary = useContentLibrary();
  const { appSettings, areSettingsLoaded } = useSettings();
  const { progressByLessonId } = useLessonProgress();
  const [reviewCount, setReviewCount] = useState(0);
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
          const queue = selectDailyReviewQueue(knownItemStates, today, reviewsDoneToday, DAILY_REVIEW_LIMIT_BY_PACE[appSettings.learningPace]);
          if (isStillFocused) setReviewCount(queue.length);
        })
        .catch((readError: unknown) => recordAppError('review', readError));
      return () => {
        isStillFocused = false;
      };
    }, [appSettings, areSettingsLoaded, contentLibrary, progressByLessonId, reviewItemsById]),
  );
  return reviewCount;
}
