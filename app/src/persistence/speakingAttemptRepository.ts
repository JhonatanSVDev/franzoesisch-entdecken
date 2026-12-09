/**
 * History of speaking attempts (PRD 5.2): which exercise, online or offline, and the result label.
 * Never the audio and never the transcript — only what helps to see progress and spot problems.
 */
import { getDatabase } from './database';

export type PracticeContextName = 'lesson' | 'challenge' | 'review' | 'placement';

export interface SpeakingAttemptToSave {
  practiceContext: PracticeContextName;
  exerciseId: string;
  exerciseType: string;
  captureMode: 'online' | 'offline' | 'recordOnly';
  /** perfekt / fast / nochmalZusammen / neutral …; null when nothing could be judged. */
  resultType: string | null;
}

export const MAXIMUM_KEPT_SPEAKING_ATTEMPTS = 5000;

export async function saveSpeakingAttempt(speakingAttempt: SpeakingAttemptToSave): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    'INSERT INTO speaking_attempt (practice_context, exercise_id, exercise_type, capture_mode, result_type, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [speakingAttempt.practiceContext, speakingAttempt.exerciseId, speakingAttempt.exerciseType, speakingAttempt.captureMode, speakingAttempt.resultType, new Date().toISOString()],
  );
  await database.runAsync(
    'DELETE FROM speaking_attempt WHERE attempt_id NOT IN (SELECT attempt_id FROM speaking_attempt ORDER BY attempt_id DESC LIMIT ?)',
    [MAXIMUM_KEPT_SPEAKING_ATTEMPTS],
  );
}

export async function countSpeakingAttempts(): Promise<number> {
  const database = await getDatabase();
  const countRow = await database.getFirstAsync<{ attempt_count: number }>('SELECT COUNT(*) AS attempt_count FROM speaking_attempt');
  return countRow?.attempt_count ?? 0;
}
