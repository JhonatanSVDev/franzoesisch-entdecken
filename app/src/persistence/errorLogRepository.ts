/**
 * Local rotating error log (PRD 6.7). Without external telemetry, failures would be invisible: the
 * app keeps the last errors with app and content version, and the learner can share them from the
 * settings («Fehlerbericht senden»). Never recordings, never transcripts of what she said.
 * Writing an entry never throws: logging must not create new errors.
 */
import * as Application from 'expo-application';
import { getDatabase } from './database';

export const MAXIMUM_ERROR_LOG_ENTRIES = 300;
const MAXIMUM_MESSAGE_CHARACTERS = 500;
const MAXIMUM_DETAILS_CHARACTERS = 2000;

let currentContentVersion: string | null = null;

/** Called by the content provider whenever a content version becomes active. */
export function setContentVersionForErrorLog(contentVersion: string | null): void {
  currentContentVersion = contentVersion;
}

export function appVersionText(): string {
  return `${Application.nativeApplicationVersion ?? '?'} (${Application.nativeBuildVersion ?? '?'})`;
}

export interface ErrorLogEntry {
  entryId: number;
  createdAt: string;
  errorSource: string;
  message: string;
  details: string | null;
  appVersion: string;
  contentVersion: string | null;
}

interface ErrorLogRow {
  entry_id: number;
  created_at: string;
  error_source: string;
  message: string;
  details: string | null;
  app_version: string;
  content_version: string | null;
}

/** Pure: turns anything thrown into a short message and optional details (stack). */
export function describeError(thrownValue: unknown): { message: string; details: string | null } {
  if (thrownValue instanceof Error) {
    return {
      message: `${thrownValue.name}: ${thrownValue.message}`.slice(0, MAXIMUM_MESSAGE_CHARACTERS),
      details: thrownValue.stack ? thrownValue.stack.slice(0, MAXIMUM_DETAILS_CHARACTERS) : null,
    };
  }
  const message = typeof thrownValue === 'string' ? thrownValue : (() => {
    try {
      return JSON.stringify(thrownValue);
    } catch {
      return String(thrownValue);
    }
  })();
  return { message: (message ?? 'unknown').slice(0, MAXIMUM_MESSAGE_CHARACTERS), details: null };
}

/** Fire and forget. errorSource: a short area name such as "content", "review", "speech". */
export function recordAppError(errorSource: string, thrownValue: unknown): void {
  const { message, details } = describeError(thrownValue);
  void (async () => {
    try {
      const database = await getDatabase();
      await database.runAsync(
        'INSERT INTO error_log (created_at, error_source, message, details, app_version, content_version) VALUES (?, ?, ?, ?, ?, ?)',
        [new Date().toISOString(), errorSource.slice(0, 80), message, details, appVersionText(), currentContentVersion],
      );
      await database.runAsync(
        'DELETE FROM error_log WHERE entry_id NOT IN (SELECT entry_id FROM error_log ORDER BY entry_id DESC LIMIT ?)',
        [MAXIMUM_ERROR_LOG_ENTRIES],
      );
    } catch {
      // the database itself is broken: nothing sensible left to do
    }
  })();
}

export async function readRecentErrors(maximumEntries: number): Promise<ErrorLogEntry[]> {
  const database = await getDatabase();
  const errorRows = await database.getAllAsync<ErrorLogRow>(
    'SELECT entry_id, created_at, error_source, message, details, app_version, content_version FROM error_log ORDER BY entry_id DESC LIMIT ?',
    [maximumEntries],
  );
  return errorRows.map((errorRow) => ({
    entryId: errorRow.entry_id,
    createdAt: errorRow.created_at,
    errorSource: errorRow.error_source,
    message: errorRow.message,
    details: errorRow.details,
    appVersion: errorRow.app_version,
    contentVersion: errorRow.content_version,
  }));
}

export async function deleteAllErrors(): Promise<void> {
  const database = await getDatabase();
  await database.runAsync('DELETE FROM error_log', []);
}
