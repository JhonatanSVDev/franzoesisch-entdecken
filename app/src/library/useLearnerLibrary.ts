/**
 * Reads what «Meine Grammatik» / «Mein Wortschatz» need: finished steps per lesson and the Leitner
 * box of every item. Re-read whenever the screen comes into focus.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useContentLibrary } from '../content/ContentContext';
import { useLessonProgress } from '../lesson/LessonProgressContext';
import { recordAppError } from '../persistence/errorLogRepository';
import { readCompletedStepKeys } from '../persistence/lessonProgressRepository';
import { readAllReviewItems } from '../persistence/reviewRepository';
import type { LeitnerBox } from '../review/leitner';
import { lessonSourcesById, type LessonMilestones } from './learnerLibrary';

export function useLearnerLibrary() {
  const contentLibrary = useContentLibrary();
  const { progressByLessonId } = useLessonProgress();
  const [completedStepKeys, setCompletedStepKeys] = useState<ReadonlyMap<string, ReadonlySet<string>>>(new Map());
  const [boxByItemId, setBoxByItemId] = useState<ReadonlyMap<string, LeitnerBox>>(new Map());
  const [isLoaded, setIsLoaded] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let isStillFocused = true;
      Promise.all([readCompletedStepKeys(), readAllReviewItems()])
        .then(([storedStepKeys, itemStates]) => {
          if (!isStillFocused) return;
          setCompletedStepKeys(storedStepKeys);
          setBoxByItemId(new Map(itemStates.map((itemState) => [itemState.itemId, itemState.box])));
          setIsLoaded(true);
        })
        .catch((readError: unknown) => recordAppError('library', readError));
      return () => {
        isStillFocused = false;
      };
    }, []),
  );

  const lessonsInOrder = useMemo(() => contentLibrary.episodes.flatMap((loadedEpisode) => loadedEpisode.lessons), [contentLibrary]);
  const sourceByLessonId = useMemo(() => lessonSourcesById(contentLibrary.episodes), [contentLibrary]);
  const milestonesByLessonId = useMemo(() => {
    const milestones = new Map<string, LessonMilestones>();
    for (const lesson of lessonsInOrder) {
      const lessonStatus = progressByLessonId.get(lesson.id)?.status;
      milestones.set(lesson.id, {
        isFinished: lessonStatus === 'completed' || lessonStatus === 'skipped',
        completedStepKeys: completedStepKeys.get(lesson.id) ?? new Set(),
      });
    }
    return milestones;
  }, [completedStepKeys, lessonsInOrder, progressByLessonId]);

  return { lessonsInOrder, milestonesByLessonId, boxByItemId, sourceByLessonId, isLoaded };
}
