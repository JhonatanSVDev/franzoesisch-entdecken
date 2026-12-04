import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_APP_SETTINGS, readAppSettings, writeAppSetting, type AppSettings } from '../persistence/settingsRepository';

interface SettingsContextValue {
  appSettings: AppSettings;
  updateSetting: <SettingKey extends keyof AppSettings>(settingKey: SettingKey, settingValue: AppSettings[SettingKey]) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);

  useEffect(() => {
    void readAppSettings().then(setAppSettings);
  }, []);

  const updateSetting = useCallback(<SettingKey extends keyof AppSettings>(settingKey: SettingKey, settingValue: AppSettings[SettingKey]) => {
    setAppSettings((previousSettings) => ({ ...previousSettings, [settingKey]: settingValue }));
    void writeAppSetting(settingKey, settingValue);
  }, []);

  const contextValue = useMemo(() => ({ appSettings, updateSetting }), [appSettings, updateSetting]);
  return <SettingsContext.Provider value={contextValue}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const contextValue = useContext(SettingsContext);
  if (!contextValue) throw new Error('useSettings must be used inside SettingsProvider');
  return contextValue;
}

export function useIsDebugMode(): boolean {
  return useSettings().appSettings.isDebugModeEnabled;
}
