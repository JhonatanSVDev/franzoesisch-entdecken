import { germanTexts } from '../i18n/de';
import { DEFAULT_APP_SETTINGS, isValidSettingValue, settingsFromStoredRows } from '../persistence/settingsRepository';
import { countdownStartAfterAppStateChange, secondsLeftBeforeClosing, shouldShowWelcomeMessage, WELCOME_MESSAGE_WAIT_SECONDS } from '../welcome/welcomeMessageRules';

describe('welcome message on the first start', () => {
  it('is shown on a fresh install and to learners who used the app before', () => {
    expect(DEFAULT_APP_SETTINGS.hasSeenWelcomeMessage).toBe(false);
    expect(shouldShowWelcomeMessage(DEFAULT_APP_SETTINGS)).toBe(true);
    const settingsOfEarlierVersion = settingsFromStoredRows([{ setting_key: 'hasSeenMarkingsLegend', setting_value: 'true' }]);
    expect(shouldShowWelcomeMessage(settingsOfEarlierVersion)).toBe(true);
  });

  it('appears only once: after «Los geht’s!» the stored setting hides it for good', () => {
    const storedSettings = settingsFromStoredRows([{ setting_key: 'hasSeenWelcomeMessage', setting_value: 'true' }]);
    expect(shouldShowWelcomeMessage(storedSettings)).toBe(false);
    expect(isValidSettingValue('hasSeenWelcomeMessage', true)).toBe(true);
    expect(isValidSettingValue('hasSeenWelcomeMessage', 'ja')).toBe(false);
  });

  it('cannot be closed during the first 15 seconds', () => {
    expect(WELCOME_MESSAGE_WAIT_SECONDS).toBe(15);
    expect(secondsLeftBeforeClosing(0)).toBe(15);
    expect(secondsLeftBeforeClosing(999)).toBe(15);
    expect(secondsLeftBeforeClosing(1000)).toBe(14);
    expect(secondsLeftBeforeClosing(14_001)).toBe(1);
    expect(secondsLeftBeforeClosing(15_000)).toBe(0);
    expect(secondsLeftBeforeClosing(60_000)).toBe(0);
    expect(secondsLeftBeforeClosing(-300)).toBe(15);
  });

  it('only counts while the app is on screen and starts again after a return (message shown after a download in the background)', () => {
    expect(countdownStartAfterAppStateChange('active', 42_000)).toBe(42_000);
    expect(countdownStartAfterAppStateChange('background', 42_000)).toBeNull();
    expect(countdownStartAfterAppStateChange('inactive', 42_000)).toBeNull();
  });

  it('counts down in German with singular and plural', () => {
    expect(germanTexts.welcome.waitButton(15)).toBe('Noch 15 Sekunden …');
    expect(germanTexts.welcome.waitButton(1)).toBe('Noch 1 Sekunde …');
    expect(germanTexts.welcome.startButton).toBe('Los geht’s!');
  });

  it('mentions practising, everyday life, speaking, the AI guides and Christmas', () => {
    const wholeMessage = [germanTexts.welcome.title, ...germanTexts.welcome.paragraphs].join(' ');
    expect(wholeMessage).toMatch(/Weihnachten/);
    expect(wholeMessage).toMatch(/Französisch/);
    expect(wholeMessage).toMatch(/Alltag/);
    expect(wholeMessage).toMatch(/sprichst/);
    expect(wholeMessage).toMatch(/«Mit KI üben»/);
  });
});
