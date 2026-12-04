/**
 * Local SQLite database (PRD 5.2): progress stays on the phone, no account, no server.
 * Schema changes are numbered migrations; PRAGMA user_version records how far a phone is, so an
 * APK update upgrades the existing database without losing progress.
 */
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { DATABASE_MIGRATIONS } from './migrations';

export const DATABASE_FILE_NAME = 'franzoesisch-entdecken.db';

let openDatabasePromise: Promise<SQLiteDatabase> | null = null;

async function applyMigrations(database: SQLiteDatabase): Promise<void> {
  const versionRow = await database.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const currentVersion = versionRow?.user_version ?? 0;
  for (const migration of DATABASE_MIGRATIONS) {
    if (migration.version <= currentVersion) continue;
    await database.withExclusiveTransactionAsync(async (transaction) => {
      await transaction.execAsync(migration.sql);
      await transaction.execAsync(`PRAGMA user_version = ${migration.version}`);
    });
  }
}

export function getDatabase(): Promise<SQLiteDatabase> {
  openDatabasePromise ??= (async () => {
    const database = await openDatabaseAsync(DATABASE_FILE_NAME);
    await database.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    await applyMigrations(database);
    return database;
  })();
  return openDatabasePromise;
}
