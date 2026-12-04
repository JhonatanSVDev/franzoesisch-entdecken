/** Keeps the scheduled notification in line with the settings (on start and after every change). */
import { useEffect } from 'react';
import { recordAppError } from '../persistence/errorLogRepository';
import { useSettings } from '../settings/SettingsContext';
import { cancelDailyReminder, configureNotificationHandler, hasReminderPermission, scheduleDailyReminder } from './dailyReminder';

export function ReminderSync() {
  const { appSettings, areSettingsLoaded } = useSettings();
  const { isDailyReminderEnabled, dailyReminderMinutes } = appSettings;

  useEffect(() => {
    if (!areSettingsLoaded) return;
    configureNotificationHandler();
    void (async () => {
      try {
        if (isDailyReminderEnabled && (await hasReminderPermission())) await scheduleDailyReminder(dailyReminderMinutes);
        else await cancelDailyReminder();
      } catch (reminderError) {
        recordAppError('reminder', reminderError);
      }
    })();
  }, [areSettingsLoaded, dailyReminderMinutes, isDailyReminderEnabled]);

  return null;
}
