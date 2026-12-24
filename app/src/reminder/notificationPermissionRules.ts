/**
 * The app asks for the notification permission on the first start, so the progress of the lesson
 * download («Lektionen werden geladen») is visible while she uses other apps. Only once: whoever says
 * no is not asked again at every start (the daily reminder in the settings can still ask).
 *
 * Pure logic: Android's permission calls are injected.
 */
import type { AppSettings } from '../persistence/settingsRepository';

export function shouldAskForNotificationsAtStart(
  appSettings: Pick<AppSettings, 'hasAskedForNotificationsAtStart'>,
  areSettingsLoaded: boolean,
): boolean {
  return areSettingsLoaded && !appSettings.hasAskedForNotificationsAtStart;
}

/**
 * Remembers the question only once it is answered: if the app is closed while Android's dialog is
 * open, or the dialog fails, it is asked again on the next start.
 */
export async function askForNotificationsAtStart(requestPermission: () => Promise<boolean>, rememberAsked: () => void): Promise<void> {
  await requestPermission();
  rememberAsked();
}
