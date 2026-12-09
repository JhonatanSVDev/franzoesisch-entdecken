/** One row per finished lesson visit with its difficulty and first-try score (PRD v7 §3.3 auto-adjust). */
import type { DifficultyMode, FinishedLessonRun } from '../difficulty/difficultyRules';
import { getDatabase } from './database';

export interface LessonRunToSave {
  lessonId: string;
  difficultyMode: DifficultyMode;
  startedAt: string;
  finishedAt: string;
  scoredItemCount: number;
  firstTryCorrectCount: number;
}

interface LessonRunRow {
  difficulty_mode: DifficultyMode;
  finished_at: string;
  scored_item_count: number;
  first_try_correct_count: number;
}

/** Enough history for the «two lessons in a row» rule, with room for short lessons that do not count. */
const RECENT_RUN_LIMIT = 10;

export async function saveFinishedLessonRun(lessonRun: LessonRunToSave): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT INTO lesson_run (lesson_id, difficulty_mode, started_at, finished_at, scored_item_count, first_try_correct_count)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [lessonRun.lessonId, lessonRun.difficultyMode, lessonRun.startedAt, lessonRun.finishedAt, lessonRun.scoredItemCount, lessonRun.firstTryCorrectCount],
  );
}

export async function readRecentFinishedLessonRuns(): Promise<FinishedLessonRun[]> {
  const database = await getDatabase();
  const runRows = await database.getAllAsync<LessonRunRow>(
    `SELECT difficulty_mode, finished_at, scored_item_count, first_try_correct_count FROM lesson_run
     WHERE finished_at IS NOT NULL ORDER BY finished_at DESC, run_id DESC LIMIT ?`,
    [RECENT_RUN_LIMIT],
  );
  return runRows.map((runRow) => ({
    difficultyMode: runRow.difficulty_mode,
    finishedAt: runRow.finished_at,
    scoredItemCount: runRow.scored_item_count,
    firstTryCorrectCount: runRow.first_try_correct_count,
  }));
}
