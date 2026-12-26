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
  {
    // PRD v7: practice days for the soft streak (backfilled from what she already did), speaking attempts
    // of the level test (practice_context 'placement'), how a step was
    // finished («Das kann ich schon» = skipped), one row per lesson run with its difficulty and score
    // (auto-adjust, Hito 3), and the level test result (Hito 2).
    version: 3,
    sql: `
      ALTER TABLE lesson_step_completion ADD COLUMN completion_kind TEXT NOT NULL DEFAULT 'done' CHECK (completion_kind IN ('done', 'skipped'));
      CREATE TABLE practice_day (
        practice_day TEXT PRIMARY KEY NOT NULL,
        first_practiced_at TEXT NOT NULL
      );
      INSERT OR IGNORE INTO practice_day (practice_day, first_practiced_at)
        SELECT reviewed_day, MIN(reviewed_at) FROM review_log GROUP BY reviewed_day;
      INSERT OR IGNORE INTO practice_day (practice_day, first_practiced_at)
        SELECT date(completed_at, 'localtime'), MIN(completed_at) FROM lesson_step_completion GROUP BY date(completed_at, 'localtime');
      INSERT OR IGNORE INTO practice_day (practice_day, first_practiced_at)
        SELECT date(created_at, 'localtime'), MIN(created_at) FROM speaking_attempt GROUP BY date(created_at, 'localtime');
      CREATE TABLE speaking_attempt_with_placement (
        attempt_id INTEGER PRIMARY KEY AUTOINCREMENT,
        practice_context TEXT NOT NULL CHECK (practice_context IN ('lesson', 'challenge', 'review', 'placement')),
        exercise_id TEXT NOT NULL,
        exercise_type TEXT NOT NULL,
        capture_mode TEXT NOT NULL,
        result_type TEXT,
        created_at TEXT NOT NULL
      );
      INSERT INTO speaking_attempt_with_placement (attempt_id, practice_context, exercise_id, exercise_type, capture_mode, result_type, created_at)
        SELECT attempt_id, practice_context, exercise_id, exercise_type, capture_mode, result_type, created_at FROM speaking_attempt;
      DROP TABLE speaking_attempt;
      ALTER TABLE speaking_attempt_with_placement RENAME TO speaking_attempt;
      CREATE INDEX speaking_attempt_exercise ON speaking_attempt (exercise_id);
      CREATE TABLE lesson_run (
        run_id INTEGER PRIMARY KEY AUTOINCREMENT,
        lesson_id TEXT NOT NULL,
        difficulty_mode TEXT NOT NULL CHECK (difficulty_mode IN ('relaxed', 'normal', 'challenging')),
        started_at TEXT NOT NULL,
        finished_at TEXT,
        scored_item_count INTEGER NOT NULL DEFAULT 0,
        first_try_correct_count INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX lesson_run_finished_at ON lesson_run (finished_at);
      CREATE TABLE placement_result (
        result_id INTEGER PRIMARY KEY AUTOINCREMENT,
        taken_at TEXT NOT NULL,
        answers_json TEXT NOT NULL,
        recommended_episode_id TEXT NOT NULL,
        recommended_difficulty TEXT NOT NULL CHECK (recommended_difficulty IN ('relaxed', 'normal', 'challenging')),
        estimated_level TEXT NOT NULL
      );
    `,
  },
  {
    // Words she noted herself from the dictionary sheet («Meine gemerkten Wörter»). german is empty for a
    // word the dictionary does not know; the sentence is where she met the word.
    version: 4,
    sql: `
      CREATE TABLE saved_word (
        french_word TEXT PRIMARY KEY NOT NULL,
        german TEXT,
        found_in_sentence TEXT NOT NULL,
        saved_at TEXT NOT NULL
      );
    `,
  },
];
