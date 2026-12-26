/**
 * Learner settings (PRD 5.4, 9), stored as one JSON value per key in app_setting.
 * Every stored value is checked against its key: a broken or outdated value falls back to the default.
 */
import { getDatabase } from './database';

export type FontSizeLevel = 'sehrKlein' | 'klein' | 'normal' | 'gross' | 'sehrGross';
export type ListeningSpeed = 'normal' | 'etwasLangsamer' | 'langsam';
export type LearningPace = 'entspannt' | 'zuegig';

export interface AppSettings {
  /** Hidden Spanish debug mode: 7 taps on the version in the settings. */
  isDebugModeEnabled: boolean;
  /** PRD 3.3, «Normal»: her last choice of «Alle Übersetzungen zeigen» above the dialogue (off at first). */
  showsAllDialogueTranslationsInNormal: boolean;
  /** The one-time notice «Die Übersetzung ist jetzt versteckt …» was shown. */
  hasSeenHiddenTranslationNotice: boolean;
  /** PRD 9: on top of the system text size. */
  fontSizeLevel: FontSizeLevel;
  /** «Hörtempo»: default speed of ▶ for new lessons (playbackSpeed.ts); 🐢 is not affected. */
  listeningSpeed: ListeningSpeed;
  /** PRD 3.3: how many reviews a day (entspannt 12, zügig 20 — the PRD maximum). */
  learningPace: LearningPace;
  /** PRD 5.4: off by default. */
  isDailyReminderEnabled: boolean;
  /** Minutes after midnight, e.g. 18:00 → 1080. */
  dailyReminderMinutes: number;
  /** Debug only: pretend today is this many days later (test tomorrow's review today). */
  debugDayOffset: number;
  /** «Nur über WLAN herunterladen»: new lessons wait for Wi-Fi (off by default: the content is small). */
  isWifiOnlyDownloadEnabled: boolean;
  /** The optional new-APK notice was hidden for this version ("" = never hidden). */
  dismissedAppVersion: string;
  /** «Dunkles Design» (PRD 9): the light cream theme is the default. */
  isDarkThemeEnabled: boolean;
  /** PRD v7 3.3: default difficulty for new lessons (Entspannt / Normal / Herausfordernd). */
  difficultyMode: DifficultyMode;
  /**
   * Soft auto-adjust: only lessons finished after this moment count for the next proposal (set when a
   * proposal is answered or the default is changed, so «Nein» is not asked again right away). "" = all.
   */
  difficultyRunsCountedAfter: string;
  /** Where the home screen starts (accepted level test recommendation); "" = from the first episode. */
  startEpisodeId: string;
  /** Level from the level test (fills «[dein Niveau]» in «Mit KI üben»); "" = no test yet. */
  learnerLevel: LearnerLevel | '';
  /** The home screen offers «Wo stehst du?» until she takes it or says «Nein, danke». */
  placementOfferState: PlacementOfferState;
  /** «Was bedeuten die Farben?» (PRD v7 2.5): shown once as a mini tutorial the first time marks appear. */
  hasSeenMarkingsLegend: boolean;
  /** The short notice that from Episode 2 the dialogues only mark liaisons (light markup). */
  hasSeenLightMarkupNotice: boolean;
  /** The Christmas welcome message (1.3.2): shown once, also to learners who used the app before. */
  hasSeenWelcomeMessage: boolean;
  /** Android's notification permission is asked once on the first start (download progress, 1.3.4). */
  hasAskedForNotificationsAtStart: boolean;
  /** The background check already announced this APK version ("" = none yet): one notification per version. */
  lastNotifiedAppVersion: string;
  /** Up to which app version she has read what is new after an update; '' = never (see releaseNotes.ts). */
  lastExplainedAppVersion: string;
}

export type DifficultyMode = 'relaxed' | 'normal' | 'challenging';
/** A1–A2 = below what the test measures as A2. */
export type LearnerLevel = 'A1-A2' | 'A2' | 'A2+' | 'B1';
export type PlacementOfferState = 'open' | 'declined' | 'taken';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  isDebugModeEnabled: false,
  showsAllDialogueTranslationsInNormal: false,
  hasSeenHiddenTranslationNotice: false,
  fontSizeLevel: 'normal',
  listeningSpeed: 'normal',
  learningPace: 'entspannt',
  isDailyReminderEnabled: false,
  dailyReminderMinutes: 18 * 60,
  debugDayOffset: 0,
  isWifiOnlyDownloadEnabled: false,
  dismissedAppVersion: '',
  isDarkThemeEnabled: false,
  difficultyMode: 'normal',
  difficultyRunsCountedAfter: '',
  startEpisodeId: '',
  learnerLevel: '',
  placementOfferState: 'open',
  hasSeenMarkingsLegend: false,
  hasSeenLightMarkupNotice: false,
  hasSeenWelcomeMessage: false,
  hasAskedForNotificationsAtStart: false,
  lastNotifiedAppVersion: '',
  lastExplainedAppVersion: '',
};

const MINUTES_PER_DAY = 24 * 60;
const MAXIMUM_DEBUG_DAY_OFFSET = 365;

function isOneOf<Value extends string>(allowedValues: readonly Value[]) {
  return (storedValue: unknown): storedValue is Value => typeof storedValue === 'string' && (allowedValues as readonly string[]).includes(storedValue);
}

const isAppVersionOrEmpty = (storedValue: unknown): storedValue is string => typeof storedValue === 'string' && /^[0-9A-Za-z.+-]{0,32}$/.test(storedValue);
const isBoolean = (storedValue: unknown): storedValue is boolean => typeof storedValue === 'boolean';
const isWholeNumberBetween = (minimum: number, maximum: number) => (storedValue: unknown): storedValue is number =>
  typeof storedValue === 'number' && Number.isInteger(storedValue) && storedValue >= minimum && storedValue <= maximum;

const SETTING_VALIDATORS: { [SettingKey in keyof AppSettings]: (storedValue: unknown) => storedValue is AppSettings[SettingKey] } = {
  isDebugModeEnabled: isBoolean,
  showsAllDialogueTranslationsInNormal: isBoolean,
  hasSeenHiddenTranslationNotice: isBoolean,
  fontSizeLevel: isOneOf<FontSizeLevel>(['sehrKlein', 'klein', 'normal', 'gross', 'sehrGross']),
  listeningSpeed: isOneOf<ListeningSpeed>(['normal', 'etwasLangsamer', 'langsam']),
  learningPace: isOneOf<LearningPace>(['entspannt', 'zuegig']),
  isDailyReminderEnabled: isBoolean,
  dailyReminderMinutes: isWholeNumberBetween(0, MINUTES_PER_DAY - 1),
  debugDayOffset: isWholeNumberBetween(0, MAXIMUM_DEBUG_DAY_OFFSET),
  isWifiOnlyDownloadEnabled: isBoolean,
  dismissedAppVersion: isAppVersionOrEmpty,
  isDarkThemeEnabled: isBoolean,
  difficultyMode: isOneOf<DifficultyMode>(['relaxed', 'normal', 'challenging']),
  difficultyRunsCountedAfter: (storedValue: unknown): storedValue is string =>
    typeof storedValue === 'string' && (storedValue === '' || /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(storedValue)),
  startEpisodeId: (storedValue: unknown): storedValue is string => typeof storedValue === 'string' && /^[a-z0-9-]{0,32}$/.test(storedValue),
  learnerLevel: isOneOf<LearnerLevel | ''>(['', 'A1-A2', 'A2', 'A2+', 'B1']),
  placementOfferState: isOneOf<PlacementOfferState>(['open', 'declined', 'taken']),
  hasSeenMarkingsLegend: isBoolean,
  hasSeenLightMarkupNotice: isBoolean,
  hasSeenWelcomeMessage: isBoolean,
  hasAskedForNotificationsAtStart: isBoolean,
  lastNotifiedAppVersion: isAppVersionOrEmpty,
  lastExplainedAppVersion: isAppVersionOrEmpty,
};

export function isValidSettingValue<SettingKey extends keyof AppSettings>(settingKey: SettingKey, settingValue: unknown): settingValue is AppSettings[SettingKey] {
  return SETTING_VALIDATORS[settingKey](settingValue);
}

/** Pure: stored key/JSON rows → complete settings. */
export function settingsFromStoredRows(settingRows: readonly { setting_key: string; setting_value: string }[]): AppSettings {
  const storedSettings: Partial<Record<keyof AppSettings, unknown>> = {};
  for (const settingRow of settingRows) {
    if (!(settingRow.setting_key in SETTING_VALIDATORS)) continue;
    const settingKey = settingRow.setting_key as keyof AppSettings;
    try {
      const storedValue: unknown = JSON.parse(settingRow.setting_value);
      if (isValidSettingValue(settingKey, storedValue)) storedSettings[settingKey] = storedValue;
    } catch {
      // ignore a broken value: the default applies
    }
  }
  return { ...DEFAULT_APP_SETTINGS, ...(storedSettings as Partial<AppSettings>) };
}

export async function readAppSettings(): Promise<AppSettings> {
  const database = await getDatabase();
  return settingsFromStoredRows(await database.getAllAsync<{ setting_key: string; setting_value: string }>('SELECT setting_key, setting_value FROM app_setting'));
}

export async function writeAppSetting<SettingKey extends keyof AppSettings>(settingKey: SettingKey, settingValue: AppSettings[SettingKey]): Promise<void> {
  if (!isValidSettingValue(settingKey, settingValue)) throw new Error(`Invalid value for ${settingKey}`);
  const database = await getDatabase();
  await database.runAsync(
    'INSERT INTO app_setting (setting_key, setting_value) VALUES (?, ?) ON CONFLICT (setting_key) DO UPDATE SET setting_value = excluded.setting_value',
    [settingKey, JSON.stringify(settingValue)],
  );
}

// ---------- derived values ----------

export const FONT_SCALE_BY_LEVEL: Record<FontSizeLevel, number> = { sehrKlein: 0.8, klein: 0.9, normal: 1, gross: 1.2, sehrGross: 1.4 };
export const DAILY_REVIEW_LIMIT_BY_PACE: Record<LearningPace, number> = { entspannt: 12, zuegig: 20 };

/** The debug day offset only counts while the debug mode is on. */
export function effectiveDayOffset(appSettings: Pick<AppSettings, 'isDebugModeEnabled' | 'debugDayOffset'>): number {
  return appSettings.isDebugModeEnabled ? appSettings.debugDayOffset : 0;
}
