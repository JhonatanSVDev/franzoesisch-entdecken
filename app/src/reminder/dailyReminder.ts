/**
 * Optional daily reminder (PRD 5.4): one gentle local notification at the chosen time, off by
 * default, never about missed days. Local only — no push service, no server.
 */
import {
  AndroidImportance,
  cancelAllScheduledNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  SchedulableTriggerInputTypes,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';
import { isNewVersionNotification } from '../content/newVersionNotification';
import { germanTexts } from '../i18n/de';
import { splitReminderTime } from './reminderTime';

const REMINDER_CHANNEL_ID = 'daily-reminder';
const text = germanTexts.reminder;

let isHandlerConfigured = false;

/**
 * While the app is open the learner is already practising: no reminder then. The new-version notice is
 * only sent when the app is not in use; Android still asks here for a moment after she has left the app.
 */
export function configureNotificationHandler(): void {
  if (isHandlerConfigured) return;
  isHandlerConfigured = true;
  setNotificationHandler({
    handleNotification: async (notification) => {
      const isShown = isNewVersionNotification(notification.request.content.data);
      return { shouldShowBanner: isShown, shouldShowList: isShown, shouldPlaySound: false, shouldSetBadge: false };
    },
  });
}

async function ensureReminderChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
    name: text.channelName,
    importance: AndroidImportance.DEFAULT,
  });
}

export async function hasReminderPermission(): Promise<boolean> {
  return (await getPermissionsAsync()).granted;
}

/** Asks Android for the notification permission (Android 13+); true when it is granted. */
export async function requestReminderPermission(): Promise<boolean> {
  await ensureReminderChannel(); // Android only shows the permission dialog once a channel exists
  if (await hasReminderPermission()) return true;
  return (await requestPermissionsAsync()).granted;
}

export async function cancelDailyReminder(): Promise<void> {
  await cancelAllScheduledNotificationsAsync();
}

/** Replaces any earlier reminder; a new friendly sentence is picked each time the app starts. */
export async function scheduleDailyReminder(minutesAfterMidnight: number): Promise<void> {
  await ensureReminderChannel();
  await cancelAllScheduledNotificationsAsync();
  const reminderMessage = text.messages[Math.floor(Math.random() * text.messages.length)] ?? text.messages[0];
  const { hour, minute } = splitReminderTime(minutesAfterMidnight);
  await scheduleNotificationAsync({
    content: { title: text.title, body: reminderMessage },
    trigger: { type: SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: REMINDER_CHANNEL_ID },
  });
}
