import type { ReleaseInfo } from '../content/appUpdate';
import { checkForNewVersion, isNewVersionNotification, NEW_VERSION_NOTIFICATION_KIND, versionToAnnounce, type NewVersionCheckDependencies } from '../content/newVersionNotification';
import { DEFAULT_APP_SETTINGS, isValidSettingValue, settingsFromStoredRows } from '../persistence/settingsRepository';

const release = (latestAppVersion: string, minAppVersion = '1.0.0'): ReleaseInfo => ({ latestAppVersion, minAppVersion, apkDownloadUrl: 'https://example.invalid/apk' });
const nothingAnnounced = { dismissedAppVersion: '', lastNotifiedAppVersion: '' };

describe('which version is announced', () => {
  it('announces a newer version, but not the installed or an older one', () => {
    expect(versionToAnnounce('1.4.0', release('1.5.0'), nothingAnnounced)).toBe('1.5.0');
    expect(versionToAnnounce('1.5.0', release('1.5.0'), nothingAnnounced)).toBeNull();
    expect(versionToAnnounce('1.6.0', release('1.5.0'), nothingAnnounced)).toBeNull();
  });

  it('announces every version only once, and the next one again', () => {
    const alreadyAnnounced = { ...nothingAnnounced, lastNotifiedAppVersion: '1.5.0' };
    expect(versionToAnnounce('1.4.0', release('1.5.0'), alreadyAnnounced)).toBeNull();
    expect(versionToAnnounce('1.4.0', release('1.6.0'), alreadyAnnounced)).toBe('1.6.0');
  });

  it('respects «Später», unless the new version is required', () => {
    const postponed = { ...nothingAnnounced, dismissedAppVersion: '1.5.0' };
    expect(versionToAnnounce('1.4.0', release('1.5.0'), postponed)).toBeNull();
    expect(versionToAnnounce('1.4.0', release('1.5.0', '1.5.0'), postponed)).toBe('1.5.0');
  });
});

function createDependencies(overrides: Partial<NewVersionCheckDependencies> = {}): NewVersionCheckDependencies {
  return {
    appVersion: '1.4.0',
    isAppInUse: () => false,
    fetchReleaseInfo: async (): Promise<ReleaseInfo | null> => release('1.5.0'),
    storeReleaseInfo: jest.fn(async () => undefined),
    readCheckState: async () => nothingAnnounced,
    hasNotificationPermission: async () => true,
    showNotification: jest.fn(async () => undefined),
    rememberNotifiedVersion: jest.fn(async () => undefined),
    ...overrides,
  };
}

describe('background check for a new version', () => {
  it('shows the notification, remembers the version and keeps the release info for the home screen', async () => {
    const dependencies = createDependencies();
    await expect(checkForNewVersion(dependencies)).resolves.toBe('notified');
    expect(dependencies.storeReleaseInfo).toHaveBeenCalledWith(release('1.5.0'));
    expect(dependencies.showNotification).toHaveBeenCalledWith('1.5.0');
    expect(dependencies.rememberNotifiedVersion).toHaveBeenCalledWith('1.5.0');
  });

  it.each([
    ['appInUse', { isAppInUse: () => true }],
    ['offline', { fetchReleaseInfo: async (): Promise<null> => null }],
    ['nothingNew', { fetchReleaseInfo: async () => release('1.4.0') }],
    ['noPermission', { hasNotificationPermission: async () => false }],
  ] as const)('shows and remembers nothing: %s', async (expectedResult, overrides) => {
    const dependencies = createDependencies(overrides);
    await expect(checkForNewVersion(dependencies)).resolves.toBe(expectedResult);
    expect(dependencies.showNotification).not.toHaveBeenCalled();
    expect(dependencies.rememberNotifiedVersion).not.toHaveBeenCalled();
  });

  it('does not remember a notification that could not be shown', async () => {
    const dependencies = createDependencies({ showNotification: () => Promise.reject(new Error('no channel')) });
    await expect(checkForNewVersion(dependencies)).rejects.toThrow('no channel');
    expect(dependencies.rememberNotifiedVersion).not.toHaveBeenCalled();
  });

  it('tells its notification apart from the daily reminder', () => {
    expect(isNewVersionNotification({ kind: NEW_VERSION_NOTIFICATION_KIND })).toBe(true);
    expect(isNewVersionNotification({})).toBe(false);
    expect(isNewVersionNotification(undefined)).toBe(false);
  });

  it('stores the announced version as a checked setting', () => {
    expect(DEFAULT_APP_SETTINGS.lastNotifiedAppVersion).toBe('');
    expect(settingsFromStoredRows([{ setting_key: 'lastNotifiedAppVersion', setting_value: '"1.5.0"' }]).lastNotifiedAppVersion).toBe('1.5.0');
    expect(isValidSettingValue('lastNotifiedAppVersion', 5)).toBe(false);
  });
});
