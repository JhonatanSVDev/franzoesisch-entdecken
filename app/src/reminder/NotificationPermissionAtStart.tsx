/** Shows Android's notification permission dialog once, on the first start (Android 13+; older versions need none). */
import { useEffect, useRef } from 'react';
import { recordAppError } from '../persistence/errorLogRepository';
import { useSettings } from '../settings/SettingsContext';
import { requestReminderPermission } from './dailyReminder';
import { askForNotificationsAtStart, shouldAskForNotificationsAtStart } from './notificationPermissionRules';

export function NotificationPermissionAtStart() {
  const { appSettings, areSettingsLoaded, updateSetting } = useSettings();
  const shouldAsk = shouldAskForNotificationsAtStart(appSettings, areSettingsLoaded);
  const hasAskedThisSessionRef = useRef(false);

  useEffect(() => {
    if (!shouldAsk || hasAskedThisSessionRef.current) return;
    hasAskedThisSessionRef.current = true;
    askForNotificationsAtStart(requestReminderPermission, () => updateSetting('hasAskedForNotificationsAtStart', true)).catch((permissionError: unknown) =>
      recordAppError('reminder', permissionError),
    );
  }, [shouldAsk, updateSetting]);

  return null;
}
