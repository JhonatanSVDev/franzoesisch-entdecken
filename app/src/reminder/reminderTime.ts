/** Pure helpers for the reminder time (minutes after midnight). */
export const REMINDER_STEP_MINUTES = 30;
const MINUTES_PER_DAY = 24 * 60;

export function shiftReminderMinutes(currentMinutes: number, stepCount: number): number {
  return (((currentMinutes + stepCount * REMINDER_STEP_MINUTES) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

/** 1080 → "18:00" (24-hour clock, as usual in Germany). */
export function formatReminderTime(minutesAfterMidnight: number): string {
  const hours = Math.floor(minutesAfterMidnight / 60);
  const minutes = minutesAfterMidnight % 60;
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
}

export function splitReminderTime(minutesAfterMidnight: number): { hour: number; minute: number } {
  return { hour: Math.floor(minutesAfterMidnight / 60), minute: minutesAfterMidnight % 60 };
}
