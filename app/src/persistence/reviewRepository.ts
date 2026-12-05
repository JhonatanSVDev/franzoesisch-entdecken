/**
 * Leitner review items and their history in SQLite (PRD 5.1, 5.2). The rules themselves live in
 * review/leitner.ts; this file only stores and reads.
 */
import type { SQLiteDatabase } from 'expo-sqlite';
import { REVIEW_EXERCISE_TYPES, type CalendarDay, type LeitnerBox, type LeitnerItemState, type ReviewExerciseType, type ReviewOutcome } from '../review/leitner';
import { getDatabase } from './database';

interface ReviewItemRow {
  item_id: string;
  lesson_id: string;
  box: number;
  due_day: string;
  last_reviewed_day: string | null;
  last_exercise_type: string | null;
  review_count: number;
}

function toItemState(itemRow: ReviewItemRow): LeitnerItemState {
  const lastExerciseType = REVIEW_EXERCISE_TYPES.find((exerciseType) => exerciseType === itemRow.last_exercise_type) ?? null;
  return {
    itemId: itemRow.item_id,
    lessonId: itemRow.lesson_id,
    box: Math.min(4, Math.max(1, itemRow.box)) as LeitnerBox,
    dueDay: itemRow.due_day,
    lastReviewedDay: itemRow.last_reviewed_day,
    lastExerciseType,
    reviewCount: itemRow.review_count,
  };
}

export async function readAllReviewItems(): Promise<LeitnerItemState[]> {
  const database = await getDatabase();
  const itemRows = await database.getAllAsync<ReviewItemRow>(
    'SELECT item_id, lesson_id, box, due_day, last_reviewed_day, last_exercise_type, review_count FROM review_item',
  );
  return itemRows.map(toItemState);
}

/** New items only: an item already in review keeps its box when a lesson is repeated. */
export async function insertNewReviewItems(database: SQLiteDatabase, newItemStates: readonly LeitnerItemState[]): Promise<void> {
  const addedAt = new Date().toISOString();
  for (const itemState of newItemStates) {
    await database.runAsync(
      `INSERT OR IGNORE INTO review_item (item_id, lesson_id, box, due_day, last_reviewed_day, last_exercise_type, review_count, added_at)
       VALUES (?, ?, ?, ?, NULL, NULL, 0, ?)`,
      [itemState.itemId, itemState.lessonId, itemState.box, itemState.dueDay, addedAt],
    );
  }
}

export async function addMissingReviewItems(newItemStates: readonly LeitnerItemState[]): Promise<void> {
  if (newItemStates.length === 0) return;
  const database = await getDatabase();
  await database.withExclusiveTransactionAsync((transaction) => insertNewReviewItems(transaction, newItemStates));
}

export interface ReviewResultToSave {
  previousState: LeitnerItemState;
  updatedState: LeitnerItemState;
  outcome: ReviewOutcome;
  exerciseType: ReviewExerciseType;
  reviewedDay: CalendarDay;
}

export async function saveReviewResult(reviewResult: ReviewResultToSave): Promise<void> {
  const database = await getDatabase();
  const { previousState, updatedState } = reviewResult;
  await database.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync(
      `UPDATE review_item SET box = ?, due_day = ?, last_reviewed_day = ?, last_exercise_type = ?, review_count = ? WHERE item_id = ?`,
      [updatedState.box, updatedState.dueDay, updatedState.lastReviewedDay, updatedState.lastExerciseType, updatedState.reviewCount, updatedState.itemId],
    );
    await transaction.runAsync(
      `INSERT INTO review_log (item_id, reviewed_day, exercise_type, outcome, box_before, box_after, reviewed_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [updatedState.itemId, reviewResult.reviewedDay, reviewResult.exerciseType, reviewResult.outcome, previousState.box, updatedState.box, new Date().toISOString()],
    );
  });
}

export async function countReviewsOnDay(reviewedDay: CalendarDay): Promise<number> {
  const database = await getDatabase();
  const countRow = await database.getFirstAsync<{ review_count: number }>('SELECT COUNT(*) AS review_count FROM review_log WHERE reviewed_day = ?', [reviewedDay]);
  return countRow?.review_count ?? 0;
}

export async function deleteAllReviewData(database: SQLiteDatabase): Promise<void> {
  await database.runAsync('DELETE FROM review_item', []);
  await database.runAsync('DELETE FROM review_log', []);
}
