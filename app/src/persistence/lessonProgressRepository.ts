/**
 * Lesson progress (PRD 4.1): saved at the end of every step, so leaving in the middle loses nothing.
 * A completed lesson stays completed when it is repeated; only its resume position changes.
 */
import type { LeitnerItemState } from '../review/leitner';
import { getDatabase } from './database';
import { deleteAllReviewData, insertNewReviewItems } from './reviewRepository';

export type LessonStatus = 'inProgress' | 'completed' | 'skipped';
/** How a step was finished: worked through, or passed with «Das kann ich schon». */
export type StepCompletionKind = 'done' | 'skipped';

/** A step done properly later is no longer «skipped»; a skip never overwrites a done step. */
const SAVE_STEP_COMPLETION_SQL = `INSERT INTO lesson_step_completion (lesson_id, step_key, completed_at, completion_kind) VALUES (?, ?, ?, ?)
  ON CONFLICT (lesson_id, step_key) DO UPDATE SET completion_kind = 'done' WHERE excluded.completion_kind = 'done'`;

export interface LessonProgressRecord {
  lessonId: string;
  status: LessonStatus;
  /** Key of the step to show when the lesson is opened again (null = from the start). */
  resumeStepKey: string | null;
  completedAt: string | null;
}

interface LessonProgressRow {
  lesson_id: string;
  status: LessonStatus;
  resume_step_key: string | null;
  completed_at: string | null;
}

function toRecord(progressRow: LessonProgressRow): LessonProgressRecord {
  return {
    lessonId: progressRow.lesson_id,
    status: progressRow.status,
    resumeStepKey: progressRow.resume_step_key,
    completedAt: progressRow.completed_at,
  };
}

export async function readAllLessonProgress(): Promise<Map<string, LessonProgressRecord>> {
  const database = await getDatabase();
  const progressRows = await database.getAllAsync<LessonProgressRow>('SELECT lesson_id, status, resume_step_key, completed_at FROM lesson_progress');
  return new Map(progressRows.map((progressRow) => [progressRow.lesson_id, toRecord(progressRow)]));
}

/** Steps the learner has finished, per lesson («Meine Grammatik» / «Mein Wortschatz» show only what she has met). */
export async function readCompletedStepKeys(): Promise<Map<string, Set<string>>> {
  const database = await getDatabase();
  const stepRows = await database.getAllAsync<{ lesson_id: string; step_key: string }>('SELECT lesson_id, step_key FROM lesson_step_completion');
  const stepKeysByLessonId = new Map<string, Set<string>>();
  for (const stepRow of stepRows) {
    const stepKeys = stepKeysByLessonId.get(stepRow.lesson_id) ?? new Set<string>();
    stepKeys.add(stepRow.step_key);
    stepKeysByLessonId.set(stepRow.lesson_id, stepKeys);
  }
  return stepKeysByLessonId;
}

/** Steps of one lesson passed with «Das kann ich schon» (and not done properly since). */
export async function readSkippedStepKeys(lessonId: string): Promise<Set<string>> {
  const database = await getDatabase();
  const stepRows = await database.getAllAsync<{ step_key: string }>(
    "SELECT step_key FROM lesson_step_completion WHERE lesson_id = ? AND completion_kind = 'skipped'",
    [lessonId],
  );
  return new Set(stepRows.map((stepRow) => stepRow.step_key));
}

/** Called when a step is finished: the step counts as done (or skipped) and the lesson resumes at nextStepKey. */
export async function saveResumeStep(
  lessonId: string,
  finishedStepKey: string,
  nextStepKey: string | null,
  completionKind: StepCompletionKind = 'done',
): Promise<void> {
  const database = await getDatabase();
  const savedAt = new Date().toISOString();
  await database.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync(
      `INSERT INTO lesson_progress (lesson_id, status, resume_step_key, completed_at, updated_at)
       VALUES (?, 'inProgress', ?, NULL, ?)
       ON CONFLICT (lesson_id) DO UPDATE SET resume_step_key = excluded.resume_step_key, updated_at = excluded.updated_at`,
      [lessonId, nextStepKey, savedAt],
    );
    await transaction.runAsync(SAVE_STEP_COMPLETION_SQL, [lessonId, finishedStepKey, savedAt, completionKind]);
  });
}

/**
 * The lesson is done (or skipped with «Das kann ich schon»): its words and sentences enter the
 * review (PRD 5.1) in the same transaction, so progress and review never disagree.
 */
export async function markLessonFinished(
  lessonId: string,
  finalStatus: 'completed' | 'skipped',
  lastStepKey: string | null,
  newReviewItems: readonly LeitnerItemState[],
  lastStepCompletionKind: StepCompletionKind = 'done',
): Promise<void> {
  const database = await getDatabase();
  const finishedAt = new Date().toISOString();
  await database.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync(
      `INSERT INTO lesson_progress (lesson_id, status, resume_step_key, completed_at, updated_at)
       VALUES (?, ?, NULL, ?, ?)
       ON CONFLICT (lesson_id) DO UPDATE SET
         status = CASE WHEN lesson_progress.status = 'completed' THEN 'completed' ELSE excluded.status END,
         resume_step_key = NULL,
         completed_at = COALESCE(lesson_progress.completed_at, excluded.completed_at),
         updated_at = excluded.updated_at`,
      [lessonId, finalStatus, finishedAt, finishedAt],
    );
    if (lastStepKey) {
      await transaction.runAsync(SAVE_STEP_COMPLETION_SQL, [lessonId, lastStepKey, finishedAt, lastStepCompletionKind]);
    }
    await insertNewReviewItems(transaction, newReviewItems);
  });
}

/** Debug only: start again from zero (lessons, steps, review, speaking history, streak, runs, level test, noted words). Settings stay. */
export async function deleteAllLearningProgress(): Promise<void> {
  const database = await getDatabase();
  await database.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync('DELETE FROM lesson_progress', []);
    await transaction.runAsync('DELETE FROM lesson_step_completion', []);
    await transaction.runAsync('DELETE FROM speaking_attempt', []);
    await transaction.runAsync('DELETE FROM practice_day', []);
    await transaction.runAsync('DELETE FROM lesson_run', []);
    await transaction.runAsync('DELETE FROM placement_result', []);
    await transaction.runAsync('DELETE FROM saved_word', []);
    await deleteAllReviewData(transaction);
  });
}
