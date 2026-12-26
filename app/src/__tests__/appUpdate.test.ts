import { compareAppVersions, decideAppUpdateNotice, formatMegabytes, isAppTooOldFor, isReleaseInfo } from '../content/appUpdate';
import { DEFAULT_APP_SETTINGS, isValidSettingValue, settingsFromStoredRows } from '../persistence/settingsRepository';

const release = (latestAppVersion: string, minAppVersion: string, apkDownloadUrl = '') => ({ latestAppVersion, minAppVersion, apkDownloadUrl });

describe('app versions', () => {
  it('compares versions part by part', () => {
    expect(compareAppVersions('1.0.10', '1.0.9')).toBeGreaterThan(0);
    expect(compareAppVersions('1.2.0', '1.10.0')).toBeLessThan(0);
    expect(compareAppVersions('v1.0', '1.0.0')).toBe(0);
    expect(compareAppVersions('2.0.0', '1.99.99')).toBeGreaterThan(0);
  });

  it('knows when the app is too old for the content', () => {
    expect(isAppTooOldFor('1.0.0', { minAppVersion: '1.0.0' })).toBe(false);
    expect(isAppTooOldFor('1.0.0', { minAppVersion: '1.1.0' })).toBe(true);
  });
});

describe('new APK notice (PRD 6.6)', () => {
  it('shows nothing when the app is current or nothing is known', () => {
    expect(decideAppUpdateNotice('1.0.0', null, null)).toEqual({ kind: 'none' });
    expect(decideAppUpdateNotice('1.0.0', release('1.0.0', '1.0.0'), null)).toEqual({ kind: 'none' });
    expect(decideAppUpdateNotice('1.2.0', release('1.1.0', '1.0.0'), null)).toEqual({ kind: 'none' });
  });

  it('shows an optional notice that can be hidden for that version', () => {
    const releaseInfo = release('1.1.0', '1.0.0', 'https://example.invalid/app.apk');
    expect(decideAppUpdateNotice('1.0.0', releaseInfo, null)).toEqual({ kind: 'optional', newVersion: '1.1.0', downloadUrl: 'https://example.invalid/app.apk', releaseNotes: [] });
    expect(decideAppUpdateNotice('1.0.0', releaseInfo, '1.1.0')).toEqual({ kind: 'none' });
    // hidden for an older version: the newer one is shown again
    expect(decideAppUpdateNotice('1.0.0', release('1.2.0', '1.0.0'), '1.1.0').kind).toBe('optional');
  });

  it('shows a required notice that cannot be hidden', () => {
    expect(decideAppUpdateNotice('1.0.0', release('1.1.0', '1.1.0'), '1.1.0')).toEqual({ kind: 'required', newVersion: '1.1.0', downloadUrl: null, releaseNotes: [] });
  });

  it('only offers https links', () => {
    expect(decideAppUpdateNotice('1.0.0', release('1.1.0', '1.0.0', 'http://example.invalid/app.apk'), null)).toMatchObject({ downloadUrl: null });
    expect(decideAppUpdateNotice('1.0.0', release('1.1.0', '1.0.0', 'javascript:alert(1)'), null)).toMatchObject({ downloadUrl: null });
  });

  it('checks stored release info and formats sizes in German', () => {
    expect(isReleaseInfo(release('1.0.0', '1.0.0'))).toBe(true);
    expect(isReleaseInfo({ latestAppVersion: 1 })).toBe(false);
    expect(isReleaseInfo(null)).toBe(false);
    expect(formatMegabytes(5_500_000)).toBe('5,5');
    expect(formatMegabytes(10)).toBe('0,1');
  });
});

describe('download and update settings', () => {
  it('downloads over any connection by default and remembers hidden notices', () => {
    expect(DEFAULT_APP_SETTINGS.isWifiOnlyDownloadEnabled).toBe(false);
    expect(DEFAULT_APP_SETTINGS.dismissedAppVersion).toBe('');
    const storedSettings = settingsFromStoredRows([
      { setting_key: 'isWifiOnlyDownloadEnabled', setting_value: 'true' },
      { setting_key: 'dismissedAppVersion', setting_value: '"1.1.0"' },
    ]);
    expect(storedSettings.isWifiOnlyDownloadEnabled).toBe(true);
    expect(storedSettings.dismissedAppVersion).toBe('1.1.0');
    expect(isValidSettingValue('dismissedAppVersion', '<script>')).toBe(false);
  });
});
