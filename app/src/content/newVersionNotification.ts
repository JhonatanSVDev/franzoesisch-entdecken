/**
 * Notification for a new APK while the app is closed: about once a day Android wakes the app, which
 * reads the release info from the server and tells her once per version. Pure logic with injected
 * dependencies; the notice on the home screen (appUpdate.ts) stays the reliable way to find out.
 */
import { decideAppUpdateNotice, type ReleaseInfo } from './appUpdate';

/** Android runs the check when it suits the battery: this is the shortest distance between two checks. */
export const NEW_VERSION_CHECK_INTERVAL_MINUTES = 24 * 60;

/** Marks our notification, so a tap on it (and not on the daily reminder) opens the home screen. */
export const NEW_VERSION_NOTIFICATION_KIND = 'newAppVersion';

export function isNewVersionNotification(notificationData: Record<string, unknown> | null | undefined): boolean {
  return notificationData?.kind === NEW_VERSION_NOTIFICATION_KIND;
}

export interface NewVersionCheckState {
  /** «Später» on the home screen: she knows about this version already. */
  dismissedAppVersion: string;
  lastNotifiedAppVersion: string;
}

/** The version to announce, or null when there is nothing new or she was already told. */
export function versionToAnnounce(appVersion: string, releaseInfo: ReleaseInfo, checkState: NewVersionCheckState): string | null {
  const appUpdateNotice = decideAppUpdateNotice(appVersion, releaseInfo, checkState.dismissedAppVersion || null);
  if (appUpdateNotice.kind === 'none' || appUpdateNotice.newVersion === checkState.lastNotifiedAppVersion) return null;
  return appUpdateNotice.newVersion;
}

export interface NewVersionCheckDependencies {
  appVersion: string;
  /** While she is using the app, the home screen shows the notice: no notification then. */
  isAppInUse: () => boolean;
  /** null: offline, or the server has no manifest. */
  fetchReleaseInfo: () => Promise<ReleaseInfo | null>;
  storeReleaseInfo: (releaseInfo: ReleaseInfo) => Promise<void>;
  readCheckState: () => Promise<NewVersionCheckState>;
  hasNotificationPermission: () => Promise<boolean>;
  showNotification: (newVersion: string) => Promise<void>;
  rememberNotifiedVersion: (newVersion: string) => Promise<void>;
}

export type NewVersionCheckResult = 'appInUse' | 'offline' | 'nothingNew' | 'noPermission' | 'notified';

export async function checkForNewVersion(dependencies: NewVersionCheckDependencies): Promise<NewVersionCheckResult> {
  if (dependencies.isAppInUse()) return 'appInUse';
  const releaseInfo = await dependencies.fetchReleaseInfo();
  if (!releaseInfo) return 'offline';
  await dependencies.storeReleaseInfo(releaseInfo);
  const newVersion = versionToAnnounce(dependencies.appVersion, releaseInfo, await dependencies.readCheckState());
  if (!newVersion) return 'nothingNew';
  // Not remembered: if she allows notifications later, she still hears about this version.
  if (!(await dependencies.hasNotificationPermission())) return 'noPermission';
  await dependencies.showNotification(newVersion);
  await dependencies.rememberNotifiedVersion(newVersion);
  return 'notified';
}
