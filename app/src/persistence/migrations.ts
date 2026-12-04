export interface DatabaseMigration {
  /** Strictly increasing; never change a migration that already shipped — add a new one. */
  version: number;
  sql: string;
}

export const DATABASE_MIGRATIONS: readonly DatabaseMigration[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE lesson_progress (
        lesson_id TEXT PRIMARY KEY NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('inProgress', 'completed', 'skipped')),
        resume_step_key TEXT,
        completed_at TEXT,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE app_setting (
        setting_key TEXT PRIMARY KEY NOT NULL,
        setting_value TEXT NOT NULL
      );
    `,
  },
  {
    // Milestone 4: completed steps, Leitner review items and their history, speaking attempts (never
    // audio), and the local error log.
    version: 2,
    sql: `
      CREATE TABLE lesson_step_completion (
        lesson_id TEXT NOT NULL,
        step_key TEXT NOT NULL,
        completed_at TEXT NOT NULL,
        PRIMARY KEY (lesson_id, step_key)
      );
      CREATE TABLE review_item (
        item_id TEXT PRIMARY KEY NOT NULL,
        lesson_id TEXT NOT NULL,
        box INTEGER NOT NULL CHECK (box BETWEEN 1 AND 4),
        due_day TEXT NOT NULL,
        last_reviewed_day TEXT,
        last_exercise_type TEXT,
        review_count INTEGER NOT NULL DEFAULT 0,
        added_at TEXT NOT NULL
      );
      CREATE INDEX review_item_due_day ON review_item (due_day);
      CREATE TABLE review_log (
        log_id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id TEXT NOT NULL,
        reviewed_day TEXT NOT NULL,
        exercise_type TEXT NOT NULL,
        outcome TEXT NOT NULL CHECK (outcome IN ('correct', 'withHint', 'incorrect')),
        box_before INTEGER NOT NULL,
        box_after INTEGER NOT NULL,
        reviewed_at TEXT NOT NULL
      );
      CREATE INDEX review_log_reviewed_day ON review_log (reviewed_day);
      CREATE TABLE speaking_attempt (
        attempt_id INTEGER PRIMARY KEY AUTOINCREMENT,
        practice_context TEXT NOT NULL CHECK (practice_context IN ('lesson', 'challenge', 'review')),
        exercise_id TEXT NOT NULL,
        exercise_type TEXT NOT NULL,
        capture_mode TEXT NOT NULL,
        result_type TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX speaking_attempt_exercise ON speaking_attempt (exercise_id);
      CREATE TABLE error_log (
        entry_id INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at TEXT NOT NULL,
        error_source TEXT NOT NULL,
        message TEXT NOT NULL,
        details TEXT,
        app_version TEXT NOT NULL,
        content_version TEXT
      );
    `,
  },
];
