/**
 * Android's daily background check for a new APK. Imported by index.ts before the app itself: when
 * Android starts the app only for this check, no screen is rendered and the task must exist already.
 */
import { requireOptionalNativeModule } from 'expo';
import { recordAppError } from '../persistence/errorLogRepository';
import { runNewVersionCheck } from './expoNewVersionCheck';
import { NEW_VERSION_CHECK_INTERVAL_MINUTES } from './newVersionNotification';

const NEW_VERSION_CHECK_TASK = 'new-app-version-check';

/** false in a development build from before 1.5.0: importing the two packages would crash there. */
const hasBackgroundTasks = requireOptionalNativeModule('ExpoTaskManager') !== null && requireOptionalNativeModule('ExpoBackgroundTask') !== null;

/* eslint-disable @typescript-eslint/no-require-imports */
const loadTaskManager = () => require('expo-task-manager') as typeof import('expo-task-manager');
const loadBackgroundTask = () => require('expo-background-task') as typeof import('expo-background-task');
/* eslint-enable @typescript-eslint/no-require-imports */

if (hasBackgroundTasks) {
  const { BackgroundTaskResult } = loadBackgroundTask();
  loadTaskManager().defineTask(NEW_VERSION_CHECK_TASK, async () => {
    try {
      await runNewVersionCheck();
      return BackgroundTaskResult.Success;
    } catch (checkError) {
      recordAppError('newVersionCheck', checkError);
      return BackgroundTaskResult.Failed;
    }
  });
}

/** Android keeps the registration across restarts of the phone; registering again changes nothing. */
export async function registerNewVersionCheck(): Promise<void> {
  if (!hasBackgroundTasks) return;
  if (await loadTaskManager().isTaskRegisteredAsync(NEW_VERSION_CHECK_TASK)) return;
  await loadBackgroundTask().registerTaskAsync(NEW_VERSION_CHECK_TASK, { minimumInterval: NEW_VERSION_CHECK_INTERVAL_MINUTES });
}
