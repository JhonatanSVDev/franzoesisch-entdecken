/**
 * Test mode (7 taps on the version in the settings) and the debug panel. Pure rules, no React.
 *
 * Release APK: the test mode always starts off (a stored «on» from the last session is ignored), and
 * the panel only appears in the settings while the test mode is on — never on the home screen or in
 * practice screens (its log of lesson requests, with «Share full JSON», is read there).
 * Development build: the stored value applies and the panel appears wherever it is placed.
 */

/** practice: lessons, review, challenges, level test. */
export type DebugPanelLocation = 'settings' | 'home' | 'practice';

export function debugModeAtStartup(storedDebugMode: boolean, isReleaseBuild: boolean): boolean {
  return isReleaseBuild ? false : storedDebugMode;
}

/** The stored settings as the app starts with them. */
export function settingsAtStartup<StoredSettings extends { isDebugModeEnabled: boolean }>(storedSettings: StoredSettings, isReleaseBuild: boolean): StoredSettings {
  return { ...storedSettings, isDebugModeEnabled: debugModeAtStartup(storedSettings.isDebugModeEnabled, isReleaseBuild) };
}

/** Test mode only: the Worker is asked for the Spanish translation of the model's feedback. */
export function spanishDebugRequestFields(isDebugMode: boolean): { includeSpanishDebug?: true } {
  return isDebugMode ? { includeSpanishDebug: true } : {};
}

export function isDebugPanelShown(location: DebugPanelLocation, isDebugMode: boolean, isReleaseBuild: boolean): boolean {
  if (!isDebugMode) return false;
  return isReleaseBuild ? location === 'settings' : true;
}
