import { getDatabase } from './database';

export interface AppSettings {
  /** Hidden Spanish debug mode: 7 taps on the version in the settings. */
  isDebugModeEnabled: boolean;
  /** PRD 3.3: the German translation in the dialogue is visible or hidden by default. */
  showTranslationByDefault: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  isDebugModeEnabled: false,
  showTranslationByDefault: true,
};

export async function readAppSettings(): Promise<AppSettings> {
  const database = await getDatabase();
  const settingRows = await database.getAllAsync<{ setting_key: string; setting_value: string }>('SELECT setting_key, setting_value FROM app_setting');
  const storedSettings: Partial<AppSettings> = {};
  for (const settingRow of settingRows) {
    if (!(settingRow.setting_key in DEFAULT_APP_SETTINGS)) continue;
    try {
      const storedValue: unknown = JSON.parse(settingRow.setting_value);
      const settingKey = settingRow.setting_key as keyof AppSettings;
      if (typeof storedValue === typeof DEFAULT_APP_SETTINGS[settingKey]) Object.assign(storedSettings, { [settingKey]: storedValue });
    } catch {
      // ignore a broken value: the default applies
    }
  }
  return { ...DEFAULT_APP_SETTINGS, ...storedSettings };
}

export async function writeAppSetting<SettingKey extends keyof AppSettings>(settingKey: SettingKey, settingValue: AppSettings[SettingKey]): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    'INSERT INTO app_setting (setting_key, setting_value) VALUES (?, ?) ON CONFLICT (setting_key) DO UPDATE SET setting_value = excluded.setting_value',
    [settingKey, JSON.stringify(settingValue)],
  );
}
