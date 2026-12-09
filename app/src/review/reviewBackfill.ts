/**
 * Content updates can add review items to lessons that are already finished (e.g. the Kurz geübt
 * grammar items of content v2). They join the review like the lesson's other items did: box 1 for
 * a completed lesson, box 2 for one skipped with «Das kann ich schon». Existing items never change.
 */
import type { Lesson } from '@franzoesisch/content-schema';
import type { LessonProgressRecord } from '../persistence/lessonProgressRepository';
import { createItemState, type CalendarDay, type LeitnerBox, type LeitnerItemState } from './leitner';

/** «Das kann ich schon» passed: the learner already knows the lesson, so its items start one box higher. */
export const ENTRY_BOX_BY_STATUS: Record<'completed' | 'skipped', LeitnerBox> = { completed: 1, skipped: 2 };

/** A single step passed with «Das kann ich schon» (PRD v7 §4.12) calibrates its items like a skipped lesson. */
export function entryBoxForNewItem(lessonStatus: 'completed' | 'skipped', isKnownFromSkippedStep: boolean): LeitnerBox {
  return isKnownFromSkippedStep ? ENTRY_BOX_BY_STATUS.skipped : ENTRY_BOX_BY_STATUS[lessonStatus];
}

export function findMissingReviewItems(
  lessons: readonly Lesson[],
  progressByLessonId: ReadonlyMap<string, LessonProgressRecord>,
  existingItemIds: ReadonlySet<string>,
  today: CalendarDay,
): LeitnerItemState[] {
  const missingItems: LeitnerItemState[] = [];
  for (const lesson of lessons) {
    const lessonStatus = progressByLessonId.get(lesson.id)?.status;
    if (lessonStatus !== 'completed' && lessonStatus !== 'skipped') continue;
    for (const reviewItem of lesson.reviewItems) {
      if (!existingItemIds.has(reviewItem.id)) missingItems.push(createItemState(reviewItem.id, lesson.id, ENTRY_BOX_BY_STATUS[lessonStatus], today));
    }
  }
  return missingItems;
}
