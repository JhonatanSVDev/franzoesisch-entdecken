/** Days with any practice (a lesson step, a review, a speaking attempt) for the soft streak. */
import type { CalendarDay } from '../review/leitner';
import { getDatabase } from './database';

/** Idempotent: the first activity of the day is kept. */
export async function recordPracticeDay(practiceDay: CalendarDay): Promise<void> {
  const database = await getDatabase();
  await database.runAsync('INSERT OR IGNORE INTO practice_day (practice_day, first_practiced_at) VALUES (?, ?)', [practiceDay, new Date().toISOString()]);
}

/** One row per day: even years of practice are only a few hundred short rows. */
export async function readAllPracticeDays(): Promise<CalendarDay[]> {
  const database = await getDatabase();
  const dayRows = await database.getAllAsync<{ practice_day: CalendarDay }>('SELECT practice_day FROM practice_day ORDER BY practice_day');
  return dayRows.map((dayRow) => dayRow.practice_day);
}
