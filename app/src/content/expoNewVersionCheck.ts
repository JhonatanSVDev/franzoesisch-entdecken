/** Connects the new-version check with Android: server, database and a local notification (no push service). */
import { AndroidImportance, getPermissionsAsync, scheduleNotificationAsync, setNotificationChannelAsync } from 'expo-notifications';
import { AppState } from 'react-native';
import { fetchContentManifestText } from '../api/workerClient';
import { germanTexts } from '../i18n/de';
import { readAppSettings, writeAppSetting } from '../persistence/settingsRepository';
import { isReleaseInfo, releaseInfoOf, type ReleaseInfo } from './appUpdate';
import { installedAppVersion } from './deviceState';
import { writeStoredReleaseInfo } from './expoContentStorage';
import { checkForNewVersion, NEW_VERSION_NOTIFICATION_KIND, type NewVersionCheckResult } from './newVersionNotification';

const NEW_VERSION_CHANNEL_ID = 'new-app-version';
const text = germanTexts.appUpdate;

async function fetchReleaseInfo(): Promise<ReleaseInfo | null> {
  try {
    const manifest: unknown = JSON.parse((await fetchContentManifestText()) ?? 'null');
    return isReleaseInfo(manifest) ? releaseInfoOf(manifest) : null;
  } catch {
    return null; // offline: Android asks again later
  }
}

async function showNewVersionNotification(newVersion: string): Promise<void> {
  await setNotificationChannelAsync(NEW_VERSION_CHANNEL_ID, { name: text.notificationChannelName, importance: AndroidImportance.DEFAULT });
  await scheduleNotificationAsync({
    // One fixed identifier: a newer version replaces an older notification she has not opened yet.
    identifier: NEW_VERSION_CHANNEL_ID,
    content: { title: text.notificationTitle, body: text.notificationText(newVersion), data: { kind: NEW_VERSION_NOTIFICATION_KIND } },
    trigger: { channelId: NEW_VERSION_CHANNEL_ID },
  });
}

/** Test mode: the same check as in the background, as soon as she leaves the app. */
export function runNewVersionCheckOnLeavingApp(onFailed: (checkError: unknown) => void): void {
  const appStateSubscription = AppState.addEventListener('change', (nextAppState) => {
    if (nextAppState !== 'background') return;
    appStateSubscription.remove();
    runNewVersionCheck().catch(onFailed);
  });
}

export function runNewVersionCheck(): Promise<NewVersionCheckResult> {
  return checkForNewVersion({
    appVersion: installedAppVersion(),
    isAppInUse: () => AppState.currentState === 'active',
    fetchReleaseInfo,
    storeReleaseInfo: writeStoredReleaseInfo,
    readCheckState: readAppSettings,
    hasNotificationPermission: async () => (await getPermissionsAsync()).granted,
    showNotification: showNewVersionNotification,
    rememberNotifiedVersion: (newVersion) => writeAppSetting('lastNotifiedAppVersion', newVersion),
  });
}
