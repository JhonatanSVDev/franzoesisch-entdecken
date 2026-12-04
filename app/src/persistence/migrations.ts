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
];
