/** Registers the daily check for a new APK and opens the home screen (with the notice) after a tap on its notification. */
import { clearLastNotificationResponse, useLastNotificationResponse } from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { recordAppError } from '../persistence/errorLogRepository';
import { registerNewVersionCheck } from './newVersionCheckTask';
import { isNewVersionNotification } from './newVersionNotification';

export function NewVersionNotificationSync() {
  const router = useRouter();
  const lastNotificationResponse = useLastNotificationResponse();

  useEffect(() => {
    registerNewVersionCheck().catch((registerError: unknown) => recordAppError('newVersionCheck', registerError));
  }, []);

  useEffect(() => {
    if (!isNewVersionNotification(lastNotificationResponse?.notification.request.content.data)) return;
    clearLastNotificationResponse();
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/');
  }, [lastNotificationResponse, router]);

  return null;
}
