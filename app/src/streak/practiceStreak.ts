/**
 * Soft streak (PRD v7, ritmo): counts practice days, and up to two missed days in a row do not break
 * it — they only pause it. Never a guilt message: the home screen just shows the number and, when
 * paused, an invitation.
 *
 * - Practice days chain while the gap between two of them is at most MAXIMUM_GAP_DAYS (3 = two days
 *   without practice in between).
 * - The streak is alive while today is at most MAXIMUM_GAP_DAYS after the last practice day.
 * - The count is the number of practice days in the chain (paused days do not count).
 */
import { daysBetween, type CalendarDay } from '../review/leitner';

export const MAXIMUM_GAP_DAYS = 3;

export type PracticeStreakState =
  /** She already practised today. */
  | 'practicedToday'
  /** Last practice was yesterday: today continues the streak. */
  | 'openToday'
  /** One or two days without practice: the streak waits for her. */
  | 'paused'
  /** No streak (never practised, or the last practice is too long ago). */
  | 'none';

export interface PracticeStreak {
  state: PracticeStreakState;
  /** Practice days in the current chain (0 when state is 'none'). */
  practiceDayCount: number;
  /** Days she can still skip before the streak ends (0 unless paused or openToday). */
  restDaysLeft: number;
}

export function describePracticeStreak(practiceDays: readonly CalendarDay[], today: CalendarDay): PracticeStreak {
  const sortedDays = [...new Set(practiceDays)].filter((practiceDay) => practiceDay <= today).sort();
  const lastPracticeDay = sortedDays.at(-1);
  if (!lastPracticeDay) return { state: 'none', practiceDayCount: 0, restDaysLeft: 0 };
  const daysSinceLastPractice = daysBetween(lastPracticeDay, today);
  if (daysSinceLastPractice > MAXIMUM_GAP_DAYS) return { state: 'none', practiceDayCount: 0, restDaysLeft: 0 };

  let practiceDayCount = 1;
  for (let dayIndex = sortedDays.length - 1; dayIndex > 0; dayIndex -= 1) {
    if (daysBetween(sortedDays[dayIndex - 1]!, sortedDays[dayIndex]!) > MAXIMUM_GAP_DAYS) break;
    practiceDayCount += 1;
  }

  const state: PracticeStreakState = daysSinceLastPractice === 0 ? 'practicedToday' : daysSinceLastPractice === 1 ? 'openToday' : 'paused';
  const restDaysLeft = state === 'practicedToday' ? 0 : MAXIMUM_GAP_DAYS - daysSinceLastPractice;
  return { state, practiceDayCount, restDaysLeft };
}
