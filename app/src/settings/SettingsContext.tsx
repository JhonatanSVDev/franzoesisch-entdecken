import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { setListeningSpeedFactor } from '../audio/audioPlayback';
import { IS_RELEASE_BUILD } from '../buildVariant';
import { settingsAtStartup } from '../debug/debugVisibility';
import { LISTENING_SPEED_FACTOR } from '../difficulty/playbackSpeed';
import { recordAppError } from '../persistence/errorLogRepository';
import {
  DEFAULT_APP_SETTINGS,
  effectiveDayOffset,
  FONT_SCALE_BY_LEVEL,
  readAppSettings,
  writeAppSetting,
  type AppSettings,
} from '../persistence/settingsRepository';
import { calendarDayOf, type CalendarDay } from '../review/leitner';

interface SettingsContextValue {
  appSettings: AppSettings;
  /** False until the stored settings are read (the defaults are shown meanwhile). */
  areSettingsLoaded: boolean;
  updateSetting: <SettingKey extends keyof AppSettings>(settingKey: SettingKey, settingValue: AppSettings[SettingKey]) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [areSettingsLoaded, setAreSettingsLoaded] = useState(false);

  useEffect(() => {
    let isStillMounted = true;
    readAppSettings()
      .then((storedSettings) => {
        // Release: the test mode always starts off, even if it was on last time (7 taps turn it on again).
        if (isStillMounted) setAppSettings(settingsAtStartup(storedSettings, IS_RELEASE_BUILD));
      })
      .catch((readError: unknown) => recordAppError('settings', readError))
      .finally(() => {
        if (isStillMounted) setAreSettingsLoaded(true);
      });
    return () => {
      isStillMounted = false;
    };
  }, []);

  useEffect(() => {
    setListeningSpeedFactor(LISTENING_SPEED_FACTOR[appSettings.listeningSpeed]);
  }, [appSettings.listeningSpeed]);

  const updateSetting = useCallback(<SettingKey extends keyof AppSettings>(settingKey: SettingKey, settingValue: AppSettings[SettingKey]) => {
    setAppSettings((previousSettings) => ({ ...previousSettings, [settingKey]: settingValue }));
    writeAppSetting(settingKey, settingValue).catch((writeError: unknown) => recordAppError('settings', writeError));
  }, []);

  const contextValue = useMemo(() => ({ appSettings, areSettingsLoaded, updateSetting }), [appSettings, areSettingsLoaded, updateSetting]);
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

/** The learner's text size choice (1, 1.2 or 1.4); the system text size applies on top. */
export function useFontScale(): number {
  const contextValue = useContext(SettingsContext);
  return contextValue ? FONT_SCALE_BY_LEVEL[contextValue.appSettings.fontSizeLevel] : 1;
}

/** Today as a local calendar day (shifted by the debug day offset while debug mode is on). */
export function todayFor(appSettings: Pick<AppSettings, 'isDebugModeEnabled' | 'debugDayOffset'>): CalendarDay {
  return calendarDayOf(new Date(), effectiveDayOffset(appSettings));
}
