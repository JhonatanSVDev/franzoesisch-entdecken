import type { Lesson } from '@franzoesisch/content-schema';
import type { LessonProgressRecord } from '../persistence/lessonProgressRepository';
import { addMissingReviewItems, readAllReviewItems } from '../persistence/reviewRepository';
import type { CalendarDay, LeitnerItemState } from './leitner';
import { findMissingReviewItems } from './reviewBackfill';

/** All stored review items, after adding those that new content brought to already finished lessons. */
export async function loadReviewItemsWithBackfill(
  lessons: readonly Lesson[],
  progressByLessonId: ReadonlyMap<string, LessonProgressRecord>,
  today: CalendarDay,
): Promise<LeitnerItemState[]> {
  const storedItems = await readAllReviewItems();
  const missingItems = findMissingReviewItems(lessons, progressByLessonId, new Set(storedItems.map((itemState) => itemState.itemId)), today);
  if (missingItems.length === 0) return storedItems;
  await addMissingReviewItems(missingItems);
  return [...storedItems, ...missingItems];
}
