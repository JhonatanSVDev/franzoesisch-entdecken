import { DEFAULT_APP_SETTINGS, isValidSettingValue, settingsFromStoredRows } from '../persistence/settingsRepository';
import { askForNotificationsAtStart, shouldAskForNotificationsAtStart } from '../reminder/notificationPermissionRules';

describe('notification permission on the first start', () => {
  it('is asked on a fresh install and after an update from an earlier version', () => {
    expect(shouldAskForNotificationsAtStart(DEFAULT_APP_SETTINGS, true)).toBe(true);
    const settingsOfEarlierVersion = settingsFromStoredRows([{ setting_key: 'hasSeenWelcomeMessage', setting_value: 'true' }]);
    expect(shouldAskForNotificationsAtStart(settingsOfEarlierVersion, true)).toBe(true);
  });

  it('waits for the stored settings, so it is never asked twice by mistake', () => {
    expect(shouldAskForNotificationsAtStart(DEFAULT_APP_SETTINGS, false)).toBe(false);
  });

  it('is asked only once', () => {
    const storedSettings = settingsFromStoredRows([{ setting_key: 'hasAskedForNotificationsAtStart', setting_value: 'true' }]);
    expect(shouldAskForNotificationsAtStart(storedSettings, true)).toBe(false);
    expect(isValidSettingValue('hasAskedForNotificationsAtStart', 'ja')).toBe(false);
  });

  it.each([true, false])('remembers the question after the answer (granted: %s)', async (isGranted) => {
    const rememberAsked = jest.fn();
    await askForNotificationsAtStart(async () => isGranted, rememberAsked);
    expect(rememberAsked).toHaveBeenCalledTimes(1);
  });

  it('asks again on the next start when the dialog failed', async () => {
    const rememberAsked = jest.fn();
    await expect(askForNotificationsAtStart(() => Promise.reject(new Error('no activity')), rememberAsked)).rejects.toThrow('no activity');
    expect(rememberAsked).not.toHaveBeenCalled();
  });
});
