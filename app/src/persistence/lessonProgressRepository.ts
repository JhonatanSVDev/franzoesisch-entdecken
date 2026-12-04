/**
 * Lesson progress (PRD 4.1): saved at the end of every step, so leaving in the middle loses nothing.
 * A completed lesson stays completed when it is repeated; only its resume position changes.
 */
import { getDatabase } from './database';

export type LessonStatus = 'inProgress' | 'completed' | 'skipped';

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

/** Called when a step is finished: the lesson resumes at nextStepKey. */
export async function saveResumeStep(lessonId: string, nextStepKey: string | null): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT INTO lesson_progress (lesson_id, status, resume_step_key, completed_at, updated_at)
     VALUES (?, 'inProgress', ?, NULL, ?)
     ON CONFLICT (lesson_id) DO UPDATE SET resume_step_key = excluded.resume_step_key, updated_at = excluded.updated_at`,
    [lessonId, nextStepKey, new Date().toISOString()],
  );
}

export async function markLessonFinished(lessonId: string, finalStatus: 'completed' | 'skipped'): Promise<void> {
  const database = await getDatabase();
  const finishedAt = new Date().toISOString();
  await database.runAsync(
    `INSERT INTO lesson_progress (lesson_id, status, resume_step_key, completed_at, updated_at)
     VALUES (?, ?, NULL, ?, ?)
     ON CONFLICT (lesson_id) DO UPDATE SET
       status = CASE WHEN lesson_progress.status = 'completed' THEN 'completed' ELSE excluded.status END,
       resume_step_key = NULL,
       completed_at = COALESCE(lesson_progress.completed_at, excluded.completed_at),
       updated_at = excluded.updated_at`,
    [lessonId, finalStatus, finishedAt, finishedAt],
  );
}

export async function deleteAllLessonProgress(): Promise<void> {
  const database = await getDatabase();
  await database.runAsync('DELETE FROM lesson_progress', []);
}
